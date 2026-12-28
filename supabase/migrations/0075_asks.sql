-- A student asks another student, or a friend, about a subject. One question gets one answer, so there is no chat.
-- Both texts are reviewed here in the database before the other student sees them, and nobody but the two and the admin can read them.
-- Needs 0063 (friends) and 0074 (posts: app.text_check). Its private word lists are loaded beside it into app.ask_words.

-- ---------- the review ----------
-- term: a word that shows the text is about studying. The rest are patterns on the simple form of the text:
-- fine (usual in a question although the shared review refuses it: money, date, "I can't understand"), personal (about the person: refused), look (an admin decides)
create table app.ask_words (w text not null, k text not null check (k in ('term', 'fine', 'personal', 'look')), primary key (w, k));

-- Stricter than a comment, because only one student reads it: what is personal is refused, and what has no word of study waits for an admin.
-- Kinder with the words of the subjects: numbers of a problem are not a phone number, and one unknown word in a clear question passes
create function app.ask_check(p_text text, p_answer boolean default false, out verdict text, out reason text, out hit text) language plpgsql stable security definer set search_path = '' as $$
declare t text := app.text_plain(p_text); q text; fine text; sep text := '[^0-9a-z\u0621-\u064a]*'; m text; signs int; many boolean; i int; begin
  q := ' ' || btrim(regexp_replace(regexp_replace(t, '(.)\1{2,}', '\1', 'g'), '[^a-z0-9\u0621-\u064a]+', ' ', 'g')) || ' ';
  if exists (select 1 from app.phrases y where y.k = 'care' and q ~ y.re) then select c.* into verdict, reason, hit from app.text_check(p_text, true) c; return; end if;   -- someone who may be in danger comes before everything
  select btrim((regexp_match(q, '( (' || w || ')(?= ))'))[1]) into m from app.ask_words where k = 'personal' and q ~ (' (' || w || ')(?= )') limit 1;
  if m is not null then verdict := 'no'; reason := 'dating'; hit := m; return; end if;
  -- an Egyptian mobile number, whatever is between its digits. Zeros and ones alone are a binary number
  m := (regexp_match(t, '(?:^|[^0-9])((?:2' || sep || ')?0' || sep || '1' || sep || '[0125](?:' || sep || '[0-9]){8})(?![0-9])'))[1];
  if m ~ '[2-9]' then verdict := 'no'; reason := 'contact'; hit := m; return; end if;
  many := regexp_replace(t, '(?<=[0-9])[\s.()_*-](?=[0-9])', '', 'g') ~ '[0-9]{9,}';
  t := regexp_replace(t, '(?<=[0-9])[\s.()_*-]+(?=[0-9])', ' , ', 'g');
  t := regexp_replace(t, '[×÷≤≥≠√∑Σπσμβ²³→←±≈%‰°]', ' , ', 'g');   -- signs of a problem
  -- the usual words of the subjects, and single letters (a choice, a variable) unless they spell something
  select string_agg(w, '|') into fine from app.ask_words where k = 'fine';
  if fine is not null then t := regexp_replace(t, '(?<![a-z0-9\u0621-\u064a])(' || fine || ')(?![a-z0-9\u0621-\u064a])', ' كده ', 'g'); end if;
  if q !~ '( [a-z\u0621-\u064a]){3} ' then t := regexp_replace(t, '(?<![a-z0-9\u0621-\u064a.@/_-])[a-z\u0621-\u064a](?![.@/_-]*[a-z0-9\u0621-\u064a])', ' كده ', 'g'); end if;
  select count(distinct v) into signs from regexp_split_to_table(regexp_replace(t, '(.)\1{2,}', '\1', 'g'), '[^a-z0-9\u0621-\u064a]+') v where v <> '' and exists (select 1 from app.word_forms(v, true) f join app.ask_words y on y.w = f and y.k = 'term');
  for i in 1..3 loop
    select c.* into verdict, reason, hit from app.text_check(t, true) c;
    exit when i = 3 or verdict <> 'wait' or reason is distinct from 'unknown' or hit is null or hit !~ '^[\u0621-\u064a]+$' or q ~ (' يا ' || hit || ' ') or signs < 2 * i;   -- the second unknown word needs twice the words of study
    t := regexp_replace(t, '(?<![a-z0-9\u0621-\u064a])' || hit || '(?![a-z0-9\u0621-\u064a])', ' كده ', 'g');
  end loop;
  if verdict <> 'ok' then return; end if;
  select btrim((regexp_match(q, '( (' || w || ')(?= ))'))[1]) into hit from app.ask_words where k = 'look' and q ~ (' (' || w || ')(?= )') limit 1;
  if hit is not null then verdict := 'wait'; reason := 'soft'; return; end if;
  if many and signs < 2 then verdict := 'wait'; reason := 'numbers'; return; end if;
  -- "42", "B" or "100 x 2 = 200" is an answer
  if signs = 0 and not (p_answer and t ~ '[0-9][ ,]*[=+*/%-]') and not (p_answer and btrim(regexp_replace(replace(t, 'كده', ''), '[^a-z\u0621-\u064a]+', '', 'g')) = '' and length(p_text) <= 20) then verdict := 'wait'; reason := 'plain'; end if;
