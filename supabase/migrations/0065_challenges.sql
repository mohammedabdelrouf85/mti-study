-- Study challenges: so many hours of real study a day, for so many days. Not the quiz between two students (0026, duels).
-- A public one is made by the admin and any student joins it. A solo one is chosen by the student for themselves, one at a time.
-- Finishing pays once, more for a bigger one. Only app.study.counted is read: the time that already pays, so idle time never counts.

-- ---------- the numbers, in one place ----------
create function app.chal_pts(p_hours int, p_need int) returns int language sql immutable set search_path = '' as $$ select 5 * p_hours * p_need $$;   -- 5 for each hour the challenge asks for
create function app.chal_solo() returns jsonb language sql immutable set search_path = '' as $$ select '{"hours": [1, 2, 3, 5, 8, 10], "days": [1, 3, 7]}'::jsonb $$;

create table app.challenges (                                     -- the public ones
  id uuid primary key default gen_random_uuid(),
  name text not null default '' check (length(name) <= 60),
  hours smallint not null check (hours between 1 and 10),         -- a day. app.time_cap() is 10 hours
  need smallint not null check (need between 1 and 30),           -- on how many days
  starts date not null, ends date not null,
  closed_at timestamptz,                                          -- nobody joins any more. Those who are in go on
  created_at timestamptz not null default now(),
  check (ends >= starts + need - 1 and ends <= starts + 59)
);
create table app.challenge_joins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.profiles on delete cascade,
  challenge_id uuid references app.challenges,                    -- null: a solo one
  hours smallint not null, need smallint not null, starts date not null, ends date not null,
  base int not null default 0,                                    -- solo: the seconds of the first day that came before it
  at timestamptz not null default now(),
  done_at timestamptz, paid int,
  unique (user_id, challenge_id)
);
create index on app.challenge_joins (challenge_id);
create index on app.challenge_joins (user_id) where done_at is null;
alter table app.challenges enable row level security;
alter table app.challenge_joins enable row level security;
revoke all on app.challenges, app.challenge_joins from public, anon, authenticated;

-- this adds to the kinds that are there, whatever they are
do $$ declare t text; d text; begin
  foreach t in array array['points', 'notices'] loop
    select pg_get_constraintdef(oid) into d from pg_constraint where conrelid = ('app.' || t)::regclass and conname = t || '_kind_check';
    if d is null or position('ARRAY[' in d) = 0 then raise exception 'kinds of %', t; end if;
    execute format('alter table app.%I drop constraint %I', t, t || '_kind_check');
    execute format('alter table app.%I add constraint %I %s', t, t || '_kind_check', replace(d, 'ARRAY[', 'ARRAY[''chal''::text, '));
  end loop;
end $$;

-- ---------- how far a student is ----------
-- the days of the challenge that reached their hours
create function app.chal_met(j app.challenge_joins, p_before date default 'infinity') returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from (select day from app.study where user_id = j.user_id and day between j.starts and j.ends and day < p_before
    group by day having sum(counted) - case when day = j.starts then j.base else 0 end >= j.hours * 3600) d $$;
-- done, soon (starts on a later day), on, or over: the days that are left are not enough any more
create function app.chal_state(j app.challenge_joins) returns text language sql stable security definer set search_path = '' as $$
  select case when j.done_at is not null then 'done'
    when app.chal_met(j, app.today()) + greatest(j.ends - greatest(app.today(), j.starts) + 1, 0) < j.need then 'over'
    when j.starts > app.today() then 'soon' else 'on' end $$;
create function app.chal_json(j app.challenge_joins) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', j.id, 'c', j.challenge_id, 'name', coalesce((select name from app.challenges where id = j.challenge_id), ''),
    'hours', j.hours, 'need', j.need, 'starts', j.starts, 'ends', j.ends, 'state', app.chal_state(j), 'met', app.chal_met(j), 'pts', app.chal_pts(j.hours, j.need), 'paid', j.paid,
    'today', case when app.today() between j.starts and j.ends then greatest((select coalesce(sum(counted), 0) from app.study where user_id = j.user_id and day = app.today()) - case when j.starts = app.today() then j.base else 0 end, 0) end) $$;

-- what is left of today, in seconds, and what this student can still reach today
create function app.day_left() returns int language sql stable set search_path = '' as $$
  select extract(epoch from (app.today() + 1)::timestamp at time zone 'Africa/Cairo' - now())::int $$;
create function app.counted_today(p_user uuid) returns int language sql stable security definer set search_path = '' as $$
  select coalesce(sum(counted), 0)::int from app.study where user_id = p_user and day = app.today() $$;
