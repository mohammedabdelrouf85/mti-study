-- Explanations: a picture of the real slide or page, its Arabic translation and a few points.
-- Until a subject has a row in lesson_open, the server gives its texts and pictures to admins only.
create table app.lessons (
  id text primary key check (id ~ '^[a-z0-9_]{2,40}$'),
  subject text not null references app.subjects,
  ord int not null,
  imp smallint not null check (imp between 1 and 3),
  topic text not null,
  data jsonb not null                    -- title, and the pages in order, each with the id of its picture
);
create index on app.lessons (subject, ord);
create table app.lesson_pics (
  id text primary key check (id ~ '^[a-z0-9_-]{2,60}$'),
  subject text not null references app.subjects,
  pic bytea not null check (length(pic) between 100 and 600000)   -- webp
);
alter table app.lesson_pics alter column pic set storage external;   -- already compressed
create table app.lesson_open (subject text primary key references app.subjects, at timestamptz not null default now());
do $$ declare t text; begin
  foreach t in array array['lessons', 'lesson_pics', 'lesson_open'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

create function app.may_read_lessons(p_subject text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return p.role = 'admin' or exists (select 1 from app.lesson_open where subject = p_subject);
end $$;

-- A closed lesson, a closed picture and one that does not exist all look the same from outside.
create function public.lesson_list(p_subject text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.may_read_lessons(p_subject) then raise exception 'no_lesson'; end if;
  return jsonb_build_object('open', exists (select 1 from app.lesson_open where subject = p_subject), 'list',
    (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'imp', imp, 'topic', topic, 'title', data -> 'title', 'n', jsonb_array_length(data -> 'pages')) order by ord, id), '[]') from app.lessons where subject = p_subject));
end $$;
create function public.lesson(p_id text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare l app.lessons; begin
  select * into l from app.lessons where id = p_id;
  if not app.may_read_lessons(l.subject) or l.id is null then raise exception 'no_lesson'; end if;
  return l.data || jsonb_build_object('id', l.id, 'imp', l.imp, 'topic', l.topic);
end $$;
create function public.lesson_pic(p_id text) returns text language plpgsql stable security definer set search_path = '' as $$
declare s text; b bytea; begin
  select subject into s from app.lesson_pics where id = p_id;
  if not app.may_read_lessons(s) or s is null then raise exception 'no_lesson'; end if;
  select pic into b from app.lesson_pics where id = p_id;
  return replace(encode(b, 'base64'), E'\n', '');
end $$;

-- p: {subject, pics: [{id, b64}], lessons: [...], drop: [lesson ids]}. Pictures come first, in several calls.
create function public.admin_lessons(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s text := p ->> 'subject'; m text; begin
  perform app.need_admin();
  if not exists (select 1 from app.subjects where key = s) then raise exception 'bad_subject'; end if;
  insert into app.lesson_pics (id, subject, pic)
    select x.id, s, decode(x.b64, 'base64') from jsonb_to_recordset(coalesce(p -> 'pics', '[]')) x(id text, b64 text)
    on conflict (id) do update set pic = excluded.pic where app.lesson_pics.subject = s;
  insert into app.lessons (id, subject, ord, imp, topic, data)
    select x.id, s, x.ord, x.imp, x.topic, x.data from jsonb_to_recordset(coalesce(p -> 'lessons', '[]')) x(id text, ord int, imp smallint, topic text, data jsonb)
    on conflict (id) do update set ord = excluded.ord, imp = excluded.imp, topic = excluded.topic, data = excluded.data where app.lessons.subject = s;
  delete from app.lessons where subject = s and id in (select jsonb_array_elements_text(coalesce(p -> 'drop', '[]')));
  select string_agg(distinct g ->> 'pic', ', ') into m from app.lessons l, jsonb_array_elements(l.data -> 'pages') g
    where l.subject = s and not exists (select 1 from app.lesson_pics i where i.id = g ->> 'pic' and i.subject = s);
  if m is not null then raise exception 'no_picture: %', left(m, 300); end if;
  return jsonb_build_object('lessons', (select count(*) from app.lessons where subject = s), 'pics', (select count(*) from app.lesson_pics where subject = s));
end $$;

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function public.lesson_list(text), public.lesson(text), public.lesson_pic(text), public.admin_lessons(jsonb) from public, anon, authenticated;
grant execute on function public.lesson_list(text), public.lesson(text), public.lesson_pic(text), public.admin_lessons(jsonb) to authenticated;
