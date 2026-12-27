-- The study streak on the home page: the longest one a student ever had, and which of the last 7 days counted.
-- A day counts as in app.streak (0009): app.streak_secs() of real study, by Cairo time.

-- the longest run of days, the running one included. The badges read it too.
create function app.best_streak(p_user uuid) returns int language sql stable security definer set search_path = '' as $$
  with d as (select day from app.study where user_id = p_user group by day having sum(counted) >= app.streak_secs()),
    g as (select day - (row_number() over (order by day))::int as k from d)
  select coalesce((select count(*)::int from g group by k order by 1 desc limit 1), 0) $$;

-- the last 7 days, the oldest first and today last
create function app.study_week(p_user uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_agg(coalesce((select sum(s.counted) from app.study s where s.user_id = p_user and s.day = app.today() - i), 0) >= app.streak_secs() order by i desc)
  from generate_series(0, 6) i $$;

do $$ declare a text := pg_get_functiondef('public.home_state()'::regprocedure); b text; begin
  b := replace(a, '''next'', app.streak_bonus(n + 1))', '''next'', app.streak_bonus(n + 1), ''best'', app.best_streak(p.id), ''week'', app.study_week(p.id), ''day'', app.today())');
  if a = b then raise exception 'home streak'; end if; execute b;
end $$;

revoke all on function app.best_streak(uuid), app.study_week(uuid) from public, anon, authenticated;
