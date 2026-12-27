-- Friends. A request rings the other student's bell, and the two are friends only after it is accepted. No messages between students:
-- a request carries no text. Friends see what everyone sees (names and points), and besides that only the notes that the writer picked them for.
create table app.friends (
  a uuid not null references app.profiles on delete cascade,   -- who asked
  b uuid not null references app.profiles on delete cascade check (b <> a),
  state text not null default 'sent' check (state in ('sent', 'yes', 'no', 'off')),   -- no: b refused, so a cannot ask again. off: a took it back
  at timestamptz not null default now(),
  primary key (a, b)
);
create unique index one_friendship on app.friends (least(a, b), greatest(a, b));   -- one row for two students, whoever asked
create index on app.friends (b);
alter table app.friends enable row level security;
revoke all on app.friends from public, anon, authenticated;

create function app.friend_num(p text) returns int language sql immutable set search_path = '' as $$
  select case p when 'max' then 50       -- friends of one student
    when 'open' then 20                  -- requests sent and not answered
    when 'day' then 20                   -- requests sent in a day
    when 'goal' then 200 end $$;         -- the biggest step that the "how to pass them" part gives at once

-- n in a notice: 0 a request came, 1 it was accepted, 2 a friend shared a note. title is the other student, body the subject of the note
do $$ declare d text; begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conrelid = 'app.notices'::regclass and conname = 'notices_kind_check';
  if d is null or position('ARRAY[' in d) = 0 then raise exception 'kinds of notices'; end if;
  alter table app.notices drop constraint notices_kind_check;
  execute 'alter table app.notices add constraint notices_kind_check ' || replace(d, 'ARRAY[', 'ARRAY[''friend''::text, ');
end $$;
alter table app.notices add column friend uuid references app.profiles on delete cascade;
create index on app.notices (friend) where friend is not null;

create function app.friend_tell(p_user uuid, p_from uuid, p_n int, p_body text default '') returns void language sql security definer set search_path = '' as $$
  insert into app.notices (user_id, kind, n, title, body, friend)
    select p_user, 'friend', p_n, app.shown(f.id, f.username, f.name_state, p_user), p_body, f.id from app.profiles f where f.id = p_from $$;

create function app.are_friends(p uuid, q uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.friends where state = 'yes' and ((a = p and b = q) or (a = q and b = p))) $$;
create function app.friends_of(p uuid) returns setof uuid language sql stable security definer set search_path = '' as $$
  select case when a = p then b else a end from app.friends where state = 'yes' and p in (a, b) $$;
-- what the page of another student shows: yes, sent (by me), got (waits for me), no (they refused). Null: nothing between us
create function app.friend_state(p_me uuid, p_other uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when state = 'yes' then 'yes' when state = 'sent' then case when a = p_me then 'sent' else 'got' end when state = 'no' and a = p_me then 'no' end
    from app.friends where (a = p_me and b = p_other) or (a = p_other and b = p_me) $$;

-- the student with this name as it is shown to me. Holds the two in one fixed order, so two requests that meet cannot make two answers
create function app.friend_find(p_me uuid, p_name text) returns uuid language plpgsql security definer set search_path = '' as $$
declare i uuid; begin
  select x.id into i from app.profiles x where app.shown(x.id, x.username, x.name_state, p_me) = btrim(p_name) order by x.created_at limit 1;
  if i is null then raise exception 'no_student'; end if;
  if i = p_me then raise exception 'friend_self'; end if;
  perform 1 from app.profiles where id in (p_me, i) order by id for update;
  return i;
end $$;
create function app.friend_room(p uuid, q uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if greatest((select count(*) from app.friends_of(p)), (select count(*) from app.friends_of(q))) >= app.friend_num('max') then raise exception 'friend_full'; end if;
end $$;

-- ---------- asking, answering, leaving ----------
create function public.friend_ask(p_name text) returns text language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); o uuid := app.friend_find(p.id, p_name); f app.friends; begin
  select * into f from app.friends where (a = p.id and b = o) or (a = o and b = p.id);
  if f.state = 'yes' then return 'yes'; end if;
  if f.state = 'sent' and f.a = p.id then return 'sent'; end if;
  if f.state = 'no' and f.a = p.id then raise exception 'friend_no'; end if;
  if f.state = 'off' and f.a = p.id and f.at >= app.day_start() then raise exception 'friend_again'; end if;   -- so nobody rings a bell again and again
  perform app.friend_room(p.id, o);
  if f.state = 'sent' then   -- they had asked me already
    update app.friends set state = 'yes' where a = o and b = p.id;
    delete from app.notices where user_id = p.id and friend = o and n = 0;
    perform app.friend_tell(o, p.id, 1);
    return 'yes';
  end if;
  if (select count(*) from app.friends where a = p.id and state = 'sent') >= app.friend_num('open') then raise exception 'friend_open'; end if;
  if (select count(*) from app.friends where a = p.id and at >= app.day_start()) >= app.friend_num('day') then raise exception 'friend_day'; end if;
  delete from app.friends where (a = p.id and b = o) or (a = o and b = p.id);
  insert into app.friends (a, b) values (p.id, o);
  perform app.friend_tell(o, p.id, 0);
  return 'sent';
end $$;

-- a refusal is not told to the one who asked
create function public.friend_answer(p_name text, p_ok boolean) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); o uuid := app.friend_find(p.id, p_name); begin
  if p_ok is null or not exists (select 1 from app.friends where a = o and b = p.id and state = 'sent') then raise exception 'friend_gone'; end if;
  if p_ok then perform app.friend_room(p.id, o); end if;
  update app.friends set state = case when p_ok then 'yes' else 'no' end where a = o and b = p.id;
  delete from app.notices where user_id = p.id and friend = o and n = 0;
  if p_ok then perform app.friend_tell(o, p.id, 1); end if;
