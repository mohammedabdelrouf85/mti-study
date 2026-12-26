-- The study data of a deleted account stays, for the admin only: time, points, answers, cards, exams, games, essays, challenges, sign-ins and the place it had.
-- Copied to app.gone_* at the moment of deletion, whoever deletes it. The login, email, password, phone, messages, ratings and old names go for good, and the
-- live tables that the students' pages read are emptied as before, so no student sees the account again. Accounts deleted before this are as they were.

create table app.gone_profiles (id uuid primary key, username text not null, role text not null, gender text, device text, major text, total int not null, created_at timestamptz not null, last_seen timestamptz not null,
  gone_at timestamptz not null default now(), self boolean not null, rank int, people int);
do $$ declare t text; begin
  foreach t in array array['study', 'activity', 'points', 'attempts', 'card_states', 'events', 'quizzes', 'quiz_items', 'exam_tries', 'exam_items', 'games', 'game_items', 'essay_tries', 'easy_votes', 'duels', 'duel_plays', 'duel_items'] loop
    execute format('create table app.gone_%1$s (like app.%1$s)', t);
    execute format('create index on app.gone_%s (%s)', t, case t when 'quiz_items' then 'quiz_id' when 'exam_items' then 'try_id' when 'game_items' then 'game_id' when 'duels' then 'id' else 'user_id' end);
  end loop;
  foreach t in array array['profiles', 'study', 'activity', 'points', 'attempts', 'card_states', 'events', 'quizzes', 'quiz_items', 'exam_tries', 'exam_items', 'games', 'game_items', 'essay_tries', 'easy_votes', 'duels', 'duel_plays', 'duel_items'] loop
    execute format('alter table app.gone_%s enable row level security', t); execute format('revoke all on app.gone_%s from public, anon, authenticated', t);
  end loop; end $$;

-- live and deleted together, for the admin's functions
create view app.all_profiles as
  select id, username, role, gender, device, total, created_at, last_seen, null::timestamptz gone_at, null::boolean self, null::int rank, null::int people from app.profiles
  union all select id, username, role, gender, device, total, created_at, last_seen, gone_at, self, rank, people from app.gone_profiles;
do $$ declare t text; c text; begin
  foreach t in array array['study', 'activity', 'points', 'attempts', 'card_states', 'events', 'quizzes', 'exam_tries', 'exam_items', 'games', 'game_items', 'essay_tries', 'easy_votes', 'duel_plays'] loop
    select string_agg(quote_ident(attname), ', ' order by attnum) into c from pg_attribute where attrelid = ('app.' || t)::regclass and attnum > 0 and not attisdropped;
    execute format('create view app.all_%1$s as select %2$s from app.%1$s union all select %2$s from app.gone_%1$s', t, c); execute format('revoke all on app.all_%s from public, anon, authenticated', t);
  end loop; end $$;
revoke all on app.all_profiles from public, anon, authenticated;

alter table app.deletions add column user_id uuid, add column self boolean;   -- user_id: its data was kept. Empty for the accounts deleted before this
create function app.keep_gone() returns trigger language plpgsql security definer set search_path = '' as $$
declare t text; own boolean := coalesce(auth.uid() = old.id, false); q text := 'insert into app.gone_%1$s select y.* from app.%1$s x cross join lateral jsonb_populate_record(null::app.gone_%1$s, to_jsonb(x)) y where '; begin
  insert into app.gone_profiles (id, username, role, gender, device, major, total, created_at, last_seen, self, rank, people)
    values (old.id, old.username, old.role, old.gender, old.device, old.major, old.total, old.created_at, old.last_seen, own, (select count(*) + 1 from app.profiles where total > old.total), (select count(*) from app.profiles));
  foreach t in array array['study', 'activity', 'points', 'attempts', 'card_states', 'events', 'quizzes', 'exam_tries', 'games', 'essay_tries', 'easy_votes'] loop execute format(q || 'x.user_id = $1', t) using old.id; end loop;
  execute format(q || 'x.quiz_id in (select id from app.quizzes where user_id = $1)', 'quiz_items') using old.id;
  execute format(q || 'x.try_id in (select id from app.exam_tries where user_id = $1)', 'exam_items') using old.id;
  execute format(q || 'x.game_id in (select id from app.games where user_id = $1)', 'game_items') using old.id;
  -- a challenge goes with either of its two students, so both sides of it are kept
  execute format(q || '$1 in (x.a, x.b)', 'duels') using old.id;
  foreach t in array array['duel_plays', 'duel_items'] loop execute format(q || 'x.duel_id in (select id from app.duels where $1 in (a, b))', t) using old.id; end loop;
  insert into app.deletions (username, total, study, site, created_at, user_id, self) values (old.username, old.total,
    (select coalesce(sum(secs), 0) from app.study where user_id = old.id), (select coalesce(sum(secs), 0) from app.activity where user_id = old.id), old.created_at, old.id, own);
  return old;
