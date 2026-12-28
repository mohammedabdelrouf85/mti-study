-- Badges on the student's profile, worked out every 10 minutes and kept in app.badges. Any page reads a student's badges with app.badges_of(user).
-- k: major (s = 'mis' or 'acc'), site_time, study_time, rate, streak, week (one holder each); done and fast (s = subject).
-- "done" is never taken back once earned. Admins are in none. No badge tells anyone what a student got wrong: others see the badge only, no number.
create table app.badges (
  user_id uuid not null references app.profiles on delete cascade,
  k text not null check (k in ('major', 'site_time', 'study_time', 'rate', 'streak', 'week', 'done', 'fast')),
  s text not null default '',
  secs int,                                   -- done: the counted study time in the subject when it was finished. "fast" is the smallest
  since timestamptz not null default now(),
  primary key (user_id, k, s)
);
alter table app.badges enable row level security;
revoke all on app.badges from public, anon, authenticated;

create function app.badge_need(p_k text) returns int language sql immutable set search_path = '' as $$
  select case p_k when 'site_time' then 3600 when 'study_time' then 3600 when 'rate' then 100 when 'streak' then 3 when 'week' then 7200
    when 'week_before' then 600 when 'done' then 60 end $$;   -- done: the share answered right the first time, so that tapping through does not count

-- the Saturday this week began, Cairo time
create function app.week_day() returns date language sql stable set search_path = '' as $$ select app.today() - ((extract(dow from app.today())::int + 1) % 7) $$;

-- every subject a student has finished 100%: every card rated and through its quiz, every question answered right at least once (the last answer),
-- and at least app.badge_need('done') percent of them right the first time
create function app.finished() returns table (user_id uuid, subject text) language sql stable security definer set search_path = '' as $$
  with nq as (select q.subject, count(*) n from app.questions q group by 1), nc as (select c.subject, count(*) n from app.cards c group by 1),
    q as (select a.user_id, q.subject, count(*) filter (where a.last_ok) ok, count(*) filter (where a.first_ok) first from app.attempts a join app.questions q on q.id = a.q_id group by 1, 2),
    c as (select x.user_id, c.subject, count(*) n from app.card_states x join app.cards c on c.id = x.card_id where not x.waiting group by 1, 2)
  select q.user_id, q.subject from q join nq on nq.subject = q.subject join nc on nc.subject = q.subject join c on c.user_id = q.user_id and c.subject = q.subject
  where q.ok = nq.n and c.n = nc.n and q.first * 100 >= nq.n * app.badge_need('done') $$;

