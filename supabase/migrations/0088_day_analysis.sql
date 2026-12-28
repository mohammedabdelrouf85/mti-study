-- Analysis by day: "the last 3 days" next to the other periods, any one day picked from a calendar, and every day in a
-- list. Each page keeps the readers it has: nothing here shows anyone a number they could not see before.

-- the last 3 days, with the other periods
create or replace function app.spans() returns table (k text, d0 date, d1 date) language sql stable set search_path = '' as $$
  select x.k, x.d0, x.d1 from (select app.today() t) d cross join lateral (values
    ('today', t, t), ('yest', t - 1, t - 1), ('d3', t - 2, t), ('week', t - 6, t), ('month', date_trunc('month', t)::date, t),
    ('m3', (t - interval '3 months')::date + 1, t), ('year', date_trunc('year', t)::date, t), ('all', '2000-01-01'::date, t)) x(k, d0, d1) $$;

-- The long functions are changed in place (0038 added to them). Each change must find its place, or nothing is applied.
create function pg_temp.change(p_fn regprocedure, p_from text[], p_to text[], p_drop boolean) returns void language plpgsql as $$
declare a text := pg_get_functiondef(p_fn); b text; begin
  for i in 1 .. array_length(p_from, 1) loop
    b := replace(a, p_from[i], p_to[i]); if a = b then raise exception '% %', p_fn, p_from[i]; end if; a := b;
  end loop;
  if p_drop then execute 'drop function ' || p_fn::text; end if;   -- a new argument makes a new signature
  execute a;
end $$;

-- the totals: one picked day beside the periods, as the period 'pick'
select pg_temp.change('public.admin_totals(boolean)',
  array['p_admins boolean DEFAULT false)', 'from app.spans() s cross join lateral'],
  array['p_admins boolean DEFAULT false, p_day date DEFAULT NULL::date)',
    'from (select * from app.spans() union all select ''pick'', p_day, p_day where p_day is not null) s cross join lateral'], true);

-- every student: the period may also be one day, written as its date
select pg_temp.change('public.admin_people(text, boolean)',
  array[$r$select * into s from app.spans() where k = p_span;$r$],
  array[$r$if p_span ~ '^\d{4}-\d{2}-\d{2}$' then select p_span k, p_span::date d0, p_span::date d1 into s; else select * into s from app.spans() where k = p_span; end if;$r$], false);

-- who was here the longest: also in one day
select pg_temp.change('public.admin_times(int, boolean)',
  array['p_admins boolean DEFAULT false)', 'declare d0 date := case', 'greatest(p_days, 1) + 1 end; begin', '(d0 is null or day >= d0)'],
  array['p_admins boolean DEFAULT false, p_day date DEFAULT NULL::date)', 'declare d0 date := coalesce(p_day, case', 'greatest(p_days, 1) + 1 end); begin', '(d0 is null or day >= d0) and (p_day is null or day <= p_day)'], true);

-- day by day: who earned points in each day, the most first
select pg_temp.change('public.admin_days(int, boolean)',
  array[$r$'pts', (select coalesce(sum(pts), 0) from pay where at::date = g.d)) order by g.d desc)$r$],
  array[$r$'pts', (select coalesce(sum(pts), 0) from pay where at::date = g.d),
          'who', (select coalesce(jsonb_agg(jsonb_build_object('u', f.username, 'pts', y.pts, 'gone', f.gone_at is not null) order by y.pts desc, f.username), '[]')
            from (select user_id, sum(pts) pts from pay where at::date = g.d group by 1) y join app.all_profiles f on f.id = y.user_id)) order by g.d desc)$r$], false);

-- the numbers every student sees: the last 3 days
select pg_temp.change('public.site_stats()', array[$r$('today', d), ('d7', d - 6)$r$], array[$r$('today', d), ('d3', d - 2), ('d7', d - 6)$r$], false);

-- the student's own days, every one since the first that has anything. Only about the one who asks.
create function public.my_days() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return (with x as (
      select (at at time zone 'Africa/Cairo')::date as day, 'pts' f, pts::bigint n from app.points where user_id = p.id
      union all select day, 'study', secs from app.study where user_id = p.id
      union all select a.day, v.f, v.n from app.activity a cross join lateral (values ('site', a.secs), ('answers', a.answers), ('wrong', a.wrong), ('cards', a.cards)) v(f, n) where a.user_id = p.id),
    d as (select day, coalesce(sum(n) filter (where f = 'pts'), 0) pts, coalesce(sum(n) filter (where f = 'study'), 0) study,
        greatest(coalesce(sum(n) filter (where f = 'site'), 0), coalesce(sum(n) filter (where f = 'study'), 0)) site,
        coalesce(sum(n) filter (where f = 'answers'), 0) answers, coalesce(sum(n) filter (where f = 'wrong'), 0) wrong, coalesce(sum(n) filter (where f = 'cards'), 0) cards
      from x group by day)
    select jsonb_build_object('today', app.today(), 'days', (select coalesce(jsonb_agg(jsonb_build_object('day', g.day, 'pts', coalesce(d.pts, 0), 'study', coalesce(d.study, 0),
        'site', coalesce(d.site, 0), 'answers', coalesce(d.answers, 0), 'wrong', coalesce(d.wrong, 0), 'cards', coalesce(d.cards, 0)) order by g.day desc), '[]')
      from (select z::date as day from generate_series((select min(day) from d)::timestamp, app.today()::timestamp, interval '1 day') z) g left join d using (day))));
end $$;

revoke all on function public.admin_totals(boolean, date), public.admin_times(int, boolean, date), public.my_days() from public, anon, authenticated;
grant execute on function public.admin_totals(boolean, date), public.admin_times(int, boolean, date), public.my_days() to authenticated;
