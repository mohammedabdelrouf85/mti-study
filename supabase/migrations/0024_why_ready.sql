-- 1. After a wrong answer: the slide of the explanations that covers it, and questions like it.
-- 2. How ready a student is for each subject, from the student's own answers. Only the student gets it.

-- the map from a question to its slide. It is made from the course files, so it is loaded apart and never stands in the repository
create table app.q_slides (
  q_id text primary key references app.questions on delete cascade,
  lesson_id text references app.lessons on delete set null,   -- empty: no slide covers it
  pic text,                                                   -- the slide, by its picture, so a new order of the slides changes nothing
  sure boolean not null default false,                        -- false: the nearest slide, not one about this very point
  alike text[] not null default '{}'                          -- closest first
);
create index on app.q_slides (lesson_id);
alter table app.q_slides enable row level security;
revoke all on app.q_slides from public, anon, authenticated;

-- Only for a question that this student has answered, and not while an exam or a card quiz with it is open.
create function public.why_wrong(p_q text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); m app.q_slides; s text; g jsonb; l app.lessons; a jsonb; begin
  if exists (select 1 from app.exam_tries where user_id = p.id and done_at is null and ends_at > now()) then raise exception 'exam_open'; end if;
  select q.subject into s from app.attempts t join app.questions q on q.id = t.q_id where t.user_id = p.id and t.q_id = p_q;
  if s is null or exists (select 1 from app.quiz_items i join app.quizzes z on z.id = i.quiz_id where z.user_id = p.id and z.done_at is null and i.q_id = p_q and i.choice is null) then raise exception 'not_answered'; end if;
  select * into m from app.q_slides where q_id = p_q;
  if m.lesson_id is not null and app.may_read_lessons(s) then
    select * into l from app.lessons where id = m.lesson_id;
    select x into g from jsonb_array_elements(l.data -> 'pages') x where x ->> 'pic' = m.pic limit 1;
  end if;
  -- new ones first, then the ones that were wrong. A question that waits in an open quiz stays there
  select coalesce(jsonb_agg(x.id order by x.done, x.o), '[]') into a from (
    select u.id, u.o, case when t.q_id is null then 0 when not t.last_ok then 1 else 2 end done
    from unnest(m.alike) with ordinality u(id, o) join app.questions q on q.id = u.id left join app.attempts t on t.user_id = p.id and t.q_id = u.id
    where not exists (select 1 from app.quiz_items i join app.quizzes z on z.id = i.quiz_id where z.user_id = p.id and z.done_at is null and i.q_id = u.id and i.choice is null)) x;
  return jsonb_build_object('page', g, 'lesson', case when g is not null then jsonb_build_object('id', l.id, 'title', l.data -> 'title') end, 'sure', coalesce(m.sure, false), 'alike', a);
end $$;

-- Each topic weighs as much as its questions do: very expected 3, expected 2, less expected 1, and a true/false half of that.
-- A topic is ready when enough of its questions were answered (120 over the whole subject) and all of them stand right.
-- Right means right the last time, and a mistake counts as repaired only when it was paid for: 10 minutes later or more.
create function public.readiness() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); least_n constant int := 20; begin
  return (with q as (
      select q.subject, q.topic, case when app.is_tf(q.data) then .5 else 1 end c, (4 - q.imp) * case when app.is_tf(q.data) then .5 else 1 end w,
        a.q_id is not null seen, coalesce(a.last_ok and a.fix_from is null, false) good
      from app.questions q left join app.attempts a on a.q_id = q.id and a.user_id = p.id and a.asks > 0),
    t as (select subject, topic, sum(w) w, sum(c) c, count(*) filter (where seen) n, count(*) filter (where good) ok, coalesce(sum(c) filter (where seen), 0) cn, coalesce(sum(c) filter (where good), 0) cok from q group by 1, 2),
    s as (select t.*, w / sum(w) over (partition by subject) share from t),
    r as (select s.*, least(greatest(5, round(120 * share)), c) need from s),
    z as (select r.*, cok / greatest(need, cn) r from r)
    select coalesce(jsonb_object_agg(subject, o), '{}') from (
      select subject, jsonb_build_object('n', sum(n), 'ok', sum(ok), 'min', least_n, 'pct', case when sum(n) >= least_n then floor(round(100 * sum(share * r), 4)) end,
        'topics', jsonb_agg(jsonb_build_object('t', topic, 'n', n, 'ok', ok, 'pct', floor(round(100 * r, 4)), 'left', greatest(ceil(need - cn), 0)) order by share * (1 - r) desc, topic)) o
      from z group by subject) x);
end $$;

revoke all on function public.why_wrong(text), public.readiness() from public, anon, authenticated;
grant execute on function public.why_wrong(text), public.readiness() to authenticated;
