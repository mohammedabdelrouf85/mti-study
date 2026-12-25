-- The student's own progress page: the last hour, 3 hours and 6 hours, and today against yesterday.
-- Points, exams, games and essays keep the moment they happened, so any window of them is exact. Study time, answers and
-- cards were kept by day only, so from now on they are also counted by the minute, for the last 2 days.

create table app.pulse (
  user_id uuid not null references app.profiles on delete cascade,
  at timestamptz not null,                                       -- the start of the minute
  subject text not null default '',                              -- '' is time on the site, in any page
  secs int not null default 0, answers int not null default 0, wrong int not null default 0, cards int not null default 0,
  primary key (user_id, at, subject)
);
alter table app.pulse enable row level security;
revoke all on app.pulse from public, anon, authenticated;

create function app.beat(p_user uuid, p_subject text, p_secs int, p_answers int, p_wrong int, p_cards int) returns void language plpgsql security definer set search_path = '' as $$ begin
  if p_user is null or p_subject is null then return; end if;
  insert into app.pulse as b (user_id, at, subject, secs, answers, wrong, cards) values (p_user, date_trunc('minute', now()), p_subject, p_secs, p_answers, p_wrong, p_cards)
    on conflict (user_id, at, subject) do update set secs = b.secs + excluded.secs, answers = b.answers + excluded.answers, wrong = b.wrong + excluded.wrong, cards = b.cards + excluded.cards;
  if p_subject = '' then delete from app.pulse where user_id = p_user and at < now() - interval '2 days'; end if;
end $$;

-- the same moments that app.study and app.activity count, seen where they are written
create function app.beat_time() returns trigger language plpgsql security definer set search_path = '' as $$
declare s int := new.secs - case when tg_op = 'UPDATE' then old.secs else 0 end; begin
  if s > 0 then perform app.beat(new.user_id, case when tg_table_name = 'study' then to_jsonb(new) ->> 'subject' else '' end, s, 0, 0, 0); end if;
  return null;
end $$;
create trigger beat after insert or update of secs on app.study for each row execute function app.beat_time();
create trigger beat after insert or update of secs on app.activity for each row execute function app.beat_time();

create function app.beat_answer() returns trigger language plpgsql security definer set search_path = '' as $$
declare n int := new.asks - case when tg_op = 'UPDATE' then old.asks else 0 end; w int := new.misses - case when tg_op = 'UPDATE' then old.misses else 0 end; begin
  if n > 0 then perform app.beat(new.user_id, (select subject from app.questions where id = new.q_id), 0, n, greatest(w, 0), 0); end if;
  return null;
end $$;
create trigger beat after insert or update on app.attempts for each row execute function app.beat_answer();

create function app.beat_card() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if tg_op = 'UPDATE' then if new.updated_at = old.updated_at then return null; end if; end if;
  perform app.count_day(new.user_id, 0, 0, 0, 1);
  perform app.beat(new.user_id, (select subject from app.cards where id = new.card_id), 0, 0, 0, 1);
  return null;
end $$;
create trigger beat after insert or update on app.card_states for each row execute function app.beat_card();
-- count_card (0011) added to the day by itself, and counted a card that was rated again twice: "insert .. on conflict do update"
-- runs the insert trigger and then the update one. The day is now counted above, after the row is written, so once.
create or replace function app.count_card() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if tg_op = 'INSERT' then new.misses := (not new.known)::int;
  elsif new.updated_at <> old.updated_at then new.asks := old.asks + 1; new.misses := old.misses + (not new.known)::int;
  elsif old.known and not new.known then new.misses := old.misses + 1; end if;   -- its quiz question was answered wrong
  return new;
end $$;
-- Counting began on 25 December 2026 with asks = 1 for every card, so on that day the extra ones are exactly asks - 1.
update app.activity a set cards = greatest(a.cards - x.n, 0) from (select user_id, sum(asks - 1)::int n from app.card_states group by 1) x
  where x.user_id = a.user_id and a.day = app.today() and app.today() = date '2026-12-25';

create function app.beat_play() returns trigger language plpgsql security definer set search_path = '' as $$
declare u uuid; k text; begin
  if tg_table_name = 'game_items' then select user_id, subject into u, k from app.games where id = new.game_id;
  else select t.user_id, e.subject into u, k from app.exam_tries t join app.exams e on e.id = t.exam_id where t.id = new.try_id and e.kind = 'top'; end if;
  perform app.beat(u, k, 0, 1, (not new.ok)::int, 0);
  return null;
end $$;
create trigger beat after update of choice on app.game_items for each row when (old.choice is null and new.choice >= 0) execute function app.beat_play();
create trigger beat after update of choice on app.exam_items for each row when (old.choice is null and new.choice >= 0) execute function app.beat_play();

