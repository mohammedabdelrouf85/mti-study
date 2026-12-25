-- Full exams (10 per subject, one clock for the whole paper) and top exams (5 per subject, a clock for each question).
-- The server keeps the clock, mixes the order of questions and options for every try, and sends no answer before the end.
create table app.top_questions (   -- used in top exams only, so nobody meets them in the question bank
  id text primary key, subject text not null references app.subjects, topic text not null, data jsonb not null,
  ans smallint not null check (ans between 0 and 3), why text not null default ''
);
create index on app.top_questions (subject);
create table app.exams (
  id text primary key, subject text not null references app.subjects, kind text not null check (kind in ('full', 'top')), n smallint not null,
  secs int not null check (secs > 0),    -- full: the whole paper. top: one question
  q_ids text[] not null, written jsonb not null default '[]',   -- written: [{q: [en, ar], a: ...}], graded by the student, never counted
  unique (subject, kind, n)
);
create table app.exam_tries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.profiles on delete cascade,
  exam_id text not null references app.exams,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  done_at timestamptz,
  counts boolean not null,               -- false when the same exam was finished less than 12 hours before, its answers are still fresh
  first boolean not null,                -- only the first try gives points
  n smallint not null, hits smallint not null default 0, pct smallint not null default 0, paid smallint not null default 0
);
create unique index one_open_exam on app.exam_tries (user_id) where done_at is null;
create index on app.exam_tries (user_id, exam_id);
create index on app.exam_tries (exam_id);
create table app.exam_items (
  try_id uuid not null references app.exam_tries on delete cascade,
  pos smallint not null, q_id text not null,
  mix smallint[] not null,               -- option shown at place i is option mix[i] of the question
  asked_at timestamptz, choice smallint, -- the place the student picked. -1: time ran out
  ok boolean not null default false, pts smallint not null default 0,
  primary key (try_id, pos)
);
alter table app.top_questions enable row level security; alter table app.exams enable row level security;
alter table app.exam_tries enable row level security; alter table app.exam_items enable row level security;
revoke all on app.top_questions, app.exams, app.exam_tries, app.exam_items from public, anon, authenticated;
alter table app.points drop constraint points_kind_check;
alter table app.points add constraint points_kind_check check (kind in ('card', 'mcq', 'game', 'exam', 'top'));

create view app.any_question as select id, imp, topic, data, ans, why from app.questions union all select id, 1::smallint, topic, data, ans, why from app.top_questions;
revoke all on app.any_question from public, anon, authenticated;

-- closes a try and grades it
create function app.close_exam(p_try uuid) returns void language plpgsql security definer set search_path = '' as $$
declare t app.exam_tries; k text; r record; v int := 0; h int; begin
  update app.exam_tries set done_at = least(now(), ends_at) where id = p_try and done_at is null returning * into t;
  if t.id is null then return; end if;
  select kind into k from app.exams where id = t.exam_id;
  if k = 'full' then
    update app.exam_items i set ok = coalesce(i.mix[i.choice + 1] = q.ans, false) from app.any_question q where i.try_id = t.id and q.id = i.q_id;
    for r in select q as question, i.ok, i.choice from app.exam_items i join app.questions q on q.id = i.q_id where i.try_id = t.id loop
      if r.choice is not null then v := v + app.record_answer(t.user_id, r.question, r.ok);
      else   -- its answer is about to be shown, so it can no longer pay in the question bank
        insert into app.attempts (user_id, q_id, first_ok, last_ok) values (t.user_id, (r.question).id, false, false) on conflict do nothing;
      end if;
    end loop;
  end if;
  select count(*) filter (where ok) into h from app.exam_items where try_id = t.id;
  update app.exam_tries set hits = h, pct = round(100.0 * h / t.n) where id = t.id returning * into t;
  if t.first and t.pct >= 50 then
    h := case when k = 'full' then t.pct else (select coalesce(sum(pts), 0) from app.exam_items where try_id = t.id) end;
    perform app.pay(t.user_id, case when k = 'full' then 'exam' else 'top' end, t.exam_id, h); v := v + h;
  end if;
  update app.exam_tries set paid = v where id = t.id;