end $$;

-- takes back my request, or ends the friendship. Silent, and what the two shared stops showing both ways
create function public.friend_drop(p_name text) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); o uuid := app.friend_find(p.id, p_name); begin
  update app.friends set state = 'off' where a = p.id and b = o and state = 'sent';
  if not found then
    delete from app.friends where state = 'yes' and ((a = p.id and b = o) or (a = o and b = p.id));
    if not found then raise exception 'friend_gone'; end if;
    delete from app.note_shares s using app.student_notes n where n.id = s.note_id and ((n.user_id = p.id and s.friend_id = o) or (n.user_id = o and s.friend_id = p.id));
  end if;
  delete from app.notices where (user_id = o and friend = p.id) or (user_id = p.id and friend = o);
end $$;

-- ---------- the ranking of my own circle ----------
-- What is enough to earn p_goal points in a subject, each way by itself: the next questions if they are right the first time,
-- the next cards once they are memorised and pass their quiz (they come in tens), or time. A way that cannot reach it is left out.
create function app.friend_ways(p_user uuid, p_subject text, p_goal int) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'mcq', (select min(n) from (select row_number() over w n, sum(app.question_value(q)) over w s from app.questions q
        where q.subject = p_subject and not app.is_tf(q.data) and not exists (select 1 from app.attempts t where t.user_id = p_user and t.q_id = q.id) window w as (order by q.ord, q.id)) x where s >= p_goal),
    'card', (select (ceil(min(n) / 10.0) * 10)::int from (select row_number() over w n, sum(app.card_value(c.imp, true)) over w s from app.cards c
        where c.subject = p_subject and not exists (select 1 from app.card_states t where t.user_id = p_user and t.card_id = c.id) window w as (order by c.ord, c.id)) x where s >= p_goal),
    'secs', case when p_goal <= 60 then p_goal * app.time_step() end)) $$;

