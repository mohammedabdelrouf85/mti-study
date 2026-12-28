-- Posts of the students: short texts, comments, reactions and reports. Every text is reviewed before anyone sees it.
-- The review runs here in the database, so no text leaves the site: app.text_check says "ok", "no" with the reason, or "wait" when it is not sure,
-- and then an admin decides. It is made to be used by other features too (questions between students).
-- Its word lists are not in this public file: they are loaded beside it into app.words and app.phrases, and app.words also learns the words of the course content.

-- ---------- the review ----------
-- k: ok (a known word), good (study and motivation), soft (an admin has to look), or why it is refused: care, sad, contact, lewd, insult, dating, politics, neg
-- x: only as it is written, without beginnings and endings
create table app.words (w text primary key, k text not null check (k in ('ok', 'good', 'soft', 'care', 'sad', 'contact', 'lewd', 'insult', 'dating', 'politics', 'neg')), x boolean not null default false);
-- re: a pattern on the simple form of the text, which has one space around every word. clear: taken out before looking for neg ("don't be afraid")
create table app.phrases (re text primary key, k text not null check (k in ('good', 'soft', 'care', 'sad', 'contact', 'lewd', 'insult', 'dating', 'politics', 'neg', 'clear')));

-- one form for every way of writing the same letters
create function app.text_plain(p text) returns text language sql immutable set search_path = '' as $$
  select translate(regexp_replace(lower(normalize(coalesce(p, ''), NFKC)), '[\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufe00-\ufe0f]', '', 'g'),
    U&'\0623\0625\0622\0671\0649\0629\0624\0626\06CC\06A9\06AF\067E\06A4\0686\0660\0661\0662\0663\0664\0665\0666\0667\0668\0669\06F0\06F1\06F2\06F3\06F4\06F5\06F6\06F7\06F8\06F9',
    U&'\0627\0627\0627\0627\064A\0647\0648\064A\064A\0643\0643\0628\0641\062C' || '01234567890123456789') $$;

-- the word itself, and what is left of it without the usual beginnings and endings. far: more of them, to know a word. Otherwise the few that keep a bad word bad
create function app.word_forms(p text, far boolean) returns setof text language sql immutable set search_path = '' as $$
  select p union
  select f from (select substr(p, length(a) + 1, length(p) - length(a) - length(z)) f
    from unnest(case when p ~ '^[a-z]' then array[''] when far then string_to_array(',و,ف,ب,ل,ك,ه,ح,م,ي,ت,ن,ا,ع,ال,وال,بال,فال,كال,عال,هال,لل,ولل,بي,بت,بن,هي,هت,هن,حي,حت,حن,ها,ما,مت,مي,يا,وب,وه,وي,وت,ون,وا,فا,ات,ان,است,وبت,وبي,ومت,وهت,وهي,وهن,ماي,مات,مابي,مابت', ',')
        else string_to_array(',و,ف,ب,ل,ك,ال,وال,بال,لل,يا,ي,ت,ن,ا,ه,هي,هت,هن,بي,بت,بن,مت,ات', ',') end) a,
      unnest(case when p ~ '^[a-z]' then string_to_array(',s,es,ed,d,ing,er,ers,ly,y,in', ',') when far then string_to_array(',ه,ها,هم,ك,كم,كو,نا,ي,ني,وا,و,ين,ون,ات,ان,ت,ش,تي,تك,ته,تها,تهم,تنا,يه,يك,لك,له,لي,لكم,لنا,كوا,وش,هوش,وه,وها,تو,توا,يش,كش,ناش,نيش,ينا,اتك,اتي,اتنا', ',')
        else string_to_array(',ه,ها,هم,ك,كم,كو,نا,ي,ني,وا,و,ين,ون,ات,ت,تك,ته,يه,يك', ',') end) z
    where p like a || '%' and right(p, length(z)) = z and length(p) - length(a) - length(z) >= case when far and z = '' then 2 else 3 end) x $$;

