-- Points for active study time, for coming back day after day, for spaced questions and for the top 10 of each day.

alter table app.points drop constraint points_kind_check;
alter table app.points add constraint points_kind_check check (kind in ('card', 'mcq', 'game', 'exam', 'top', 'essay', 'time', 'streak', 'space', 'rank'));

-- ---------- the numbers, each in one place ----------
create function app.time_step() returns int language sql immutable set search_path = '' as $$ select 180 $$;                 -- seconds for 1 point: 20 points an hour
create function app.time_cap() returns int language sql immutable set search_path = '' as $$ select 36000 $$;               -- at most 10 hours a day pay
create function app.streak_secs() returns int language sql immutable set search_path = '' as $$ select 600 $$;              -- a day counts from 10 active minutes
create function app.streak_bonus(p_n int) returns int language sql immutable set search_path = '' as $$ select least(greatest(p_n - 1, 0) * 5, 30) $$;
create function app.space_cap() returns int language sql immutable set search_path = '' as $$ select 100 $$;                -- spaced questions that pay in one day
create function app.rank_bonus(p_place int) returns int language sql immutable set search_path = '' as $$ select coalesce((array[50, 40, 30, 25, 20, 15, 10, 7, 5, 3])[p_place], 0) $$;
create function app.rank_min() returns int language sql immutable set search_path = '' as $$ select 30 $$;                  -- points needed that day to win a bonus
-- The top-10 bonus is in the overall total but not in the day, week and month rankings. Return true here to count it there too.
create function app.in_span(p_kind text) returns boolean language sql immutable set search_path = '' as $$ select p_kind <> 'rank' $$;

-- ---------- time ----------
alter table app.study add column counted int not null default 0 check (counted between 0 and 86400);   -- the seconds that pay
alter table app.profiles add column acted_at timestamptz not null default '-infinity';

-- Time pays only while the server itself sees the student working: a card rated, a question answered, an essay sent.
create function app.acted() returns trigger language plpgsql security definer set search_path = '' as $$
declare u uuid; begin
  if tg_table_name = 'exam_items' then select user_id into u from app.exam_tries where id = new.try_id;
  elsif tg_table_name = 'game_items' then select user_id into u from app.games where id = new.game_id;
  else u := new.user_id; end if;
  update app.profiles set acted_at = now() where id = u and acted_at < now() - interval '20 seconds';
  return null;
end $$;
create trigger acted after insert or update on app.card_states for each row execute function app.acted();
create trigger acted after insert or update on app.attempts for each row execute function app.acted();
create trigger acted after insert on app.essay_tries for each row execute function app.acted();
create trigger acted after update of choice on app.exam_items for each row when (new.choice >= 0) execute function app.acted();
create trigger acted after update of choice on app.game_items for each row when (new.choice >= 0) execute function app.acted();

-- days in a row that reached the 10 minutes, ending today, or yesterday when today is not there yet
create function app.streak(p_user uuid) returns int language sql stable security definer set search_path = '' as $$
  with d as (select day from app.study where user_id = p_user group by day having sum(counted) >= app.streak_secs()),
    g as (select day, day - (row_number() over (order by day))::int as k from d),
    l as (select k, max(day) last, count(*)::int n from g group by k)
  select coalesce((select n from l where last >= app.today() - 1 order by last desc limit 1), 0) $$;

