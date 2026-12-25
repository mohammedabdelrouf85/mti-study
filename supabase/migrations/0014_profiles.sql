-- A profile page for every student. Others see the points of each subject and nothing else.
-- What the points came from, and the time analysis, are given to the owner only. Wrong answers are in neither.

-- the subject of every point. Time, days in a row and the daily top 10 belong to no subject, so they come out as null
create function app.points_by(p_user uuid) returns table (subject text, kind text, pts int) language sql stable security definer set search_path = '' as $$
  select x.subject, p.kind, sum(p.pts)::int from app.points p left join lateral (
      select c.subject from app.cards c where p.kind = 'card' and c.id = p.ref
      union all select q.subject from app.questions q where p.kind not in ('card', 'game', 'exam', 'top', 'essay', 'time', 'streak', 'rank') and q.id = p.ref
      union all select g.subject from app.games g where p.kind = 'game' and g.user_id = p_user and g.id::text = p.ref
      union all select e.subject from app.exams e where p.kind in ('exam', 'top') and e.id = p.ref
      union all select s.key from app.subjects s where p.kind = 'essay' and s.key = split_part(p.ref, ':', 1)) x on true
  where p.user_id = p_user group by 1, 2 $$;

-- p_name is the name as the rankings show it, so a name that is still being reviewed finds nobody. Null is the student's own profile.
create function public.profile(p_name text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); f app.profiles; o jsonb; begin
  if p_name is null or p_name = p.username then f := p;
  else select * into f from app.profiles x where app.shown(x.id, x.username, x.name_state, p.id) = p_name order by x.created_at limit 1; end if;
  if f.id is null then raise exception 'no_student'; end if;
  o := jsonb_build_object('u', app.shown(f.id, f.username, f.name_state, p.id), 'me', f.id = p.id, 'total', f.total,
    'rank', (select count(*) + 1 from app.profiles where total > f.total), 'people', (select count(*) from app.profiles),
    'subs', (select coalesce(jsonb_object_agg(subject, n), '{}') from (select subject, sum(pts) n from app.points_by(f.id) where subject is not null group by 1) x));
  if f.id <> p.id then return o; end if;
  return o || jsonb_build_object('mine', jsonb_build_object(
    'from', (select coalesce(jsonb_agg(jsonb_build_object('s', subject, 'k', kind, 'n', pts) order by pts desc, kind), '[]') from app.points_by(p.id)),
    'secs', (select coalesce(jsonb_object_agg(subject, n), '{}') from (select subject, sum(secs) n from app.study where user_id = p.id group by 1) x),
    -- every day since the first one. site: any page. study: inside a subject
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'site', greatest(coalesce(a.secs, 0), coalesce(s.secs, 0)), 'study', coalesce(s.secs, 0)) order by d.day), '[]')
      from (select g::date as day from generate_series((select min(m) from (select min(day) m from app.activity where user_id = p.id union all select min(day) from app.study where user_id = p.id) x)::timestamp, app.today()::timestamp, interval '1 day') g) d
      left join app.activity a on a.user_id = p.id and a.day = d.day
      left join (select day, sum(secs)::int secs from app.study where user_id = p.id group by 1) s on s.day = d.day)));
end $$;

revoke all on function app.points_by(uuid), public.profile(text) from public, anon, authenticated;
grant execute on function public.profile(text) to authenticated;
