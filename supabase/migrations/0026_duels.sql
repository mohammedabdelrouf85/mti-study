-- A challenge between two students: the same 10 questions in the same order, 20 seconds each on the server's clock.
-- More right answers win, and then less time on the right answers. Each plays when it suits them, within a day.
-- Nobody gets an answer or the other's result before the challenge is closed, and what the other missed is never sent. Needs 0023.

create table app.duels (
  id uuid primary key default gen_random_uuid(),
  subject text not null references app.subjects,
  a uuid not null references app.profiles on delete cascade,            -- who sent it
  b uuid references app.profiles on delete cascade check (b <> a),      -- null until someone joins with the code
  code text unique,                                                     -- only for a challenge without a name on it
  q_ids text[] not null check (array_length(q_ids, 1) = 10),
  state text not null default 'open' check (state in ('open', 'done', 'expired', 'declined', 'cancelled')),
  winner uuid,                                                          -- null when done: a draw
  created_at timestamptz not null default now(),
  ends_at timestamptz not null default now() + interval '1 day',
  closed_at timestamptz
);
create index on app.duels (a, created_at desc);
create index on app.duels (b, created_at desc);
create index on app.duels (ends_at) where state = 'open';
create table app.duel_plays (
  duel_id uuid not null references app.duels on delete cascade,
  user_id uuid not null references app.profiles on delete cascade,
  started_at timestamptz not null default now(),
  done_at timestamptz,
  hits smallint not null default 0,
  ms int not null default 0,             -- time on the right answers, in tenths of a second as it is shown
  paid smallint not null default 0,
  why text not null default '',          -- why nothing was paid: few, other, pair, cap
  primary key (duel_id, user_id)
);
create index on app.duel_plays (user_id);
create table app.duel_items (
  duel_id uuid not null, user_id uuid not null, pos smallint not null,
  q_id text not null references app.questions on delete cascade,
  mix smallint[] not null,               -- the option shown at place i is option mix[i] of the question. Not the same for the two
  asked_at timestamptz,
  choice smallint,                       -- the place that was picked. -1: time ran out
  ok boolean not null default false,
  ms int not null default 0,
  primary key (duel_id, user_id, pos),
  foreign key (duel_id, user_id) references app.duel_plays on delete cascade
);
create index on app.duel_items (q_id);
create index on app.duel_items (user_id, q_id);
alter table app.duels enable row level security;
alter table app.duel_plays enable row level security;
alter table app.duel_items enable row level security;
revoke all on app.duels, app.duel_plays, app.duel_items from public, anon, authenticated;

-- ---------- the numbers, in one place ----------
create function app.duel_num(p text) returns int language sql immutable set search_path = '' as $$
  select case p when 'secs' then 20      -- for a question
    when 'win' then 25 when 'draw' then 15 when 'loss' then 10
    when 'min' then 6                    -- right answers that a student needs to be paid
    when 'other' then 3                  -- right answers that the other one needs, so an empty account gives nothing
    when 'day' then 3                    -- challenges that pay one student in a day. The same two students: once a day
    when 'open' then 5                   -- challenges sent and still open
    when 'sent' then 10                  -- sent in a day
    when 'again' then 3 end $$;          -- sent to the same student in a day

-- this adds to the kinds that are there, whatever they are
do $$ declare t text; d text; begin
  foreach t in array array['points', 'notices'] loop
    select pg_get_constraintdef(oid) into d from pg_constraint where conrelid = ('app.' || t)::regclass and conname = t || '_kind_check';
    if d is null or position('ARRAY[' in d) = 0 then raise exception 'kinds of %', t; end if;
    execute format('alter table app.%I drop constraint %I', t, t || '_kind_check');
    execute format('alter table app.%I add constraint %I %s', t, t || '_kind_check', replace(d, 'ARRAY[', 'ARRAY[''duel''::text, '));
  end loop;
end $$;
-- n in a notice: 0 a challenge came, 1 won, 2 lost, 3 draw, 4 the other never played, 5 refused, 6 someone joined with the code.
-- title is the other student, and body is the subject
alter table app.notices add column duel uuid references app.duels on delete cascade;
create index on app.notices (duel) where duel is not null;

create function app.duel_tell(p_user uuid, d app.duels, p_n int, p_pts int default null) returns void language sql security definer set search_path = '' as $$
  insert into app.notices (user_id, kind, n, pts, title, body, duel)
    select p_user, 'duel', p_n, nullif(p_pts, 0), app.shown(f.id, f.username, f.name_state, p_user), d.subject, d.id from app.profiles f where f.id = case when p_user = d.a then d.b else d.a end $$;

