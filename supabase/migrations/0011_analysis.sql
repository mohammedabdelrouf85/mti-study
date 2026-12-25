-- What the site keeps for the analysis page: how often a question was answered and missed, and what every student did each day.

-- asks and misses count real answers only. A question left blank in an exam, or missed in the game, adds nothing here.
alter table app.attempts add column asks int not null default 0, add column misses int not null default 0;
update app.attempts set asks = tries, misses = (not first_ok)::int + (tries > 1 and not last_ok)::int;
alter table app.card_states add column asks int not null default 1, add column misses int not null default 0;
update app.card_states set misses = (not known)::int;

create table app.activity (
  user_id uuid not null references app.profiles on delete cascade, day date not null,
  secs int not null default 0,      -- time on the site, in any page
  answers int not null default 0, wrong int not null default 0, cards int not null default 0,
  primary key (user_id, day)
);
create index on app.activity (day);
alter table app.activity enable row level security;
revoke all on app.activity from public, anon, authenticated;
-- the days before this: study time, first answers and the last rating of every card are all that was kept
insert into app.activity (user_id, day, secs, answers, wrong, cards)
  select user_id, day, sum(secs), sum(answers), sum(wrong), sum(cards) from (
    select user_id, day, secs, 0 answers, 0 wrong, 0 cards from app.study
    union all select user_id, (at at time zone 'Africa/Cairo')::date, 0, asks, misses, 0 from app.attempts
    union all select user_id, (updated_at at time zone 'Africa/Cairo')::date, 0, 0, 0, 1 from app.card_states) x group by 1, 2;

create function app.count_day(p_user uuid, p_secs int, p_answers int, p_wrong int, p_cards int) returns void language sql security definer set search_path = '' as $$
  insert into app.activity as a (user_id, day, secs, answers, wrong, cards) values (p_user, app.today(), p_secs, p_answers, p_wrong, p_cards)
    on conflict (user_id, day) do update set secs = least(a.secs + excluded.secs, 86400), answers = a.answers + excluded.answers, wrong = a.wrong + excluded.wrong, cards = a.cards + excluded.cards $$;

-- The page reports about once a minute while it is in use, so a short gap between two reports is time on the site.
create function app.count_time() returns trigger language plpgsql security definer set search_path = '' as $$
declare s numeric := extract(epoch from new.last_seen - old.last_seen); begin
  if s >= 1 and s <= 130 then perform app.count_day(new.id, s::int, 0, 0, 0); end if;
  return null;
end $$;
create trigger count_time after update of last_seen on app.profiles for each row when (new.last_seen > old.last_seen) execute function app.count_time();

create function app.count_card() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if tg_op = 'INSERT' then new.misses := (not new.known)::int; perform app.count_day(new.user_id, 0, 0, 0, 1);
  elsif new.updated_at <> old.updated_at then new.asks := old.asks + 1; new.misses := old.misses + (not new.known)::int; perform app.count_day(new.user_id, 0, 0, 0, 1);
  elsif old.known and not new.known then new.misses := old.misses + 1; end if;   -- its quiz question was answered wrong
  return new;
end $$;
create trigger count_card before insert or update on app.card_states for each row execute function app.count_card();

-- answers in the game and in top exams do not pass through record_answer
create function app.count_play() returns trigger language plpgsql security definer set search_path = '' as $$
declare u uuid; begin
  if tg_table_name = 'game_items' then select user_id into u from app.games where id = new.game_id;
  else select t.user_id into u from app.exam_tries t join app.exams e on e.id = t.exam_id where t.id = new.try_id and e.kind = 'top'; end if;
  if u is not null then perform app.count_day(u, 0, 1, (not new.ok)::int, 0); end if;
  return null;
end $$;
create trigger count_play after update of choice on app.game_items for each row when (old.choice is null and new.choice >= 0) execute function app.count_play();
create trigger count_play after update of choice on app.exam_items for each row when (old.choice is null and new.choice >= 0) execute function app.count_play();

