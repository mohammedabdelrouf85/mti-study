-- The honour board of any past day, month or year, picked from a calendar. Same lists and same rules as board (0039) and study_board (0067):
-- the whole site, a major or a subject, by points or by real study, Cairo days, the daily top 10 bonus left out. It only reads.
-- days: the days with real study in this list, for the dots of the calendar.
create function public.past_board(p_unit text, p_date date, p_scope text default null, p_by text default 'pts') returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); d1 date; d2 date; t1 timestamptz; t2 timestamptz; l jsonb; begin
  if p_unit is null or p_unit not in ('day', 'month', 'year') or p_by is null or p_by not in ('pts', 'study') or p_date is null or p_date not between date '2000-01-01' and date '2100-12-31' then raise exception 'bad_date'; end if;
  d1 := date_trunc(p_unit, p_date::timestamp)::date; d2 := (d1::timestamp + ('1 ' || p_unit)::interval)::date;
  t1 := d1::timestamp at time zone 'Africa/Cairo'; t2 := d2::timestamp at time zone 'Africa/Cairo';
  if p_by = 'study' then
    with x as (
      select user_id, sum(counted)::int v, (count(distinct day) filter (where counted > 0))::int n from app.study
      where day >= d1 and day < d2 and case when p_scope is null then true when p_scope in ('mis', 'acc') then app.major_of(subject) = p_scope else subject = p_scope end
      group by user_id),
    r as (select f.id, app.shown(f.id, f.username, f.name_state, p.id) u, x.v, x.n, row_number() over (order by x.v desc, app.shown(f.id, f.username, f.name_state, p.id)) r
      from x join app.profiles f on f.id = x.user_id where x.v >= 60)
    select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('r', r, 'u', u, 'secs', v, 'n', n, 'me', id = p.id) order by r), '[]') from r where r <= 50),
      'me', coalesce((select jsonb_build_object('r', r, 'secs', v) from r where id = p.id), '{"secs": 0}'), 'people', (select count(*) from r)) into l;
  else
    with x as (
      select user_id, sum(pts)::int v, (count(*) filter (where kind not in ('time', 'streak', 'rank')))::int n from app.points
      where p_scope is null and at >= t1 and at < t2 and app.in_span(kind) group by user_id
      union all
      select w.user_id, sum(i.pts)::int, count(*)::int from (select distinct user_id from app.points where p_scope is not null and at >= t1 and at < t2) w
        cross join lateral app.points_in(w.user_id, t1, t2) i
      where case when p_scope in ('mis', 'acc') then i.subject is not null and app.major_of(i.subject) = p_scope else i.subject = p_scope end
      group by w.user_id),
    r as (select f.id, app.shown(f.id, f.username, f.name_state, p.id) u, x.v, x.n, row_number() over (order by x.v desc, app.shown(f.id, f.username, f.name_state, p.id)) r
      from x join app.profiles f on f.id = x.user_id where x.v > 0)
    select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('r', r, 'u', u, 'pts', v, 'n', n, 'me', id = p.id) order by r), '[]') from r where r <= 50),
      'me', coalesce((select jsonb_build_object('r', r, 'pts', v) from r where id = p.id), '{"pts": 0}'), 'people', (select count(*) from r)) into l;
  end if;
  return l || jsonb_build_object('today', app.today(), 'first', coalesce((select min(day) from app.study), app.today()),
    'days', (select coalesce(jsonb_agg(day order by day), '[]') from (select distinct day from app.study
      where counted > 0 and case when p_scope is null then true when p_scope in ('mis', 'acc') then app.major_of(subject) = p_scope else subject = p_scope end) y));
end $$;
revoke all on function public.past_board(text, date, text, text) from public, anon, authenticated;
grant execute on function public.past_board(text, date, text, text) to authenticated;