end $$;

create function app.close_late(p_user uuid) returns void language sql security definer set search_path = '' as $$
  select app.close_exam(id) from app.exam_tries where user_id = p_user and done_at is null and ends_at < now() - interval '5 seconds' $$;

-- nothing else on the site gives answers while an exam is open
create function app.no_open_exam() returns trigger language plpgsql security definer set search_path = '' as $$
declare u uuid; begin
  if tg_table_name = 'attempts' then u := new.user_id; else select user_id into u from app.games where id = new.game_id; end if;
  if exists (select 1 from app.exam_tries where user_id = u and done_at is null and ends_at > now()) then raise exception 'exam_open'; end if;
  return new;
end $$;
create trigger no_open_exam before insert or update on app.attempts for each row execute function app.no_open_exam();
create trigger no_open_exam before update of choice on app.game_items for each row execute function app.no_open_exam();

-- a question missed in the game showed its answer, so it goes to the wrong pile and no longer pays in the question bank
create function app.game_missed() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if new.choice is not null and not new.ok then
    insert into app.attempts (user_id, q_id, first_ok, last_ok) select user_id, new.q_id, false, false from app.games where id = new.game_id on conflict do nothing;
  end if;
  return null;
end $$;
create trigger game_missed after update of choice on app.game_items for each row execute function app.game_missed();

create function app.exam_json(p_try uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'exam', e.id, 'kind', e.kind, 'n', e.n, 'count', t.n, 'secs', e.secs, 'done', t.done_at is not null, 'left', greatest(extract(epoch from t.ends_at - now()), 0),
    'hits', t.hits, 'pct', t.pct, 'paid', t.paid, 'first', t.first, 'counts', t.counts, 'took', extract(epoch from t.done_at - t.started_at)::int,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('pos', i.pos, 'id', i.q_id, 'm', q.imp, 't', q.topic, 'choice', i.choice,
        'd', q.data || jsonb_build_object('o', (select jsonb_agg(q.data -> 'o' -> x order by o) from unnest(i.mix) with ordinality y(x, o))))
        || case when t.done_at is null then '{}' else jsonb_build_object('ok', i.ok, 'pts', i.pts, 'right', array_position(i.mix, q.ans) - 1, 'why', q.why) end order by i.pos), '[]')
      from app.exam_items i join app.any_question q on q.id = i.q_id where i.try_id = t.id and (e.kind = 'full' or t.done_at is not null)),
    'written', case when t.done_at is null then (select coalesce(jsonb_agg(w - 'a' - 's' order by o), '[]') from jsonb_array_elements(e.written) with ordinality y(w, o)) else e.written end)
  from app.exam_tries t join app.exams e on e.id = t.exam_id where t.id = p_try $$;

create function app.exam_avg(p_user uuid, p_subject text) returns int language sql stable security definer set search_path = '' as $$
  select coalesce(floor(avg(coalesce(b.pct, 0))), 0)::int from app.exams e
  left join (select exam_id, max(pct) pct from app.exam_tries where user_id = p_user and done_at is not null and counts group by 1) b on b.exam_id = e.id
  where e.subject = p_subject and e.kind = 'full' $$;