-- may this student still finish it when they join now? The whole of today counts, so today is out only when its hours cannot be reached
create function app.chal_can(c app.challenges, p_user uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select c.closed_at is null and c.ends - greatest(c.starts, app.today()) + 1
    - case when c.starts <= app.today() and app.counted_today(p_user) + app.day_left() < c.hours * 3600 then 1 else 0 end >= c.need $$;

-- ---------- the end ----------
-- pays every challenge of the student that is complete, each once
create function app.chal_check(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
declare j app.challenge_joins; v int; begin
  for j in select * from app.challenge_joins where user_id = p_user and done_at is null and starts <= app.today() and ends >= app.today() order by at for update loop
    if app.chal_met(j) < j.need then continue; end if;
    v := app.chal_pts(j.hours, j.need);
    update app.challenge_joins set done_at = now(), paid = v where id = j.id;
    perform app.pay(p_user, 'chal', j.id::text, v);
    insert into app.notices (user_id, kind, n, pts, title, body) values (p_user, 'chal', j.hours, v, coalesce((select name from app.challenges where id = j.challenge_id), ''), j.need::text);
  end loop;
end $$;
create function app.chal_time() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  perform app.chal_check(new.user_id);
  return null;
end $$;
create trigger chal after insert or update of counted on app.study for each row when (new.counted > 0) execute function app.chal_time();

-- ---------- the student ----------
create function public.challenges() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return jsonb_build_object('today', app.today(), 'rate', app.chal_pts(1, 1), 'solo', app.chal_solo(),
    -- still open, or this student is in it. The names are the ones the rankings show, with the days each has done and nothing about their hours
    'open', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'hours', c.hours, 'need', c.need, 'starts', c.starts, 'ends', c.ends, 'pts', app.chal_pts(c.hours, c.need),
        'in', w.mine, 'can', app.chal_can(c, p.id), 'n', w.n, 'done', w.done, 'who', w.who) order by c.ends, c.created_at), '[]')
      from app.challenges c cross join lateral (
        select count(*) n, count(*) filter (where ok) done, coalesce(bool_or(me), false) mine, coalesce(jsonb_agg(jsonb_build_object('u', u, 'met', met, 'ok', ok, 'me', me) order by ok desc, met desc, at) filter (where i <= 50), '[]') who
        from (select x.*, row_number() over (order by ok desc, met desc, at) i from (select app.shown(f.id, f.username, f.name_state, p.id) u, app.chal_met(j) met, j.done_at is not null ok, f.id = p.id me, j.at
          from app.challenge_joins j join app.profiles f on f.id = j.user_id where j.challenge_id = c.id) x) y) w
      where c.ends >= app.today() and (c.closed_at is null or w.mine)),
    'mine', (select coalesce(jsonb_agg(app.chal_json(j) order by j.at desc), '[]') from (select * from app.challenge_joins where user_id = p.id order by done_at is null desc, at desc limit 40) j));
end $$;

create function public.challenge_join(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); c app.challenges; begin
  select * into c from app.challenges where id = p_id for share;
  if c.id is null then raise exception 'chal_gone'; end if;
  if exists (select 1 from app.challenge_joins where user_id = p.id and challenge_id = c.id) then return; end if;
  if not app.chal_can(c, p.id) then raise exception 'chal_late'; end if;
  insert into app.challenge_joins (user_id, challenge_id, hours, need, starts, ends) values (p.id, c.id, c.hours, c.need, greatest(c.starts, app.today()), c.ends);
  perform app.chal_check(p.id);
end $$;

-- Days in a row, from now. Only the study after it counts, so nobody picks it when the hours are already behind them.
-- When its hours do not fit in what is left of today, it starts tomorrow
create function public.challenge_solo(p_hours int, p_days int) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); had int := app.counted_today(p.id); d date := app.today(); begin
  if p_hours is null or p_days is null or not app.chal_solo() -> 'hours' @> to_jsonb(p_hours) or not app.chal_solo() -> 'days' @> to_jsonb(p_days) then raise exception 'chal_bad'; end if;
  if exists (select 1 from app.challenge_joins j where user_id = p.id and challenge_id is null and done_at is null and app.chal_state(j) in ('on', 'soon')) then raise exception 'chal_one'; end if;
  if least(app.day_left(), app.time_cap() - had) < p_hours * 3600 then d := d + 1; had := 0; end if;
  insert into app.challenge_joins (user_id, hours, need, starts, ends, base) values (p.id, p_hours, p_days, d, d + p_days - 1, had);
end $$;

-- leaves one that is not finished. Costs nothing
create function public.challenge_leave(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); begin
  delete from app.challenge_joins where id = p_id and user_id = p.id and done_at is null;
  if not found then raise exception 'chal_gone'; end if;
end $$;