-- p_plain: also lets out clean words that do not encourage (comments, questions). Without it they wait for an admin
create function app.text_check(p_text text, p_plain boolean default false, out verdict text, out reason text, out hit text) language plpgsql stable security definer set search_path = '' as $$
declare t text := app.text_plain(p_text); s text; q text; ws text[]; more text[]; known int; un text[]; mash int; r record; k1 text; q0 text; begin
  verdict := 'no';
  -- laughing is not a word. A letter pressed for long is written once
  t := regexp_replace(t, '(ه{3,}|(ha){2,}h?|(خ){4,}|lo+l)', ' ', 'g');
  s := regexp_replace(t, '(.)\1{2,}', '\1', 'g');
  -- the words, with one space around each
  q := ' ' || btrim(regexp_replace(s, '[^a-z0-9\u0621-\u064a]+', ' ', 'g')) || ' ';
  ws := array_remove(string_to_array(btrim(q), ' '), '');
  -- hidden words: letters with dots or spaces between them, and numbers in the place of letters
  more := array_remove(string_to_array(regexp_replace(regexp_replace(s, '(?<=[a-z\u0621-\u064a])[^a-z0-9\u0621-\u064a\s]+(?=[a-z\u0621-\u064a])', '', 'g'), '[^a-z0-9\u0621-\u064a]+', ' ', 'g'), ' '), '')
    || (select coalesce(array_agg(replace(m[1], ' ', '')), '{}') from regexp_matches(q, '(?<= )((?:[a-z\u0621-\u064a] ){3,})', 'g') m)
    || (select coalesce(array_agg(translate(w, '013457@$', 'oieastas')), '{}') from regexp_split_to_table(s, '\s+') w where w ~ '[a-z]' and w ~ '[0-9@$]');

  -- a phone number, a link or an account
  if s ~ '(https?:|www\.|[a-z0-9-]+\.(com|net|org|me|io|eg|co|app|gg|ly|link|info|xyz|tv|live)([^a-z]|$)|@[a-z0-9_.]{3,}|[a-z0-9]@[a-z0-9])'
    or regexp_replace(s, '(?<=[0-9])[\s.()_*-]+(?=[0-9])', '', 'g') ~ '(01[0125][0-9]{8}|[0-9]{9,})'
    or (select count(*) from unnest(ws) w where w = any (array['صفر','زيرو','واحد','اتنين','اثنين','تلاته','ثلاثه','اربعه','خمسه','سته','سبعه','تمانيه','تمنيه','ثمانيه','تسعه','zero','one','two','three','four','five','six','seven','eight','nine'])) >= 6
  then k1 := 'contact'; end if;

  -- the worst first: someone who may be in danger comes before everything
  for r in select x.k, x.h from (
      select p.k, btrim((regexp_match(q, p.re))[1]) h from (select '(' || y.re || ')' re, y.k from app.phrases y where y.k not in ('good', 'clear', 'neg', 'soft')) p where q ~ p.re
      union all select d.k, v from unnest(ws || more) v join lateral (select y.k from app.words y where y.k not in ('ok', 'good', 'soft', 'neg') and (y.w = v or (not y.x and y.w in (select app.word_forms(v, false)))) limit 1) d on true
      union all select 'contact', '' where k1 is not null) x
    order by array_position(array['care', 'lewd', 'contact', 'dating', 'insult', 'politics', 'sad'], x.k) limit 1 loop
    reason := r.k; hit := r.h; return;
  end loop;

  -- "don't be afraid" and "nothing is impossible" are not negative
  q0 := q;
  for r in select y.re from app.phrases y where y.k = 'clear' loop q := regexp_replace(q, r.re, ' ', 'g'); end loop;
  select btrim((regexp_match(q, '(' || y.re || ')'))[1]) into hit from app.phrases y where y.k = 'neg' and q ~ y.re limit 1;
  if hit is null then select v into hit from unnest(array_remove(string_to_array(q, ' '), '')) v where exists (select 1 from app.words y where y.k = 'neg' and (y.w = v or (not y.x and y.w in (select app.word_forms(v, false))))) limit 1; end if;
  if hit is not null then reason := 'neg'; return; end if;

  -- no words at all: only the usual cheering signs pass
  if cardinality(ws) = 0 then
    if btrim(regexp_replace(t, '[\s💪🔥👏🎉✨🙏👍🤲🌟💯🥇🏆📚🎓😂😄😊😁🤝⭐!.]+', '', 'g')) = '' and t ~ '[💪🔥👏🎉✨🙏👍🤲🌟💯🥇🏆📚🎓😂😄😊😁🤝⭐]' then verdict := 'ok'; else reason := 'junk'; end if; return;
  end if;

  -- meaningless: words nobody writes, or one word again and again
  select coalesce(array_agg(v), '{}') into un from unnest(ws) v where not (v ~ '^[0-9]{1,4}$' or exists (select 1 from app.words y where y.w in (select app.word_forms(v, true))));
  known := cardinality(ws) - cardinality(un);
  select count(*) into mash from unnest(un) v where length(v) not between 2 and 14 or (length(v) >= 4 and ((select count(distinct c) from regexp_split_to_table(v, '') c) <= 2 or (v ~ '^[a-z]+$' and v !~ '[aeiouy]')
    or (select count(*) from generate_series(1, length(v) - 1) i where not exists (select 1 from app.words y where position(substr(v, i, 2) in y.w) > 0)) >= case when length(v) < 6 then 1 else 2 end));
  if mash * 2 >= cardinality(ws) or (known = 0 and cardinality(ws) > 1 and not q ~ '[a-z]') or (cardinality(ws) >= 5 and (select count(distinct w) from unnest(ws) w) * 3 <= cardinality(ws)) then
    reason := 'junk'; hit := un[1]; return;
  end if;

  -- everything in it is known and it encourages: it can go out. Anything else waits for a person
  verdict := 'wait';
  if cardinality(un) > 0 then reason := 'unknown'; hit := array_to_string(un[1:3], '، '); return; end if;
  if normalize(p_text, NFKC) ~ '[\u00c0-\u05ff\u0700-\u1fff\u2c00-\ufaff💋🍆🍑🔞🖕😘😍💦👅]' then reason := 'unknown'; return; end if;
  select v into hit from unnest(ws) v where exists (select 1 from app.words y where y.k = 'soft' and (y.w = v or (not y.x and y.w in (select app.word_forms(v, false))))) limit 1;
  if hit is null then select btrim((regexp_match(q, '(' || y.re || ')'))[1]) into hit from app.phrases y where y.k = 'soft' and q0 ~ y.re limit 1; end if;
  if hit is not null then reason := 'soft'; return; end if;
  if p_plain or q <> q0 or exists (select 1 from unnest(ws) v where exists (select 1 from app.words y where y.k = 'good' and (y.w = v or (not y.x and y.w in (select app.word_forms(v, true)))))) or exists (select 1 from app.phrases y where y.k = 'good' and q0 ~ y.re) then verdict := 'ok'; return; end if;
  reason := 'plain';
