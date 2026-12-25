-- A forgotten password. Every account with a password has a recovery code that only the student keeps, and the code with the
-- username sets a new password from the sign-in page. The code is 60 random bits, is shown once, and only its hash is stored.

create table app.codes (
  user_id uuid primary key references app.profiles on delete cascade,
  hash text not null,
  saved boolean not null default false,  -- the student said it is kept somewhere. Until then the site keeps asking
  at timestamptz not null default now()
);
alter table app.codes enable row level security;
revoke all on app.codes from public, anon, authenticated;

-- one more kind of notice, whatever the list is by now. reset: for the student, n is 1 for a new password and 0 for a new code
do $$ declare c text; begin
  select pg_get_constraintdef(oid) into strict c from pg_constraint where conname = 'notices_kind_check' and conrelid = 'app.notices'::regclass;
  if strpos(c, '''reset''') = 0 then
    if strpos(c, 'ARRAY[') = 0 then raise exception 'kinds'; end if;
    alter table app.notices drop constraint notices_kind_check;
    execute 'alter table app.notices add constraint notices_kind_check ' || replace(c, 'ARRAY[', 'ARRAY[''reset''::text, ');
  end if;
end $$;

-- Google accounts have no password, so they need no code
create function app.has_password(p_user uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where id = p_user and email like '%@users.invalid') $$;
-- letters that look like digits are read as digits, and spaces and dashes don't count
create function app.code_hash(p_user uuid, p_code text) returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p_user::text || ':' || translate(regexp_replace(upper(p_code), '[^0-9A-Z]', '', 'g'), 'OIL', '011'), 'UTF8')), 'hex') $$;

-- ---------- for the student ----------
create function public.my_code() returns boolean language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return not app.has_password(p.id) or exists (select 1 from app.codes where user_id = p.id and saved);
end $$;
-- a new code, shown this once. The one before it stops working
create function public.new_code() returns text language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); b bytea := uuid_send(gen_random_uuid()); c text := ''; i int; begin
  if not app.has_password(p.id) then raise exception 'no_password'; end if;
  foreach i in array array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14] loop   -- the bytes of a uuid that are all random
    c := c || substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ', (get_byte(b, i) & 31) + 1, 1);
  end loop;
  if exists (select 1 from app.codes where user_id = p.id and saved) then insert into app.notices (user_id, kind, n) values (p.id, 'reset', 0); end if;
  insert into app.codes (user_id, hash) values (p.id, app.code_hash(p.id, c)) on conflict (user_id) do update set hash = excluded.hash, saved = false, at = now();
  return substr(c, 1, 4) || '-' || substr(c, 5, 4) || '-' || substr(c, 9, 4);
end $$;
create function public.code_saved() returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin update app.codes set saved = true where user_id = p.id; end $$;

-- ---------- for the edge function "reset" only ----------
create function public.reset_guard(p_ip text) returns boolean language plpgsql security definer set search_path = '' as $$
declare h text := md5(coalesce(p_ip, '') || ':dof3a:reset'); begin
  delete from app.signup_tries where at < now() - interval '1 day';
  if (select count(*) from app.signup_tries where ip_hash = h and at > now() - interval '1 hour') >= 60 then return false; end if;
  insert into app.signup_tries (ip_hash) values (h);
  return true;
end $$;
-- the account, when the name and the code go together. Nothing says which of them was wrong
create function public.reset_check(p_name text, p_code text) returns uuid language sql stable security definer set search_path = '' as $$
  select p.id from app.profiles p join app.codes c on c.user_id = p.id where p.username = lower(btrim(p_name)) and app.has_password(p.id) and c.hash = app.code_hash(p.id, p_code) $$;
-- after the password changed: the code is finished, and every device that was signed in must sign in again
create function public.reset_done(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from app.codes where user_id = p_user;
  delete from auth.sessions where user_id = p_user;
  insert into app.notices (user_id, kind, n) values (p_user, 'reset', 1);
end $$;

revoke all on function app.has_password(uuid), app.code_hash(uuid, text) from public, anon, authenticated;
revoke all on function public.my_code(), public.new_code(), public.code_saved(), public.reset_guard(text), public.reset_check(text, text), public.reset_done(uuid) from public, anon, authenticated;
grant execute on function public.my_code(), public.new_code(), public.code_saved() to authenticated;
grant execute on function public.reset_guard(text), public.reset_check(text, text), public.reset_done(uuid) to service_role;