create or replace function public.touch(p_device text, p_opening boolean, p_doing text, p_subject text default null, p_secs int default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); d text := case when p_device in ('phone', 'laptop') then p_device else '' end; s int := 0; c int := 0; a int; b int; v int; got int := 0;
begin
  if p_opening or p.last_seen < now() - interval '30 minutes' then
    if not exists (select 1 from app.events where user_id = p.id and kind = 'in' and at > now() - interval '1 minute') then
      insert into app.events (user_id, kind, device) values (p.id, 'in', d);
    end if;
  end if;
  if p_secs > 0 and exists (select 1 from app.subjects where key = p_subject) then
    s := least(p_secs, 90, case when p.study_at = '-infinity' then 90 else floor(extract(epoch from now() - p.study_at))::int end);
    if s > 0 then
      select coalesce(sum(counted), 0) into a from app.study where user_id = p.id and day = app.today();
      if p.acted_at > now() - interval '10 minutes' then c := greatest(least(s, app.time_cap() - a), 0); end if;
      insert into app.study (user_id, subject, day, secs, counted) values (p.id, p_subject, app.today(), s, c)
        on conflict (user_id, subject, day) do update set secs = least(app.study.secs + excluded.secs, 86400), counted = app.study.counted + excluded.counted;
      b := a + c;
      v := b / app.time_step() - a / app.time_step();
      if v > 0 then perform app.pay(p.id, 'time', app.today()::text, v); got := v; end if;
      if a < app.streak_secs() and b >= app.streak_secs() then
        v := app.streak_bonus(app.streak(p.id));
        if v > 0 then perform app.pay(p.id, 'streak', app.today()::text, v); got := got + v; end if;
      end if;
    end if;
  end if;
  update app.profiles set last_seen = now(), device = d, study_at = case when s > 0 then now() else study_at end,
    doing = case when p_doing in ('cards', 'quiz', 'mcq', 'game', 'exam', 'essay', 'board', 'home') then p_doing else '' end where id = p.id;
  return jsonb_build_object('got', got, 'total', p.total + got, 'online', (select count(*) from app.profiles where last_seen > now() - interval '2 minutes'),
    'list', (select jsonb_agg(jsonb_build_object('u', username, 'a', avatar, 'doing', doing, 'ago', extract(epoch from now() - last_seen)::int) order by last_seen desc)
      from (select * from app.profiles order by last_seen desc limit 20) x));
end $$;

-- ---------- spaced questions ----------
-- A question comes back a day after it was first answered, then after 3 days, then after 7. Right pays 4, 8 and 15.
-- Wrong brings it back tomorrow. Each stage pays once.
alter table app.attempts add column box smallint not null default 0 check (box between 0 and 3), add column due date;
update app.attempts set due = greatest((at at time zone 'Africa/Cairo')::date + 1, app.today());
alter table app.attempts alter column due set default app.today() + 1;
create index on app.attempts (user_id, due);

create or replace function app.record_answer(p_user uuid, p_q app.questions, p_ok boolean) returns int language plpgsql security definer set search_path = '' as $$
declare v int := 0; n int; t app.attempts; begin
  insert into app.attempts (user_id, q_id, first_ok, last_ok) values (p_user, p_q.id, p_ok, p_ok)
    on conflict (user_id, q_id) do nothing;
  get diagnostics n = row_count;
  if n = 1 then
    if p_ok then v := case when p_q.imp = 1 then 10 else 6 end; perform app.pay(p_user, 'mcq', p_q.id, v); end if;
    return v;
  end if;
  select * into t from app.attempts where user_id = p_user and q_id = p_q.id for update;
  if t.due <= app.today() then
    if not p_ok then t.due := app.today() + 1;
    elsif (select count(*) from app.points where user_id = p_user and at >= app.day_start() and kind = 'space') < app.space_cap() then
      v := (array[4, 8, 15])[t.box + 1]; perform app.pay(p_user, 'space', p_q.id, v);
      t.box := t.box + 1; t.due := case t.box when 1 then app.today() + 3 when 2 then app.today() + 7 end;
    end if;
  end if;
  update app.attempts set last_ok = p_ok, tries = tries + 1, box = t.box, due = t.due where user_id = p_user and q_id = p_q.id;
  return v;
end $$;

-- ---------- the top 10 of each day ----------
create table app.closed_days (day date primary key, at timestamptz not null default now());
alter table app.closed_days enable row level security;
revoke all on app.closed_days from public, anon, authenticated;
insert into app.closed_days (day) values (app.today() - 1);   -- bonuses start with the day this goes live

-- pays every finished day once, also days that were missed while the project slept
create function app.close_days() returns void language plpgsql security definer set search_path = '' as $$
declare d date; r record; begin
  perform pg_advisory_xact_lock(90210);
  for d in select g::date from generate_series((select max(day) + 1 from app.closed_days)::timestamp, (app.today() - 1)::timestamp, interval '1 day') g loop
    insert into app.closed_days (day) values (d);
    for r in select user_id, place from (
        select user_id, sum(pts) s, rank() over (order by sum(pts) desc) place from app.points
        where at >= d::timestamp at time zone 'Africa/Cairo' and at < (d + 1)::timestamp at time zone 'Africa/Cairo' and app.in_span(kind) group by user_id) x
      where place <= 10 and s >= app.rank_min() order by user_id loop
      perform app.pay(r.user_id, 'rank', d::text || ':' || r.place, app.rank_bonus(r.place::int));
    end loop;
  end loop;
