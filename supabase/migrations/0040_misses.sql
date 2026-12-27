-- Who falls where. A student sees only their own mistakes; the admin sees every name, with how many each one missed and in which subject.

-- every miss, by the same rules as the analysis page, deleted accounts included. times: how often. still: not put right yet (unknown for exams and the game)
create view app.missed as
  select user_id, 'mcq' kind, q_id id, misses::int times, not last_ok still from app.all_attempts where asks > 0 and misses > 0
  union all select t.user_id, e.kind, i.q_id, count(*)::int, null::boolean from app.all_exam_tries t join app.exams e on e.id = t.exam_id join app.all_exam_items i on i.try_id = t.id where t.done_at is not null and not coalesce(i.ok, false) group by 1, 2, 3
  union all select g.user_id, 'game', i.q_id, count(*)::int, null::boolean from app.all_games g join app.all_game_items i on i.game_id = g.id where i.choice is not null and not coalesce(i.ok, false) group by 1, 3
  union all select user_id, 'cards', card_id, misses::int, not known from app.all_card_states where misses > 0;
revoke all on app.missed from public, anon, authenticated;

-- The signed-in student's own mistakes in one subject. No answers here: they show when the question is solved again.
create function public.my_misses(p_subject text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me app.profiles := app.me(); begin
  return (with
    mine as (select * from app.missed where user_id = me.id),
    qs as (select id, topic, data from app.questions where subject = p_subject union all select id, topic, data from app.top_questions where subject = p_subject),
    -- a full exam's answer is also counted with the other answers, so the two are never added together
    q as (select m.id, greatest(coalesce(sum(m.times) filter (where m.kind <> 'full'), 0), coalesce(sum(m.times) filter (where m.kind = 'full'), 0))::int n, bool_or(m.still) still from mine m where m.kind <> 'cards' group by m.id)
    select jsonb_build_object(
      'names', (select extra -> 'topics' from app.subjects where key = p_subject),
      'qs', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 't', x.topic, 'q', x.data -> 'q', 'code', x.data -> 'code', 'n', q.n, 'still', q.still) order by q.still desc nulls last, q.n desc, q.id), '[]') from q join qs x on x.id = q.id),
      'cards', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 't', c.topic, 'q', c.data -> 'q' -> 0, 'n', m.times, 'still', m.still) order by m.still desc, m.times desc, m.id), '[]') from mine m join app.cards c on c.id = m.id and c.subject = p_subject where m.kind = 'cards')));
end $$;

-- For admins only. who: the names behind every missed question and card, {kind: {id: [{u, n, gone}]}}, of one subject or of all.
-- students: how many different questions and cards each one missed, in every subject.
create function public.admin_missers(p_subject text default null, p_admins boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (with
    who as (select id, username u, gone_at is not null gone from app.all_profiles where role = 'student' or p_admins),
    things as (select id, subject, false card from app.questions union all select id, subject, false from app.top_questions union all select id, subject, true from app.cards),
    m as (select w.id uid, w.u, w.gone, x.kind, x.id, x.times, t.subject, t.card from app.missed x join who w on w.id = x.user_id join things t on t.id = x.id and t.card = (x.kind = 'cards')),
    named as (select kind, id, jsonb_agg(jsonb_build_object('u', u, 'n', times, 'gone', gone) order by times desc, u) l from m where p_subject is null or subject = p_subject group by kind, id),
    kinds as (select kind, jsonb_object_agg(id, l) o from named group by kind),
    subs as (select uid, u, gone, subject, count(distinct id) filter (where not card) q, count(distinct id) filter (where card) c from m group by uid, u, gone, subject),
    each as (select uid, u, gone, sum(q) q, sum(c) c, jsonb_object_agg(subject, jsonb_build_array(q, c)) subs from subs group by uid, u, gone)
    select jsonb_build_object(
      'who', (select coalesce(jsonb_object_agg(kind, o), '{}') from kinds),
      'students', (select coalesce(jsonb_agg(jsonb_build_object('u', u, 'gone', gone, 'qs', q, 'cards', c, 'subs', subs) order by q desc, c desc, u), '[]') from each)));
end $$;

-- the names under the most missed question of each small topic need its id. The change must find its place, or nothing is applied
do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.admin_weak(text, boolean)'::regprocedure);
  b := replace(a, '''qn'', t.n,', '''qn'', t.n, ''qid'', t.q,'); if a = b then raise exception 'admin_weak'; end if; execute b;
end $$;

revoke all on function public.my_misses(text), public.admin_missers(text, boolean) from public, anon, authenticated;
grant execute on function public.my_misses(text), public.admin_missers(text, boolean) to authenticated;
