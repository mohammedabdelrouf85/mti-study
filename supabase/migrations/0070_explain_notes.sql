-- A written explanation for a question whose slide is missing or only near: it teaches the point, it does not name the answer.
-- The text is course content, so it is loaded into the database and never kept in this repository.
create table app.q_explain (
  q_id text primary key references app.questions on delete cascade,
  ar text not null,
  en text not null
);
alter table app.q_explain enable row level security;
revoke all on app.q_explain from public, anon, authenticated;

create or replace function public.explain(p_q text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare p app.profiles := app.me(); m app.q_slides; s text; g jsonb; l app.lessons; begin
  if exists (select 1 from app.exam_tries where user_id = p.id and done_at is null and ends_at > now()) then raise exception 'exam_open'; end if;
  if exists (select 1 from app.quiz_items i join app.quizzes z on z.id = i.quiz_id where z.user_id = p.id and z.done_at is null and i.q_id = p_q and i.choice is null) then raise exception 'not_answered'; end if;
  select subject into s from app.questions where id = p_q;
  if s is not null then insert into app.confused (user_id, q_id) values (p.id, p_q) on conflict (user_id, q_id) do update set at = now(); end if;
  select * into m from app.q_slides where q_id = p_q;
  if m.lesson_id is not null and app.may_read_lessons(s) then
    select * into l from app.lessons where id = m.lesson_id;
    select x into g from jsonb_array_elements(l.data -> 'pages') x where x ->> 'pic' = m.pic limit 1;
  end if;
  return jsonb_build_object('page', g, 'lesson', case when g is not null then jsonb_build_object('id', l.id, 'title', l.data -> 'title') end, 'sure', coalesce(m.sure, false),
    'note', (select jsonb_build_object('ar', ar, 'en', en) from app.q_explain where q_id = p_q));
end $$;

create or replace function public.why_wrong(p_q text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
  return jsonb_build_object('page', g, 'lesson', case when g is not null then jsonb_build_object('id', l.id, 'title', l.data -> 'title') end, 'sure', coalesce(m.sure, false), 'alike', a,
    'note', (select jsonb_build_object('ar', ar, 'en', en) from app.q_explain where q_id = p_q));
end $$;
