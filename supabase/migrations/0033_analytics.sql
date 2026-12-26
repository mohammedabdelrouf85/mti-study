-- Analytics by day and by hour, the easy explanations of what the class misses, their small survey, and the notes of the admin.

-- 1. What a deleted account was: its points and its time. The phone is never kept. Accounts deleted before this have only a name and a date.
alter table app.deletions add column if not exists total int, add column if not exists study int, add column if not exists site int, add column if not exists created_at timestamptz;
create or replace function public.delete_me() returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if p.role = 'admin' then raise exception 'admin_account'; end if;
  insert into app.deletions (username, total, study, site, created_at) values (p.username, p.total,
    (select coalesce(sum(secs), 0) from app.study where user_id = p.id), (select coalesce(sum(secs), 0) from app.activity where user_id = p.id), p.created_at);
  delete from auth.users where id = p.id;
end $$;

-- 2. The easy explanations, from sources outside the course: {ar: [say, [steps], trap], ex, en: [say, [steps], trap], src: [title, url]}
-- part has no foreign key on purpose: the parts are written again when the content changes, and the explanations must stay.
create table if not exists app.easy (part text primary key, data jsonb not null);
create table if not exists app.easy_votes (
  user_id uuid not null references app.profiles (id) on delete cascade, part text not null references app.easy (part) on delete cascade,
  what text not null check (what in ('explain', 'questions')), rate smallint not null check (rate between 1 and 3), at timestamptz not null default now(),
  primary key (user_id, part, what));
alter table app.easy enable row level security; alter table app.easy_votes enable row level security;
revoke all on app.easy, app.easy_votes from public, anon, authenticated;

-- What the class misses in one subject. A topic counts only from 8 wrong answers by 3 students, so nobody can be recognised in it.
create or replace function public.easy_list(p_subject text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me app.profiles := app.me(); begin
  return (with miss as (select p.id, p.ord, p.title, sum(a.asks)::int asks, sum(a.misses)::int misses, (count(distinct a.user_id) filter (where a.misses > 0))::int n, coalesce(sum(a.misses) filter (where a.user_id = me.id), 0)::int mine
      from app.parts p join app.easy e on e.part = p.id cross join lateral unnest(p.qs) q join app.attempts a on a.q_id = q join app.profiles w on w.id = a.user_id and (w.role = 'student' or w.id = me.id)
      where p.subject = p_subject and a.asks > 0 group by p.id)
    select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'pct', round(100.0 * m.misses / m.asks), 'mine', m.mine, 'data', e.data,
        'votes', (select coalesce(jsonb_object_agg(v.what, v.rate), '{}') from app.easy_votes v where v.user_id = me.id and v.part = m.id)) order by m.misses desc, m.ord), '[]')
    from miss m join app.easy e on e.part = m.id where m.misses >= 8 and m.n >= 3);
end $$;
create or replace function public.easy_rate(p_part text, p_what text, p_rate int) returns void language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me(); begin
  if p_what is null or p_what not in ('explain', 'questions') or p_rate is null or p_rate not between 1 and 3 or not exists (select 1 from app.easy where part = p_part) then raise exception 'bad_vote'; end if;
  insert into app.easy_votes (user_id, part, what, rate) values (me.id, p_part, p_what, p_rate) on conflict (user_id, part, what) do update set rate = excluded.rate, at = now();
end $$;

-- The same for the admin: every small topic of one subject that someone missed, its most missed question, and what the survey said. No names.
create or replace function public.admin_weak(p_subject text, p_admins boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (with per as (select p.id, q, sum(a.asks)::int asks, sum(a.misses)::int misses, count(*) filter (where a.misses > 0) n
      from app.parts p cross join lateral unnest(p.qs) q join app.attempts a on a.q_id = q join app.profiles w on w.id = a.user_id and (w.role = 'student' or p_admins) where p.subject = p_subject and a.asks > 0 group by p.id, q),
    people as (select p.id, count(distinct a.user_id)::int n from app.parts p cross join lateral unnest(p.qs) q join app.attempts a on a.q_id = q and a.misses > 0 join app.profiles w on w.id = a.user_id and (w.role = 'student' or p_admins) where p.subject = p_subject group by p.id),
    tops as (select distinct on (id) id, q, misses, n from per where misses > 0 order by id, misses desc, n desc, q),
    sums as (select id, sum(asks)::int asks, sum(misses)::int misses from per group by id)
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', p.title, 'asks', s.asks, 'misses', s.misses, 'n', o.n, 'q', x.data -> 'q', 'code', x.data -> 'code', 'right', x.data -> 'o' -> x.ans::int, 'qn', t.n,
        'easy', exists (select 1 from app.easy e where e.part = s.id),
        'votes', (select coalesce(jsonb_object_agg(z.what, z.c), '{}') from (select v.what, jsonb_build_array(count(*) filter (where v.rate = 3), count(*) filter (where v.rate = 2), count(*) filter (where v.rate = 1)) c from app.easy_votes v join app.profiles w on w.id = v.user_id and (w.role = 'student' or p_admins) where v.part = s.id group by v.what) z)) order by s.misses desc, s.id), '[]')
    from sums s join app.parts p on p.id = s.id join people o on o.id = s.id join tops t on t.id = s.id join app.questions x on x.id = t.q where s.misses > 0);