create function public.exam_list(p_subject text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); begin
  perform app.close_late(p.id);
  return jsonb_build_object('avg', app.exam_avg(p.id, p_subject), 'need', 80,
    'open', (select jsonb_build_object('id', t.id, 'exam', t.exam_id, 'kind', e.kind, 'n', e.n, 'subject', e.subject) from app.exam_tries t join app.exams e on e.id = t.exam_id where t.user_id = p.id and t.done_at is null),
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'n', e.n, 'secs', e.secs, 'qs', array_length(e.q_ids, 1), 'written', jsonb_array_length(e.written),
        'best', b.best, 'tries', coalesce(b.tries, 0), 'last', b.last) order by e.kind, e.n), '[]')
      from app.exams e left join (select exam_id, max(pct) filter (where counts) best, count(*) tries, (array_agg(id order by done_at desc))[1] last from app.exam_tries where user_id = p.id and done_at is not null group by 1) b on b.exam_id = e.id
      where e.subject = p_subject));
end $$;

create function public.start_exam(p_exam text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); e app.exams; t app.exam_tries; begin
  perform app.close_late(p.id);
  select * into e from app.exams where id = p_exam;
  if e.id is null then raise exception 'bad_exam'; end if;
  select * into t from app.exam_tries where user_id = p.id and done_at is null;
  if t.id is not null then
    if t.exam_id = p_exam then return app.exam_json(t.id); end if;
    raise exception 'exam_open';
  end if;
  if e.kind = 'top' and app.exam_avg(p.id, e.subject) < 80 then raise exception 'locked'; end if;
  insert into app.exam_tries (user_id, exam_id, ends_at, counts, first, n) values (p.id, e.id,
    now() + make_interval(secs => case when e.kind = 'full' then e.secs else (e.secs + 60) * array_length(e.q_ids, 1) end),
    not exists (select 1 from app.exam_tries where user_id = p.id and exam_id = e.id and done_at > now() - interval '12 hours'),
    not exists (select 1 from app.exam_tries where user_id = p.id and exam_id = e.id), array_length(e.q_ids, 1)) returning * into t;
  insert into app.exam_items (try_id, pos, q_id, mix)
    select t.id, row_number() over (order by random()), q, (select array_agg(g order by random()) from generate_series(0, 3) g where q is not null) from unnest(e.q_ids) q;
  return app.exam_json(t.id);
end $$;

-- an open try, or the marked paper of a finished one
create function public.exam_state(p_try uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); begin
  perform app.close_late(p.id);
  if not exists (select 1 from app.exam_tries where id = p_try and user_id = p.id) then raise exception 'bad_exam'; end if;
  return app.exam_json(p_try);
end $$;

create function public.save_exam(p_try uuid, p_pos int, p_choice int) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); begin
  if p_choice is null or p_choice not between 0 and 3 then raise exception 'bad_choice'; end if;
  update app.exam_items i set choice = p_choice from app.exam_tries t join app.exams e on e.id = t.exam_id
    where i.try_id = p_try and i.pos = p_pos and t.id = i.try_id and t.user_id = p.id and t.done_at is null and t.ends_at > now() - interval '5 seconds' and e.kind = 'full';
  if not found then raise exception 'exam_over'; end if;
end $$;

create function public.finish_exam(p_try uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); begin
  if not exists (select 1 from app.exam_tries where id = p_try and user_id = p.id) then raise exception 'bad_exam'; end if;
  perform app.close_exam(p_try);
  return app.exam_json(p_try) || jsonb_build_object('total', (select total from app.profiles where id = p.id));
end $$;

-- top exams: one question at a time
create function public.next_top(p_try uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); i app.exam_items; s int; begin
  select e.secs into s from app.exam_tries t join app.exams e on e.id = t.exam_id where t.id = p_try and t.user_id = p.id and t.done_at is null and t.ends_at > now() and e.kind = 'top';
  if s is null then raise exception 'exam_over'; end if;
  update app.exam_items set choice = -1 where try_id = p_try and choice is null and asked_at < now() - make_interval(secs => s + 1.5);
  select * into i from app.exam_items where try_id = p_try and choice is null order by pos limit 1;
  if i.try_id is null then return jsonb_build_object('end', true); end if;
  if i.asked_at is null then i.asked_at := now(); update app.exam_items set asked_at = i.asked_at where try_id = p_try and pos = i.pos; end if;
  return (select jsonb_build_object('pos', i.pos, 'id', q.id, 'm', 1, 't', q.topic, 'left', greatest(s - extract(epoch from now() - i.asked_at), 0),
    'd', q.data || jsonb_build_object('o', (select jsonb_agg(q.data -> 'o' -> x order by o) from unnest(i.mix) with ordinality y(x, o)))) from app.top_questions q where q.id = i.q_id);