end $$;

-- ---------- posts ----------
-- state: ok (everyone sees it), wait (the writer and the admins), no (refused, kept 30 days so an admin can accept it), gone (deleted: the text is emptied)
create table app.posts (
  id bigint generated always as identity primary key,
  user_id uuid not null references app.profiles on delete cascade,
  parent bigint references app.posts on delete cascade,   -- the post that a comment is on
  body text not null check (char_length(body) <= 200),
  state text not null check (state in ('ok', 'wait', 'no', 'gone')),
  reason text, hit text,
  kept boolean not null default false,                    -- an admin looked at it and left it, so new reports do not hide it
  at timestamptz not null default now()
);
create index on app.posts (id desc) where parent is null and state = 'ok';
create index on app.posts (parent, id) where parent is not null;
create index on app.posts (user_id, at desc);
create index on app.posts (state) where state in ('wait', 'no');
create table app.post_likes (post_id bigint not null references app.posts on delete cascade, user_id uuid not null references app.profiles on delete cascade, k text not null check (k in ('go', 'clap', 'fire', 'pray')), primary key (post_id, user_id));
create index on app.post_likes (user_id);
create table app.post_flags (post_id bigint not null references app.posts on delete cascade, user_id uuid not null references app.profiles on delete cascade, why text not null check (why in ('bad', 'contact', 'politics', 'junk', 'other')), open boolean not null default true, at timestamptz not null default now(), primary key (post_id, user_id));
create index on app.post_flags (user_id);
do $$ declare t text; begin
  foreach t in array array['words', 'phrases', 'posts', 'post_likes', 'post_flags'] loop
    execute format('alter table app.%I enable row level security', t); execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- in the bell. post, for the writer: n 0 refused, 1 accepted, 2 deleted by the admin. mod, for the admins: n 0 refused, 1 waits, 2 reported, 3 someone may need help
alter table app.notices add column post_id bigint references app.posts on delete cascade;
create index on app.notices (post_id) where post_id is not null;
do $$ declare c text; begin   -- added to the list that is live, whatever other changes put in it
  select pg_get_constraintdef(oid) into strict c from pg_constraint where conname = 'notices_kind_check' and conrelid = 'app.notices'::regclass;
  if position('ARRAY[' in c) = 0 then raise exception 'kinds'; end if;
  alter table app.notices drop constraint notices_kind_check;
  execute 'alter table app.notices add constraint notices_kind_check ' || replace(c, 'ARRAY[', 'ARRAY[''post''::text, ''mod''::text, ');
end $$;

create function app.tell_admins(p app.posts, p_n int, p_reason text) returns void language sql security definer set search_path = '' as $$
  insert into app.notices (user_id, kind, n, title, body, post_id) select a.id, 'mod', p_n, (select username from app.profiles where id = p.user_id), coalesce(p_reason, '') || E'\n' || p.body, p.id from app.profiles a where a.role = 'admin' $$;