-- every friend and me, counted exactly as in the site's ranking. b is the badge: site (one of the first 10 of the site),
-- top (the first of this circle in a subject), best (the subject with most of their points)
create function public.friends(p_span text default 'week', p_subject text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); r jsonb; me int; mine int; up jsonb; gap int; begin
  if p_span is null or p_span not in ('day', 'week', 'month', 'all') then raise exception 'bad_span'; end if;
  with c as (select f.* from app.profiles f where f.id = p.id or f.id in (select app.friends_of(p.id))),
    s as (select c.id, app.shown(c.id, c.username, c.name_state, p.id) u, app.place(c.id, c.username, c.total) site,
      case when p_span = 'all' then c.total else coalesce((select sum(x.pts)::int from app.points x where x.user_id = c.id and x.at >= app.span_start(p_span) and app.in_span(x.kind)), 0) end pts from c),
    l as (select *, row_number() over (order by pts desc, u) r from s),
    k as (select c.id, b.subject, sum(b.pts) n from c cross join lateral app.points_by(c.id) b where b.subject is not null group by 1, 2 having sum(b.pts) > 0),
    t as (select *, row_number() over (partition by subject order by n desc, id) = 1 as first, count(*) over (partition by subject) > 1 as many from k),
    g as (select distinct on (id) id, subject, first and many as top from t order by id, (first and many) desc, n desc, subject)
  select jsonb_agg(jsonb_build_object('r', l.r, 'u', l.u, 'pts', l.pts, 'me', l.id = p.id,
      'b', case when l.site <= 10 then jsonb_build_object('k', 'site', 'n', l.site) when g.subject is not null then jsonb_build_object('k', case when g.top then 'top' else 'best' end, 's', g.subject) end) order by l.r),
    (max(l.r) filter (where l.id = p.id))::int, max(l.pts) filter (where l.id = p.id) into r, me, mine from l left join g on g.id = l.id;
  if me > 1 then
    up := r -> (me - 2); gap := (up ->> 'pts')::int - mine + 1;   -- one more than theirs passes them
    up := jsonb_build_object('u', up -> 'u', 'gap', gap, 'first', (r -> 0 ->> 'pts')::int - mine + 1, 'goal', least(gap, app.friend_num('goal')), 'ways', app.friend_ways(p.id, p_subject, least(gap, app.friend_num('goal'))));
  end if;
  return jsonb_build_object('rows', r, 'up', up, 'max', app.friend_num('max'),
    'got', (select coalesce(jsonb_agg(jsonb_build_object('u', app.shown(x.id, x.username, x.name_state, p.id), 'at', f.at) order by f.at desc), '[]') from app.friends f join app.profiles x on x.id = f.a where f.b = p.id and f.state = 'sent'),
    'sent', (select coalesce(jsonb_agg(jsonb_build_object('u', app.shown(x.id, x.username, x.name_state, p.id), 'at', f.at) order by f.at desc), '[]') from app.friends f join app.profiles x on x.id = f.b where f.a = p.id and f.state = 'sent'));
end $$;

-- ---------- notes shared with friends ----------
-- The site is not a place to exchange numbers. A mobile number, an email or a social link is not shared in a note
create function app.has_contact(p text) returns boolean language sql immutable set search_path = '' as $$
  select t ~ '(^|[^0-9])((\+|00)20[ .-]?1|01)[0125]([ .-]?[0-9]){8}($|[^0-9])' or t ~* '(wa\.me|t\.me|m\.me|whatsapp\.com|instagram\.com|facebook\.com|fb\.com|snapchat\.com|tiktok\.com|telegram\.me|discord\.gg)' or t ~* '[a-z0-9_.+-]+@(gmail|yahoo|hotmail|outlook|live|icloud)\.'
  from (select translate(p, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789') t) x $$;

-- w: the friends who can read it, by their shown names
create or replace function app.note_json(n app.student_notes) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', n.id, 's', n.subject, 't', n.title, 'b', n.body, 'at', n.updated_at,
    'w', (select coalesce(jsonb_agg(app.shown(f.id, f.username, f.name_state, n.user_id) order by f.username), '[]') from app.note_shares s join app.profiles f on f.id = s.friend_id where s.note_id = n.id)) $$;

do $$ declare a text := pg_get_functiondef('public.note_save(uuid, text, text, text)'::regprocedure); b text; begin
  b := replace(a, 'update app.student_notes set title', 'if exists (select 1 from app.note_shares s join app.student_notes x on x.id = s.note_id where x.id = p_id and x.user_id = me.id) and app.has_contact(t || E''\n'' || b) then raise exception ''note_contact''; end if;
  update app.student_notes set title');
  if a = b then raise exception 'note_save'; end if; execute b;
end $$;

-- the whole list of who reads one of my notes. A name that is not a friend is refused. The bell of a friend rings once a day for my notes
create function public.note_share(p_id uuid, p_names text[]) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); n app.student_notes; ids uuid[]; i uuid; begin   -- held, as in friend_drop: nobody stops being a friend in between
  select * into n from app.student_notes where id = p_id and user_id = p.id for update;
  if n.id is null then raise exception 'bad_item'; end if;
  select coalesce(array_agg(x.id), '{}') into ids from app.profiles x where x.id in (select app.friends_of(p.id)) and app.shown(x.id, x.username, x.name_state, p.id) = any (p_names);
  if p_names is null or cardinality(ids) <> (select count(distinct x) from unnest(p_names) x) then raise exception 'friend_gone'; end if;
  if cardinality(ids) > 0 and app.has_contact(n.title || E'\n' || n.body) then raise exception 'note_contact'; end if;
  delete from app.note_shares where note_id = n.id and friend_id <> all (ids);
  foreach i in array ids loop
    insert into app.note_shares (note_id, friend_id) values (n.id, i) on conflict do nothing;
    if found and not exists (select 1 from app.notices x where x.user_id = i and x.friend = p.id and x.n = 2 and x.at >= app.day_start()) then perform app.friend_tell(i, p.id, 2, n.subject); end if;
  end loop;
  return app.note_json(n);
end $$;

-- the notes that friends picked me for. The friendship is checked again here, whatever the table says
create function public.friend_notes(p_subject text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 's', n.subject, 't', n.title, 'b', n.body, 'at', n.updated_at, 'u', app.shown(f.id, f.username, f.name_state, p.id)) order by n.updated_at desc, n.id), '[]')
    from app.note_shares s join app.student_notes n on n.id = s.note_id join app.profiles f on f.id = n.user_id
    where s.friend_id = p.id and app.are_friends(p.id, n.user_id) and (p_subject is null or n.subject = p_subject));
