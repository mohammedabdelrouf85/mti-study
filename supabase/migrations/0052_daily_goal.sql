-- "هدف النهارده": the student picks what to do today (study minutes, MCQ, true/false, cards, explanation slides) and gets
-- bonus points once all of it is done. A bigger goal pays more. Nothing is paid for a part, and a goal can grow but not shrink.
-- Only work done after the goal is set counts, and every question, card or slide counts once a day.

create table app.goals (
  user_id uuid not null references app.profiles on delete cascade,
  day date not null,
  mins int not null check (mins between 0 and 600),
  mcq int not null check (mcq between 0 and 300),
  tf int not null check (tf between 0 and 300),
  cards int not null check (cards between 0 and 300),
  slides int not null check (slides between 0 and 100),
  base int not null,                              -- the seconds of study that paid before the goal was set
  set_at timestamptz not null default now(),
  slide_at timestamptz not null default '-infinity',
  paid int,                                       -- the bonus, once paid
  primary key (user_id, day)
);
create table app.goal_done (
  user_id uuid not null references app.profiles on delete cascade,
  day date not null,
  kind text not null check (kind in ('mcq', 'tf', 'card', 'slide')),
  ref text not null,
  primary key (user_id, day, kind, ref)
);
do $$ declare t text; begin
  foreach t in array array['goals', 'goal_done'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- the new kind is added to the list that is live, whatever it holds
do $$ declare d text; begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = 'points_kind_check' and conrelid = 'app.points'::regclass;
  if d is null or position('ARRAY[' in d) = 0 then raise exception 'points_kind_check'; end if;
  alter table app.points drop constraint points_kind_check;
  execute 'alter table app.points add constraint points_kind_check ' || replace(d, 'ARRAY[', 'ARRAY[''goal''::text, ');
end $$;

-- ---------- the numbers, each in one place ----------
-- points for each unit of a finished goal, and the most one day can give
create function app.goal_rates() returns jsonb language sql immutable set search_path = '' as $$ select '{"mins": 0.5, "mcq": 0.5, "tf": 0.25, "cards": 0.5, "slides": 1}'::jsonb $$;
create function app.goal_cap() returns int language sql immutable set search_path = '' as $$ select 150 $$;
create function app.goal_least() returns int language sql immutable set search_path = '' as $$ select 5 $$;     -- a goal smaller than this is refused
-- the fewest seconds one unit can honestly take. A goal asks for at least this much study, so tapping through does not pay
create function app.goal_secs() returns jsonb language sql immutable set search_path = '' as $$ select '{"mcq": 5, "tf": 4, "cards": 3, "slides": 10}'::jsonb $$;

create function app.goal_pts(g app.goals) returns int language sql immutable set search_path = '' as $$
  select least(app.goal_cap(), floor(sum((to_jsonb(g) ->> k)::numeric * v::numeric))::int) from jsonb_each_text(app.goal_rates()) r(k, v) $$;
-- the minutes a goal needs: the ones asked for, or the least its other parts can take
create function app.goal_mins(g app.goals) returns int language sql immutable set search_path = '' as $$
  select greatest(g.mins, ceil(sum((to_jsonb(g) ->> k)::numeric * v::numeric) / 60)::int) from jsonb_each_text(app.goal_secs()) s(k, v) $$;
create function app.goal_have(g app.goals) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mins', greatest((select coalesce(sum(counted), 0) from app.study where user_id = g.user_id and day = g.day) - g.base, 0) / 60,
    'mcq', count(*) filter (where kind = 'mcq'), 'tf', count(*) filter (where kind = 'tf'),
    'cards', count(*) filter (where kind = 'card'), 'slides', count(*) filter (where kind = 'slide'))
  from app.goal_done where user_id = g.user_id and day = g.day $$;

