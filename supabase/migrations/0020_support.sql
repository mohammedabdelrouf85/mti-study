-- Mistake reports, messages to the admin, and a rating of the site.
-- A student reads and writes only their own. Only an admin sees everyone's and answers. Nothing here gives a student an answer key:
-- a report hands back no more than the text that was already on their page.
create table app.tickets (
  id bigint generated always as identity primary key,
  user_id uuid not null references app.profiles on delete cascade,
  kind text not null check (kind in ('q', 'card', 'slide', 'essay', 'support')),
  ref text not null default '',          -- the question, card, picture of the slide, or written question
  subject text references app.subjects,
  title text not null default '',        -- its text when it was reported, so a later correction does not hide what was meant
  state text not null default 'wait' check (state in ('wait', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'support') = (ref = ''))
);
create unique index one_report on app.tickets (user_id, kind, ref) where kind <> 'support';
create index on app.tickets (user_id, updated_at desc);
create index on app.tickets (state, updated_at);
create index on app.tickets (kind, ref);
create table app.ticket_msgs (
  id bigint generated always as identity primary key,
  ticket_id bigint not null references app.tickets on delete cascade,
  by_admin boolean not null default false,
  why text not null default '',
  body text not null default '' check (length(body) <= 1000),
  at timestamptz not null default now(),
  check (body <> '' or why <> '')
);
create index on app.ticket_msgs (ticket_id, id);
create table app.feedback (              -- one for each student, who can change it later
  user_id uuid primary key references app.profiles on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  tags text[] not null default '{}',
  body text not null default '' check (length(body) <= 1000),
  at timestamptz not null default now()
);
do $$ declare t text; begin
  foreach t in array array['tickets', 'ticket_msgs', 'feedback'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ticket: for the admins, n is how many wait for an answer. reply: for the student
do $$ declare a text; b text; begin   -- adds to the list that is live, whatever other changes put in it
  a := pg_get_constraintdef((select oid from pg_constraint where conrelid = 'app.notices'::regclass and conname = 'notices_kind_check'));
  b := replace(a, '''place''::text', '''ticket''::text, ''reply''::text, ''place''::text'); if a = b then raise exception 'kinds'; end if;
  alter table app.notices drop constraint notices_kind_check;
  execute 'alter table app.notices add constraint notices_kind_check ' || b;
end $$;

-- ---------- helpers ----------
create function app.clean(p text) returns text language sql immutable set search_path = '' as $$ select btrim(coalesce(p, ''), E' \n\r\t') $$;

-- what a report is about. Something the student could not have on their page looks the same as something that does not exist.
-- "written" is a written question inside an exam, given as exam:place, and is kept as the same question in the essays list
create function app.ticket_ref(p app.profiles, p_kind text, p_ref text, out ref text, out subject text, out title text) language plpgsql stable security definer set search_path = '' as $$
begin
  if p_kind = 'q' then
    select x.id, x.subject, x.data ->> 'q' into ref, subject, title from app.questions x where x.id = p_ref;
    if ref is null then
      select x.id, x.subject, x.data ->> 'q' into ref, subject, title from app.top_questions x where x.id = p_ref and exists (
        select 1 from app.exam_items i join app.exam_tries t on t.id = i.try_id where t.user_id = p.id and i.q_id = x.id and (i.asked_at is not null or t.done_at is not null));
    end if;
  elsif p_kind = 'card' then
    select x.id, x.subject, x.data -> 'q' ->> 0 into ref, subject, title from app.cards x where x.id = p_ref;
  elsif p_kind = 'slide' then
    select i.id, i.subject, coalesce(g ->> 't', l.data -> 'title' ->> 0) into ref, subject, title
      from app.lesson_pics i join app.lessons l on l.subject = i.subject, jsonb_array_elements(l.data -> 'pages') g
      where i.id = p_ref and g ->> 'pic' = i.id and app.may_read_lessons(i.subject) limit 1;
  elsif p_kind = 'essay' then
    select x.id, x.subject, x.w -> 'q' ->> 0 into ref, subject, title from app.essays x where x.id = p_ref;
  elsif p_kind = 'written' and p_ref ~ '^[a-z0-9_-]{1,40}:[0-9]{1,2}$' then
    select e.subject || ':' || left(md5(w.x -> 'q' ->> 0), 12), e.subject, w.x -> 'q' ->> 0 into ref, subject, title
      from app.exams e, lateral (select e.written -> split_part(p_ref, ':', 2)::int x) w where e.id = split_part(p_ref, ':', 1) and e.kind = 'full' and w.x is not null;
  end if;
  title := left(coalesce(title, ''), 400);
end $$;

-- 40 messages a day, reports and replies together
create function app.ticket_limit(p_user uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if (select count(*) from app.ticket_msgs m join app.tickets t on t.id = m.ticket_id where t.user_id = p_user and not m.by_admin and m.at > now() - interval '1 day') >= 40 then raise exception 'ticket_limit'; end if;
end $$;

-- the bell of the admins holds one line for all that waits: an unopened one is brought up to date and does not ring again
create function app.ticket_bell() returns void language plpgsql security definer set search_path = '' as $$
declare c int := (select count(*) from app.tickets where state = 'wait'); begin
  if c = 0 then delete from app.notices where kind = 'ticket'; return; end if;
  update app.notices x set n = c, at = now() from app.profiles f where x.kind = 'ticket' and f.id = x.user_id and x.id > f.notice_seen;
  insert into app.notices (user_id, kind, n) select f.id, 'ticket', c from app.profiles f
    where f.role = 'admin' and not exists (select 1 from app.notices x where x.user_id = f.id and x.kind = 'ticket' and x.id > f.notice_seen);
end $$;
-- an account that goes takes its tickets with it
create function app.ticket_gone() returns trigger language plpgsql security definer set search_path = '' as $$
begin if not exists (select 1 from app.tickets where state = 'wait') then delete from app.notices where kind = 'ticket'; end if; return null; end $$;
create trigger ticket_gone after delete on app.tickets for each statement execute function app.ticket_gone();

create function app.ticket_json(t app.tickets) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'kind', t.kind, 'ref', t.ref, 'subject', t.subject, 'title', t.title, 'state', t.state, 'at', t.updated_at,
    'msgs', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'admin', m.by_admin, 'why', m.why, 'body', m.body, 'at', m.at) order by m.id), '[]') from app.ticket_msgs m where m.ticket_id = t.id)) $$;

