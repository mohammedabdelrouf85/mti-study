-- The totals of the analysis page: everything the site counts, over the same periods, and every student in detail.
-- For the admin only. The gender of a student is never sent to another student.

-- the periods, by the day in Cairo
create function app.spans() returns table (k text, d0 date, d1 date) language sql stable set search_path = '' as $$
  select x.k, x.d0, x.d1 from (select app.today() t) d cross join lateral (values
    ('today', t, t), ('yest', t - 1, t - 1), ('week', t - 6, t), ('month', date_trunc('month', t)::date, t),
    ('m3', (t - interval '3 months')::date + 1, t), ('year', date_trunc('year', t)::date, t), ('all', '2000-01-01'::date, t)) x(k, d0, d1) $$;

-- one line for each student and day, with every number that is kept
create function app.daily(p_admins boolean) returns table (user_id uuid, day date, pts bigint, study bigint, site bigint, answers bigint, wrong bigint, cards bigint,
  quizzes bigint, exams bigint, exam_pct bigint, tops bigint, top_pct bigint, games bigint, essays bigint, score numeric, duels bigint, logins bigint)
language sql stable security definer set search_path = '' as $$
  with x as (
    select p.user_id, (p.at at time zone 'Africa/Cairo')::date as day, 'pts' as f, p.pts::numeric as n from app.points p
    union all select user_id, day, 'study', secs from app.study
    union all select a.user_id, a.day, v.f, v.n from app.activity a cross join lateral (values ('site', a.secs), ('answers', a.answers), ('wrong', a.wrong), ('cards', a.cards)) v(f, n)
    union all select user_id, (done_at at time zone 'Africa/Cairo')::date, 'quizzes', 1 from app.quizzes where done_at is not null
    union all select t.user_id, (t.done_at at time zone 'Africa/Cairo')::date, v.f, v.n from app.exam_tries t join app.exams e on e.id = t.exam_id
      cross join lateral (values (case when e.kind = 'full' then 'exams' else 'tops' end, 1), (case when e.kind = 'full' then 'exam_pct' else 'top_pct' end, coalesce(t.pct, 0))) v(f, n) where t.done_at is not null
    union all select user_id, (done_at at time zone 'Africa/Cairo')::date, 'games', 1 from app.games where done_at is not null
    union all select t.user_id, (t.at at time zone 'Africa/Cairo')::date, v.f, v.n from app.essay_tries t cross join lateral (values ('essays', 1), ('score', t.score)) v(f, n) where t.state = 'done'
    union all select user_id, (done_at at time zone 'Africa/Cairo')::date, 'duels', 1 from app.duel_plays where done_at is not null
    union all select user_id, (at at time zone 'Africa/Cairo')::date, 'logins', 1 from app.events where kind = 'in')
  select x.user_id, x.day, coalesce(sum(n) filter (where f = 'pts'), 0)::bigint, coalesce(sum(n) filter (where f = 'study'), 0)::bigint,
    -- the time on the site has the study time in it, as in the student's own page
    greatest(coalesce(sum(n) filter (where f = 'site'), 0), coalesce(sum(n) filter (where f = 'study'), 0))::bigint,
    coalesce(sum(n) filter (where f = 'answers'), 0)::bigint, coalesce(sum(n) filter (where f = 'wrong'), 0)::bigint, coalesce(sum(n) filter (where f = 'cards'), 0)::bigint,
    count(*) filter (where f = 'quizzes'), count(*) filter (where f = 'exams'), coalesce(sum(n) filter (where f = 'exam_pct'), 0)::bigint,
    count(*) filter (where f = 'tops'), coalesce(sum(n) filter (where f = 'top_pct'), 0)::bigint, count(*) filter (where f = 'games'),
    count(*) filter (where f = 'essays'), coalesce(sum(n) filter (where f = 'score'), 0), count(*) filter (where f = 'duels'), count(*) filter (where f = 'logins')
  from x join app.profiles p on p.id = x.user_id where p.role = 'student' or p_admins group by 1, 2 $$;

