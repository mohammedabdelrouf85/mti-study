-- The luck wheel. Every full hour of real study in a day gives one spin, and a spin gives a small challenge.
-- The points are for finishing the challenge, never for the spin. The server picks, counts and pays.
create table app.spins (
  id bigint generated always as identity primary key,
  user_id uuid not null references app.profiles on delete cascade,
  day date not null,
  n smallint not null,          -- the spin of that day, from 1
  task smallint not null,       -- the slice it stopped on, from 0
  start_secs int not null,      -- the study seconds of the day when it was given
  at timestamptz not null default now(),
  done_at timestamptz,
  unique (user_id, day, n)
);
alter table app.spins enable row level security;
revoke all on app.spins from public, anon, authenticated;

-- ---------- the numbers, each in one place ----------
create function app.wheel_hour() returns int language sql immutable set search_path = '' as $$ select 3600 $$;   -- counted study seconds for one spin
create function app.wheel_max() returns int language sql immutable set search_path = '' as $$ select 5 $$;       -- spins in one day
-- the slices in order. what: mcq and tf are new questions right, solve is both together, cards are cards rated, time is study.
-- secs: the least counted study time since the spin, so a run of taps cannot finish a challenge
create function app.wheel_tasks() returns table (task smallint, what text, need int, secs int, pts int) language sql immutable set search_path = '' as $$
  values (0::smallint, 'mcq', 5, 60, 5), (1::smallint, 'cards', 15, 120, 5), (2::smallint, 'solve', 15, 120, 8),
         (3::smallint, 'tf', 8, 60, 5), (4::smallint, 'time', 900, 900, 8), (5::smallint, 'mcq', 10, 180, 8) $$;

-- add the new kind to whatever the list holds now
do $$ declare d text; begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = 'points_kind_check' and conrelid = 'app.points'::regclass;
  if d !~ 'ARRAY\[' then raise exception 'kinds'; end if;
  alter table app.points drop constraint points_kind_check;
  execute 'alter table app.points add constraint points_kind_check ' || replace(d, 'ARRAY[', 'ARRAY[''wheel''::text, ');
end $$;

-- how far a challenge got. Only what was done after the spin and before its day ended
create function app.wheel_have(s app.spins, p_what text) returns int language sql stable security definer set search_path = '' as $$
  select case
    when p_what = 'time' then greatest(coalesce((select sum(counted) from app.study where user_id = s.user_id and day = s.day), 0) - s.start_secs, 0)::int
    when p_what = 'cards' then (select count(*)::int from app.card_states where user_id = s.user_id and updated_at > s.at and updated_at < (s.day + 1)::timestamp at time zone 'Africa/Cairo')
    else (select count(*)::int from app.attempts a join app.questions q on q.id = a.q_id
          where a.user_id = s.user_id and a.first_ok and a.at > s.at and a.at < (s.day + 1)::timestamp at time zone 'Africa/Cairo'
            and (p_what = 'solve' or app.is_tf(q.data) = (p_what = 'tf')))
  end $$;

-- pays every challenge that is finished, also one that was finished on an earlier day and not looked at since
create function app.wheel_settle(p_user uuid) returns int language plpgsql security definer set search_path = '' as $$
declare s app.spins; t record; got int := 0; begin
  for s in select * from app.spins where user_id = p_user and done_at is null and day >= app.today() - 7 order by id for update loop
    select * into t from app.wheel_tasks() x where x.task = s.task;
    if app.wheel_have(s, t.what) >= t.need
       and coalesce((select sum(counted) from app.study where user_id = p_user and day = s.day), 0) - s.start_secs >= t.secs then
      update app.spins set done_at = now() where id = s.id;
      perform app.pay(p_user, 'wheel', s.id::text, t.pts);
      got := got + t.pts;
    end if;
  end loop;
  return got;
end $$;

create function app.wheel_view(p_user uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c int; used int; o app.spins; open_one jsonb; begin
  select coalesce(sum(counted), 0) into c from app.study where user_id = p_user and day = app.today();
  select count(*) into used from app.spins where user_id = p_user and day = app.today();
  select * into o from app.spins where user_id = p_user and day = app.today() and done_at is null order by id limit 1;
  if o.id is not null then
    select jsonb_build_object('task', o.task, 'what', what, 'need', need, 'pts', pts, 'have', least(app.wheel_have(o, what), need), 'secs', greatest(c - o.start_secs, 0), 'min', secs)
      into open_one from app.wheel_tasks() x where x.task = o.task;
  end if;
  return jsonb_build_object(
    'hour', app.wheel_hour(), 'max', app.wheel_max(), 'secs', c, 'used', used,
    'left', greatest(least(c / app.wheel_hour(), app.wheel_max()) - used, 0),
    'tasks', (select jsonb_agg(jsonb_build_object('what', what, 'need', need, 'pts', pts) order by task) from app.wheel_tasks()),
    'open', open_one,
    'last', (select task from app.spins where user_id = p_user and day = app.today() and done_at is not null order by done_at desc, id desc limit 1),
    'won', (select coalesce(sum(pts), 0) from app.points where user_id = p_user and kind = 'wheel' and at >= app.day_start()));
end $$;

create function public.wheel_state() returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); got int; begin
  got := app.wheel_settle(p.id);
  return app.wheel_view(p.id) || jsonb_build_object('got', got);
end $$;

-- one challenge at a time, so one piece of work never finishes two
create function public.wheel_spin() returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); c int; used int; got int; begin
  got := app.wheel_settle(p.id);
  select coalesce(sum(counted), 0) into c from app.study where user_id = p.id and day = app.today();
  select count(*) into used from app.spins where user_id = p.id and day = app.today();
  if exists (select 1 from app.spins where user_id = p.id and day = app.today() and done_at is null) then raise exception 'wheel_open'; end if;
  if least(c / app.wheel_hour(), app.wheel_max()) <= used then raise exception 'wheel_none'; end if;
  insert into app.spins (user_id, day, n, task, start_secs) values (p.id, app.today(), used + 1, floor(random() * (select count(*) from app.wheel_tasks()))::int, c);
  return app.wheel_view(p.id) || jsonb_build_object('got', got);
end $$;

do $$ declare a text := pg_get_functiondef('app.dump()'::regprocedure); b text; begin
  b := replace(a, '''study'',', '''spins'', (select jsonb_agg(to_jsonb(x)) from app.spins x), ''study'','); if a = b then raise exception 'dump'; end if; execute b;
end $$;

revoke all on function app.wheel_hour(), app.wheel_max(), app.wheel_tasks(), app.wheel_have(app.spins, text), app.wheel_settle(uuid), app.wheel_view(uuid) from public, anon, authenticated;
revoke all on function public.wheel_state(), public.wheel_spin() from public, anon, authenticated;
grant execute on function public.wheel_state(), public.wheel_spin() to authenticated;
