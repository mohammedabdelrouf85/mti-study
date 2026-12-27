-- The study plan follows the account, the same way as the exam-night map (0057): one saved copy per student and subject.
create table app.plan (
  user_id uuid not null references app.profiles on delete cascade,
  subject text not null check (subject ~ '^[a-z0-9]{2,12}$'),
  state jsonb not null,
  rev int not null default 1,
  saved_at timestamptz not null default now(),
  primary key (user_id, subject)
);
alter table app.plan enable row level security;
revoke all on app.plan from public, anon, authenticated;

-- With no state: the saved copy. With a state: it is saved if it was made on top of the saved copy (same rev) or if the
-- student touched it later (u). Either way what comes back is the copy that is saved now, with its rev. A closed plan
-- is saved too (no steps, gone), so it closes on the other devices as well.
create function public.plan_sync(p_subject text, p_state jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); r app.plan; begin
  if p_subject is null or p_subject !~ '^[a-z0-9]{2,12}$' then raise exception 'bad_plan'; end if;
  if p_state is not null then
    if jsonb_typeof(p_state) <> 'object' or jsonb_typeof(p_state -> 'u') is distinct from 'number' or jsonb_typeof(p_state -> 'rev') is distinct from 'number'
      or jsonb_typeof(p_state -> 'steps') is distinct from 'array' or octet_length(p_state::text) > 4000 then raise exception 'bad_plan'; end if;
    -- a student has six subjects or so: the limit only stops made-up ones
    if (select count(*) from app.plan n where n.user_id = p.id and n.subject <> p_subject) >= 20 then raise exception 'bad_plan'; end if;
    insert into app.plan (user_id, subject, state) values (p.id, p_subject, p_state - 'rev') on conflict do nothing;
    if not found then
      update app.plan n set state = p_state - 'rev', rev = n.rev + 1, saved_at = now() where n.user_id = p.id and n.subject = p_subject
        and ((p_state ->> 'rev')::numeric = n.rev or (p_state ->> 'u')::numeric > (n.state ->> 'u')::numeric);
    end if;
  end if;
  select * into r from app.plan n where n.user_id = p.id and n.subject = p_subject;
  return case when r.user_id is null then null else r.state || jsonb_build_object('rev', r.rev) end;
end $$;
revoke all on function public.plan_sync(text, jsonb) from public, anon, authenticated;
grant execute on function public.plan_sync(text, jsonb) to authenticated;