-- Holds the challenge and then its students in one fixed order, so two challenges that close together cannot wait for each other
create function app.duel_locked(p_id uuid, p_user uuid) returns app.duels language plpgsql security definer set search_path = '' as $$
declare d app.duels; begin
  select * into d from app.duels where id = p_id and p_user in (a, b) for update;
  if d.id is null then raise exception 'duel_gone'; end if;
  perform 1 from app.profiles where id in (d.a, d.b) order by id for update;
  return d;
end $$;

-- ---------- the end ----------
create function app.duel_close(d app.duels) returns void language plpgsql security definer set search_path = '' as $$
declare x app.duel_plays; y app.duel_plays; m app.duel_plays; o app.duel_plays; w uuid; r int; v int; y_no text; begin
  delete from app.notices where duel = d.id and n = 0;
  -- the one who finished before this moment is told. The other one is looking at the result
  select * into x from app.duel_plays where duel_id = d.id and user_id = d.a;
  select * into y from app.duel_plays where duel_id = d.id and user_id = d.b;
  if x.duel_id is null or y.duel_id is null then
    update app.duels set state = 'expired', closed_at = now() where id = d.id;
    if x.done_at is not null and d.b is not null then perform app.duel_tell(d.a, d, 4); end if;
    if y.done_at is not null then perform app.duel_tell(d.b, d, 4); end if;
    return;
  end if;
  update app.duel_items set choice = -1 where duel_id = d.id and choice is null;
  update app.duel_plays p set hits = s.h, ms = s.t from (select user_id, count(*) filter (where ok) h, coalesce(sum(ms) filter (where ok), 0) t from app.duel_items where duel_id = d.id group by 1) s
    where p.duel_id = d.id and p.user_id = s.user_id;
  select * into x from app.duel_plays where duel_id = d.id and user_id = d.a;
  select * into y from app.duel_plays where duel_id = d.id and user_id = d.b;
  w := case when x.hits > y.hits or (x.hits = y.hits and x.ms < y.ms) then d.a when y.hits > x.hits or y.ms < x.ms then d.b end;
  y_no := case when exists (select 1 from app.duels k join app.duel_plays p on p.duel_id = k.id where p.paid > 0 and k.closed_at >= app.day_start() and ((k.a = d.a and k.b = d.b) or (k.a = d.b and k.b = d.a))) then 'pair' else '' end;
  update app.duels set state = 'done', winner = w, closed_at = now() where id = d.id;
  foreach m in array array[x, y] loop
    o := case when m.user_id = x.user_id then y else x end;
    r := case when w is null then 3 when w = m.user_id then 1 else 2 end; v := 0;
    m.why := case when m.hits < app.duel_num('min') then 'few' when o.hits < app.duel_num('other') then 'other' when y_no <> '' then y_no
      when (select count(*) from app.points where user_id = m.user_id and kind = 'duel' and at >= app.day_start()) >= app.duel_num('day') then 'cap' else '' end;
    if m.why = '' then v := app.duel_num((array['win', 'loss', 'draw'])[r]); perform app.pay(m.user_id, 'duel', d.id::text, v); end if;
    update app.duel_plays set paid = v, why = m.why, done_at = coalesce(done_at, now()) where duel_id = d.id and user_id = m.user_id;
    if m.done_at is null or m.done_at < now() then perform app.duel_tell(m.user_id, d, r, v); end if;
  end loop;
end $$;