end $$;

create function public.answer_top(p_try uuid, p_pos int, p_choice int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); i app.exam_items; q app.top_questions; lim int; s numeric; good boolean; v int; begin
  if p_choice is null or p_choice not between -1 and 3 then raise exception 'bad_choice'; end if;
  select e.secs into lim from app.exam_tries t join app.exams e on e.id = t.exam_id where t.id = p_try and t.user_id = p.id and t.done_at is null and e.kind = 'top';
  select * into i from app.exam_items where try_id = p_try and pos = p_pos and asked_at is not null and choice is null;
  if lim is null or i.try_id is null then raise exception 'exam_over'; end if;
  select * into q from app.top_questions where id = i.q_id;
  s := extract(epoch from clock_timestamp() - i.asked_at);
  good := coalesce(i.mix[p_choice + 1] = q.ans, false) and s <= lim + 1.5;
  -- 20 points at the start, 5 at the last second
  v := case when good then greatest(5, 20 - floor(greatest(s - 3, 0) * 15 / (lim - 3))::int) else 0 end;
  update app.exam_items set choice = case when s <= lim + 1.5 then p_choice else -1 end, ok = good, pts = v where try_id = p_try and pos = p_pos;
  return jsonb_build_object('ok', good, 'right', array_position(i.mix, q.ans) - 1, 'why', q.why, 'pts', v, 'secs', round(s, 1));
end $$;

create or replace function public.touch(p_device text, p_opening boolean, p_doing text, p_subject text default null, p_secs int default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); d text := case when p_device in ('phone', 'laptop') then p_device else '' end; s int := 0;
begin
  if p_opening or p.last_seen < now() - interval '30 minutes' then
    if not exists (select 1 from app.events where user_id = p.id and kind = 'in' and at > now() - interval '1 minute') then
      insert into app.events (user_id, kind, device) values (p.id, 'in', d);
    end if;
  end if;
  if p_secs > 0 and exists (select 1 from app.subjects where key = p_subject) then
    s := least(p_secs, 90, case when p.study_at = '-infinity' then 90 else floor(extract(epoch from now() - p.study_at))::int end);
    if s > 0 then
      insert into app.study (user_id, subject, day, secs) values (p.id, p_subject, app.today(), s)
        on conflict (user_id, subject, day) do update set secs = least(app.study.secs + excluded.secs, 86400);
    end if;
  end if;
  update app.profiles set last_seen = now(), device = d, study_at = case when s > 0 then now() else study_at end,
    doing = case when p_doing in ('cards', 'quiz', 'mcq', 'game', 'exam', 'board', 'home') then p_doing else '' end where id = p.id;
  return jsonb_build_object('online', (select count(*) from app.profiles where last_seen > now() - interval '2 minutes'),
    'list', (select jsonb_agg(jsonb_build_object('u', username, 'a', avatar, 'doing', doing, 'ago', extract(epoch from now() - last_seen)::int) order by last_seen desc)
      from (select * from app.profiles order by last_seen desc limit 20) x));
end $$;

create or replace function app.dump() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('at', now(),
    'profiles', (select jsonb_agg(to_jsonb(x)) from app.profiles x),
    'card_states', (select jsonb_agg(to_jsonb(x)) from app.card_states x),
    'attempts', (select jsonb_agg(to_jsonb(x)) from app.attempts x),
    'points', (select jsonb_agg(to_jsonb(x)) from app.points x),
    'study', (select jsonb_agg(to_jsonb(x)) from app.study x),
    'games', (select jsonb_agg(to_jsonb(x)) from app.games x),
    'exam_tries', (select jsonb_agg(to_jsonb(x)) from app.exam_tries x)) $$;

