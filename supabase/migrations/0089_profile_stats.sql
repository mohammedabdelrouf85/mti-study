-- The study analysis on the profile (asked by Raouf 2026-12-28): time studied, points and streak, for every student to see.
-- Each student can hide it (then only the owner and the admin see it), and chooses whether the last hour shows too (off until they turn it on).
-- Wrong answers and the share of right ones are never part of it.
alter table app.profiles add column stats_public boolean not null default true, add column hour_public boolean not null default false;

-- f: whose profile, p: who is looking. Time of days is the counted study, as on the honour board. The last hour is from the minutes (app.pulse).
create function app.profile_stats(f app.profiles, p app.profiles) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare mine boolean := f.id = p.id; all_of boolean; w date := (app.span_start('week') at time zone 'Africa/Cairo')::date; o jsonb; begin
  all_of := mine or p.role = 'admin';
  if not (all_of or f.stats_public) then return jsonb_build_object('hidden', true); end if;
  o := (select jsonb_build_object(
      'today', coalesce(sum(counted) filter (where day = app.today()), 0), 'yesterday', coalesce(sum(counted) filter (where day = app.today() - 1), 0),
      'week', coalesce(sum(counted) filter (where day >= w), 0), 'all', coalesce(sum(counted), 0), 'n', count(distinct day) filter (where counted > 0))
      from app.study where user_id = f.id)
    || jsonb_build_object(
      'subs', (select coalesce(jsonb_object_agg(subject, s), '{}') from (select subject, sum(counted) s from app.study where user_id = f.id group by 1 having sum(counted) > 0) x),
      'days', (select jsonb_agg(jsonb_build_array(app.today() - i, coalesce((select sum(counted) from app.study where user_id = f.id and day = app.today() - i), 0)) order by i desc) from generate_series(0, 6) i),
      'pts', (select jsonb_build_object('today', coalesce(sum(pts) filter (where at >= app.day_start()), 0), 'week', coalesce(sum(pts), 0))
        from app.points where user_id = f.id and at >= app.span_start('week') and app.in_span(kind)),
      'streak', app.streak(f.id), 'best', app.best_streak(f.id));
  if all_of or f.hour_public then o := o || jsonb_build_object('hour', jsonb_build_object(
    'secs', (select coalesce(sum(secs), 0) from app.pulse where user_id = f.id and subject <> '' and at > now() - interval '1 hour'),
    'pts', (select coalesce(sum(pts), 0) from app.points where user_id = f.id and at > now() - interval '1 hour' and app.in_span(kind)))); end if;
  -- the owner gets the two choices, and the admin is told when the others do not see it
  if mine then o := o || jsonb_build_object('show', jsonb_build_object('all', f.stats_public, 'hour', f.hour_public));
  elsif not f.stats_public then o := o || jsonb_build_object('private', true); end if;
  return o;
end $$;

do $$ declare a text := pg_get_functiondef('public.profile(text)'::regprocedure); b text; begin
  b := replace(a, 'if f.id <> p.id then return o', 'o := o || jsonb_build_object(''stats'', app.profile_stats(f, p));
  if f.id <> p.id then return o'); if a = b then raise exception 'profile'; end if; execute b;
end $$;

create function public.set_stats_show(p_all boolean, p_hour boolean) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if p_all is null or p_hour is null then raise exception 'bad_item'; end if;
  update app.profiles set stats_public = p_all, hour_public = p_hour where id = p.id;
end $$;

revoke all on function app.profile_stats(app.profiles, app.profiles), public.set_stats_show(boolean, boolean) from public, anon, authenticated;
grant execute on function public.set_stats_show(boolean, boolean) to authenticated;