create function public.admin_totals(p_admins boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (with
    who as materialized (select id, username u, coalesce(gender, 'none') g, total, last_seen > now() - interval '2 minutes' as live, (created_at at time zone 'Africa/Cairo')::date as day from app.profiles where role = 'student' or p_admins),
    d as materialized (select * from app.daily(p_admins)),
    -- where the points came from. The subject is found the same way as in the student's own page
    src as materialized (select p.kind, (p.at at time zone 'Africa/Cairo')::date as day, coalesce(c.subject, q.subject, m.subject, e.subject, case when p.kind = 'essay' then split_part(p.ref, ':', 1) end) as subject, sum(p.pts) pts
      from app.points p join who on who.id = p.user_id
      left join app.cards c on p.kind = 'card' and c.id = p.ref
      left join app.questions q on p.kind in ('mcq', 'fix', 'space') and q.id = p.ref
      left join app.games m on p.kind = 'game' and m.user_id = p.user_id and m.id::text = p.ref
      left join app.exams e on p.kind in ('exam', 'top') and e.id = p.ref group by 1, 2, 3),
    st as materialized (select s.user_id, s.subject, s.day, s.secs from app.study s join who on who.id = s.user_id)
    select jsonb_build_object(
      'spans', (select jsonb_object_agg(s.k, t.o || jsonb_build_object('from', s.d0, 'to', s.d1,
          'new', (select count(*) from who where day between s.d0 and s.d1),
          'kinds', (select coalesce(jsonb_object_agg(kind, n), '{}') from (select kind, sum(pts) n from src where day between s.d0 and s.d1 group by 1) x),
          'subs', (select coalesce(jsonb_object_agg(subject, jsonb_build_object('pts', pts, 'study', secs, 'users', users)), '{}') from (
              select subject, sum(pts) pts, sum(secs) secs, count(distinct user_id) users from (
                select subject, pts, 0 secs, null::uuid user_id from src where subject is not null and day between s.d0 and s.d1
                union all select subject, 0, secs, user_id from st where day between s.d0 and s.d1) y group by 1) x),
          'genders', (select coalesce(jsonb_object_agg(g, o), '{}') from (select who.g, jsonb_build_object('users', count(distinct d.user_id), 'pts', sum(d.pts), 'study', sum(d.study), 'answers', sum(d.answers), 'wrong', sum(d.wrong)) o
              from d join who on who.id = d.user_id where d.day between s.d0 and s.d1 group by 1) x),
          'top', (select coalesce(jsonb_agg(jsonb_build_object('u', u, 'pts', pts) order by pts desc, u), '[]') from (select who.u, sum(d.pts) pts from d join who on who.id = d.user_id where d.day between s.d0 and s.d1 group by 1 having sum(d.pts) > 0 order by 2 desc, 1 limit 10) x)))
        from app.spans() s cross join lateral (select jsonb_build_object('pts', coalesce(sum(pts), 0), 'users', count(distinct user_id), 'studied', count(distinct user_id) filter (where study > 0), 'earned', count(distinct user_id) filter (where pts > 0),
          'study', coalesce(sum(study), 0), 'site', coalesce(sum(site), 0), 'answers', coalesce(sum(answers), 0), 'wrong', coalesce(sum(wrong), 0), 'cards', coalesce(sum(cards), 0), 'quizzes', coalesce(sum(quizzes), 0),
          'exams', coalesce(sum(exams), 0), 'exam_avg', round(sum(exam_pct) / nullif(sum(exams), 0)), 'tops', coalesce(sum(tops), 0), 'top_avg', round(sum(top_pct) / nullif(sum(tops), 0)),
          'games', coalesce(sum(games), 0), 'essays', coalesce(sum(essays), 0), 'essay_avg', round(sum(score) / nullif(sum(essays), 0), 1), 'duels', coalesce(sum(duels), 0), 'logins', coalesce(sum(logins), 0)) o
          from d where day between s.d0 and s.d1) t),
      -- the highest numbers since the first day
      'best', jsonb_build_object(
        'total', (select jsonb_build_object('u', u, 'n', total) from who where total > 0 order by total desc, u limit 1),
        'day', (select jsonb_build_object('day', day, 'n', sum(pts)) from d group by day having sum(pts) > 0 order by sum(pts) desc, day limit 1),
        'one', (select jsonb_build_object('u', who.u, 'day', d.day, 'n', d.pts) from d join who on who.id = d.user_id where d.pts > 0 order by d.pts desc, d.day limit 1),
        'study_day', (select jsonb_build_object('day', day, 'n', sum(study)) from d group by day having sum(study) > 0 order by sum(study) desc, day limit 1),
        'study', (select jsonb_build_object('u', who.u, 'day', d.day, 'n', d.study) from d join who on who.id = d.user_id where d.study > 0 order by d.study desc, d.day limit 1),
        'answers', (select jsonb_build_object('u', who.u, 'day', d.day, 'n', d.answers) from d join who on who.id = d.user_id where d.answers > 0 order by d.answers desc, d.day limit 1)),
      'genders', (select jsonb_object_agg(g, jsonb_build_object('all', n, 'on', live)) from (select g.g, count(who.id) n, count(who.id) filter (where who.live) live from (values ('m'), ('f'), ('none')) g(g) left join who on who.g = g.g group by 1) x),
      'gone', (select jsonb_build_object('n', count(*), 'pts', coalesce(sum(total), 0)) from app.deletions),
      'content', jsonb_build_object('cards', (select count(*) from app.cards), 'mcq', (select count(*) from app.questions where not app.is_tf(data)), 'tf', (select count(*) from app.questions where app.is_tf(data)),
        'exams', (select count(*) from app.exams where kind = 'full'), 'tops', (select count(*) from app.exams where kind <> 'full'), 'lessons', (select count(*) from app.lessons), 'parts', (select count(*) from app.parts))));
end $$;

-- every student in one period: the time in each subject, and what was done
create function public.admin_people(p_span text default 'today', p_admins boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s record; begin
  perform app.need_admin();
  select * into s from app.spans() where k = p_span; if s.k is null then raise exception 'bad_span'; end if;
  return (with d as materialized (select * from app.daily(p_admins)),
    sums as (select user_id, sum(pts) pts, sum(study) study, sum(site) site, sum(answers) answers, sum(wrong) wrong, sum(cards) cards, sum(quizzes) quizzes, sum(exams) exams, round(sum(exam_pct) / nullif(sum(exams), 0)) exam_avg,
        sum(tops) tops, sum(games) games, sum(essays) essays, round(sum(score) / nullif(sum(essays), 0), 1) essay_avg, sum(duels) duels, sum(logins) logins, count(*) filter (where study > 0) days
      from d where day between s.d0 and s.d1 group by 1),
    by_span as (select user_id, jsonb_object_agg(k, jsonb_build_array(study, site, pts)) o from (select d.user_id, x.k, sum(d.study) study, sum(d.site) site, sum(d.pts) pts from app.spans() x join d on d.day between x.d0 and x.d1 group by 1, 2) y group by 1),
    subs as (select user_id, jsonb_object_agg(subject, secs) o from (select user_id, subject, sum(secs) secs from app.study where day between s.d0 and s.d1 group by 1, 2 having sum(secs) > 0) y group by 1)
    select coalesce(jsonb_agg(jsonb_build_object('u', p.username, 'admin', p.role = 'admin', 'g', p.gender, 'device', p.device, 'ago', extract(epoch from now() - p.last_seen)::int, 'created_at', p.created_at,
        'by', coalesce(b.o, '{}'), 'subs', coalesce(z.o, '{}')) || coalesce(to_jsonb(q) - 'user_id', '{}') order by coalesce(q.study, 0) desc, coalesce(q.pts, 0) desc, p.username), '[]')
    from app.profiles p left join sums q on q.user_id = p.id left join by_span b on b.user_id = p.id left join subs z on z.user_id = p.id
    where p.role = 'student' or p_admins);
end $$;

-- the users page shows it too
do $$ declare a text := pg_get_functiondef('public.admin_view()'::regprocedure); b text; begin
  b := replace(a, 'select f.username u,', 'select f.username u, f.gender g,'); if a = b then raise exception 'admin_view'; end if; execute b; end $$;

revoke all on function app.spans(), app.daily(boolean) from public, anon, authenticated;
revoke all on function public.admin_totals(boolean), public.admin_people(text, boolean) from public, anon, authenticated;
grant execute on function public.admin_totals(boolean), public.admin_people(text, boolean) to authenticated;