create or replace function public.admin_import(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s text := p ->> 'subject'; begin
  perform app.need_admin();
  if s is null or s !~ '^[a-z0-9_]{2,20}$' then raise exception 'bad_subject'; end if;
  insert into app.subjects (key, extra) values (s, coalesce(p -> 'extra', '{}'))
    on conflict (key) do update set extra = coalesce(p -> 'extra', app.subjects.extra), version = app.subjects.version + 1;
  insert into app.cards (id, subject, ord, imp, topic, data)
    select x.id, s, x.ord, x.imp, x.topic, x.data from jsonb_to_recordset(coalesce(p -> 'cards', '[]')) x(id text, ord int, imp smallint, topic text, data jsonb)
    on conflict (id) do update set ord = excluded.ord, imp = excluded.imp, topic = excluded.topic, data = excluded.data where app.cards.subject = s;
  insert into app.questions (id, subject, ord, imp, topic, data, ans, why)
    select x.id, s, x.ord, x.imp, x.topic, x.data, x.ans, x.why from jsonb_to_recordset(coalesce(p -> 'questions', '[]')) x(id text, ord int, imp smallint, topic text, data jsonb, ans smallint, why text)
    on conflict (id) do update set ord = excluded.ord, imp = excluded.imp, topic = excluded.topic, data = excluded.data, ans = excluded.ans, why = excluded.why where app.questions.subject = s;
  insert into app.card_links (card_id, q_id, rank)
    select x.card_id, x.q_id, x.rank from jsonb_to_recordset(coalesce(p -> 'links', '[]')) x(card_id text, q_id text, rank smallint)
    on conflict (card_id, q_id) do update set rank = excluded.rank;
  insert into app.top_questions (id, subject, topic, data, ans, why)
    select x.id, s, x.topic, x.data, x.ans, x.why from jsonb_to_recordset(coalesce(p -> 'top', '[]')) x(id text, topic text, data jsonb, ans smallint, why text)
    on conflict (id) do update set topic = excluded.topic, data = excluded.data, ans = excluded.ans, why = excluded.why where app.top_questions.subject = s;
  if exists (select 1 from jsonb_to_recordset(coalesce(p -> 'exams', '[]')) x(kind text, q_ids text[]), unnest(x.q_ids) i
             where case when x.kind = 'top' then not exists (select 1 from app.top_questions t where t.id = i and t.subject = s) else not exists (select 1 from app.questions t where t.id = i and t.subject = s) end) then raise exception 'bad_exam'; end if;
  insert into app.exams (id, subject, kind, n, secs, q_ids, written)
    select s || '-' || x.kind || x.n, s, x.kind, x.n, x.secs, x.q_ids, coalesce(x.written, '[]') from jsonb_to_recordset(coalesce(p -> 'exams', '[]')) x(kind text, n smallint, secs int, q_ids text[], written jsonb)
    on conflict (id) do update set secs = excluded.secs, q_ids = excluded.q_ids, written = excluded.written;
  return jsonb_build_object('exams', (select count(*) from app.exams where subject = s), 'cards', (select count(*) from app.cards where subject = s), 'questions', (select count(*) from app.questions where subject = s), 'links', (select count(*) from app.card_links));
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.exam_list(text), public.start_exam(text), public.exam_state(uuid), public.save_exam(uuid, int, int), public.finish_exam(uuid), public.next_top(uuid), public.answer_top(uuid, int, int) from public, anon, authenticated;
grant execute on function public.exam_list(text), public.start_exam(text), public.exam_state(uuid), public.save_exam(uuid, int, int), public.finish_exam(uuid), public.next_top(uuid), public.answer_top(uuid, int, int) to authenticated;