do $$ declare a text; b text; begin
  a := pg_get_functiondef('app.record_answer(uuid, app.questions, boolean)'::regprocedure);
  b := replace(a, 'insert into app.attempts (user_id, q_id, first_ok, last_ok) values (p_user, p_q.id, p_ok, p_ok)', 'perform app.count_day(p_user, 0, 1, (not p_ok)::int, 0);
  insert into app.attempts (user_id, q_id, first_ok, last_ok, asks, misses) values (p_user, p_q.id, p_ok, p_ok, 1, (not p_ok)::int)'); if a = b then raise exception 'first answer'; end if; a := b;
  b := replace(a, 'tries = tries + 1,', 'tries = tries + 1, asks = asks + 1, misses = misses + (not p_ok)::int,'); if a = b then raise exception 'next answer'; end if; execute b;
  a := pg_get_functiondef('app.dump()'::regprocedure);
  b := replace(a, '''study'',', '''activity'', (select jsonb_agg(to_jsonb(x)) from app.activity x), ''study'','); if a = b then raise exception 'dump'; end if; execute b;
end $$;

-- For admins only: what the students get wrong most, for one subject or for all of them.
-- Students are counted once for a question, however many times they met it. Admins are left out unless p_admins is true.
create function public.admin_analysis(p_subject text default null, p_admins boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (with
    who as (select id from app.profiles where role = 'student' or p_admins),
    qs as (select id, subject, topic, data, ans, why from app.questions where p_subject is null or subject = p_subject
      union all select id, subject, topic, data, ans, why from app.top_questions where p_subject is null or subject = p_subject),
    met as (   -- pick: the option that was chosen, as numbered in the question. blank: no answer, or the time ran out
      select 'mcq' kind, a.q_id, a.user_id, a.misses > 0 missed, not a.last_ok still, false blank, null::int pick, a.asks asks, a.misses misses from app.attempts a join who on who.id = a.user_id where a.asks > 0
      union all select e.kind, i.q_id, t.user_id, not i.ok, null, coalesce(i.choice, -1) < 0, case when i.choice >= 0 then i.mix[i.choice + 1]::int end, 1, (not i.ok)::int
        from app.exam_tries t join who on who.id = t.user_id join app.exams e on e.id = t.exam_id join app.exam_items i on i.try_id = t.id where t.done_at is not null
      union all select 'game', i.q_id, g.user_id, not i.ok, null, i.choice < 0, case when i.choice >= 0 then i.choice::int end, 1, (not i.ok)::int
        from app.games g join who on who.id = g.user_id join app.game_items i on i.game_id = g.id where i.choice is not null),
    per as (select m.kind, m.q_id, sum(m.asks)::int asks, sum(m.misses)::int misses, count(distinct m.user_id)::int n, (count(distinct m.user_id) filter (where m.missed))::int missed, (count(distinct m.user_id) filter (where m.still))::int still,
        (count(distinct m.user_id) filter (where m.blank))::int blank, mode() within group (order by m.pick) filter (where m.missed) pick
      from met m join qs on qs.id = m.q_id group by 1, 2),
    ranked as (select p.*, row_number() over (partition by kind order by missed desc, misses desc, misses::numeric / asks desc, q_id) r from per p where missed > 0),
    lists as (select kind, jsonb_agg(jsonb_build_object('id', r.q_id, 's', q.subject, 't', q.topic, 'n', r.n, 'missed', r.missed, 'asks', r.asks, 'misses', r.misses, 'still', r.still, 'blank', r.blank,
        'q', q.data -> 'q', 'code', q.data -> 'code', 'right', q.data -> 'o' -> q.ans::int, 'pick', q.data -> 'o' -> r.pick, 'why', q.why) order by r.r) l
      from ranked r join qs q on q.id = r.q_id where r.r <= 50 group by kind),
    cards as (select c.id, c.subject, c.topic, c.data, count(*)::int n, (count(*) filter (where s.misses > 0))::int missed, (count(*) filter (where not s.known))::int still, sum(s.asks)::int asks, sum(s.misses)::int misses
      from app.card_states s join who on who.id = s.user_id join app.cards c on c.id = s.card_id where p_subject is null or c.subject = p_subject group by c.id),
    papers as (select e.id, e.subject, e.kind, e.n no, count(*)::int tries, count(distinct t.user_id)::int n, round(avg(t.pct))::int pct, min(t.pct)::int low, (count(*) filter (where t.pct < 50))::int failed
      from app.exam_tries t join who on who.id = t.user_id join app.exams e on e.id = t.exam_id where t.done_at is not null and (p_subject is null or e.subject = p_subject) group by e.id),
    essays as (select e.id, e.subject, e.w -> 'q' q, count(*)::int tries, count(distinct t.user_id)::int n, round(avg(t.score), 1) score
      from app.essay_tries t join who on who.id = t.user_id join app.essays e on e.id = t.essay_id where t.state = 'done' and (p_subject is null or e.subject = p_subject) group by e.id, e.subject, e.w),
    topics as (select q.subject, q.topic, sum(a.asks)::int n, sum(a.misses)::int missed
      from app.attempts a join who on who.id = a.user_id join app.questions q on q.id = a.q_id where a.asks > 0 and (p_subject is null or q.subject = p_subject) group by 1, 2)
    select jsonb_build_object(
      'users', (select count(*) from who), 'active', (select count(distinct user_id) from met join qs on qs.id = met.q_id),
      'answers', (select coalesce(sum(n), 0) from topics), 'missed', (select coalesce(sum(missed), 0) from topics),
      'names', (select coalesce(jsonb_object_agg(key, extra -> 'topics'), '{}') from app.subjects where p_subject is null or key = p_subject),
      'topics', (select coalesce(jsonb_agg(jsonb_build_object('s', subject, 't', topic, 'n', n, 'missed', missed) order by missed::numeric / n desc, missed desc), '[]') from topics where missed > 0),
      'mcq', '[]'::jsonb, 'full', '[]'::jsonb, 'top', '[]'::jsonb, 'game', '[]'::jsonb,
      'cards', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 's', subject, 't', topic, 'n', n, 'missed', missed, 'still', still, 'asks', asks, 'misses', misses, 'q', data -> 'q' -> 0, 'a', data -> 'a' -> 0) order by missed desc, misses desc, id), '[]')
        from (select * from cards where missed > 0 order by missed desc, misses desc, id limit 50) x),
      'papers', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 's', subject, 'kind', kind, 'no', no, 'n', n, 'tries', tries, 'pct', pct, 'low', low, 'failed', failed) order by pct, tries desc, id), '[]') from papers),
      'essays', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 's', subject, 'q', q -> 0, 'n', n, 'tries', tries, 'score', score) order by score, n desc, id), '[]') from (select * from essays order by score, n desc, id limit 50) x)
    ) || coalesce((select jsonb_object_agg(kind, l) from lists), '{}'));
