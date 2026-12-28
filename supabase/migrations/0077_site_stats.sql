-- "أناليسز": the numbers of the whole site, for every student. Totals only: no name, no email, no phone, no mistakes, no subject of one student.
-- Admins are left out, and so are deleted accounts (their study data stays for the admin only, as the privacy page says).
-- And for the admin only: the email of an account, in the two lists of accounts. A password account has none (name@users.invalid is not one).

create function public.site_stats() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d date := app.today(); born date := '2026-12-25'; h0 timestamptz := date_trunc('hour', now()) - interval '23 hours'; begin
  perform app.me();   -- signed in, with an account
  return (with
    who as materialized (select id, last_seen from app.profiles where role = 'student'),
    -- one line for each student and day. The time on the site has the study time in it, as in the student's own page
    u as materialized (select x.user_id, x.day, sum(x.study)::bigint study, greatest(sum(x.site), sum(x.study))::bigint site
      from (select user_id, day, secs study, 0 site from app.study
        union all select user_id, day, 0, secs from app.activity
        union all select user_id, (at at time zone 'Africa/Cairo')::date, 0, 0 from app.events where kind = 'in') x
      join who on who.id = x.user_id group by 1, 2),
    -- the minutes of the last 24 hours (app.pulse keeps 2 days)
    p as materialized (select p.user_id, date_trunc('hour', p.at) h, p.at, p.subject, p.secs from app.pulse p join who on who.id = p.user_id where p.at >= least(h0, now() - interval '24 hours')
      union all select e.user_id, date_trunc('hour', e.at), e.at, '', 0 from app.events e join who on who.id = e.user_id where e.kind = 'in' and e.at >= least(h0, now() - interval '24 hours')),
    spans as (select s.k, count(distinct u.user_id) came, coalesce(sum(u.study), 0) study, coalesce(sum(u.site), 0) site
      from (values ('today', d), ('d7', d - 6), ('d30', d - 29), ('m3', (d - interval '3 months')::date + 1), ('all', date '2000-01-01')) s(k, d0)
      left join u on u.day >= s.d0 and u.day <= d group by s.k),
    h24 as (select user_id, sum(secs) filter (where subject <> '') study, sum(secs) filter (where subject = '') site from p where at >= now() - interval '24 hours' group by 1),
    hrs as (select h, user_id, sum(secs) filter (where subject <> '') study, sum(secs) filter (where subject = '') site from p where h >= h0 group by 1, 2)
    select jsonb_build_object(
      'born', born, 'today', d,
      'users', (select count(*) from who), 'online', (select count(*) from who where last_seen > now() - interval '2 minutes'),
      'spans', (select jsonb_object_agg(k, jsonb_build_object('came', came, 'study', study, 'site', site)) from spans)
        || jsonb_build_object('h24', (select jsonb_build_object('came', count(*), 'study', coalesce(sum(study), 0), 'site', coalesce(sum(greatest(coalesce(site, 0), coalesce(study, 0))), 0)) from h24)),
      'days', (select jsonb_agg(jsonb_build_object('day', g.day, 'came', coalesce(y.came, 0), 'study', coalesce(y.study, 0), 'site', coalesce(y.site, 0)) order by g.day)
        from (select x::date as day from generate_series(greatest(born, d - 89)::timestamp, d::timestamp, interval '1 day') x) g
        left join (select day, count(*) came, sum(study) study, sum(site) site from u group by 1) y on y.day = g.day),
      'hours', (select jsonb_agg(jsonb_build_object('at', g.h, 'came', coalesce(y.came, 0), 'study', coalesce(y.study, 0), 'site', coalesce(y.site, 0)) order by g.h)
        from generate_series(h0, h0 + interval '23 hours', interval '1 hour') g(h)
        left join (select h, count(*) came, sum(study) study, sum(greatest(coalesce(site, 0), coalesce(study, 0))) site from hrs group by 1) y on y.h = g.h)));
end $$;
revoke all on function public.site_stats() from public, anon, authenticated;
grant execute on function public.site_stats() to authenticated;

-- the email, in the two admin lists. Each change must find its place, or nothing is applied
do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.admin_view()'::regprocedure);
  b := replace(a, 'f.phone, f.role,', 'f.phone, (select w.email from auth.users w where w.id = f.id and w.email not like ''%@users.invalid'') email, f.role,'); if a = b then raise exception 'admin_view'; end if; execute b;
  a := pg_get_functiondef('public.admin_people(text, boolean)'::regprocedure);
  b := replace(a, '''created_at'', p.created_at,', '''created_at'', p.created_at, ''email'', (select w.email from auth.users w where w.id = p.id and w.email not like ''%@users.invalid''),'); if a = b then raise exception 'admin_people'; end if; execute b;
end $$;
