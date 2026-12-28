-- The streak page: the student's own history of real study. Read only, and always about the one who asks.
-- A day counts as in app.streak (0009). days: the last 12 weeks that have any counted time. runs: the last 5 runs of counted days.
create function public.my_streak() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); r jsonb; begin
  with d as (select day, sum(counted)::int s from app.study where user_id = p.id group by day having sum(counted) > 0),
    ok as (select day, day - (row_number() over (order by day))::int as k from d where s >= app.streak_secs()),
    runs as (select min(day) a, max(day) b, count(*)::int n from ok group by k)
  select jsonb_build_object('day', app.today(), 'need', app.streak_secs(), 'secs', coalesce((select s from d where day = app.today()), 0),
    'n', app.streak(p.id), 'best', app.best_streak(p.id), 'next', app.streak_bonus(app.streak(p.id) + 1), 'week', app.study_week(p.id),
    'total', (select count(*) from ok),
    'pts', (select coalesce(sum(pts), 0) from app.points where user_id = p.id and kind = 'streak'),
    'days', (select coalesce(jsonb_object_agg(day, s), '{}') from d where day > app.today() - 84),
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('a', a, 'b', b, 'n', n) order by b desc), '[]') from (select * from runs order by b desc limit 5) x)) into r;
  return r;
end $$;
revoke all on function public.my_streak() from public, anon, authenticated;
grant execute on function public.my_streak() to authenticated;