-- pays today's goal the moment every part of it is there, once
create function app.goal_check(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
declare g app.goals; h jsonb; v int; begin
  select * into g from app.goals where user_id = p_user and day = app.today() and paid is null for update;
  if g.user_id is null then return; end if;
  h := app.goal_have(g);
  if (h ->> 'mins')::int < app.goal_mins(g) or (h ->> 'mcq')::int < g.mcq or (h ->> 'tf')::int < g.tf
     or (h ->> 'cards')::int < g.cards or (h ->> 'slides')::int < g.slides then return; end if;
  v := app.goal_pts(g);
  update app.goals set paid = v where user_id = p_user and day = g.day;
  perform app.pay(p_user, 'goal', g.day::text, v);
end $$;

-- one unit done today. Nothing is kept when there is no open goal
create function app.goal_add(p_user uuid, p_kind text, p_ref text) returns void language plpgsql security definer set search_path = '' as $$
declare n int; begin
  insert into app.goal_done (user_id, day, kind, ref)
    select user_id, day, p_kind, p_ref from app.goals where user_id = p_user and day = app.today() and paid is null
    on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then perform app.goal_check(p_user); end if;
end $$;

create function app.goal_answer() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if new.asks > (case when tg_op = 'UPDATE' then old.asks else 0 end) then
    perform app.goal_add(new.user_id, case when app.is_tf((select data from app.questions where id = new.q_id)) then 'tf' else 'mcq' end, new.q_id);
  end if;
  return null;
end $$;
create trigger goal after insert or update on app.attempts for each row execute function app.goal_answer();

create function app.goal_card() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if tg_op = 'UPDATE' then if new.updated_at = old.updated_at then return null; end if; end if;
  perform app.goal_add(new.user_id, 'card', new.card_id);
  return null;
end $$;
create trigger goal after insert or update on app.card_states for each row execute function app.goal_card();

create function app.goal_time() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  perform app.goal_check(new.user_id);
  return null;
end $$;
create trigger goal after insert or update of counted on app.study for each row execute function app.goal_time();

-- the page says a slide stayed open. The server counts one at most every 10 seconds, and only a slide the student may read
create function public.saw_slide(p_pic text) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); s text; n int; begin
  select subject into s from app.lesson_pics where id = p_pic;
  if s is null or not app.may_read_lessons(s) then return; end if;
  update app.goals set slide_at = clock_timestamp() where user_id = p.id and day = app.today() and paid is null and slide_at <= clock_timestamp() - interval '9 seconds';
  get diagnostics n = row_count;
  if n = 0 then return; end if;
  update app.profiles set acted_at = now() where id = p.id;   -- reading the explanation is work too, so its time counts
  perform app.goal_add(p.id, 'slide', p_pic);
end $$;

create function app.goal_json(p_user uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rates', app.goal_rates(), 'cap', app.goal_cap(), 'least', app.goal_least(), 'secs', app.goal_secs(),
    'total', (select total from app.profiles where id = p_user),
    'goal', (select jsonb_build_object('want', jsonb_build_object('mins', g.mins, 'mcq', g.mcq, 'tf', g.tf, 'cards', g.cards, 'slides', g.slides),
        'need', app.goal_mins(g), 'have', app.goal_have(g), 'pts', app.goal_pts(g), 'paid', g.paid)
      from app.goals g where g.user_id = p_user and g.day = app.today())) $$;

create function public.my_goal() returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); begin
  perform app.goal_check(p.id);
  return app.goal_json(p.id);
end $$;

-- sets today's goal, or makes it bigger. No part can go down, and a paid goal is closed
create function public.set_goal(p_mins int, p_mcq int, p_tf int, p_cards int, p_slides int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); g app.goals; o app.goals; begin
  if p_mins is null or p_mcq is null or p_tf is null or p_cards is null or p_slides is null
     or p_mins not between 0 and 600 or p_mcq not between 0 and 300 or p_tf not between 0 and 300 or p_cards not between 0 and 300 or p_slides not between 0 and 100 then raise exception 'goal_bad'; end if;
  g.user_id := p.id; g.day := app.today(); g.mins := p_mins; g.mcq := p_mcq; g.tf := p_tf; g.cards := p_cards; g.slides := p_slides;
  if app.goal_pts(g) < app.goal_least() then raise exception 'goal_small'; end if;
  select * into o from app.goals where user_id = p.id and day = g.day;
  if o.user_id is null then
    insert into app.goals (user_id, day, mins, mcq, tf, cards, slides, base)
      values (p.id, g.day, p_mins, p_mcq, p_tf, p_cards, p_slides, (select coalesce(sum(counted), 0) from app.study where user_id = p.id and day = g.day));
    delete from app.goal_done where user_id = p.id and day < g.day;
  else
    if o.paid is not null then raise exception 'goal_paid'; end if;
    if p_mins < o.mins or p_mcq < o.mcq or p_tf < o.tf or p_cards < o.cards or p_slides < o.slides then raise exception 'goal_down'; end if;
    update app.goals set mins = p_mins, mcq = p_mcq, tf = p_tf, cards = p_cards, slides = p_slides where user_id = p.id and day = g.day;
  end if;
  return app.goal_json(p.id);
end $$;

do $$ declare a text := pg_get_functiondef('app.dump()'::regprocedure); b text; begin
  b := replace(a, '''study'',', '''goals'', (select jsonb_agg(to_jsonb(x)) from app.goals x), ''study'','); if a = b then raise exception 'dump'; end if; execute b; end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.saw_slide(text), public.my_goal(), public.set_goal(int, int, int, int, int) from public, anon, authenticated;
grant execute on function public.saw_slide(text), public.my_goal(), public.set_goal(int, int, int, int, int) to authenticated;