end $$;

-- every day of the last p_days, also the empty ones
create function public.admin_days(p_days int default 14, p_admins boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d0 date := app.today() - least(greatest(p_days, 1), 60) + 1; t0 timestamptz := d0::timestamp at time zone 'Africa/Cairo'; begin
  perform app.need_admin();
  return (with
    who as (select id, created_at from app.profiles where role = 'student' or p_admins),
    came as (select distinct user_id, day from (
      select user_id, (at at time zone 'Africa/Cairo')::date as day from app.events where kind = 'in' and at >= t0
      union all select user_id, day from app.activity where day >= d0 union all select user_id, day from app.study where day >= d0) x join who on who.id = x.user_id),
    pay as (select user_id, pts, at at time zone 'Africa/Cairo' as at from app.points join who on who.id = user_id where at >= t0 and kind <> 'rank')
    select jsonb_build_object(
      'days', (select jsonb_agg(jsonb_build_object('day', g.d, 'users', (select count(*) from came where day = g.d),
          'new', (select count(*) from who where (created_at at time zone 'Africa/Cairo')::date = g.d),
          'secs', coalesce(a.secs, 0), 'study', (select coalesce(sum(s.secs), 0) from app.study s join who on who.id = s.user_id where s.day = g.d),
          'answers', coalesce(a.answers, 0), 'wrong', coalesce(a.wrong, 0), 'cards', coalesce(a.cards, 0),
          'exams', (select count(*) from app.exam_tries t join who on who.id = t.user_id where (t.done_at at time zone 'Africa/Cairo')::date = g.d),
          'games', (select count(*) from app.games t join who on who.id = t.user_id where (t.done_at at time zone 'Africa/Cairo')::date = g.d),
          'essays', (select count(*) from app.essay_tries t join who on who.id = t.user_id where t.state = 'done' and (t.at at time zone 'Africa/Cairo')::date = g.d),
          'pts', (select coalesce(sum(pts), 0) from pay where at::date = g.d)) order by g.d desc)
        from (select x::date d from generate_series(d0::timestamp, app.today()::timestamp, interval '1 day') x) g
        left join (select y.day, sum(y.secs) secs, sum(y.answers) answers, sum(y.wrong) wrong, sum(y.cards) cards from app.activity y join who on who.id = y.user_id where y.day >= d0 group by 1) a on a.day = g.d),
      'subjects', (select coalesce(jsonb_object_agg(k, v), '{}') from (select s.subject k, jsonb_build_object('secs', sum(s.secs), 'users', count(distinct s.user_id)) v from app.study s join who on who.id = s.user_id where s.day >= d0 group by 1) x),
      'hours', (select jsonb_agg((select count(distinct (user_id, at::date)) from pay where extract(hour from at) = h) order by h) from generate_series(0, 23) h)));
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.admin_analysis(text, boolean), public.admin_days(int, boolean) from public, anon, authenticated;
grant execute on function public.admin_analysis(text, boolean), public.admin_days(int, boolean) to authenticated;
