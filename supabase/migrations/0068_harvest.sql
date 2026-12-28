-- "حصادك": what a student did today, this week and this month, and in the one before each. Days are Cairo days and the week
-- starts on Saturday. It reads what is already kept (study, activity, points) and stores nothing new.

-- the totals of the days p_from to p_to, both ends in
create function app.harvest_span(p_user uuid, p_from date, p_to date) returns jsonb language sql stable security definer set search_path = '' as $$
  with s as materialized (select day, subject, secs, counted from app.study where user_id = p_user and day between p_from and p_to),
    d as (select day, sum(secs)::int secs, sum(counted)::int counted from s group by day),
    a as (select coalesce(sum(answers), 0) answers, coalesce(sum(wrong), 0) wrong, coalesce(sum(cards), 0) cards from app.activity where user_id = p_user and day between p_from and p_to),
    t as (select p_from::timestamp at time zone 'Africa/Cairo' t0, (p_to + 1)::timestamp at time zone 'Africa/Cairo' t1)
  select jsonb_build_object('from', p_from, 'to', p_to, 'len', p_to - p_from + 1,
    'secs', (select coalesce(sum(secs), 0) from d),
    'days', (select count(*) from d where counted >= app.streak_secs()),   -- the days that count for the streak
    'best', (select jsonb_build_object('day', day, 'secs', secs) from d where secs > 0 order by secs desc, day desc limit 1),
    'top', (select jsonb_build_object('s', subject, 'secs', sum(secs)) from s group by subject having sum(secs) > 0 order by sum(secs) desc, subject limit 1),
    'answers', a.answers, 'wrong', a.wrong, 'cards', a.cards,
    'pts', (select coalesce(sum(pts), 0) from app.points where user_id = p_user and at >= t.t0 and at < t.t1),
    'exams', (select count(*) from app.exam_tries where user_id = p_user and done_at >= t.t0 and done_at < t.t1),
    'essays', (select count(*) from app.essay_tries where user_id = p_user and state = 'done' and at >= t.t0 and at < t.t1),
    'games', (select count(*) from app.games where user_id = p_user and done_at >= t.t0 and done_at < t.t1))
  from a, t $$;

-- It takes no name on purpose: it always answers about the student who asks, and no one else can read it, admins included.
create function public.my_harvest() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); d date := app.today(); w date; m date; begin
  w := d - (extract(dow from d)::int + 1) % 7;   -- Saturday
  m := date_trunc('month', d)::date;
  return jsonb_build_object('today', d,
    'day', jsonb_build_array(app.harvest_span(p.id, d, d), app.harvest_span(p.id, d - 1, d - 1)),
    'week', jsonb_build_array(app.harvest_span(p.id, w, d), app.harvest_span(p.id, w - 7, w - 1)),
    'month', jsonb_build_array(app.harvest_span(p.id, m, d), app.harvest_span(p.id, (m - interval '1 month')::date, m - 1)));
end $$;

revoke all on function app.harvest_span(uuid, date, date) from public, anon, authenticated;
revoke all on function public.my_harvest() from public, anon, authenticated;
grant execute on function public.my_harvest() to authenticated;
