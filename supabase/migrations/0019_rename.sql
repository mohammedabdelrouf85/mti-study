-- A student can change their own name. A suitable one is taken at once. Anything else waits for an admin, and the old name
-- stays on the site and at sign-in until the answer. Also here: who studied most, for the analysis page.

create table app.name_asks (user_id uuid primary key references app.profiles on delete cascade, name text not null unique check (name ~ '^[a-z0-9_.]{3,20}$'), at timestamptz not null default now());
create table app.name_log (user_id uuid not null references app.profiles on delete cascade, old text not null, name text not null, at timestamptz not null default now());   -- every request, for the daily limit
create index on app.name_log (user_id, at);
alter table app.name_asks enable row level security;
alter table app.name_log enable row level security;
revoke all on app.name_asks, app.name_log from public, anon, authenticated;

-- ask: for the admins, title is the old name and body is the new one. name: for the student, n is 1 for yes and 0 for no
alter table app.notices drop constraint notices_kind_check;
alter table app.notices add constraint notices_kind_check check (kind in ('place', 'day', 'score', 'msg', 'update', 'ask', 'name'));

-- a request that is over (answered, replaced, taken back, or its account deleted) leaves the bell of the admins
create function app.ask_over() returns trigger language plpgsql security definer set search_path = '' as $$
begin delete from app.notices where kind = 'ask' and body = old.name; return null; end $$;
create trigger ask_over after delete on app.name_asks for each row execute function app.ask_over();

-- the name is also the sign-in of a password account, so both change together or not at all
create function app.name_set(p_user uuid, p_name text, p_state text) returns void language plpgsql security definer set search_path = '' as $$
begin
  update app.profiles set username = p_name, name_state = p_state where id = p_user;
  update auth.identities set identity_data = identity_data || jsonb_build_object('email', p_name || '@users.invalid') where user_id = p_user and provider = 'email' and exists (select 1 from auth.users where id = p_user and email like '%@users.invalid');
  update auth.users set email = p_name || '@users.invalid' where id = p_user and email like '%@users.invalid';
end $$;

-- For the edge function "signup" only, which knows who is asking and what the review said (null: it could not tell).
-- Gives back 'ok', 'wait' or what is wrong
create function public.name_ask(p_user uuid, p_name text, p_ok boolean) returns text language plpgsql security definer set search_path = '' as $$
declare p app.profiles; begin
  select * into p from app.profiles where id = p_user for update;
  if p.id is null then return 'bad'; end if;
  if p_name is null or p_name !~ '^[a-z0-9_.]{3,20}$' then return 'username'; end if;
  if p_name = p.username then return 'name_same'; end if;
  if exists (select 1 from app.name_asks where user_id = p.id and name = p_name) and p_ok is not true then return 'wait'; end if;
  if exists (select 1 from app.profiles where username = p_name) or exists (select 1 from app.name_asks where name = p_name and user_id <> p.id) then return 'taken'; end if;
  if p.role <> 'admin' then
    -- an admin already said no to this name, or the account has no accepted name to stay on
    if p_ok is false and (p.name_state = 'no' or exists (select 1 from app.name_checks where name = p_name and by_admin and not ok)) then return 'name'; end if;
    if p.name_state <> 'no' and (select count(*) from app.name_log where user_id = p.id and at > now() - interval '1 day') >= 3 then return 'name_slow'; end if;
  end if;
  delete from app.name_asks where user_id = p.id;
  insert into app.name_log (user_id, old, name) values (p.id, p.username, p_name);
  begin
    if p_ok or p.role = 'admin' then perform app.name_set(p.id, p_name, 'ok'); return 'ok'; end if;
    if p.name_state = 'no' then perform app.name_set(p.id, p_name, 'wait'); return 'ok'; end if;
    insert into app.name_asks (user_id, name) values (p.id, p_name);
  exception when unique_violation then return 'taken'; end;
  insert into app.notices (user_id, kind, title, body) select id, 'ask', p.username, p_name from app.profiles where role = 'admin';
  return 'wait';
end $$;

create function public.name_cancel() returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); begin delete from app.name_asks where user_id = p.id; end $$;

-- p_name is the name the admin saw, so a request that changed meanwhile is not answered by mistake
create function public.admin_rename(p_username text, p_name text, p_ok boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid; begin
  perform app.need_admin();
  if p_ok is null then raise exception 'bad_name'; end if;
  select id into u from app.profiles where username = p_username for update;
  if u is null or not exists (select 1 from app.name_asks where user_id = u and name = p_name) then raise exception 'name_gone'; end if;
  if p_ok then
    begin perform app.name_set(u, p_name, 'ok'); exception when unique_violation then raise exception 'name_taken'; end;
  end if;
  delete from app.name_asks where user_id = u;
  insert into app.name_checks (name, ok, by_admin) values (p_name, p_ok, true) on conflict (name) do update set ok = excluded.ok, by_admin = true, at = now();
  insert into app.notices (user_id, kind, n, body) values (u, 'name', p_ok::int, p_name);
end $$;

-- Study time and time on the site of everyone. p_days: today is 1, and null is since the first day
create function public.admin_times(p_days int default null, p_admins boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d0 date := case when p_days is not null then app.today() - greatest(p_days, 1) + 1 end; begin
  perform app.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('u', f.username, 'admin', f.role = 'admin', 'study', t.study, 'site', t.site) order by f.username), '[]')
    from app.profiles f cross join lateral (
      select coalesce(sum(x.study), 0)::int study, coalesce(sum(greatest(x.site, x.study)), 0)::int site from (   -- the same sums as in the student's own page
        select day, sum(study) study, sum(site) site from (
          select day, secs study, 0 site from app.study where user_id = f.id and (d0 is null or day >= d0)
          union all select day, 0, secs from app.activity where user_id = f.id and (d0 is null or day >= d0)) y group by day) x) t
    where f.role = 'student' or p_admins);
end $$;

-- ---------- what the pages already read ----------
do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.home_state()'::regprocedure);
  b := replace(a, '(select count(*) from app.profiles where name_state = ''wait'')', '(select count(*) from app.profiles where name_state = ''wait'') + (select count(*) from app.name_asks)'); if a = b then raise exception 'names'; end if; a := b;
  b := replace(a, '''name'', p.name_state,', '''name'', p.name_state, ''ask'', (select name from app.name_asks where user_id = p.id),'); if a = b then raise exception 'home'; end if; execute b;
  a := pg_get_functiondef('public.admin_view()'::regprocedure);
  b := replace(a, 'f.name_state "name",', 'f.name_state "name", (select k.name from app.name_asks k where k.user_id = f.id) ask,'); if a = b then raise exception 'admin'; end if; execute b;
  a := pg_get_functiondef('app.dump()'::regprocedure);
  b := replace(a, '''study'',', '''name_asks'', (select jsonb_agg(to_jsonb(x)) from app.name_asks x), ''name_log'', (select jsonb_agg(to_jsonb(x)) from app.name_log x), ''study'','); if a = b then raise exception 'dump'; end if; execute b;
end $$;

drop function public.name_change(uuid, text, boolean), public.name_undo(uuid, text);
revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.name_ask(uuid, text, boolean), public.name_cancel(), public.admin_rename(text, text, boolean), public.admin_times(int, boolean) from public, anon, authenticated;
grant execute on function public.name_ask(uuid, text, boolean) to service_role;
grant execute on function public.name_cancel(), public.admin_rename(text, text, boolean), public.admin_times(int, boolean) to authenticated;