-- for home_state: what this student already reported and is still waiting, and for an admin how many wait for an answer
create function app.support_state(p app.profiles) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('refs', (select coalesce(jsonb_agg(t.kind || ':' || t.ref), '[]') from app.tickets t where t.user_id = p.id and t.kind <> 'support' and t.state = 'wait'),
    'wait', case when p.role = 'admin' then (select count(*) from app.tickets where state = 'wait') end) $$;

-- ---------- the student ----------
create function public.ticket_send(p_kind text, p_ref text, p_why text, p_body text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); b text := app.clean(p_body); r record; i bigint; begin
  if p_kind is null or p_why is null or length(b) > 1000 then raise exception 'bad_ticket'; end if;
  if p_kind = 'support' then
    if p_why not in ('site', 'account', 'idea', 'other') or b = '' then raise exception 'bad_ticket'; end if;
  elsif p_why not in ('answer', 'text', 'unclear', 'pic', 'other') or (p_why = 'other' and b = '') then raise exception 'bad_ticket'; end if;
  perform app.ticket_limit(p.id);
  if p_kind = 'support' then
    insert into app.tickets (user_id, kind) values (p.id, 'support') returning id into i;
  else
    select * into r from app.ticket_ref(p, p_kind, p_ref);
    if r.ref is null then raise exception 'bad_item'; end if;
    -- the same thing reported again goes on in the same place
    insert into app.tickets (user_id, kind, ref, subject, title) values (p.id, case p_kind when 'written' then 'essay' else p_kind end, r.ref, r.subject, r.title)
      on conflict (user_id, kind, ref) where kind <> 'support' do update set state = 'wait', updated_at = now(), title = excluded.title returning id into i;
  end if;
  insert into app.ticket_msgs (ticket_id, why, body) values (i, p_why, b);
  perform app.ticket_bell();
  return app.support_state(p);
end $$;

create function public.ticket_say(p_id bigint, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); b text := app.clean(p_body); begin
  if b = '' or length(b) > 1000 then raise exception 'bad_ticket'; end if;
  perform app.ticket_limit(p.id);
  update app.tickets set state = 'wait', updated_at = now() where id = p_id and user_id = p.id;
  if not found then raise exception 'bad_item'; end if;
  insert into app.ticket_msgs (ticket_id, body) values (p_id, b);
  perform app.ticket_bell();
end $$;

create function public.my_support() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return jsonb_build_object(
    'list', (select coalesce(jsonb_agg(app.ticket_json(x) order by (x).updated_at desc), '[]') from (select x from app.tickets x where x.user_id = p.id order by x.updated_at desc limit 100) l),
    'feedback', (select jsonb_build_object('stars', f.stars, 'tags', f.tags, 'body', f.body, 'at', f.at) from app.feedback f where f.user_id = p.id));
end $$;

create function public.feedback_send(p_stars int, p_tags text[], p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); b text := app.clean(p_body); g text[] := (select coalesce(array_agg(distinct x), '{}') from unnest(p_tags) x); begin
  if p_stars is null or p_stars not between 1 and 5 or length(b) > 1000
    or not g <@ (case when p_stars = 5 then array['l_lesson', 'l_qs', 'l_exams', 'l_points', 'l_look', 'l_all'] else array['slow', 'few', 'many', 'hard', 'wrong', 'lesson', 'lost', 'phone', 'points', 'bug'] end) then raise exception 'bad_feedback'; end if;
  insert into app.feedback (user_id, stars, tags, body) values (p.id, p_stars, g, b)
    on conflict (user_id) do update set stars = excluded.stars, tags = excluded.tags, body = excluded.body, at = now();
end $$;

