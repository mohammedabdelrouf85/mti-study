-- Search, and a page for each small topic (a "part", like JOIN): its slides, its cards and its questions together.
-- Both read only what a student may see already. A question is found by its text and its choices, never by its answer.

-- One spelling for everything that is compared: small letters, one form of alef, ya and ta marbuta, no marks, no "ال", and a space between Arabic and English.
create function app.norm(p text) returns text language sql immutable parallel safe set search_path = '' as $$
  select ' ' || trim(regexp_replace(regexp_replace(' ' || regexp_replace(regexp_replace(regexp_replace(translate(
    regexp_replace(replace(lower(coalesce(p, '')), 'c++', ' cpp '), '[ـ' || chr(1611) || '-' || chr(1618) || ']', '', 'g'),
    'أإآىةؤئ', 'اااايهوي'), '([a-z0-9])([ء-ي])', '\1 \2', 'g'), '([ء-ي])([a-z0-9])', '\1 \2', 'g'), '[^a-z0-9ء-ي]+', '  ', 'g') || ' ',
    ' [وبفك]?ال(?=[ء-ي ])', ' ', 'g'), ' +', ' ', 'g')) $$;
create function app.lines(p jsonb) returns text language sql immutable parallel safe set search_path = '' as $$
  select coalesce(string_agg(x #>> '{}', ' ¦ '), '') from jsonb_path_query(p, 'strict $.** ? (@.type() == "string")') x $$;
create function app.page_find(p_data jsonb) returns text[] language sql immutable parallel safe set search_path = '' as $$
  select array_agg(app.norm((g ->> 't') || ' ' || app.lines(g -> 'tr') || ' ' || app.lines(g -> 'ex')) order by o) from jsonb_array_elements(p_data -> 'pages') with ordinality x(g, o) $$;
alter table app.cards add column find text generated always as (app.norm(app.lines(data -> 'q') || ' ' || app.lines(data -> 'a'))) stored;
alter table app.questions add column find text generated always as (app.norm((data ->> 'q') || ' ' || coalesce(data ->> 'code', '') || ' ' || app.lines(data -> 'o'))) stored;
alter table app.lessons add column find text[] generated always as (app.page_find(data)) stored;

create table app.parts (
  id text primary key check (id ~ '^[a-z0-9]+_[a-z0-9_]{1,40}$'),
  subject text not null references app.subjects,
  ord int not null,
  topic text not null,                   -- the big topic it is shown under
  title jsonb not null,                  -- [English, Arabic]
  keys text not null default '',         -- other words students write for it
  re text not null,                      -- what its cards, questions and slides mention
  topics text[] not null default '{}',   -- other big topics to look in, or * for the whole subject
  lessons text[] not null default '{}',  -- lessons (id) and single slides (id#picture) that belong to it whatever they mention
  cards text[] not null default '{}', qs text[] not null default '{}', pages jsonb not null default '[]',   -- filled by app.build_parts
  find text generated always as (app.norm((title ->> 0) || ' ' || (title ->> 1) || ' ' || keys)) stored
);
create index on app.parts (subject, ord);
alter table app.parts enable row level security;
revoke all on app.parts from public, anon, authenticated;

-- Run it after the parts or the content of a subject change.
-- The question side decides. The answer side of a card and the text under a slide are read only when that says nothing, and the choices of a question only when two of them agree.
create function app.build_parts(p_subject text) returns void language sql security definer set search_path = '' as $$
  with item as (
      select 'c' kind, id, topic, ord, imp, lower(app.lines(data -> 'q')) a, lower(app.lines(data -> 'a')) b, null::jsonb o, '' t from app.cards where subject = p_subject
      union all select 'q', id, topic, ord, imp, lower(concat_ws(' ¦ ', data ->> 'q', data ->> 'code')), '', case when data ? 'tf' then '[]' else data -> 'o' end, '' from app.questions where subject = p_subject
      union all select 'p', l.id || '#' || (g ->> 'pic'), l.topic, l.ord * 1000 + n, l.imp, lower(g ->> 't'), lower(app.lines(g -> 'tr')), null, g ->> 't' from app.lessons l, jsonb_array_elements(l.data -> 'pages') with ordinality x(g, n) where l.subject = p_subject),
    first as (select p.id part, i.kind, i.id, i.imp, i.ord, i.t from app.parts p join item i on (i.topic = p.topic or i.topic = any(p.topics) or '*' = any(p.topics)) where p.subject = p_subject and (i.a || app.norm(i.a)) ~ p.re),
    whole as (select p.id part, i.kind, i.id, i.imp, i.ord, i.t from app.parts p join item i on i.kind = 'p' and (split_part(i.id, '#', 1) = any(p.lessons) or i.id = any(p.lessons)) where p.subject = p_subject),
    got as (select kind, id from first union select kind, id from whole),
    hits as materialized (select * from first union select * from whole
    union select p.id, i.kind, i.id, i.imp, i.ord, i.t from app.parts p join item i on i.topic = p.topic or i.topic = any(p.topics) or '*' = any(p.topics)
      where p.subject = p_subject and not exists (select 1 from got where got.kind = i.kind and got.id = i.id)
        and case when i.kind = 'q' then (select count(*) from jsonb_array_elements_text(i.o) c where (lower(c) || app.norm(c)) ~ p.re) >= 2 else (i.b || app.norm(i.b)) ~ p.re end),
    sums as (select p.id,
      coalesce(array_agg(h.id order by h.imp, h.ord, h.id) filter (where h.kind = 'c'), '{}') cards,
      coalesce(array_agg(h.id order by h.imp, h.ord, h.id) filter (where h.kind = 'q'), '{}') qs,
      coalesce(jsonb_agg(jsonb_build_array(split_part(h.id, '#', 1), split_part(h.id, '#', 2), h.t) order by split_part(h.id, '#', 1) = any(p.lessons) or h.id = any(p.lessons) desc, h.ord) filter (where h.kind = 'p'), '[]') pages
      from app.parts p left join hits h on h.part = p.id where p.subject = p_subject group by p.id)
  update app.parts p set cards = s.cards, qs = s.qs, pages = s.pages from sums s where s.id = p.id;
$$;

create function public.parts(p_subject text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r boolean := app.may_read_lessons(p_subject); begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 't', topic, 'title', title, 'cards', cards, 'qs', qs, 'pages', case when r then pages else '[]' end) order by ord), '[]')
    from app.parts where subject = p_subject);
