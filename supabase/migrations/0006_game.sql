-- "الأسرع": 10 questions, 20 seconds each, faster right answers give more points.
-- The clock is the server's. A round pays only with 6 right answers or more, so quick guessing is worth nothing,
-- and a question pays in the game once.
create table app.games (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.profiles on delete cascade,
  subject text not null references app.subjects,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  score smallint not null default 0,     -- speed points of the whole round
  hits smallint not null default 0,
  ms int not null default 0,             -- time spent on the right answers
  paid smallint not null default 0
);
create unique index one_open_game on app.games (user_id) where done_at is null;
create index on app.games (user_id);
create index on app.games (subject, done_at);
create table app.game_items (
  game_id uuid not null references app.games on delete cascade,
  pos smallint not null,
  q_id text not null references app.questions on delete cascade,
  asked_at timestamptz,
  choice smallint,                       -- -1: time ran out
  ok boolean not null default false,
  pts smallint not null default 0,
  primary key (game_id, pos)
);
create index on app.game_items (q_id);
alter table app.games enable row level security;
alter table app.game_items enable row level security;
revoke all on app.games, app.game_items from public, anon, authenticated;
alter table app.points drop constraint points_kind_check;
alter table app.points add constraint points_kind_check check (kind in ('card', 'mcq', 'game'));

create function app.end_game(p_game uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare g app.games; v int := 0; begin
  update app.games x set done_at = now(), score = s.score, hits = s.hits from
    (select coalesce(sum(pts), 0) score, count(*) filter (where ok) hits from app.game_items where game_id = p_game) s
    where x.id = p_game and x.done_at is null returning x.* into g;
  if g.id is null then select * into g from app.games where id = p_game; return jsonb_build_object('score', g.score, 'hits', g.hits, 'paid', g.paid); end if;
  if g.hits >= 6 then
    select coalesce(sum(i.pts), 0) into v from app.game_items i where i.game_id = p_game and i.ok
      and not exists (select 1 from app.game_items o join app.games h on h.id = o.game_id where h.user_id = g.user_id and h.paid > 0 and h.id <> g.id and o.q_id = i.q_id and o.ok);
    perform app.pay(g.user_id, 'game', p_game::text, v);
    update app.games set paid = v where id = p_game;
  end if;
  return jsonb_build_object('score', g.score, 'hits', g.hits, 'paid', v);
end $$;

create function public.start_game(p_subject text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); z uuid; begin
  select id into z from app.games where user_id = p.id and done_at is null;
  if z is not null then perform app.end_game(z); end if;   -- leaving a round ends it
  if (select count(*) from app.questions where subject = p_subject) < 10 then raise exception 'bad_subject'; end if;
  insert into app.games (user_id, subject) values (p.id, p_subject) returning id into z;
  insert into app.game_items (game_id, pos, q_id)
    select z, row_number() over (order by random()), id from (
      select q.id from app.questions q
      left join (select distinct i.q_id from app.game_items i join app.games g on g.id = i.game_id where g.user_id = p.id and g.paid > 0 and i.ok) old on old.q_id = q.id
      where q.subject = p_subject order by old.q_id is not null, random() * q.imp limit 10) x;
  return jsonb_build_object('id', z);
end $$;

-- shows the next question and starts its clock
create function public.next_game(p_game uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); i app.game_items; begin
  if not exists (select 1 from app.games where id = p_game and user_id = p.id and done_at is null) then raise exception 'game_over'; end if;
  update app.game_items set choice = -1 where game_id = p_game and choice is null and asked_at < now() - interval '21.5 seconds';
  select * into i from app.game_items where game_id = p_game and choice is null order by pos limit 1;
  if i.game_id is null then return jsonb_build_object('end', app.end_game(p_game)); end if;
  if i.asked_at is null then i.asked_at := now(); update app.game_items set asked_at = i.asked_at where game_id = p_game and pos = i.pos; end if;
  return jsonb_build_object('pos', i.pos, 'q', i.q_id, 'left', greatest(20 - extract(epoch from now() - i.asked_at), 0));
end $$;

create function public.answer_game(p_game uuid, p_pos int, p_choice int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); i app.game_items; q app.questions; s numeric; good boolean; v int; begin
  if p_choice is null or p_choice not between -1 and 3 then raise exception 'bad_choice'; end if;
  select x.* into i from app.game_items x join app.games g on g.id = x.game_id
    where x.game_id = p_game and x.pos = p_pos and g.user_id = p.id and g.done_at is null and x.asked_at is not null and x.choice is null;
  if i.game_id is null then raise exception 'game_over'; end if;
  select * into q from app.questions where id = i.q_id;
  s := extract(epoch from clock_timestamp() - i.asked_at);
  good := p_choice = q.ans and s <= 21.5;
  v := case when good then greatest(3, 15 - floor(greatest(s - .5, 0) * .6)::int) else 0 end;   -- half a second for the network
  update app.game_items set choice = case when s <= 21.5 then p_choice else -1 end, ok = good, pts = v where game_id = p_game and pos = p_pos;
  if good then update app.games set ms = ms + (s * 1000)::int where id = p_game; end if;
  return jsonb_build_object('ok', good, 'right', q.ans, 'why', q.why, 'pts', v, 'secs', round(s, 1));
end $$;

-- best round of every student
create function public.game_board(p_subject text, p_span text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return (with b as (
      select distinct on (g.user_id) g.user_id, g.score, g.hits, g.ms from app.games g
      where g.subject = p_subject and g.done_at >= app.span_start(p_span) and g.hits >= 6 order by g.user_id, g.score desc, g.ms),
    r as (select f.id, f.username, f.avatar, b.*, row_number() over (order by b.score desc, b.ms, f.username) r from b join app.profiles f on f.id = b.user_id)
    select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('r', r, 'u', username, 'a', avatar, 'pts', score, 'hits', hits, 'secs', round(ms / 1000.0 / hits, 1), 'me', id = p.id) order by r), '[]') from r where r <= 10),
      'me', (select jsonb_build_object('r', r, 'pts', score) from r where id = p.id)));