-- ---------- the admin ----------
create function public.admin_challenges() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return jsonb_build_object('today', app.today(), 'rate', app.chal_pts(1, 1), 'solo', (select jsonb_build_object('n', count(*), 'done', count(done_at)) from app.challenge_joins where challenge_id is null),
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'hours', c.hours, 'need', c.need, 'starts', c.starts, 'ends', c.ends, 'pts', app.chal_pts(c.hours, c.need), 'closed', c.closed_at is not null,
        'who', (select coalesce(jsonb_agg(jsonb_build_object('u', f.username, 'met', app.chal_met(j), 'ok', j.done_at is not null) order by j.done_at is null, app.chal_met(j) desc, j.at), '[]')
          from app.challenge_joins j join app.profiles f on f.id = j.user_id where j.challenge_id = c.id)) order by c.created_at desc), '[]') from app.challenges c));
end $$;
create function public.admin_challenge_new(p_name text, p_hours int, p_need int, p_starts date, p_ends date) returns uuid language plpgsql security definer set search_path = '' as $$
declare n text := btrim(coalesce(p_name, '')); i uuid; begin
  perform app.need_admin();
  if p_hours is null or p_need is null or p_starts is null or p_ends is null or p_hours not between 1 and 10 or p_need not between 1 and 30 or length(n) > 60
    or p_starts < app.today() or p_ends < p_starts + p_need - 1 or p_ends > p_starts + 59 then raise exception 'chal_bad'; end if;
  insert into app.challenges (name, hours, need, starts, ends) values (n, p_hours, p_need, p_starts, p_ends) returning id into i;
  return i;
end $$;
-- nobody joins after this, and whoever is in goes on and is paid. One that nobody joined is removed
create function public.admin_challenge_close(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.need_admin();
  perform 1 from app.challenges where id = p_id for update;
  if not found then raise exception 'chal_gone'; end if;
  if exists (select 1 from app.challenge_joins where challenge_id = p_id) then update app.challenges set closed_at = coalesce(closed_at, now()) where id = p_id;
  else delete from app.challenges where id = p_id; end if;
end $$;

-- ---------- what is there already ----------
-- on a profile: others see the public ones that are running and whatever was finished. What was not finished is for its owner only
create function app.chal_shown(p_user uuid, p_own boolean) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(v - case when p_own then '' else 'today' end order by at desc), '[]') from (select j.at, app.chal_json(j) v from app.challenge_joins j where j.user_id = p_user
    and (p_own or j.done_at is not null or j.challenge_id is not null and app.chal_state(j) in ('on', 'soon')) order by j.at desc limit 30) x $$;
do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.profile(text)'::regprocedure);
  b := replace(a, '''subs'', (select', '''chals'', app.chal_shown(f.id, f.id = p.id), ''subs'', (select'); if a = b then raise exception 'profile'; end if; execute b;
  a := pg_get_functiondef('public.home_state()'::regprocedure);
  b := replace(a, '''bell'', app.bell(p.id),', '''bell'', app.bell(p.id), ''chals'', (select jsonb_build_object(
      ''on'', (select count(*) from app.challenge_joins j where j.user_id = p.id and j.done_at is null and app.chal_state(j) in (''on'', ''soon'')),
      ''new'', (select count(*) from app.challenges c where c.closed_at is null and c.ends >= app.today() and app.chal_can(c, p.id) and not exists (select 1 from app.challenge_joins j where j.challenge_id = c.id and j.user_id = p.id)))),'); if a = b then raise exception 'home'; end if; execute b;
  -- the total of the top bar also has what the triggers of this very call paid
  a := pg_get_functiondef('public.touch(text, boolean, text, text, integer)'::regprocedure);
  b := replace(a, 'return jsonb_build_object(', 'select total - p.total into got from app.profiles where id = p.id;
  return jsonb_build_object('); if a = b then raise exception 'touch'; end if; execute b;
  a := pg_get_functiondef('app.dump()'::regprocedure);
  b := replace(a, '''study'',', '''challenges'', (select jsonb_agg(to_jsonb(x)) from app.challenges x), ''challenge_joins'', (select jsonb_agg(to_jsonb(x)) from app.challenge_joins x), ''study'','); if a = b then raise exception 'dump'; end if; execute b;
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.challenges(), public.challenge_join(uuid), public.challenge_solo(int, int), public.challenge_leave(uuid), public.admin_challenges(), public.admin_challenge_new(text, int, int, date, date), public.admin_challenge_close(uuid) from public, anon, authenticated;
grant execute on function public.challenges(), public.challenge_join(uuid), public.challenge_solo(int, int), public.challenge_leave(uuid), public.admin_challenges(), public.admin_challenge_new(text, int, int, date, date), public.admin_challenge_close(uuid) to authenticated;