end $$;

-- Every word has to be there, as the start of a word. No subject: all of them.
create function public.search(p_q text, p_subject text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u app.profiles := app.me(); w text[]; k text[]; begin
  select array_agg(x) into w from (select regexp_replace(regexp_replace(x, '(ss|sh|ch|x)es$', '\1'), '([a-z]{3}[^s])s$', '\1') x
    from unnest(string_to_array(trim(app.norm(left(p_q, 80))), ' ')) with ordinality y(x, n)
    where x <> '' and x <> all(array['يعني','ايه','ازاي','ليه','شرح','اشرح','عايز','في','من','علي','عن','و','او','the','a','an','of','is','what','how','and','في','ما','هو','هي','معني','موضوع','درس','اسيله','اسئله','كروت']) order by n limit 6) z;
  if w is null or length(array_to_string(w, '')) < 2 then return jsonb_build_object('short', true); end if;
  select array_agg('% ' || x || '%') into k from unnest(w) x;
  return jsonb_build_object(
    'parts', (select coalesce(jsonb_agg(jsonb_build_object('s', subject, 'id', id, 't', topic, 'title', title, 'cards', cardinality(cards), 'qs', cardinality(qs), 'pages', case when app.may_read_lessons(subject) then jsonb_array_length(pages) else 0 end) order by f, z, n desc, id), '[]')
      from (select *, find not like all(k) f, case when app.norm(title ->> 0) like all(k) or app.norm(title ->> 1) like all(k) then length(title ->> 0) else 99 end z, cardinality(cards) + cardinality(qs) + 5 * jsonb_array_length(pages) n from app.parts
        where (p_subject is null or subject = p_subject) and case when exists (select 1 from app.parts where (p_subject is null or subject = p_subject) and find like all(k)) then find like all(k) else find like any(k) end order by z, n desc, id limit 8) x),
    'pages', (with m as (select l.subject, l.id, l.data, l.imp, l.ord, n - 1 i, app.norm(l.data -> 'pages' -> (n::int - 1) ->> 't') not like all(k) f
        from app.lessons l, unnest(l.find) with ordinality x(t, n) where (p_subject is null or l.subject = p_subject) and x.t like all(k) and app.may_read_lessons(l.subject))
      select jsonb_build_object('n', (select count(*) from m), 'list', coalesce((select jsonb_agg(jsonb_build_object('s', subject, 'l', id, 'title', data -> 'title', 'p', data -> 'pages' -> i::int ->> 'pic', 't', data -> 'pages' -> i::int ->> 't') order by f, imp, ord, i) from (select * from m order by f, imp, ord, i limit 10) y), '[]'))),
    'cards', (with m as (select *, app.norm(app.lines(data -> 'q')) not like all(k) f from app.cards where (p_subject is null or subject = p_subject) and find like all(k))
      select jsonb_build_object('n', (select count(*) from m), 'list', coalesce((select jsonb_agg(jsonb_build_object('s', subject, 'id', id, 't', topic, 'q', data -> 'q') order by f, imp, ord) from (select * from m order by f, imp, ord limit 10) y), '[]'))),
    'qs', (with m as (select *, app.norm(concat_ws(' ', data ->> 'q', data ->> 'code')) not like all(k) f from app.questions where (p_subject is null or subject = p_subject) and find like all(k))
      select jsonb_build_object('n', (select count(*) from m), 'list', coalesce((select jsonb_agg(jsonb_build_object('s', subject, 'id', id, 't', topic, 'q', data ->> 'q', 'code', data ->> 'code', 'tf', data ? 'tf') order by f, imp, ord) from (select * from m order by f, imp, ord limit 10) y), '[]'))));
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.parts(text), public.search(text, text) from public, anon, authenticated;
grant execute on function public.parts(text), public.search(text, text) to authenticated;
