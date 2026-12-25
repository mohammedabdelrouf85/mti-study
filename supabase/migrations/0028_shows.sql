-- Animated explanations with a voice, for some slides. "scene" is what to draw and when, "mp3" is the voice.
-- They follow the lock of the lessons. Their own schema keeps them out of the copies of people's data: they can be made again from the project's files.
create schema media; revoke all on schema media from public;
create table media.shows (
  id text primary key references app.lesson_pics on delete cascade,   -- the slide
  subject text not null references app.subjects,
  secs smallint not null check (secs between 5 and 400),
  scene jsonb not null check (length(scene::text) < 100000),
  mp3 bytea not null check (length(mp3) between 1000 and 2000000)
);
create index on media.shows (subject);
alter table media.shows alter column mp3 set storage external;   -- already compressed
alter table media.shows enable row level security;
revoke all on media.shows from public, anon, authenticated;

-- which slides of a subject have one: {slide: [version, seconds, lesson]}
create function public.show_list(p_subject text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.may_read_lessons(p_subject) then raise exception 'no_lesson'; end if;
  return (select coalesce(jsonb_object_agg(s.id, jsonb_build_array(left(md5(md5(s.mp3) || s.scene::text), 8), s.secs,
      (select l.id from app.lessons l where l.subject = p_subject and l.data -> 'pages' @> jsonb_build_array(jsonb_build_object('pic', s.id)) order by l.ord limit 1))), '{}')
    from media.shows s where s.subject = p_subject);
end $$;
create function public.show(p_id text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s media.shows; begin
  select * into s from media.shows where id = p_id;
  if not app.may_read_lessons(s.subject) or s.id is null then raise exception 'no_lesson'; end if;
  return jsonb_build_object('scene', s.scene, 'mp3', replace(encode(s.mp3, 'base64'), E'\n', ''));
end $$;
-- p: {subject, shows: [{id, secs, scene, b64}], drop: [ids]}
create function public.admin_shows(p jsonb) returns int language plpgsql security definer set search_path = '' as $$
declare s text := p ->> 'subject'; begin
  perform app.need_admin();
  insert into media.shows (id, subject, secs, scene, mp3)
    select x.id, i.subject, x.secs, x.scene, decode(x.b64, 'base64') from jsonb_to_recordset(coalesce(p -> 'shows', '[]')) x(id text, secs smallint, scene jsonb, b64 text) join app.lesson_pics i on i.id = x.id and i.subject = s
    on conflict (id) do update set secs = excluded.secs, scene = excluded.scene, mp3 = excluded.mp3;
  delete from media.shows where subject = s and id in (select jsonb_array_elements_text(coalesce(p -> 'drop', '[]')));
  return (select count(*) from media.shows where subject = s);
end $$;
revoke all on function public.show_list(text), public.show(text), public.admin_shows(jsonb) from public, anon, authenticated;
grant execute on function public.show_list(text), public.show(text), public.admin_shows(jsonb) to authenticated;
