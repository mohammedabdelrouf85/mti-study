-- Written questions that are not part of any exam paper. They join the essays list of their subject, before the others.
create table app.essay_extra (id text primary key, subject text not null references app.subjects, n int not null check (n < 0), w jsonb not null);
alter table app.essay_extra enable row level security;
revoke all on app.essay_extra from public, anon, authenticated;
create or replace view app.essays as
  select id, subject, n, w from (
    select distinct on (id) id, subject, n, w from (
      select e.subject || ':' || left(md5(x.w -> 'q' ->> 0), 12) id, e.subject, (e.n * 100 + x.o)::int n, x.w
      from app.exams e, jsonb_array_elements(e.written) with ordinality x(w, o) where e.kind = 'full') y order by id, n) z
  union all select id, subject, n, w from app.essay_extra;
revoke all on app.essays from public, anon, authenticated;