end $$;

-- 3. The last 24 hours, hour by hour. The minutes are kept for two days only.
create or replace function public.admin_hours(p_admins boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare h0 timestamptz := date_trunc('hour', now()) - interval '23 hours'; begin
  perform app.need_admin();
  return (with who as (select id, created_at from app.profiles where role = 'student' or p_admins),
    b as (select date_trunc('hour', p.at) h, p.user_id, p.subject, p.secs, p.answers, p.wrong from app.pulse p join who on who.id = p.user_id where p.at >= h0),
    came as (select h, user_id from b union select date_trunc('hour', e.at), e.user_id from app.events e join who on who.id = e.user_id where e.kind = 'in' and e.at >= h0)
    select jsonb_agg(jsonb_build_object('at', g.h, 'users', (select count(distinct user_id) from came where h = g.h), 'new', (select count(*) from who where date_trunc('hour', created_at) = g.h),
      'secs', coalesce(x.secs, 0), 'study', coalesce(x.study, 0), 'answers', coalesce(x.answers, 0), 'wrong', coalesce(x.wrong, 0)) order by g.h)
    from generate_series(h0, h0 + interval '23 hours', interval '1 hour') g(h)
    left join (select h, sum(secs) filter (where subject = '') secs, sum(secs) filter (where subject <> '') study, sum(answers) answers, sum(wrong) wrong from b group by h) x on x.h = g.h);
end $$;

-- 4. The notes of the admin. The time of accounts deleted after this update stays in the totals.
create or replace function public.admin_notes() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d date := app.today(); begin
  perform app.need_admin();
  return (with who as (select id from app.profiles where role = 'student'),
    site as (select a.day, a.user_id, a.secs from app.activity a join who on who.id = a.user_id where a.secs > 0), study as (select s.day, s.user_id, s.secs from app.study s join who on who.id = s.user_id where s.secs > 0),
    came as (select user_id from site union select user_id from study union select e.user_id from app.events e join who on who.id = e.user_id where e.kind = 'in')
    select jsonb_build_object('users', (select count(*) from who), 'came', (select count(*) from came),
      'site', (select coalesce(sum(secs), 0) from site) + (select coalesce(sum(site), 0) from app.deletions), 'study', (select coalesce(sum(secs), 0) from study) + (select coalesce(sum(study), 0) from app.deletions),
      'live', jsonb_build_array((select coalesce(sum(secs), 0) from site), (select coalesce(sum(secs), 0) from study)), 'studied', (select count(distinct user_id) from study),
      'today', (select jsonb_build_array(coalesce(sum(secs), 0), count(distinct user_id)) from study where day = d), 'week', (select jsonb_build_array(coalesce(sum(secs), 0), count(distinct user_id)) from study where day > d - 7),
      'site_today', (select jsonb_build_array(coalesce(sum(secs), 0), count(distinct user_id)) from site where day = d), 'site_week', (select jsonb_build_array(coalesce(sum(secs), 0), count(distinct user_id)) from site where day > d - 7),
      'gone', (select coalesce(jsonb_agg(jsonb_build_object('u', username, 'at', at, 'total', total, 'study', study, 'site', site, 'from', created_at) order by at desc), '[]') from app.deletions)));
end $$;

-- 5. A year of days instead of 60, and the new tables in the backup.
CREATE OR REPLACE FUNCTION public.admin_days(p_days integer DEFAULT 14, p_admins boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d0 date := greatest(app.today() - least(greatest(p_days, 1), 366) + 1, case when p_days > 60 then date '2026-12-25' else '-infinity' end); t0 timestamptz := d0::timestamp at time zone 'Africa/Cairo'; begin
  perform app.need_admin();
  return (with
    who as (select id, created_at from app.profiles where role = 'student' or p_admins),
    came as (select distinct user_id, day from (
      select user_id, (at at time zone 'Africa/Cairo')::date as day from app.events where kind = 'in' and at >= t0
      union all select user_id, day from app.activity where day >= d0 union all select user_id, day from app.study where day >= d0) x join who on who.id = x.user_id),
    pay as (select user_id, pts, at at time zone 'Africa/Cairo' as at from app.points join who on who.id = user_id where at >= t0 and kind <> 'rank')
    select jsonb_build_object(
      'days', (select jsonb_agg(jsonb_build_object('day', g.d, 'users', (select count(*) from came where day = g.d), 'peak', (select jsonb_build_object('n', k.n, 'at', k.at) from app.peaks k where k.day = g.d and k.admins = p_admins),
          'new', (select count(*) from who where (created_at at time zone 'Africa/Cairo')::date = g.d),
          'secs', coalesce(a.secs, 0), 'study', (select coalesce(sum(s.secs), 0) from app.study s join who on who.id = s.user_id where s.day = g.d),
          'answers', coalesce(a.answers, 0), 'wrong', coalesce(a.wrong, 0), 'cards', coalesce(a.cards, 0),
          'exams', (select count(*) from app.exam_tries t join who on who.id = t.user_id where (t.done_at at time zone 'Africa/Cairo')::date = g.d),
          'games', (select count(*) from app.games t join who on who.id = t.user_id where (t.done_at at time zone 'Africa/Cairo')::date = g.d),
          'essays', (select count(*) from app.essay_tries t join who on who.id = t.user_id where t.state = 'done' and (t.at at time zone 'Africa/Cairo')::date = g.d),
          'pts', (select coalesce(sum(pts), 0) from pay where at::date = g.d)) order by g.d desc)
        from (select x::date d from generate_series(d0::timestamp, app.today()::timestamp, interval '1 day') x) g
        left join (select y.day, sum(y.secs) secs, sum(y.answers) answers, sum(y.wrong) wrong, sum(y.cards) cards from app.activity y join who on who.id = y.user_id where y.day >= d0 group by 1) a on a.day = g.d),
      'best', (select jsonb_build_object('n', k.n, 'at', k.at, 'from', (select min(day) from app.peaks)) from app.peaks k where k.admins = p_admins order by k.n desc, k.at limit 1), 'subjects', (select coalesce(jsonb_object_agg(k, v), '{}') from (select s.subject k, jsonb_build_object('secs', sum(s.secs), 'users', count(distinct s.user_id)) v from app.study s join who on who.id = s.user_id where s.day >= d0 group by 1) x),
      'hours', (select jsonb_agg((select count(distinct (user_id, at::date)) from pay where extract(hour from at) = h) order by h) from generate_series(0, 23) h)));
end $function$;

CREATE OR REPLACE FUNCTION app.dump()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('at', now(),
    'profiles', (select jsonb_agg(to_jsonb(x)) from app.profiles x),
    'card_states', (select jsonb_agg(to_jsonb(x)) from app.card_states x),
    'attempts', (select jsonb_agg(to_jsonb(x)) from app.attempts x),
    'points', (select jsonb_agg(to_jsonb(x)) from app.points x),
    'closed_days', (select jsonb_agg(to_jsonb(x)) from app.closed_days x), 'activity', (select jsonb_agg(to_jsonb(x)) from app.activity x), 'name_checks', (select jsonb_agg(to_jsonb(x)) from app.name_checks x), 'notices', (select jsonb_agg(to_jsonb(x)) from app.notices x), 'peaks', (select jsonb_agg(to_jsonb(x)) from app.peaks x), 'name_asks', (select jsonb_agg(to_jsonb(x)) from app.name_asks x), 'name_log', (select jsonb_agg(to_jsonb(x)) from app.name_log x), 'tickets', (select jsonb_agg(to_jsonb(x)) from app.tickets x), 'ticket_msgs', (select jsonb_agg(to_jsonb(x)) from app.ticket_msgs x), 'feedback', (select jsonb_agg(to_jsonb(x)) from app.feedback x), 'duels', (select jsonb_agg(to_jsonb(x)) from app.duels x), 'duel_plays', (select jsonb_agg(to_jsonb(x)) from app.duel_plays x), 'study', (select jsonb_agg(to_jsonb(x)) from app.study x),
    'deletions', (select jsonb_agg(to_jsonb(x)) from app.deletions x), 'easy_votes', (select jsonb_agg(to_jsonb(x)) from app.easy_votes x),
    'games', (select jsonb_agg(to_jsonb(x)) from app.games x),
    'essay_tries', (select jsonb_agg(to_jsonb(x)) from app.essay_tries x), 'exam_tries', (select jsonb_agg(to_jsonb(x)) from app.exam_tries x)) $function$;

revoke all on function public.easy_list(text), public.easy_rate(text, text, int), public.admin_weak(text, boolean), public.admin_hours(boolean), public.admin_notes() from public, anon, authenticated;
grant execute on function public.easy_list(text), public.easy_rate(text, text, int), public.admin_weak(text, boolean), public.admin_hours(boolean), public.admin_notes() to authenticated;