end $$;

-- ---------- questions ----------
-- state: review (the question waits for an admin), no (it was refused), open (waits for the answer), done (answered), pass (will not be answered), gone (deleted)
create table app.asks (
  id bigint generated always as identity primary key,
  from_id uuid not null references app.profiles on delete cascade,
  to_id uuid not null references app.profiles on delete cascade check (to_id <> from_id),
  subject text not null references app.subjects (key) on delete cascade,
  q_id text references app.questions on delete set null,   -- the question of the site it is about, if there is one
  state text not null check (state in ('review', 'no', 'open', 'done', 'pass', 'gone')),
  helped boolean not null default false,
  hid_from boolean not null default false, hid_to boolean not null default false,   -- out of the list of the one who reported it
  at timestamptz not null default now()
);
create index on app.asks (from_id, at desc);
create index on app.asks (to_id, at desc);
create index on app.asks (q_id) where q_id is not null;
-- the question itself and every try to answer it. state as in app.posts
create table app.ask_texts (
  id bigint generated always as identity primary key,
  ask_id bigint not null references app.asks on delete cascade,
  user_id uuid not null references app.profiles on delete cascade,
  answer boolean not null,
  body text not null check (char_length(body) <= 500),
  state text not null check (state in ('ok', 'wait', 'no', 'gone')),
  reason text, hit text,
  flag text, flag_at timestamptz, flag_open boolean not null default false,   -- the report of the other student
  at timestamptz not null default now()
);
create index on app.ask_texts (ask_id);
create index on app.ask_texts (user_id, at desc);
create unique index one_question on app.ask_texts (ask_id) where not answer;
create unique index one_answer on app.ask_texts (ask_id) where answer and state in ('ok', 'wait');
create table app.ask_prefs (user_id uuid primary key references app.profiles on delete cascade, who text not null check (who in ('all', 'friends', 'off')));   -- no row: all
create table app.ask_blocks (user_id uuid not null references app.profiles on delete cascade, other uuid not null references app.profiles on delete cascade, at timestamptz not null default now(), primary key (user_id, other));
create index on app.ask_blocks (other);
do $$ declare t text; begin
  foreach t in array array['ask_words', 'asks', 'ask_texts', 'ask_prefs', 'ask_blocks'] loop
    execute format('alter table app.%I enable row level security', t); execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

create function app.ask_num(p text) returns int language sql immutable set search_path = '' as $$
  select case p when 'day' then 5    -- questions of one student in a day. The refused and the deleted count too
    when 'pair' then 2               -- questions to the same student that have no answer yet
    when 'box' then 10               -- questions that wait for one student
    when 'answers' then 30           -- tries to answer in a day
    when 'tries' then 5              -- tries to answer one question
    when 'reports' then 20 end $$;