create function app.refresh_badges() returns void language plpgsql security definer set search_path = '' as $$
declare w date := app.week_day(); begin
  perform pg_advisory_xact_lock(hashtext('badges'));
  delete from app.badges b using app.profiles p where p.id = b.user_id and p.role = 'admin';

  insert into app.badges (user_id, k, s, secs)
    select f.user_id, 'done', f.subject, (select coalesce(sum(t.counted), 0) from app.study t where t.user_id = f.user_id and t.subject = f.subject)
    from app.finished() f join app.profiles p on p.id = f.user_id and p.role <> 'admin'
    on conflict do nothing;

  with p as (select id, total, created_at, major from app.profiles where role <> 'admin'),
  -- v: what is compared. Ties go to the higher total, then the older account
  c as (
    select 'major'::text k, m.s, p.id, x.v::numeric v from p cross join (values ('mis'), ('acc')) m(s)
      cross join lateral (select sum(i.pts) v from app.points_in(p.id, '-infinity', 'infinity') i where i.subject is not null and app.major_of(i.subject) = m.s) x
      where x.v > 0 and coalesce(p.major, m.s) = m.s
    union all
    select 'site_time', '', p.id, x.v from p join (
        select user_id, sum(greatest(coalesce(a.secs, 0), coalesce(t.secs, 0))) v
        from app.activity a full join (select user_id, day, sum(secs) secs from app.study group by 1, 2) t using (user_id, day) group by 1) x on x.user_id = p.id
      where x.v >= app.badge_need('site_time')
    union all
    select 'study_time', '', p.id, x.v from p join (select user_id, sum(counted) v from app.study group by 1) x on x.user_id = p.id where x.v >= app.badge_need('study_time')
    union all
    select 'rate', '', p.id, x.v from p join (select user_id, avg(first_ok::int) v from app.attempts group by 1 having count(*) >= app.badge_need('rate')) x on x.user_id = p.id
    union all
    select 'streak', '', p.id, x.v from p cross join lateral (select app.best_streak(p.id) v) x where x.v >= app.badge_need('streak')
    union all
    -- the star of the week: the last full week against the one before it, in counted study time
    select 'week', '', p.id, x.now - x.before from p join (
        select user_id, coalesce(sum(counted) filter (where day >= w - 7), 0) now, coalesce(sum(counted) filter (where day < w - 7), 0) before
        from app.study where day >= w - 14 and day < w group by 1) x on x.user_id = p.id
      where x.now >= app.badge_need('week') and x.before >= app.badge_need('week_before') and x.now > x.before
    union all
    select 'fast', b.s, p.id, -b.secs from p join app.badges b on b.user_id = p.id and b.k = 'done'
  ),
  win as (select distinct on (c.k, c.s) c.k, c.s, c.id from c join p on p.id = c.id order by c.k, c.s, c.v desc, p.total desc, p.created_at, c.id),
  gone as (delete from app.badges b where b.k <> 'done' and not exists (select 1 from win where win.id = b.user_id and win.k = b.k and win.s = b.s))
  insert into app.badges (user_id, k, s) select id, k, s from win on conflict do nothing;
end $$;

-- for any page: a student's badges, [{k, s}]
create function app.badges_of(p_user uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('k', k, 's', s) order by array_position(array['fast', 'done', 'week', 'major', 'rate', 'study_time', 'site_time', 'streak'], k), s), '[]')
  from app.badges where user_id = p_user $$;

-- the badges on a profile. The owner also gets how far they are from each
create function public.badges(p_name text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); f app.profiles; o jsonb; begin
  if p_name is null or p_name = p.username then f := p;
  else select * into f from app.profiles x where app.shown(x.id, x.username, x.name_state, p.id) = p_name order by x.created_at limit 1; end if;
  if f.id is null then raise exception 'no_student'; end if;
  o := jsonb_build_object('list', app.badges_of(f.id));
  if f.id <> p.id or p.role = 'admin' then return o; end if;
  return o || jsonb_build_object('mine', (select jsonb_build_object(
    'site', (select coalesce(sum(greatest(coalesce(a.secs, 0), coalesce(t.secs, 0))), 0) from (select day, secs from app.activity where user_id = p.id) a
        full join (select day, sum(secs) secs from app.study where user_id = p.id group by 1) t using (day)),
    'study', (select coalesce(sum(counted), 0) from app.study where user_id = p.id),
    'answered', count(*), 'rate', coalesce(round(100 * avg(first_ok::int)), 0),
    'streak', app.best_streak(p.id),
    'week', (select coalesce(sum(counted), 0) from app.study where user_id = p.id and day >= app.week_day()),
    'need', jsonb_build_object('site', app.badge_need('site_time'), 'study', app.badge_need('study_time'), 'rate', app.badge_need('rate'),
      'streak', app.badge_need('streak'), 'week', app.badge_need('week'), 'done', app.badge_need('done'))) from app.attempts where user_id = p.id));
end $$;

revoke all on function app.badge_need(text), app.week_day(), app.finished(), app.refresh_badges(), app.badges_of(uuid), public.badges(text) from public, anon, authenticated;
grant execute on function public.badges(text) to authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('badges', '*/10 * * * *', 'select app.refresh_badges()'); end if;
end $$;
select app.refresh_badges();
