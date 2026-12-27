-- "How did it go?" after each final. The student is asked once, may close it without answering, and only the admin reads the answers.
-- The dates are the ones of src/pages.jsx (SUBJECTS), in Cairo. A change there needs a change here.
create table app.finals (subject text primary key, major text not null check (major in ('mis', 'acc')), ends timestamptz not null);
insert into app.finals values
  ('db1', 'mis', '2026-12-27 12:00+02'), ('isa', 'mis', '2026-12-29 12:00+02'), ('fin', 'mis', '2026-12-31 12:00+02'),
  ('money', 'mis', '2027-01-04 12:00+02'), ('cost', 'mis', '2027-01-10 12:00+02'), ('prog', 'mis', '2027-01-12 12:00+02'),
  ('audit', 'acc', '2026-12-27 15:00+02');
create table app.exam_feels (
  user_id uuid not null references app.profiles (id) on delete cascade, subject text not null references app.finals (subject),
  rate smallint not null check (rate between 0 and 3),       -- 1 قفلته، 2 نص نص، 3 وحش، 0 closed without answering
  note text check (char_length(note) <= 500), at timestamptz not null default now(),
  primary key (user_id, subject));
alter table app.finals enable row level security; alter table app.exam_feels enable row level security;
revoke all on app.finals, app.exam_feels from public, anon, authenticated;

-- The exam to ask this student about now, or null. Asked for two days after it ends, the newest first.
-- A student with no chosen major counts as MIS, or as Accounting if they studied Audit.
create function public.exam_ask() returns text language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); m text; begin
  m := coalesce(p.major, case when exists (select 1 from app.study where user_id = p.id and subject = 'audit' and secs > 0) then 'acc' else 'mis' end);
  return (select f.subject from app.finals f where f.major = m and now() >= f.ends and now() < f.ends + interval '48 hours' and p.created_at < f.ends
    and not exists (select 1 from app.exam_feels x where x.user_id = p.id and x.subject = f.subject) order by f.ends desc limit 1);
end $$;

create function public.exam_answer(p_subject text, p_rate int, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); n text := nullif(left(btrim(p_note), 500), ''); begin
  if p_rate is null or p_rate not between 0 and 3 or not exists (select 1 from app.finals where subject = p_subject and now() >= ends) then raise exception 'bad_answer'; end if;
  insert into app.exam_feels as x (user_id, subject, rate, note) values (p.id, p_subject, p_rate, case when p_rate = 3 then n end)
    on conflict (user_id, subject) do update set rate = excluded.rate, note = case when excluded.rate = 3 then coalesce(excluded.note, x.note) end, at = now()
    where excluded.rate > 0;   -- closing the popup never removes an answer
end $$;

-- Each exam that has ended, the latest first: how many said what, and who wrote what.
create function public.admin_after() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('s', f.subject, 'n', a.n, 'closed', a.closed, 'who', a.who) order by f.ends desc), '[]')
    from app.finals f cross join lateral (
      select jsonb_build_array(count(*) filter (where x.rate = 1), count(*) filter (where x.rate = 2), count(*) filter (where x.rate = 3)) n, count(*) filter (where x.rate = 0) closed,
        coalesce(jsonb_agg(jsonb_build_object('u', w.username, 'rate', x.rate, 'note', x.note, 'at', x.at) order by (x.note is null), x.at desc) filter (where x.rate > 0), '[]') who
      from app.exam_feels x join app.profiles w on w.id = x.user_id and w.role = 'student' where x.subject = f.subject) a
    where now() >= f.ends);
end $$;

do $$ declare a text := pg_get_functiondef('app.dump()'::regprocedure); b text; begin
  b := replace(a, '''study'',', '''exam_feels'', (select jsonb_agg(to_jsonb(x)) from app.exam_feels x), ''study'','); if a = b then raise exception 'dump'; end if; execute b; end $$;

revoke all on function public.exam_ask(), public.exam_answer(text, int, text), public.admin_after() from public, anon, authenticated;
grant execute on function public.exam_ask(), public.exam_answer(text, int, text), public.admin_after() to authenticated;
