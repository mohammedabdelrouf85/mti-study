-- "Finished" on a written question by the student's own word (asked by Raouf, 2026-12-30). No points and no marks come from it: those come only from marking.
create table app.essay_marks (
  user_id uuid not null references app.profiles on delete cascade,
  essay_id text not null,
  done_at timestamptz not null default now(),
  primary key (user_id, essay_id)
);
alter table app.essay_marks enable row level security;
revoke all on app.essay_marks from public, anon, authenticated;

create function public.essay_mark(p_id text, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if not exists (select 1 from app.essays where id = p_id) then raise exception 'no_essay'; end if;
  if p_on then insert into app.essay_marks (user_id, essay_id) values (p.id, p_id) on conflict do nothing;
  else delete from app.essay_marks where user_id = p.id and essay_id = p_id; end if;
end $$;
revoke all on function public.essay_mark(text, boolean) from public, anon, authenticated;
grant execute on function public.essay_mark(text, boolean) to authenticated;

-- functions that are already there. Each change must find its place, or nothing is applied
do $$ declare r text[]; a text; b text; begin
  for r in select array[x.f::text, x.p, x.q] from (values
    ('public.essay_list(text)'::regprocedure, $r$'tries', coalesce(b.n, 0))$r$, $r$'tries', coalesce(b.n, 0), 'done', exists (select 1 from app.essay_marks k where k.user_id = p.id and k.essay_id = e.id))$r$),
    ('app.dump()'::regprocedure, $r$'film_marks', ($r$, $r$'essay_marks', (select jsonb_agg(to_jsonb(x)) from app.essay_marks x), 'film_marks', ($r$)) x(f, p, q) loop
    a := pg_get_functiondef(r[1]::regprocedure); b := replace(a, r[2], r[3]); if a = b then raise exception 'not found in %', r[1]; end if; execute b;
  end loop; end $$;