-- when the counting by the minute began. The page says so instead of showing an older window as if it were empty
do $$ begin execute format('create function app.pulse_from() returns timestamptz language sql immutable set search_path = '''' as $f$ select %L::timestamptz $f$', date_trunc('minute', now()) + interval '1 minute'); end $$;

-- every point of a window with its subject. Time, days in a row and the daily top 10 belong to no subject, so they come out as null
create function app.points_in(p_user uuid, p_from timestamptz, p_to timestamptz) returns table (subject text, kind text, pts int, at timestamptz) language sql stable security definer set search_path = '' as $$
  select x.subject, p.kind, p.pts::int, p.at from app.points p left join lateral (
      select c.subject from app.cards c where p.kind = 'card' and c.id = p.ref
      union all select q.subject from app.questions q where p.kind not in ('card', 'game', 'exam', 'top', 'essay', 'time', 'streak', 'rank') and q.id = p.ref
      union all select g.subject from app.games g where p.kind = 'game' and g.user_id = p_user and g.id::text = p.ref
      union all select e.subject from app.exams e where p.kind in ('exam', 'top') and e.id = p.ref
      union all select s.key from app.subjects s where p.kind = 'essay' and s.key = split_part(p.ref, ':', 1)) x on true
  where p.user_id = p_user and p.at >= p_from and p.at < p_to $$;
create or replace function app.points_by(p_user uuid) returns table (subject text, kind text, pts int) language sql stable security definer set search_path = '' as $$
  select subject, kind, sum(pts)::int from app.points_in(p_user, '-infinity', 'infinity') group by 1, 2 $$;

-- the totals of one window. p_day is given for a whole day, whose time, answers and cards come from the daily counts
create function app.window_sum(p_user uuid, p_from timestamptz, p_to timestamptz, p_day date default null) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('from', p_from,
      'pts', (select coalesce(sum(pts), 0) from app.points where user_id = p_user and at >= p_from and at < p_to),
      'exams', (select count(*) from app.exam_tries where user_id = p_user and done_at >= p_from and done_at < p_to),
      'games', (select count(*) from app.games where user_id = p_user and done_at >= p_from and done_at < p_to),
      'essays', (select count(*) from app.essay_tries where user_id = p_user and state = 'done' and at >= p_from and at < p_to))
    || case when p_day is null then (select jsonb_build_object('site', greatest(coalesce(sum(secs) filter (where subject = ''), 0), coalesce(sum(secs) filter (where subject <> ''), 0)),
        'study', coalesce(sum(secs) filter (where subject <> ''), 0), 'answers', coalesce(sum(answers), 0), 'wrong', coalesce(sum(wrong), 0), 'cards', coalesce(sum(cards), 0))
        from app.pulse where user_id = p_user and at >= p_from and at < p_to)
      else (select jsonb_build_object('site', greatest(coalesce(max(a.secs), 0), s.n), 'study', s.n, 'answers', coalesce(max(a.answers), 0), 'wrong', coalesce(max(a.wrong), 0), 'cards', coalesce(max(a.cards), 0))
        from (select coalesce(sum(secs), 0)::int n from app.study where user_id = p_user and day = p_day) s left join app.activity a on a.user_id = p_user and a.day = p_day group by s.n) end $$;

-- A window in full: its totals, the window before it, every subject, what the points came from, and the chart.
create function app.window_full(p_user uuid, p_from timestamptz, p_step int, p_bars int, p_day date default null) returns jsonb language sql stable security definer set search_path = '' as $$
  with pay as materialized (select * from app.points_in(p_user, p_from, 'infinity')),
    b as materialized (select * from app.pulse where user_id = p_user and at >= p_from),
    sub as (select subject, sum(pts)::int pts, 0 secs, 0 answers, 0 wrong, 0 cards from pay where subject is not null group by 1
      union all select subject, 0, case when p_day is null then sum(secs)::int else 0 end, sum(answers)::int, sum(wrong)::int, sum(cards)::int from b where subject <> '' group by 1
      union all select subject, 0, secs, 0, 0, 0 from app.study where user_id = p_user and day = p_day),
    bar as (select least(floor(extract(epoch from at - p_from) / p_step), p_bars - 1)::int i, pts, 0 secs, 0 answers from pay
      union all select least(floor(extract(epoch from at - p_from) / p_step), p_bars - 1)::int, 0, secs, answers from b where subject <> '')
  select app.window_sum(p_user, p_from, 'infinity', p_day) || jsonb_build_object('step', p_step,
    'prev', case when p_day is null then app.window_sum(p_user, p_from - make_interval(secs => p_step * p_bars), p_from) else app.window_sum(p_user, (p_day - 1)::timestamp at time zone 'Africa/Cairo', p_from, p_day - 1) end,
    'subs', (select coalesce(jsonb_object_agg(subject, v), '{}') from (select subject, jsonb_build_object('pts', sum(pts), 'secs', sum(secs), 'answers', sum(answers), 'wrong', sum(wrong), 'cards', sum(cards)) v from sub group by 1) x),
    'kinds', (select coalesce(jsonb_agg(jsonb_build_object('k', kind, 'n', n, 'pts', pts) order by pts desc, kind), '[]') from (select kind, count(*) n, sum(pts) pts from pay group by 1) x),
    'bars', (select jsonb_agg(jsonb_build_array(coalesce(x.pts, 0), coalesce(x.secs, 0), coalesce(x.answers, 0)) order by g) from generate_series(0, p_bars - 1) g left join (select i, sum(pts) pts, sum(secs) secs, sum(answers) answers from bar group by 1) x on x.i = g)) $$;

-- It takes no name on purpose: it always answers about the student who asks, and no one else can read it, admins included.
create function public.my_progress() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); m timestamptz := date_trunc('minute', now()) + interval '1 minute'; begin
  return jsonb_build_object('now', now(), 'since', app.pulse_from(),
    -- what yesterday had reached by this time of the day
    'then', (select coalesce(sum(pts), 0) from app.points where user_id = p.id and at >= (app.today() - 1)::timestamp at time zone 'Africa/Cairo' and at < ((now() at time zone 'Africa/Cairo') - interval '1 day') at time zone 'Africa/Cairo'),
    'h1', app.window_full(p.id, m - interval '1 hour', 300, 12), 'h3', app.window_full(p.id, m - interval '3 hours', 900, 12),
    'h6', app.window_full(p.id, m - interval '6 hours', 1800, 12), 'day', app.window_full(p.id, app.day_start(), 3600, 24, app.today()));
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.my_progress() from public, anon, authenticated;
grant execute on function public.my_progress() to authenticated;
