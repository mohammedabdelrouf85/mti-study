-- Who pressed "مش فاهم؟" on which question, and what was not clear if the student said. The admin sees the counts in the analysis page.
create table app.confused (
  user_id uuid not null references app.profiles on delete cascade,
  q_id text not null references app.questions on delete cascade,
  why text check (why in ('words', 'english', 'answer', 'slide')),
  at timestamptz not null default now(),
  primary key (user_id, q_id)
);
create index on app.confused (q_id);
alter table app.confused enable row level security;
revoke all on app.confused from public, anon, authenticated;

-- explain now keeps the press: one row for a student and a question, so asking again changes nothing but the time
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
  return jsonb_build_object('page', g, 'lesson', case when g is not null then jsonb_build_object('id', l.id, 'title', l.data -> 'title') end, 'sure', coalesce(m.sure, false));
end $$;

create function public.explain_why(p_q text, p_why text) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  update app.confused set why = p_why where user_id = p.id and q_id = p_q;
end $$;

-- the questions of a subject (or of all), the ones most students asked about first. Admins' own presses only when ticked
create function public.admin_confused(p_subject text, p_admins boolean) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (with c as (select c.* from app.confused c join app.profiles u on u.id = c.user_id join app.questions q on q.id = c.q_id
        where (p_admins or u.role <> 'admin') and (p_subject is null or q.subject = p_subject)),
    t as (select q_id, count(*) n, max(at) last, jsonb_build_object('words', count(*) filter (where why = 'words'), 'english', count(*) filter (where why = 'english'),
        'answer', count(*) filter (where why = 'answer'), 'slide', count(*) filter (where why = 'slide')) why from c group by q_id order by 2 desc, 3 desc limit 100)
    select jsonb_build_object('users', (select count(distinct user_id) from c), 'questions', (select count(distinct q_id) from c), 'list', coalesce((select jsonb_agg(jsonb_build_object(
        'id', q.id, 's', q.subject, 'topic', s.extra -> 'topics' ->> q.topic, 'tf', q.data ? 'tf', 'q', q.data ->> 'q', 'code', q.data ->> 'code', 'n', t.n, 'why', t.why) order by t.n desc, t.last desc)
      from t join app.questions q on q.id = t.q_id join app.subjects s on s.key = q.subject), '[]')));
end $$;
revoke all on function public.explain_why(text, text), public.admin_confused(text, boolean) from public, anon, authenticated;
grant execute on function public.explain_why(text, text), public.admin_confused(text, boolean) to authenticated;
