-- Written questions that have their own place (the "Tables" page of Database 1). They join the essays list of their
-- subject, before the others, and can also sit in the written part of the full exams.
create table app.essay_extra (
  id text primary key, subject text not null references app.subjects, n int not null check (n < 0), w jsonb not null,
  added timestamptz not null default now()
);
alter table app.essay_extra enable row level security;
revoke all on app.essay_extra from public, anon, authenticated;
create or replace view app.essays as
  select id, subject, n, w from (
    select distinct on (id) id, subject, n, w from (
      select e.subject || ':' || left(md5(x.w -> 'q' ->> 0), 12) id, e.subject, (e.n * 100 + x.o)::int n, x.w
      from app.exams e, jsonb_array_elements(e.written) with ordinality x(w, o) where e.kind = 'full') y order by id, n) z
  where id not in (select id from app.essay_extra)
  union all select id, subject, n, w from app.essay_extra;
revoke all on app.essays from public, anon, authenticated;

-- no points for a question whose answer the student has seen at the end of an exam, also for these
do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.essay_end(uuid, text, numeric, jsonb)'::regprocedure);
  b := replace(a, 'where s.id = t.essay_id and x.user_id = t.user_id and x.done_at is not null) then', 'where s.id = t.essay_id and x.user_id = t.user_id and x.done_at is not null)
    and not exists (select 1 from app.essay_extra s join app.exams e on e.subject = s.subject and e.kind = ''full'' and e.written @> jsonb_build_array(s.w) join app.exam_tries x on x.exam_id = e.id where s.id = t.essay_id and x.user_id = t.user_id and x.done_at >= s.added) then');
  if a = b then raise exception 'essay_end'; end if; execute b;
end $$;