-- in the bell. For a student: n 0 a question came, 1 the answer came, 2 refused, 3 the admin accepted it, 4 the admin deleted it, 5 my answer helped
-- for the admins: 6 refused, 7 waits, 8 reported, 9 someone may need help
alter table app.notices add column ask_id bigint references app.asks on delete cascade;
create index on app.notices (ask_id) where ask_id is not null;
do $$ declare c text; begin   -- added to the list that is live, whatever other changes put in it
  select pg_get_constraintdef(oid) into strict c from pg_constraint where conname = 'notices_kind_check' and conrelid = 'app.notices'::regclass;
  if position('ARRAY[' in c) = 0 then raise exception 'kinds'; end if;
  alter table app.notices drop constraint notices_kind_check;
  execute 'alter table app.notices add constraint notices_kind_check ' || replace(c, 'ARRAY[', 'ARRAY[''help''::text, ');
end $$;
-- to a student, about the other one
create function app.ask_tell(p_user uuid, p_other uuid, p_n int, p app.asks) returns void language sql security definer set search_path = '' as $$
  insert into app.notices (user_id, kind, n, title, body, ask_id) select p_user, 'help', p_n, app.shown(f.id, f.username, f.name_state, p_user), p.subject, p.id from app.profiles f where f.id = p_other $$;
create function app.ask_admins(p app.ask_texts, p_n int, p_reason text) returns void language sql security definer set search_path = '' as $$
  insert into app.notices (user_id, kind, n, title, body, ask_id) select a.id, 'help', p_n, (select username from app.profiles where id = p.user_id), coalesce(p_reason, '') || E'\n' || p.body, p.ask_id from app.profiles a where a.role = 'admin' $$;
-- what the review said, to the writer and the admins
create function app.ask_judged(x app.ask_texts) returns void language plpgsql security definer set search_path = '' as $$
begin
  if x.state = 'no' then
    insert into app.notices (user_id, kind, n, title, body, ask_id) values (x.user_id, 'help', 2, x.reason, x.body, x.ask_id);
    perform app.ask_admins(x, case when x.reason in ('care', 'sad') then 9 else 6 end, x.reason);
  elsif x.state = 'wait' then perform app.ask_admins(x, 7, x.reason); end if;
end $$;

create function app.ask_who(p uuid) returns text language sql stable security definer set search_path = '' as $$ select coalesce((select who from app.ask_prefs where user_id = p), 'all') $$;
create function app.ask_blocked(p uuid, q uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.ask_blocks where (user_id = p and other = q) or (user_id = q and other = p)) $$;
create function app.ask_find(p_me uuid, p_name text) returns uuid language plpgsql stable security definer set search_path = '' as $$
declare i uuid; begin
  select x.id into i from app.profiles x where app.shown(x.id, x.username, x.name_state, p_me) = btrim(p_name) order by x.created_at limit 1;
  if i is null then raise exception 'no_student'; end if;
  if i = p_me then raise exception 'ask_self'; end if;
  return i;
end $$;

-- one question as one of its two students sees it. A text that was refused or waits is shown to its writer only
create function app.ask_json(a app.asks, p_me uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'u', app.shown(o.id, o.username, o.name_state, p_me), 'mine', a.from_id = p_me, 's', a.subject, 'state', a.state, 'at', a.at, 'helped', a.helped,
    'b', (select body from app.ask_texts where ask_id = a.id and not answer),
    'q', (select jsonb_strip_nulls(jsonb_build_object('id', q.id, 'q', q.data -> 'q', 'code', q.data -> 'code', 'o', q.data -> 'o', 'tf', case when app.is_tf(q.data) then true end)) from app.questions q where q.id = a.q_id),
    'a', (select jsonb_build_object('b', x.body, 'at', x.at, 'state', x.state) from app.ask_texts x where x.ask_id = a.id and x.answer and (x.state = 'ok' or (x.state = 'wait' and x.user_id = p_me))))
  from app.profiles o where o.id = case when a.from_id = p_me then a.to_id else a.from_id end $$;