end $$;
create trigger keep_gone before delete on app.profiles for each row execute function app.keep_gone();
create or replace function public.delete_me() returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if p.role = 'admin' then raise exception 'admin_account'; end if;
  delete from auth.users where id = p.id;   -- the trigger above keeps the study data
end $$;

-- the admin's numbers read both. Each change must find its place, or nothing is applied
do $$ declare f regprocedure; a text; b text; r text[]; begin
  foreach f in array array['app.daily(boolean)', 'public.admin_totals(boolean)', 'public.admin_people(text, boolean)', 'public.admin_days(int, boolean)', 'public.admin_times(int, boolean)', 'public.admin_weak(text, boolean)', 'public.admin_analysis(text, boolean)', 'public.admin_notes()']::regprocedure[] loop
    a := pg_get_functiondef(f); b := regexp_replace(a, '\mapp\.(profiles|study|activity|points|attempts|card_states|events|quizzes|exam_tries|exam_items|games|game_items|essay_tries|easy_votes|duel_plays)\M', 'app.all_\1', 'g');
    if a = b then raise exception 'no table in %', f; end if;
    for r in select array[x.p, x.q] from (values
      ('public.admin_totals(boolean)', $r$last_seen > now() - interval '2 minutes' as live,$r$, $r$gone_at is null and last_seen > now() - interval '2 minutes' as live, gone_at is not null as gone,$r$),
      ('public.admin_totals(boolean)', $r$count(who.id) n,$r$, $r$count(who.id) filter (where not who.gone) n,$r$),
      ('public.admin_totals(boolean)', $r$jsonb_build_object('u', u, 'pts', pts)$r$, $r$jsonb_build_object('u', u, 'gone', gone, 'pts', pts)$r$),
      ('public.admin_totals(boolean)', $r$select who.u, sum(d.pts) pts from$r$, $r$select who.u, who.gone, sum(d.pts) pts from$r$),
      ('public.admin_totals(boolean)', $r$group by 1 having sum(d.pts) > 0 order by 2 desc, 1 limit 10$r$, $r$group by who.id, who.u, who.gone having sum(d.pts) > 0 order by 3 desc, 1 limit 10$r$),
      ('public.admin_totals(boolean)', $r$'u', u, 'n', total$r$, $r$'u', u, 'gone', gone, 'n', total$r$),
      ('public.admin_totals(boolean)', $r$'u', who.u,$r$, $r$'u', who.u, 'gone', who.gone,$r$),
      ('public.admin_totals(boolean)', $r$'pts', coalesce(sum(total), 0)) from app.deletions$r$, $r$'kept', count(user_id), 'pts', coalesce(sum(total) filter (where user_id is null), 0)) from app.deletions$r$),
      ('public.admin_people(text, boolean)', $r$'created_at', p.created_at,$r$, $r$'created_at', p.created_at, 'gone', p.gone_at, 'self', p.self,
        'rank', case when p.gone_at is null then (select count(*) + 1 from app.profiles o where o.total > p.total) else p.rank end, 'of', coalesce(p.people, (select count(*) from app.profiles)),
        'won', (select jsonb_build_array(count(*), min(split_part(w.ref, ':', 2)::int)) from app.all_points w where w.user_id = p.id and w.kind = 'rank'),$r$),
      ('public.admin_times(integer, boolean)', $r$'admin', f.role = 'admin',$r$, $r$'admin', f.role = 'admin', 'gone', f.gone_at is not null,$r$),
      ('public.admin_notes()', $r$jsonb_build_object('users', (select count(*) from who),$r$, $r$jsonb_build_object('users', (select count(*) from app.profiles where role = 'student'),$r$),
      ('public.admin_notes()', $r$(select coalesce(sum(site), 0) from app.deletions)$r$, $r$(select coalesce(sum(site), 0) from app.deletions where user_id is null)$r$),
      ('public.admin_notes()', $r$(select coalesce(sum(study), 0) from app.deletions)$r$, $r$(select coalesce(sum(study), 0) from app.deletions where user_id is null)$r$),
      ('public.admin_notes()', $r$'from', created_at)$r$, $r$'from', created_at, 'kept', user_id is not null, 'self', self)$r$)) x(fn, p, q) where x.fn::regprocedure = f loop
      if position(r[1] in b) = 0 then raise exception 'not found in %: %', f, r[1]; end if; b := replace(b, r[1], r[2]);
    end loop;
    execute b;
  end loop; end $$;
revoke all on function app.keep_gone() from public, anon, authenticated;