end $$;

create or replace function public.board(p_span text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return (
    with s as (
      select f.id, f.username, f.avatar,
        case when p_span = 'all' then f.total else coalesce(x.pts, 0) end pts, coalesce(x.n, 0) n
      from app.profiles f left join (
        select user_id, sum(pts)::int pts, (count(*) filter (where kind not in ('time', 'streak', 'rank')))::int n from app.points
        where at >= app.span_start(p_span) and (p_span = 'all' or app.in_span(kind)) group by user_id) x on x.user_id = f.id),
    r as (select *, row_number() over (order by pts desc, username) r from s)
    select jsonb_build_object(
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('r', r, 'u', username, 'a', avatar, 'pts', pts, 'n', n, 'me', id = p.id) order by r), '[]') from r where r <= 50 and pts > 0),
      'me', (select jsonb_build_object('r', r, 'pts', pts) from r where id = p.id), 'people', (select count(*) from r),
      'bonus', (select jsonb_agg(app.rank_bonus(g) order by g) from generate_series(1, 10) g), 'min', app.rank_min()));
end $$;

-- ---------- what the pages read ----------
do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.home_state()'::regprocedure);
  b := replace(a, 'from app.points where user_id = p.id and', 'from app.points where user_id = p.id and app.in_span(kind) and'); if a = b then raise exception 'home points'; end if; a := b;
  b := replace(a, '''subs'', (', '''from'', (select coalesce(jsonb_object_agg(kind, n), ''{}'') from (select kind, sum(pts) n from app.points where user_id = p.id group by 1) f),
    ''streak'', (select jsonb_build_object(''n'', n, ''secs'', c, ''need'', app.streak_secs(), ''next'', app.streak_bonus(n + 1)) from (select app.streak(p.id) n, (select coalesce(sum(counted), 0) from app.study where user_id = p.id and day = app.today()) c) k),
    ''won'', (select jsonb_build_object(''place'', split_part(ref, '':'', 2)::int, ''pts'', pts) from app.points where user_id = p.id and kind = ''rank'' and ref like (app.today() - 1)::text || '':%'' limit 1),
    ''subs'', ('); if a = b then raise exception 'home from'; end if; a := b;
  b := replace(a, '''ok'', coalesce(a.ok, 0),', '''ok'', coalesce(a.ok, 0), ''due'', coalesce(a.due, 0),'); if a = b then raise exception 'home due'; end if; a := b;
  b := replace(a, 'count(*) filter (where x.last_ok) ok', 'count(*) filter (where x.last_ok) ok, count(*) filter (where x.due <= app.today()) due'); if a = b then raise exception 'home due count'; end if; execute b;
  a := pg_get_functiondef('public.subject_state(text)'::regprocedure);
  b := replace(a, '''waiting'',', '''due'', (select coalesce(jsonb_object_agg(a.q_id, a.box), ''{}'') from app.attempts a join app.questions q on q.id = a.q_id where a.user_id = p.id and a.due <= app.today() and q.subject = p_subject),
    ''waiting'','); if a = b then raise exception 'subject'; end if; execute b;
  a := pg_get_functiondef('app.dump()'::regprocedure);
  b := replace(a, '''study'',', '''closed_days'', (select jsonb_agg(to_jsonb(x)) from app.closed_days x), ''study'','); if a = b then raise exception 'dump'; end if; execute b;
  a := pg_get_functiondef('public.admin_view()'::regprocedure);
  b := replace(a, 't.user_id = f.id and t.at >= d)', 't.user_id = f.id and t.at >= d and app.in_span(t.kind))'); if a = b then raise exception 'admin'; end if; execute b;
end $$;

revoke all on all functions in schema app from public, anon, authenticated;

-- Cairo midnight moves with summer time, so this looks every hour, 5 minutes past
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('close_days', '5 * * * *', 'select app.close_days()'); end if;
end $$;