-- everything of the page: what waits for my answer, what I asked, what I answered, and my settings
create function public.asks() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me app.profiles := app.me(); begin
  return jsonb_build_object(
    'got', (select coalesce(jsonb_agg(app.ask_json(a, me.id) order by a.id), '[]') from app.asks a where a.to_id = me.id and a.state = 'open' and not a.hid_to and not app.ask_blocked(me.id, a.from_id)),
    'mine', (select coalesce(jsonb_agg(app.ask_json(l.a, me.id) order by (l.a).id desc), '[]') from (select a from app.asks a where a.from_id = me.id and a.state in ('review', 'open', 'done', 'pass') and not a.hid_from order by a.id desc limit 50) l),
    'old', (select coalesce(jsonb_agg(app.ask_json(l.a, me.id) order by (l.a).id desc), '[]') from (select a from app.asks a where a.to_id = me.id and a.state = 'done' and not a.hid_to order by a.id desc limit 50) l),
    'left', greatest(0, app.ask_num('day') - (select count(*) from app.asks where from_id = me.id and at >= app.day_start())),
    'who', app.ask_who(me.id),
    'pals', (select coalesce(jsonb_agg(app.shown(f.id, f.username, f.name_state, me.id) order by f.username), '[]') from app.profiles f where f.id in (select app.friends_of(me.id)) and app.ask_who(f.id) <> 'off' and not app.ask_blocked(me.id, f.id)),
    'blocks', (select coalesce(jsonb_agg(app.shown(f.id, f.username, f.name_state, me.id) order by b.at desc), '[]') from app.ask_blocks b join app.profiles f on f.id = b.other where b.user_id = me.id));
end $$;