-- marks the player as finished, and closes the challenge when the other one has finished too
create function app.duel_finish(d app.duels, p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update app.duel_plays p set done_at = now(), hits = s.h, ms = s.t from (select count(*) filter (where ok) h, coalesce(sum(ms) filter (where ok), 0) t from app.duel_items where duel_id = d.id and user_id = p_user) s
    where p.duel_id = d.id and p.user_id = p_user and p.done_at is null;
  if (select count(*) from app.duel_plays where duel_id = d.id and done_at is not null) = 2 then perform app.duel_close(d); end if;
end $$;

-- for the clock of the database: every late challenge in its own transaction
create procedure app.close_duels() language plpgsql as $$
declare i uuid; d app.duels; begin
  for i in select id from app.duels where state = 'open' and ends_at < now() order by ends_at limit 200 loop
    select * into d from app.duels where id = i for update;
    if d.state = 'open' and d.ends_at < now() then
      perform 1 from app.profiles where id in (d.a, d.b) order by id for update;
      perform app.duel_close(d);
    end if;
    commit;
  end loop;
end $$;

-- ---------- sending and joining ----------
-- p_to is the name as the rankings show it. Null makes a code that the first student to use it joins with
create function public.duel_new(p_subject text, p_to text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); f app.profiles; d app.duels; ids text[]; c text; begin
  if p_to is not null then
    select * into f from app.profiles x where app.shown(x.id, x.username, x.name_state, p.id) = p_to order by x.created_at limit 1;
    if f.id is null then raise exception 'no_student'; end if;
    if f.id = p.id then raise exception 'duel_self'; end if;
  end if;
  perform 1 from app.profiles where id in (p.id, f.id) order by id for update;
  if (select count(*) from app.duels where a = p.id and state = 'open') >= app.duel_num('open') then raise exception 'duel_open'; end if;
  if (select count(*) from app.duels where a = p.id and created_at >= app.day_start()) >= app.duel_num('sent') then raise exception 'duel_day'; end if;
  if f.id is not null then
    if exists (select 1 from app.duels where state = 'open' and ((a = p.id and b = f.id) or (a = f.id and b = p.id))) then raise exception 'duel_pair'; end if;
    if exists (select 1 from app.duels where a = p.id and b = f.id and created_at >= app.day_start() and state = 'declined')
      or (select count(*) from app.duels where a = p.id and b = f.id and created_at >= app.day_start()) >= app.duel_num('again') then raise exception 'duel_again'; end if;
  end if;
  -- questions that neither met in a challenge, short enough for the clock, the important ones first
  select array_agg(id order by random()) into ids from (
    select q.id from app.questions q where q.subject = p_subject and not app.is_tf(q.data)
      order by exists (select 1 from app.duel_items i where i.q_id = q.id and i.user_id in (p.id, f.id)), app.question_secs(q.data, false) > 45, random() * q.imp limit 10) x;
  if coalesce(array_length(ids, 1), 0) < 10 then raise exception 'bad_subject'; end if;
  if f.id is null then
    loop   -- no letters that look alike
      select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + get_byte(h, g) % 31, 1), '') into c from (select uuid_send(gen_random_uuid()) h) r, generate_series(0, 5) g;
      exit when not exists (select 1 from app.duels where code = c);
    end loop;
  end if;
  insert into app.duels (subject, a, b, code, q_ids) values (p_subject, p.id, f.id, c, ids) returning * into d;
  if f.id is not null then perform app.duel_tell(f.id, d, 0); end if;
  return jsonb_build_object('id', d.id, 'code', c, 's', p_subject);
end $$;

create function public.duel_join(p_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); d app.duels; begin
  select * into d from app.duels where code = upper(btrim(p_code)) for update;
  if d.id is null then raise exception 'duel_code'; end if;
  if p.id in (d.a, d.b) then return jsonb_build_object('id', d.id, 's', d.subject); end if;
  if d.b is not null then raise exception 'duel_taken'; end if;
  if d.state <> 'open' or d.ends_at < now() then raise exception 'duel_code'; end if;
  perform 1 from app.profiles where id in (d.a, p.id) order by id for update;
  update app.duels set b = p.id, ends_at = greatest(ends_at, now() + interval '2 hours') where id = d.id returning * into d;
  perform app.duel_tell(d.a, d, 6);
  return jsonb_build_object('id', d.id, 's', d.subject);
end $$;

-- The one who was challenged refuses, or the sender takes it back. Not after starting, so a bad round cannot be thrown away
create function public.duel_drop(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); d app.duels := app.duel_locked(p_id, p.id); begin
  if d.state <> 'open' then raise exception 'duel_over'; end if;
  if exists (select 1 from app.duel_plays where duel_id = d.id and (user_id = p.id or p.id = d.a)) then raise exception 'duel_started'; end if;
  update app.duels set state = case when p.id = d.a then 'cancelled' else 'declined' end, closed_at = now() where id = d.id;
  delete from app.notices where duel = d.id and n = 0;
  if p.id = d.b then perform app.duel_tell(d.a, d, 5); end if;
end $$;

