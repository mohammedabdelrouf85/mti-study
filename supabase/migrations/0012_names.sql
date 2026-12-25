-- No profile photos, and no name is shown to other students before it is reviewed.

-- ---------- photos ----------
create or replace function public.set_avatar(p_path text) returns void language plpgsql security definer set search_path = '' as $$
begin raise exception 'no_photos'; end $$;
do $$ begin
  if to_regclass('storage.buckets') is not null then   -- the old files stay for their owners to delete, but no link opens them any more
    execute $q$ update storage.buckets set public = false, allowed_mime_types = array['none/none'] where id = 'avatars' $q$;
    begin execute 'drop policy if exists "own photo add" on storage.objects'; exception when insufficient_privilege then null; end;
  end if;
end $$;

-- ---------- names ----------
-- wait: nobody but the student and the admins sees it. no: refused, the student has to pick another one
alter table app.profiles add column name_state text not null default 'wait' check (name_state in ('wait', 'ok', 'no'));
update app.profiles set name_state = 'ok' where role = 'admin';   -- the students of 25 December 2026 were seen by hand and accepted too
create table app.name_checks (name text primary key, ok boolean not null, by_admin boolean not null default false, at timestamptz not null default now());
alter table app.name_checks enable row level security;
revoke all on app.name_checks from public, anon, authenticated;

create function app.shown(p_id uuid, p_name text, p_state text, p_me uuid) returns text language sql immutable set search_path = '' as $$
  select case when p_state = 'ok' or p_id = p_me then p_name else 'طالب ' || (10000 + ('x' || left(md5(p_id::text), 7))::bit(28)::int % 90000) end $$;

-- for the edge function "signup" only
create function public.name_seen(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select ok from app.name_checks where name = p_name $$;
create function public.name_reviewed(p_user uuid, p_name text, p_ok boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_ok is null then return; end if;
  insert into app.name_checks (name, ok) values (p_name, p_ok) on conflict (name) do nothing;
  if p_ok and p_user is not null then update app.profiles set name_state = 'ok' where id = p_user and username = p_name and name_state = 'wait'; end if;
end $$;
-- only a refused name can be changed. Gives back the old name
create function public.name_change(p_user uuid, p_name text, p_ok boolean) returns text language plpgsql security definer set search_path = '' as $$
declare o text; begin
  select username into o from app.profiles where id = p_user and name_state = 'no' for update;
  if o is null then return null; end if;
  if p_name !~ '^[a-z0-9_.]{3,20}$' then return null; end if;
  begin update app.profiles set username = p_name, name_state = case when p_ok then 'ok' else 'wait' end where id = p_user;
  exception when unique_violation then return ''; end;
  return o;
end $$;
create function public.name_undo(p_user uuid, p_name text) returns void language sql security definer set search_path = '' as $$
  update app.profiles set username = p_name, name_state = 'no' where id = p_user $$;

create function public.admin_name(p_username text, p_ok boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.need_admin();
  if p_ok is null then raise exception 'bad_name'; end if;
  update app.profiles set name_state = case when p_ok then 'ok' else 'no' end where username = p_username and role = 'student';
  if not found then raise exception 'bad_name'; end if;
  insert into app.name_checks (name, ok, by_admin) values (p_username, p_ok, true) on conflict (name) do update set ok = excluded.ok, by_admin = true, at = now();
end $$;

-- ---------- what the pages read ----------
do $$ declare a text; b text; f text; begin
  foreach f in array array['public.board(text)', 'public.game_board(text, text)'] loop
    a := pg_get_functiondef(f::regprocedure);
    b := replace(a, 'f.id, f.username, f.avatar', 'f.id, app.shown(f.id, f.username, f.name_state, p.id) username, null::text avatar'); if a = b then raise exception '%', f; end if; execute b;
  end loop;
  a := pg_get_functiondef('public.touch(text, boolean, text, text, integer)'::regprocedure);
  b := replace(a, '''u'', username, ''a'', avatar,', '''u'', app.shown(id, username, name_state, p.id), ''a'', null,'); if a = b then raise exception 'touch'; end if; execute b;
  a := pg_get_functiondef('public.home_state()'::regprocedure);
  b := replace(a, '''avatar'', p.avatar,', '''avatar'', null, ''name'', p.name_state, ''google'', exists (select 1 from auth.identities where user_id = p.id and provider = ''google''), ''names'', case when p.role = ''admin'' then (select count(*) from app.profiles where name_state = ''wait'') else 0 end,'); if a = b then raise exception 'home'; end if; execute b;
  a := pg_get_functiondef('public.admin_view()'::regprocedure);
  b := replace(a, 'f.avatar a,', 'null::text a, f.name_state "name",'); if a = b then raise exception 'admin'; end if; execute b;
  a := pg_get_functiondef('app.dump()'::regprocedure);
  b := replace(a, '''study'',', '''name_checks'', (select jsonb_agg(to_jsonb(x)) from app.name_checks x), ''study'','); if a = b then raise exception 'dump'; end if; execute b;
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.name_seen(text), public.name_reviewed(uuid, text, boolean), public.name_change(uuid, text, boolean), public.name_undo(uuid, text), public.admin_name(text, boolean) from public, anon, authenticated;
grant execute on function public.name_seen(text), public.name_reviewed(uuid, text, boolean), public.name_change(uuid, text, boolean), public.name_undo(uuid, text) to service_role;
grant execute on function public.admin_name(text, boolean) to authenticated;