end $$;

-- a note that should not be here goes to the admin with its text, as a message to the support, and leaves my list
create function public.note_report(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me_locked(); n app.student_notes; t text; i bigint; begin
  select x.* into n from app.student_notes x join app.note_shares s on s.note_id = x.id where x.id = p_id and s.friend_id = p.id and app.are_friends(p.id, x.user_id);
  if n.id is null then raise exception 'bad_item'; end if;
  perform app.ticket_limit(p.id);
  t := btrim(n.title || E'\n' || n.body, E' \n\r\t');
  insert into app.tickets (user_id, kind) values (p.id, 'support') returning id into i;
  insert into app.ticket_msgs (ticket_id, why, body) select i, 'other', 'بلاغ عن نوتة شاركها ' || app.shown(f.id, f.username, f.name_state, p.id) from app.profiles f where f.id = n.user_id;   -- the one who reports reads this too
  insert into app.ticket_msgs (ticket_id, body) select i, x from (select k, btrim(substr(t, k, 1000), E' \n\r\t') x from generate_series(1, length(t), 1000) k) y where x <> '' order by k;
  delete from app.note_shares where note_id = n.id and friend_id = p.id;
  perform app.ticket_bell();
end $$;

-- ---------- what the pages already read ----------
do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.home_state()'::regprocedure);
  b := replace(a, '''bell'', app.bell(p.id),', '''bell'', app.bell(p.id), ''friend_asks'', (select count(*) from app.friends x where x.b = p.id and x.state = ''sent''),'); if a = b then raise exception 'home'; end if; execute b;
  a := pg_get_functiondef('public.profile(text)'::regprocedure);
  b := replace(a, 'if f.id <> p.id then return o; end if;', 'if f.id <> p.id then return o || jsonb_build_object(''friend'', app.friend_state(p.id, f.id)); end if;'); if a = b then raise exception 'profile'; end if; execute b;
  a := pg_get_functiondef('app.dump()'::regprocedure);
  b := replace(a, '''study'',', '''friends'', (select jsonb_agg(to_jsonb(x)) from app.friends x), ''study'','); if a = b then raise exception 'dump'; end if; execute b;
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.friend_ask(text), public.friend_answer(text, boolean), public.friend_drop(text), public.friends(text, text), public.note_share(uuid, text[]), public.friend_notes(text), public.note_report(uuid) from public, anon, authenticated;
grant execute on function public.friend_ask(text), public.friend_answer(text, boolean), public.friend_drop(text), public.friends(text, text), public.note_share(uuid, text[]), public.friend_notes(text), public.note_report(uuid) to authenticated;