-- ---------- playing ----------
create function app.duel_exam(p_user uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin if exists (select 1 from app.exam_tries where user_id = p_user and done_at is null and ends_at > now()) then raise exception 'exam_open'; end if; end $$;

-- a question that was missed goes to the wrong pile and no longer pays as a first answer, the same as in the speed game
create function app.duel_missed() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  insert into app.attempts (user_id, q_id, first_ok, last_ok) values (new.user_id, new.q_id, false, false) on conflict do nothing;
  return null;
end $$;

-- shows the next question and starts its clock. The first call starts the round
create function public.duel_next(p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); d app.duels := app.duel_locked(p_id, p.id); i app.duel_items; begin
  if d.state = 'open' and d.ends_at < now() then perform app.duel_close(d); return jsonb_build_object('end', true); end if;
  if d.state <> 'open' or exists (select 1 from app.duel_plays where duel_id = d.id and user_id = p.id and done_at is not null) then return jsonb_build_object('end', true); end if;
  perform app.duel_exam(p.id);
  if not exists (select 1 from app.duel_plays where duel_id = d.id and user_id = p.id) then
    insert into app.duel_plays (duel_id, user_id) values (d.id, p.id);
    insert into app.duel_items (duel_id, user_id, pos, q_id, mix)
      select d.id, p.id, o, q, (select array_agg(g order by random()) from generate_series(0, 3) g where q is not null) from unnest(d.q_ids) with ordinality u(q, o);
    update app.duels set ends_at = greatest(ends_at, now() + interval '15 minutes') where id = d.id;   -- time to finish what was started
  end if;
  update app.duel_items set choice = -1 where duel_id = d.id and user_id = p.id and choice is null and asked_at < now() - make_interval(secs => app.duel_num('secs') + 1.5);
  select * into i from app.duel_items where duel_id = d.id and user_id = p.id and choice is null order by pos limit 1;
  if i.duel_id is null then perform app.duel_finish(d, p.id); return jsonb_build_object('end', true); end if;
  if i.asked_at is null then i.asked_at := now(); update app.duel_items set asked_at = i.asked_at where duel_id = d.id and user_id = p.id and pos = i.pos; end if;
  return jsonb_build_object('pos', i.pos, 'q', i.q_id, 'mix', to_jsonb(i.mix), 'left', greatest(app.duel_num('secs') - extract(epoch from now() - i.asked_at), 0),
    'hits', (select count(*) from app.duel_items where duel_id = d.id and user_id = p.id and ok));
end $$;

-- p_choice is the place on the screen. Says right or wrong only: the other student may not have played yet
create function public.duel_answer(p_id uuid, p_pos int, p_choice int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); d app.duels := app.duel_locked(p_id, p.id); i app.duel_items; s numeric; lim numeric := app.duel_num('secs') + 1.5; good boolean; begin
  if p_choice is null or p_choice not between -1 and 3 then raise exception 'bad_choice'; end if;
  select * into i from app.duel_items where duel_id = d.id and user_id = p.id and pos = p_pos and asked_at is not null and choice is null;
  if d.state <> 'open' or i.duel_id is null then raise exception 'duel_over'; end if;
  perform app.duel_exam(p.id);
  s := extract(epoch from clock_timestamp() - i.asked_at);
  good := p_choice >= 0 and s <= lim and i.mix[p_choice + 1] = (select ans from app.questions where id = i.q_id);
  update app.duel_items set choice = case when s <= lim then p_choice else -1 end, ok = good, ms = round(least(s, app.duel_num('secs')) * 10)::int * 100 where duel_id = d.id and user_id = p.id and pos = p_pos;
  if p_choice >= 0 and s <= lim then perform app.count_day(p.id, 0, 1, (not good)::int, 0); perform app.beat(p.id, d.subject, 0, 1, (not good)::int, 0); end if;
  if not exists (select 1 from app.duel_items where duel_id = d.id and user_id = p.id and choice is null) then perform app.duel_finish(d, p.id); end if;
  return jsonb_build_object('ok', good, 'secs', round(least(s, app.duel_num('secs')), 1));
end $$;
create trigger acted after update of choice on app.duel_items for each row when (new.choice >= 0) execute function app.acted();
create trigger duel_missed after update of choice on app.duel_items for each row when (old.choice is null and not new.ok) execute function app.duel_missed();

-- ---------- reading ----------
-- the other one's numbers only when it is done
create function app.duel_json(d app.duels, p_user uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', d.id, 's', d.subject, 'state', case when d.state = 'open' and d.ends_at < now() then 'expired' else d.state end, 'mine', d.a = p_user, 'at', coalesce(d.closed_at, d.created_at),
    'left', greatest(extract(epoch from d.ends_at - now()), 0)::int, 'code', case when d.b is null then d.code end,
    'u', (select app.shown(f.id, f.username, f.name_state, p_user) from app.profiles f where f.id = case when d.a = p_user then d.b else d.a end),
    'res', case when d.state = 'done' then case when d.winner is null then 'draw' when d.winner = p_user then 'win' else 'loss' end end,
    'me', (select jsonb_build_object('done', m.done_at is not null, 'hits', m.hits, 'secs', round(m.ms / 1000.0, 1), 'paid', m.paid, 'why', m.why) from app.duel_plays m where m.duel_id = d.id and m.user_id = p_user),
    'them', (select jsonb_build_object('done', o.done_at is not null) || case when d.state = 'done' then jsonb_build_object('hits', o.hits, 'secs', round(o.ms / 1000.0, 1)) else '{}' end from app.duel_plays o where o.duel_id = d.id and o.user_id <> p_user)) $$;

create function public.duels() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return jsonb_build_object(
    'open', (select coalesce(jsonb_agg(app.duel_json(d, p.id) order by d.created_at desc), '[]') from app.duels d where p.id in (d.a, d.b) and d.state = 'open' and d.ends_at >= now()),
    'old', (select coalesce(jsonb_agg(app.duel_json(d, p.id) order by d.closed_at desc), '[]') from (select * from app.duels x where p.id in (x.a, x.b) and x.state in ('done', 'expired', 'declined') and x.b is not null order by x.closed_at desc limit 20) d),
    'win', (select count(*) from app.duels where p.id in (a, b) and state = 'done' and winner = p.id), 'loss', (select count(*) from app.duels where p.id in (a, b) and state = 'done' and winner <> p.id),
    'paid', (select count(*) from app.points where user_id = p.id and kind = 'duel' and at >= app.day_start()),
    'num', (select jsonb_object_agg(k, app.duel_num(k)) from unnest(array['secs', 'win', 'draw', 'loss', 'min', 'other', 'day']) k));
end $$;

-- one challenge. After it is closed, the student's own questions with the answers
create function public.duel_view(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); d app.duels; begin
  select * into d from app.duels where id = p_id and p.id in (a, b);
  if d.id is null then raise exception 'duel_gone'; end if;
  return app.duel_json(d, p.id) || case when d.state in ('done', 'expired') then jsonb_build_object('items', (select coalesce(jsonb_agg(jsonb_build_object('q', i.q_id, 'mix', to_jsonb(i.mix), 'choice', i.choice, 'ok', i.ok, 'secs', round(i.ms / 1000.0, 1), 'right', array_position(i.mix, q.ans) - 1, 'why', q.why) order by i.pos), '[]')
    from app.duel_items i join app.questions q on q.id = i.q_id where i.duel_id = d.id and i.user_id = p.id)) else '{}' end;
end $$;

-- ---------- what is there already ----------
do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.answer_question(text, integer)'::regprocedure);
  b := replace(a, 'then raise exception ''in_quiz'';', 'or exists (select 1 from app.duel_items i where i.user_id = p.id and i.q_id = p_q and i.choice is null and i.asked_at > now() - interval ''22 seconds'') then raise exception ''in_quiz'';'); if a = b then raise exception 'bank'; end if; execute b;
  a := pg_get_functiondef('public.touch(text, boolean, text, text, integer)'::regprocedure);
  b := replace(a, 'p_doing in (', 'p_doing in (''duel'', '); if a = b then raise exception 'touch'; end if; execute b;
  a := pg_get_functiondef('public.home_state()'::regprocedure);
  b := replace(a, '''bell'', app.bell(p.id),', '''bell'', app.bell(p.id), ''duels'', (select count(*) from app.duels d where p.id in (d.a, d.b) and d.b is not null and d.state = ''open'' and d.ends_at > now() and not exists (select 1 from app.duel_plays y where y.duel_id = d.id and y.user_id = p.id and y.done_at is not null)),'); if a = b then raise exception 'home'; end if; execute b;
  a := pg_get_functiondef('app.points_in(uuid, timestamptz, timestamptz)'::regprocedure);
  b := replace(a, 'union all select e.subject from app.exams e', 'union all select d.subject from app.duels d where p.kind = ''duel'' and p_user in (d.a, d.b) and d.id::text = p.ref
      union all select e.subject from app.exams e'); if a = b then raise exception 'points_in'; end if; execute b;
  a := pg_get_functiondef('app.dump()'::regprocedure);
  b := replace(a, '''study'',', '''duels'', (select jsonb_agg(to_jsonb(x)) from app.duels x), ''duel_plays'', (select jsonb_agg(to_jsonb(x)) from app.duel_plays x), ''study'','); if a = b then raise exception 'dump'; end if; execute b;
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on procedure app.close_duels() from public, anon, authenticated;
revoke all on function public.duel_new(text, text), public.duel_join(text), public.duel_drop(uuid), public.duel_next(uuid), public.duel_answer(uuid, int, int), public.duels(), public.duel_view(uuid) from public, anon, authenticated;
grant execute on function public.duel_new(text, text), public.duel_join(text), public.duel_drop(uuid), public.duel_next(uuid), public.duel_answer(uuid, int, int), public.duels(), public.duel_view(uuid) to authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('close_duels', '*/5 * * * *', 'call app.close_duels()'); end if;
end $$;
