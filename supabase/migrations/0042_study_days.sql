-- The "study days" tab of the analysis page, for the admin only: every day, the hours that had the study in them, and who studied most.
-- The study time was kept by the day; the minutes (app.pulse) live for 2 days. From now on it is also kept by the hour, for good.
-- No link to app.profiles on purpose: the hours of a deleted account stay, as the rest of its study data does.

create table app.study_hours (
  user_id uuid not null,
  day date not null,                                             -- in Cairo
  hour smallint not null check (hour between 0 and 23),
  secs int not null default 0,
  primary key (user_id, day, hour)
);
create index on app.study_hours (day);
alter table app.study_hours enable row level security;
revoke all on app.study_hours from public, anon, authenticated;

create function app.count_hour() returns trigger language plpgsql security definer set search_path = '' as $$
declare s int := new.secs - case when tg_op = 'UPDATE' then old.secs else 0 end; begin
  if s > 0 and new.day = app.today() then
    insert into app.study_hours as h (user_id, day, hour, secs) values (new.user_id, new.day, extract(hour from now() at time zone 'Africa/Cairo'), s)
      on conflict (user_id, day, hour) do update set secs = h.secs + excluded.secs;
  end if;
  return null;
end $$;
create trigger count_hour after insert or update of secs on app.study for each row execute function app.count_hour();

-- the minutes that are still there
insert into app.study_hours (user_id, day, hour, secs)
  select user_id, (at at time zone 'Africa/Cairo')::date, extract(hour from at at time zone 'Africa/Cairo'), sum(secs) from app.pulse where subject <> '' and secs > 0 group by 1, 2, 3;

do $$ declare a text := pg_get_functiondef('app.dump()'::regprocedure); b text; begin
  b := replace(a, '''study'',', '''study_hours'', (select jsonb_agg(to_jsonb(x)) from app.study_hours x), ''study'','); if a = b then raise exception 'dump'; end if; execute b; end $$;

-- every day with study in it, the newest first. who: everyone who studied that day, the most first. hours: the whole day of all of them.
create function public.admin_study_days(p_admins boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (with
    who as materialized (select id, username u, role = 'admin' as admin, gone_at is not null as gone from app.all_profiles where role = 'student' or p_admins),
    per as (select s.day, s.user_id, sum(s.secs) secs from app.all_study s join who on who.id = s.user_id where s.secs > 0 group by 1, 2),
    hrs as (select h.day, h.user_id, h.hour, h.secs from app.study_hours h join who on who.id = h.user_id),
    days as (select p.day, sum(p.secs) secs, count(*) users,
        jsonb_agg(jsonb_build_object('u', who.u, 'secs', p.secs, 'admin', who.admin, 'gone', who.gone,
          'hours', coalesce((select jsonb_object_agg(x.hour, x.secs) from hrs x where x.day = p.day and x.user_id = p.user_id), '{}')) order by p.secs desc, who.u) who
      from per p join who on who.id = p.user_id group by p.day)
    select jsonb_build_object(
      'today', app.today(),
      -- the first day whose hours are known
      'from', (select min(day) from hrs),
      'days', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'secs', d.secs, 'users', d.users, 'who', d.who,
          'hours', coalesce((select jsonb_object_agg(hour, s) from (select hour, sum(secs) s from hrs where hrs.day = d.day group by 1) y), '{}')) order by d.day desc)
        from (select * from days order by day desc limit 120) d), '[]')));
end $$;

revoke all on function app.count_hour() from public, anon, authenticated;
revoke all on function public.admin_study_days(boolean) from public, anon, authenticated;
grant execute on function public.admin_study_days(boolean) to authenticated;