-- ---------- the admin ----------
-- everything that waits, oldest first, then the newest of the rest
create function public.admin_tickets() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (select coalesce(jsonb_agg(app.ticket_json(x) || jsonb_build_object('u', f.username, 'device', f.device,
      -- whether this student already answered it, so a reply does not give the answer away. null: not yet
      'solved', case (x).kind when 'q' then coalesce((select a.last_ok from app.attempts a where a.user_id = f.id and a.q_id = (x).ref),
          (select i.ok from app.exam_items i join app.exam_tries t on t.id = i.try_id where t.user_id = f.id and i.q_id = (x).ref and t.done_at is not null order by t.done_at desc limit 1)) end)
      order by (x).state = 'done', case when (x).state = 'wait' then (x).updated_at end, (x).updated_at desc), '[]')
    from (select x from app.tickets x order by x.state = 'done', case when x.state = 'wait' then x.updated_at end, x.updated_at desc limit 300) l join app.profiles f on f.id = (x).user_id);
end $$;

-- the thing itself as it is now, with its answer
create function public.admin_ticket_item(p_id bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t app.tickets; begin
  perform app.need_admin();
  select * into t from app.tickets where id = p_id;
  return case t.kind
    when 'q' then (select jsonb_build_object('d', q.data, 'ans', q.ans, 'why', q.why) from app.any_question q where q.id = t.ref)
    when 'card' then (select jsonb_build_object('d', c.data) from app.cards c where c.id = t.ref)
    when 'slide' then (select jsonb_build_object('d', g, 'lesson', l.data -> 'title') from app.lessons l, jsonb_array_elements(l.data -> 'pages') g where l.subject = t.subject and g ->> 'pic' = t.ref limit 1)
    when 'essay' then (select jsonb_build_object('d', e.w) from app.essays e where e.id = t.ref) end;
end $$;

-- An empty reply closes it without a word. p_all: also everyone else who is waiting on the same thing. Gives back how many it reached
create function public.admin_reply(p_id bigint, p_body text, p_all boolean) returns int language plpgsql security definer set search_path = '' as $$
declare t app.tickets; b text := app.clean(p_body); ids bigint[]; begin
  perform app.need_admin();
  if length(b) > 1000 then raise exception 'bad_ticket'; end if;
  select * into t from app.tickets where id = p_id for update;
  if t.id is null then raise exception 'bad_item'; end if;
  ids := array(select x.id from app.tickets x where x.id = t.id or (p_all and t.kind <> 'support' and x.kind = t.kind and x.ref = t.ref and x.state = 'wait') for update);
  update app.tickets set state = 'done', updated_at = now() where id = any(ids);
  if b <> '' then
    insert into app.ticket_msgs (ticket_id, by_admin, body) select i, true, b from unnest(ids) i;
    insert into app.notices (user_id, kind, title, body) select x.user_id, 'reply', case when x.kind = 'support' then '' else 'report' end, b from app.tickets x where x.id = any(ids);
  end if;
  if not exists (select 1 from app.tickets where state = 'wait') then delete from app.notices where kind = 'ticket'; end if;
  return cardinality(ids);
end $$;

-- the average counts students only
create function public.admin_feedback() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (with s as (select f.* from app.feedback f join app.profiles p on p.id = f.user_id where p.role = 'student')
    select jsonb_build_object('n', (select count(*) from s), 'avg', (select round(avg(stars), 1) from s),
      'stars', (select jsonb_agg((select count(*) from s where stars = g) order by g) from generate_series(1, 5) g),
      'tags', (select coalesce(jsonb_agg(jsonb_build_array(x.t, x.c) order by x.c desc, x.t), '[]') from (select t, count(*) c from s, unnest(tags) t group by t) x),
      'list', (select coalesce(jsonb_agg(to_jsonb(y) order by y.at desc), '[]') from (select p.username u, p.role = 'admin' admin, f.stars, f.tags, f.body, f.at from app.feedback f join app.profiles p on p.id = f.user_id order by f.at desc limit 200) y)));
end $$;

-- ---------- what the pages already read ----------
do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.home_state()'::regprocedure);
  b := replace(a, '''bell'', app.bell(p.id), ', '''bell'', app.bell(p.id), ''support'', app.support_state(p), '); if a = b then raise exception 'home'; end if; execute b;
  a := pg_get_functiondef('app.dump()'::regprocedure);
  b := replace(a, '''study'',', '''tickets'', (select jsonb_agg(to_jsonb(x)) from app.tickets x), ''ticket_msgs'', (select jsonb_agg(to_jsonb(x)) from app.ticket_msgs x), ''feedback'', (select jsonb_agg(to_jsonb(x)) from app.feedback x), ''study'','); if a = b then raise exception 'dump'; end if; execute b;
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.ticket_send(text, text, text, text), public.ticket_say(bigint, text), public.my_support(), public.feedback_send(int, text[], text), public.admin_tickets(), public.admin_ticket_item(bigint), public.admin_reply(bigint, text, boolean), public.admin_feedback() from public, anon, authenticated;
grant execute on function public.ticket_send(text, text, text, text), public.ticket_say(bigint, text), public.my_support(), public.feedback_send(int, text[], text), public.admin_tickets(), public.admin_ticket_item(bigint), public.admin_reply(bigint, text, boolean), public.admin_feedback() to authenticated;
