-- One subject in detail, for the admin's analysis page (asked by Raouf, 2026-12-31): who studied, solved, took in the explanation, did the cards,
-- and an estimated mark for each student. It only reads: nothing about a subject or a student is changed.
--
-- The mark is a guess. Its weights are our own pick, not fitted: the site has no real exam marks to compare with.
--   mark = 35 + 30 x cover + 25 x right + 10 x time
--   cover, a written subject (app.no_mcq): the problems expected in the exam. They are the first 37 of the ranked written questions (a film and its other version, with the questions
--     they share, are one problem) and a film of a problem without a question. The first three weigh double. For each: 0.4 when its film was opened or the student pressed "finished",
--     0.7 when 80% of the film was played, or the best mark of the written answer when that is more. "Done" pressed within 10 seconds of opening is not counted.
--   cover, any other subject: questions right in the last answer (a known card is half a question) in each topic, against the topic's share of 150. The share of a topic is how many of its
--     questions are marked "very expected" (imp 1); only the topics said to be in the exam when they are known (app.exam_scope).
--   right: first answers, pulled towards a half when they are few. From this subject when it has 20 or more and is not written, or else from all subjects.
--   time: the study time in the subject, against 4 hours.
-- ev: how much it rests on. 3: 10 answers or more, or a marked written answer. 2: over an hour of study without them. 1: less than that. Nothing at all: no mark.
create function public.admin_subject(p_subject text, p_admins boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare wr boolean := app.no_mcq(p_subject); begin
  perform app.need_admin();
  if not exists (select 1 from app.subjects where key = p_subject) then raise exception 'bad_subject'; end if;
  return (with
    who as (select id, username, role = 'admin' adm, gone_at is not null gone from app.all_profiles where role = 'student' or p_admins),
    study as (select user_id, sum(secs)::int secs, count(*)::int days from app.all_study where subject = p_subject and secs > 0 group by 1),
    ans as (select a.user_id, q.subject, q.topic, a.first_ok, a.last_ok, a.asks, a.misses from app.all_attempts a join app.questions q on q.id = a.q_id),
    every as (select user_id, count(*) n, count(*) filter (where first_ok) ok from ans group by 1),
    here as (select user_id, count(*)::int n, sum(asks)::int asks, (count(*) filter (where first_ok))::int ok, (count(*) filter (where not last_ok))::int still from ans where subject = p_subject group by 1),
    -- the topic with the most wrong answers
    weak as (select distinct on (user_id) user_id, topic, misses from (select user_id, topic, sum(misses)::int misses from ans where subject = p_subject group by 1, 2) x where misses > 0 order by user_id, misses desc, topic),
    cards as (select s.user_id, count(*)::int n, (count(*) filter (where s.known))::int known, sum(s.asks)::int asks from app.all_card_states s join app.cards c on c.id = s.card_id where c.subject = p_subject group by 1),
    exams as (select t.user_id, count(*)::int n, max(t.pct)::int best from app.all_exam_tries t join app.exams e on e.id = t.exam_id where e.subject = p_subject and t.done_at is not null group by 1),
    tries as (select user_id, essay_id, max(score) best, count(*) n from app.all_essay_tries where subject = p_subject and state = 'done' group by 1, 2),
    essays as (select user_id, count(*)::int n, round(avg(best), 1) avg from tries group by 1),
    own as (select m.user_id, m.essay_id from app.essay_marks m join app.essays e on e.id = m.essay_id where e.subject = p_subject),
    -- films: one problem has one key, whichever of its versions was opened
    film as (select f.id, f.secs, f.essays, (select min(t) from app.film_twins(f.id) t) k from media.films f where f.subject = p_subject),
    seen as (select m.user_id, f.k, max(case when m.paid_at is not null then f.secs else 0 end) secs, bool_or(m.paid_at is not null) full_
      from app.film_marks m join film f on f.id = m.film_id where m.paid_at is not null or m.done_at is null or m.done_at >= m.started_at + interval '10 seconds' group by 1, 2),
    films as (select user_id, count(*)::int n, (count(*) filter (where full_))::int done, sum(secs)::int secs from seen group by 1),
    -- slides of the explanation: from its own page, and the ones passed in the exam-night map
    slides as (select user_id, count(*)::int n from (
      select m.user_id, m.lesson_id l, g p from app.lesson_marks m join app.lessons l on l.id = m.lesson_id cross join lateral generate_series(0, case when m.done then jsonb_array_length(l.data -> 'pages') else m.max end - 1) g where l.subject = p_subject
      union select n.user_id, x.v ->> 0, (x.v ->> 1)::int from app.night n cross join lateral jsonb_array_elements(n.state -> 'steps') with ordinality s(v, i) cross join lateral jsonb_array_elements(case when jsonb_typeof(s.v -> 'ids') = 'array' then s.v -> 'ids' else '[]' end) with ordinality x(v, i)
        where n.subject = p_subject and s.v ->> 'k' = 'slides' and jsonb_typeof(x.v) = 'array' and x.v ->> 1 ~ '^\d{1,4}$' and jsonb_typeof(n.state -> 'i') = 'number'
          and (s.i <= (n.state ->> 'i')::numeric or s.i = (n.state ->> 'i')::numeric + 1 and x.i <= case when jsonb_typeof(n.state -> 'at') = 'number' then (n.state ->> 'at')::numeric else 0 end)) z group by 1),
    -- the problems expected in a written exam
    ranked as (select id, row_number() over (order by n) r from app.essays where subject = p_subject and wr),
    problem as (select k, case when min(r.r) <= 3 then 2 else 1 end w, array_remove(array_agg(distinct r.id), null) es from film left join lateral unnest(film.essays) e on true left join ranked r on r.id = e
        where wr group by k having min(r.r) <= 37 or (min(r.r) is null and k not like 'law%')
      union all select r.id, case when r.r <= 3 then 2 else 1 end, array[r.id] from ranked r where r.r <= 37 and not exists (select 1 from film where r.id = any (film.essays))),
    cover_w as (select u.id user_id, sum(p.w * greatest(case when s.full_ then .7 when s.k is not null or o.x then .4 else 0 end, coalesce(t.best, 0) / 10)) / sum(p.w) c
      from who u cross join problem p left join seen s on s.user_id = u.id and s.k = p.k
        left join lateral (select max(t.best) best from tries t where t.user_id = u.id and t.essay_id = any (p.es)) t on true
        left join lateral (select true x from own o where o.user_id = u.id and o.essay_id = any (p.es) limit 1) o on true group by 1),
    share as (select topic, 150 * count(*) / sum(count(*)) over () need from app.questions where subject = p_subject and imp = 1 and not wr
      and (topic in (select topic from app.exam_scope where subject = p_subject) or not exists (select 1 from app.exam_scope where subject = p_subject)) group by 1),
    got as (select user_id, topic, sum(v) v from (select user_id, topic, 1.0 v from ans where subject = p_subject and last_ok
      union all select s.user_id, c.topic, .5 from app.all_card_states s join app.cards c on c.id = s.card_id where c.subject = p_subject and s.known) x group by 1, 2),
    cover_q as (select g.user_id, sum(least(g.v, s.need)) / 150 c from got g join share s using (topic) group by 1),
    rows as (select u.username, u.adm, u.gone, coalesce(st.secs, 0) secs, coalesce(st.days, 0) days, coalesce(h.n, 0) qs, coalesce(h.asks, 0) asks, coalesce(h.ok, 0) ok, coalesce(h.still, 0) still,
        coalesce(c.n, 0) cards, coalesce(c.known, 0) known, coalesce(e.n, 0) essays, e.avg, (select count(*) from own o where o.user_id = u.id)::int own,
        coalesce(x.n, 0) exams, x.best, coalesce(f.n, 0) films, coalesce(f.done, 0) watched, coalesce(f.secs, 0) fsecs, coalesce(sl.n, 0) slides, w.topic weak, w.misses,
        coalesce(case when wr then cw.c else cq.c end, 0) cover, least(coalesce(st.secs, 0) / 14400.0, 1) t,
        case when not wr and h.n >= 20 then (h.ok + 5.0) / (h.n + 10) else (coalesce(ev.ok, 0) + 5.0) / (coalesce(ev.n, 0) + 10) end acc, wr or coalesce(h.n, 0) < 20 other
      from who u left join study st on st.user_id = u.id left join here h on h.user_id = u.id left join every ev on ev.user_id = u.id left join cards c on c.user_id = u.id left join essays e on e.user_id = u.id
        left join exams x on x.user_id = u.id left join films f on f.user_id = u.id left join slides sl on sl.user_id = u.id left join weak w on w.user_id = u.id
        left join cover_w cw on cw.user_id = u.id left join cover_q cq on cq.user_id = u.id),
    met as (select *, case when qs >= 10 or essays > 0 then 3 when secs > 3600 then 2 when secs >= 180 or qs + cards >= 5 or films + own > 0 then 1 else 0 end ev from rows where secs + asks + cards + essays + own + films + slides + exams > 0)
    select jsonb_build_object('written', wr, 'ended', exists (select 1 from app.finals where subject = p_subject and ends <= now()), 'names', (select coalesce(extra -> 'topics', '{}') from app.subjects where key = p_subject),
      'films', (select count(distinct k) from film), 'problems', (select count(*) from problem), 'cards', (select count(*) from app.cards where subject = p_subject),
      'list', (select coalesce(jsonb_agg(jsonb_build_object('u', username, 'adm', adm, 'gone', gone, 'secs', secs, 'days', days, 'qs', qs, 'asks', asks, 'ok', ok, 'still', still, 'cards', cards, 'known', known, 'essays', essays, 'avg', avg, 'own', own,
        'exams', exams, 'best', best, 'films', films, 'watched', watched, 'fsecs', fsecs, 'slides', slides, 'weak', weak, 'misses', misses, 'ev', ev,
        'mark', case when ev > 0 then round(35 + 30 * cover + 25 * acc + 10 * t, 1) end, 'cover', round(100 * cover), 'acc', round(100 * acc), 'other', other, 'time', round(100 * t)) order by username), '[]') from met)));
end $$;
revoke all on function public.admin_subject(text, boolean) from public, anon, authenticated;
grant execute on function public.admin_subject(text, boolean) to authenticated;