create function app.post_json(p app.posts, p_me app.profiles) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'u', app.shown(f.id, f.username, f.name_state, p_me.id), 'admin', f.role = 'admin', 'mine', f.id = p_me.id, 'b', p.body, 'at', p.at, 'state', p.state,
    'likes', (select coalesce(jsonb_object_agg(k, n), '{}') from (select k, count(*) n from app.post_likes where post_id = p.id group by 1) x),
    'my', (select k from app.post_likes where post_id = p.id and user_id = p_me.id), 'told', exists (select 1 from app.post_flags where post_id = p.id and user_id = p_me.id),
    'says', case when p.parent is null then (select count(*) from app.posts c where c.parent = p.id and c.state = 'ok') end)
  from app.profiles f where f.id = p.user_id $$;

-- 20 at a time, the newest first. The first page also brings the writer's own that wait
create function public.posts(p_before bigint default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me app.profiles := app.me(); begin
  return jsonb_build_object(
    'list', (select coalesce(jsonb_agg(app.post_json(x, me) order by (x).id desc), '[]') from (select x from app.posts x where x.parent is null and x.state = 'ok' and (p_before is null or x.id < p_before) order by x.id desc limit 20) l),
    'wait', (select coalesce(jsonb_agg(app.post_json(x, me) order by (x).id desc), '[]') from app.posts x where p_before is null and x.user_id = me.id and x.parent is null and x.state = 'wait'),
    'left', greatest(0, 5 - (select count(*) from app.posts where user_id = me.id and parent is null and at >= app.day_start())));
end $$;
create function public.post_says(p_id bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me app.profiles := app.me(); begin
  if not exists (select 1 from app.posts where id = p_id and parent is null and state = 'ok') then raise exception 'post_gone'; end if;
  return (select coalesce(jsonb_agg(app.post_json(x, me) order by (x).id), '[]') from (select x from app.posts x where x.parent = p_id and (x.state = 'ok' or (x.state = 'wait' and x.user_id = me.id)) order by x.id desc limit 100) l);
end $$;

-- writes a post, or a comment on one. Gives back what the review said, and the post when it can be shown to its writer
create function public.post_send(p_body text, p_parent bigint default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me_locked(); b text := regexp_replace(app.clean(p_body), '\s*\n\s*', E'\n', 'g'); c record; x app.posts; begin
  if b = '' or char_length(b) > 200 then raise exception 'bad_post'; end if;
  if p_parent is not null and not exists (select 1 from app.posts where id = p_parent and parent is null and state = 'ok') then raise exception 'post_gone'; end if;
  if me.role <> 'admin' then   -- what was refused or deleted counts too, so nobody can keep trying the review
    if (select count(*) from app.posts where user_id = me.id and (parent is null) = (p_parent is null) and at >= app.day_start()) >= (case when p_parent is null then 5 else 30 end) then raise exception 'post_limit'; end if;
    if exists (select 1 from app.posts where user_id = me.id and body = b and parent is not distinct from p_parent and at > now() - interval '1 day') then raise exception 'post_same'; end if;
  end if;
  if me.role = 'admin' then select 'ok' verdict, null::text reason, null::text hit into c; else select * into c from app.text_check(b, p_parent is not null); end if;
  insert into app.posts (user_id, parent, body, state, reason, hit) values (me.id, p_parent, b, c.verdict, c.reason, left(c.hit, 80)) returning * into x;
  if x.state = 'no' then
    insert into app.notices (user_id, kind, n, title, body, post_id) values (me.id, 'post', 0, x.reason, x.body, x.id);
    perform app.tell_admins(x, case when x.reason in ('care', 'sad') then 3 else 0 end, x.reason);
  elsif x.state = 'wait' then perform app.tell_admins(x, 1, x.reason); end if;
  return jsonb_build_object('state', x.state, 'reason', case when x.state = 'no' then x.reason end, 'post', case when x.state <> 'no' then app.post_json(x, me) end);
end $$;

-- the nightly clean-up of the bell (0048) also takes the texts that were refused a month ago
create or replace function app.prune_notices() returns void language sql security definer set search_path = '' as $$
  delete from app.notices where at <= now() - interval '7 days';
  delete from app.posts where state = 'no' and at < now() - interval '30 days' $$;

create function app.post_drop(p_id bigint) returns void language sql security definer set search_path = '' as $$
  delete from app.notices where post_id in (select id from app.posts where p_id in (id, parent));
  delete from app.post_likes where post_id in (select id from app.posts where p_id in (id, parent));
  delete from app.post_flags where post_id in (select id from app.posts where p_id in (id, parent));
  update app.posts set state = 'gone', body = '', reason = null, hit = null where p_id in (id, parent) $$;
create function public.post_delete(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me(); begin
  if exists (select 1 from app.posts where id = p_id and user_id = me.id and state <> 'gone') then perform app.post_drop(p_id); end if;
end $$;

-- one reaction for each student on a post. Null takes it back
create function public.post_react(p_id bigint, p_k text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me(); begin
  if p_k is not null and p_k not in ('go', 'clap', 'fire', 'pray') then raise exception 'bad_post'; end if;
  if not exists (select 1 from app.posts where id = p_id and state = 'ok') then raise exception 'post_gone'; end if;
  if p_k is null then delete from app.post_likes where post_id = p_id and user_id = me.id;
  else insert into app.post_likes (post_id, user_id, k) values (p_id, me.id, p_k) on conflict (post_id, user_id) do update set k = excluded.k; end if;
end $$;

-- the admins hear of the first report. Three different students hide it until an admin decides
create function public.post_report(p_id bigint, p_why text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.profiles := app.me(); x app.posts; n int; begin
  if p_why is null or p_why not in ('bad', 'contact', 'politics', 'junk', 'other') then raise exception 'bad_post'; end if;
  select * into x from app.posts where id = p_id and state = 'ok' for update;
  if x.id is null then raise exception 'post_gone'; end if;
  if x.user_id = me.id then raise exception 'bad_post'; end if;
  if (select count(*) from app.post_flags where user_id = me.id and at >= app.day_start()) >= 20 then raise exception 'post_limit'; end if;
  insert into app.post_flags (post_id, user_id, why) values (x.id, me.id, p_why) on conflict do nothing;
  if not found then return; end if;
  select count(*) into n from app.post_flags where post_id = x.id and open;
  if n = 1 then perform app.tell_admins(x, 2, p_why); end if;
  if n >= 3 and not x.kept then update app.posts set state = 'wait', reason = 'flags' where id = x.id; end if;
end $$;

-- ---------- the admin ----------
create function public.admin_posts() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'u', f.username, 'b', x.body, 'at', x.at, 'state', x.state, 'reason', x.reason, 'hit', x.hit, 'on', (select body from app.posts o where o.id = x.parent),
      'flags', (select coalesce(jsonb_object_agg(why, n), '{}') from (select why, count(*) n from app.post_flags where post_id = x.id and open group by 1) g)) order by x.id desc), '[]')
    from (select p.* from app.posts p where p.state in ('wait', 'no') or (p.state = 'ok' and exists (select 1 from app.post_flags g where g.post_id = p.id and g.open)) order by p.id desc limit 200) x join app.profiles f on f.id = x.user_id);
end $$;
-- p_do: ok (show it, or leave it after a report), no (refuse one that waits), gone (delete it)
create function public.admin_post(p_id bigint, p_do text) returns void language plpgsql security definer set search_path = '' as $$
declare x app.posts; begin
  perform app.need_admin();
  select * into x from app.posts where id = p_id and state <> 'gone' for update;
  if x.id is null or p_do is null or p_do not in ('ok', 'no', 'gone') then raise exception 'post_gone'; end if;
  delete from app.notices where post_id = x.id;   -- it was answered
  if p_do = 'gone' then
    if x.state = 'ok' or x.reason = 'flags' then insert into app.notices (user_id, kind, n, title, body) values (x.user_id, 'post', 2, '', x.body); end if;
    perform app.post_drop(x.id); return;
  end if;
  update app.post_flags set open = false where post_id = x.id;
  update app.posts set state = p_do, kept = p_do = 'ok', reason = case when p_do = 'no' then 'admin' end where id = x.id;
  if x.state <> p_do and x.reason is distinct from 'flags' then insert into app.notices (user_id, kind, n, title, body, post_id) values (x.user_id, 'post', (p_do = 'ok')::int, case when p_do = 'no' then 'admin' else '' end, x.body, x.id); end if;
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.posts(bigint), public.post_says(bigint), public.post_send(text, bigint), public.post_delete(bigint), public.post_react(bigint, text), public.post_report(bigint, text), public.admin_posts(), public.admin_post(bigint, text) from public, anon, authenticated;
grant execute on function public.posts(bigint), public.post_says(bigint), public.post_send(text, bigint), public.post_delete(bigint), public.post_react(bigint, text), public.post_report(bigint, text), public.admin_posts(), public.admin_post(bigint, text) to authenticated;