end $$;

create or replace function public.answer_question(p_q text, p_choice int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); q app.questions; good boolean; v int; begin
  if p_choice is null or p_choice not between 0 and 3 then raise exception 'bad_choice'; end if;
  select * into q from app.questions where id = p_q;
  if q.id is null then raise exception 'bad_question'; end if;
  -- an open quiz or a running game must not be solved from the question bank
  if exists (select 1 from app.quiz_items i join app.quizzes z on z.id = i.quiz_id
             where z.user_id = p.id and z.done_at is null and i.q_id = p_q and i.choice is null)
     or exists (select 1 from app.game_items i join app.games g on g.id = i.game_id
             where g.user_id = p.id and g.done_at is null and i.q_id = p_q and i.choice is null and i.asked_at > now() - interval '22 seconds') then raise exception 'in_quiz'; end if;
  good := p_choice = q.ans;
  v := app.record_answer(p.id, q, good);
  return jsonb_build_object('ok', good, 'right', q.ans, 'why', q.why, 'pts', v, 'total', p.total + v);
end $$;

create or replace function app.dump() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('at', now(),
    'profiles', (select jsonb_agg(to_jsonb(x)) from app.profiles x),
    'card_states', (select jsonb_agg(to_jsonb(x)) from app.card_states x),
    'attempts', (select jsonb_agg(to_jsonb(x)) from app.attempts x),
    'points', (select jsonb_agg(to_jsonb(x)) from app.points x),
    'study', (select jsonb_agg(to_jsonb(x)) from app.study x),
    'games', (select jsonb_agg(to_jsonb(x)) from app.games x)) $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.start_game(text), public.next_game(uuid), public.answer_game(uuid, int, int), public.game_board(text, text) from public, anon, authenticated;
grant execute on function public.start_game(text), public.next_game(uuid), public.answer_game(uuid, int, int), public.game_board(text, text) to authenticated;