create function public.ask_send(p_name text, p_subject text, p_body text, p_q text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me_locked(); o uuid := app.ask_find(me.id, p_name); b text := regexp_replace(app.clean(p_body), '\s*\n\s*', E'\n', 'g'); c record; a app.asks; x app.ask_texts; w text; begin
  if b = '' or char_length(b) > 300 then raise exception 'bad_ask'; end if;
  if not exists (select 1 from app.questions where subject = p_subject) or (p_q is not null and not exists (select 1 from app.questions where id = p_q and subject = p_subject)) then raise exception 'bad_item'; end if;
  -- as in explain(): not about a question that is being tested now
  if p_q is not null then
    if exists (select 1 from app.exam_tries where user_id = me.id and done_at is null and ends_at > now()) then raise exception 'exam_open'; end if;
    if exists (select 1 from app.quiz_items i join app.quizzes z on z.id = i.quiz_id where z.user_id = me.id and z.done_at is null and i.q_id = p_q and i.choice is null) then raise exception 'not_answered'; end if;
  end if;
  if exists (select 1 from app.ask_blocks where user_id = me.id and other = o) then raise exception 'ask_blocked'; end if;
  w := app.ask_who(o);   -- being blocked looks the same as being closed
  if w = 'off' or (w = 'friends' and not app.are_friends(me.id, o)) or app.ask_blocked(me.id, o) then raise exception 'ask_closed'; end if;
  if me.role <> 'admin' then
    if (select count(*) from app.asks where from_id = me.id and at >= app.day_start()) >= app.ask_num('day') then raise exception 'ask_limit'; end if;
    if exists (select 1 from app.asks y join app.ask_texts z on z.ask_id = y.id and not z.answer where y.from_id = me.id and y.to_id = o and z.body = b and y.at > now() - interval '1 day') then raise exception 'post_same'; end if;
    if (select count(*) from app.asks where from_id = me.id and to_id = o and state in ('review', 'open')) >= app.ask_num('pair') then raise exception 'ask_pair'; end if;
    if (select count(*) from app.asks where to_id = o and state in ('review', 'open')) >= app.ask_num('box') then raise exception 'ask_busy'; end if;
    select * into c from app.ask_check(b);
  else select 'ok' verdict, null::text reason, null::text hit into c; end if;
  insert into app.asks (from_id, to_id, subject, q_id, state) values (me.id, o, p_subject, p_q, case c.verdict when 'ok' then 'open' when 'wait' then 'review' else 'no' end) returning * into a;
  insert into app.ask_texts (ask_id, user_id, answer, body, state, reason, hit) values (a.id, me.id, false, b, c.verdict, c.reason, left(c.hit, 80)) returning * into x;
  if x.state = 'ok' then perform app.ask_tell(o, me.id, 0, a); else perform app.ask_judged(x); end if;
  return jsonb_build_object('state', x.state, 'reason', case when x.state = 'no' then x.reason end);
end $$;

create function public.ask_answer(p_id bigint, p_body text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me_locked(); b text := regexp_replace(app.clean(p_body), '\s*\n\s*', E'\n', 'g'); c record; a app.asks; x app.ask_texts; begin
  if b = '' or char_length(b) > 500 then raise exception 'bad_answer'; end if;
  select * into a from app.asks where id = p_id and to_id = me.id and state = 'open' and not hid_to for update;
  if a.id is null or app.ask_blocked(me.id, a.from_id) or exists (select 1 from app.ask_texts where ask_id = a.id and answer and state = 'wait') then raise exception 'ask_gone'; end if;
  if me.role <> 'admin' then
    if (select count(*) from app.ask_texts where user_id = me.id and answer and at >= app.day_start()) >= app.ask_num('answers') or (select count(*) from app.ask_texts where ask_id = a.id and answer) >= app.ask_num('tries') then raise exception 'post_limit'; end if;
    select * into c from app.ask_check(b, true);
  else select 'ok' verdict, null::text reason, null::text hit into c; end if;
  insert into app.ask_texts (ask_id, user_id, answer, body, state, reason, hit) values (a.id, me.id, true, b, c.verdict, c.reason, left(c.hit, 80)) returning * into x;
  if x.state = 'ok' then
    update app.asks set state = 'done' where id = a.id;
    delete from app.notices where ask_id = a.id and user_id = me.id and n = 0;
    perform app.ask_tell(a.from_id, me.id, 1, a);
  else perform app.ask_judged(x); end if;
  return jsonb_build_object('state', x.state, 'reason', case when x.state = 'no' then x.reason end);
end $$;

-- "I can't answer this one". The one who asked sees it in the list, without a notice
create function public.ask_pass(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me(); begin
  update app.asks set state = 'pass' where id = p_id and to_id = me.id and state = 'open';
  if not found then raise exception 'ask_gone'; end if;
  update app.ask_texts set state = 'gone', body = '', reason = null, hit = null where ask_id = p_id and answer and state = 'wait';
  delete from app.notices where ask_id = p_id and (n = 7 or (user_id = me.id and n = 0));
end $$;

-- everything of it leaves both students
create function app.ask_drop(p_id bigint) returns void language sql security definer set search_path = '' as $$
  delete from app.notices where ask_id = p_id;
  update app.ask_texts set state = 'gone', body = '', reason = null, hit = null, flag_open = false where ask_id = p_id;
  update app.asks set state = 'gone' where id = p_id $$;
-- The one who asked deletes all of it. The one who answered takes the answer back, and can write another. What was reported stays for the admin until it is decided
create function public.ask_delete(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me(); a app.asks; begin
  select * into a from app.asks where id = p_id and me.id in (from_id, to_id) and state not in ('gone', 'no') for update;
  if a.id is null then raise exception 'ask_gone'; end if;
  if exists (select 1 from app.ask_texts where ask_id = a.id and flag_open) then
    if a.from_id = me.id then update app.asks set hid_from = true, hid_to = true, state = case when state = 'open' then 'pass' else state end where id = a.id; else update app.asks set hid_from = true, hid_to = true where id = a.id; end if;
  elsif a.from_id = me.id then perform app.ask_drop(a.id);
  else
    update app.ask_texts set state = 'gone', body = '', reason = null, hit = null where ask_id = a.id and answer and state in ('ok', 'wait');
    if not found then raise exception 'ask_gone'; end if;
    delete from app.notices where ask_id = a.id and n in (1, 5, 7);
    update app.asks set state = 'open', helped = false where id = a.id and state = 'done';
  end if;
end $$;

create function public.ask_helped(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me(); a app.asks; begin
  update app.asks set helped = true where id = p_id and from_id = me.id and state = 'done' and not helped returning * into a;
  if a.id is not null then perform app.ask_tell(a.to_id, me.id, 5, a); end if;
end $$;

-- the text of the other student goes to the admins, and leaves the list of the one who reports at once
create function public.ask_report(p_id bigint, p_why text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me_locked(); a app.asks; x app.ask_texts; begin
  if p_why is null or p_why not in ('bad', 'contact', 'politics', 'junk', 'other') then raise exception 'bad_item'; end if;
  select * into a from app.asks where id = p_id and ((to_id = me.id and state in ('open', 'done') and not hid_to) or (from_id = me.id and state = 'done' and not hid_from)) for update;
  if a.id is null then raise exception 'ask_gone'; end if;
  if (select count(*) from app.ask_texts t join app.asks y on y.id = t.ask_id where me.id in (y.from_id, y.to_id) and t.user_id <> me.id and t.flag_at >= app.day_start()) >= app.ask_num('reports') then raise exception 'post_limit'; end if;
  update app.ask_texts set flag = p_why, flag_at = now(), flag_open = true where ask_id = a.id and user_id <> me.id and state = 'ok' returning * into x;
  if x.id is null then raise exception 'ask_gone'; end if;
  update app.asks set hid_to = hid_to or to_id = me.id, hid_from = hid_from or from_id = me.id, state = case when state = 'open' then 'pass' else state end where id = a.id;
  delete from app.notices where ask_id = a.id and user_id = me.id;
  perform app.ask_admins(x, 8, p_why);
end $$;

create function public.ask_block(p_name text, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me(); o uuid := app.ask_find(me.id, p_name); begin
  if p_on is not true then delete from app.ask_blocks where user_id = me.id and other = o; return; end if;
  insert into app.ask_blocks (user_id, other) values (me.id, o) on conflict do nothing;
  delete from app.notices x using app.asks a where a.id = x.ask_id and x.user_id = me.id and x.n in (0, 1, 5) and o in (a.from_id, a.to_id) and me.id in (a.from_id, a.to_id);
  update app.asks set state = 'pass' where from_id = o and to_id = me.id and state in ('open', 'review');
end $$;
create function public.ask_open_to(p_who text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me(); begin
  if p_who is null or p_who not in ('all', 'friends', 'off') then raise exception 'bad_item'; end if;
  insert into app.ask_prefs (user_id, who) values (me.id, p_who) on conflict (user_id) do update set who = excluded.who;
end $$;

-- ---------- the admin ----------
create function public.admin_asks() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'u', f.username, 'to', o.username, 's', a.subject, 'answer', x.answer, 'b', x.body, 'at', x.at, 'state', x.state, 'reason', x.reason, 'hit', x.hit, 'flag', case when x.flag_open then x.flag end,
      'on', case when x.answer then (select body from app.ask_texts q where q.ask_id = a.id and not q.answer) end, 'q', (select q.data ->> 'q' from app.questions q where q.id = a.q_id)) order by x.id desc), '[]')
    from (select t.* from app.ask_texts t where t.state in ('wait', 'no') or t.flag_open union
      (select t.* from app.ask_texts t where t.state = 'ok' order by t.id desc limit 100)) x
    join app.asks a on a.id = x.ask_id join app.profiles f on f.id = x.user_id join app.profiles o on o.id = case when x.user_id = a.from_id then a.to_id else a.from_id end);
end $$;
-- one text. p_do: ok (deliver it, or leave it after a report), no (refuse one that waits), gone (delete it)
create function public.admin_ask(p_id bigint, p_do text) returns void language plpgsql security definer set search_path = '' as $$
declare x app.ask_texts; a app.asks; other uuid; begin
  perform app.need_admin();
  select y.* into a from app.asks y join app.ask_texts t on t.ask_id = y.id where t.id = p_id for update of y;
  select * into x from app.ask_texts where id = p_id and state <> 'gone';
  if x.id is null or p_do is null or p_do not in ('ok', 'no', 'gone') then raise exception 'ask_gone'; end if;
  other := case when x.user_id = a.from_id then a.to_id else a.from_id end;
  delete from app.notices where ask_id = a.id and n in (6, 7, 8, 9);   -- it was answered
  if p_do = 'gone' then
    if x.state = 'ok' then insert into app.notices (user_id, kind, n, title, body) values (x.user_id, 'help', 4, '', x.body); end if;
    if not x.answer then
      delete from app.notices where ask_id = a.id and n <> 4; perform app.ask_drop(a.id);
    else
      delete from app.notices where ask_id = a.id and n in (1, 5);
      update app.ask_texts set state = 'gone', body = '', reason = null, hit = null, flag_open = false where id = x.id;
      if x.state = 'ok' then update app.asks set state = 'pass', helped = false where id = a.id; end if;
    end if;
    return;
  end if;
  if x.state = 'ok' then update app.ask_texts set flag_open = false where id = x.id; return; end if;   -- a report that was looked at
  if p_do = 'no' then
    update app.ask_texts set state = 'no', reason = 'admin' where id = x.id;
    if not x.answer then update app.asks set state = 'no' where id = a.id; end if;
    if x.state = 'wait' then insert into app.notices (user_id, kind, n, title, body, ask_id) values (x.user_id, 'help', 2, 'admin', x.body, a.id); end if;
    return;
  end if;
  -- it can no longer arrive: the other one blocked the writer, or it was answered or deleted meanwhile
  if app.ask_blocked(x.user_id, other) or (x.answer and a.state <> 'open') or (not x.answer and a.state not in ('review', 'no'))
    or (x.answer and exists (select 1 from app.ask_texts where ask_id = a.id and answer and id <> x.id and state in ('ok', 'wait'))) then raise exception 'ask_gone'; end if;
  delete from app.notices where ask_id = a.id and user_id = x.user_id and n = 2;
  update app.ask_texts set state = 'ok', reason = null, hit = null where id = x.id;
  update app.asks set state = case when x.answer then 'done' else 'open' end where id = a.id;
  if x.answer then delete from app.notices where ask_id = a.id and user_id = x.user_id and n = 0; end if;
  insert into app.notices (user_id, kind, n, title, body, ask_id) values (x.user_id, 'help', 3, '', x.body, a.id);
  perform app.ask_tell(other, x.user_id, x.answer::int, a);
end $$;

-- ---------- what is already there ----------
do $$ declare a text; b text; begin
  a := pg_get_functiondef('public.home_state()'::regprocedure);   -- how many questions wait for me
  b := replace(a, '''bell'', app.bell(p.id),', '''bell'', app.bell(p.id), ''asks'', (select count(*) from app.asks x where x.to_id = p.id and x.state = ''open'' and not x.hid_to and not app.ask_blocked(p.id, x.from_id)
      and not exists (select 1 from app.ask_texts y where y.ask_id = x.id and y.answer and y.state = ''wait'')),'); if a = b then raise exception 'home'; end if; execute b;
  -- the nightly clean-up: refused texts after 30 days, as in the posts, and what was deleted once it no longer counts for the day
  a := pg_get_functiondef('app.prune_notices()'::regprocedure);
  b := regexp_replace(a, ';?\s*\$function\$\s*$', E';\n  delete from app.asks where (state = ''no'' and at < now() - interval ''30 days'') or (state = ''gone'' and at < now() - interval ''2 days'');\n  delete from app.ask_texts where answer and ((state = ''no'' and at < now() - interval ''30 days'') or (state = ''gone'' and at < now() - interval ''2 days'')) $function$'); if a = b then raise exception 'prune'; end if; execute b;
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['asks()', 'ask_send(text, text, text, text)', 'ask_answer(bigint, text)', 'ask_pass(bigint)', 'ask_delete(bigint)', 'ask_helped(bigint)', 'ask_report(bigint, text)', 'ask_block(text, boolean)', 'ask_open_to(text)', 'admin_asks()', 'admin_ask(bigint, text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
