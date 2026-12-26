-- Each animated explanation in two languages: the Arabic site plays 'ar', the English site 'en'. The calls without a language stay, and mean Arabic.
alter table media.shows add column lang text not null default 'ar' check (lang in ('ar', 'en'));
alter table media.shows drop constraint shows_pkey, add primary key (id, lang);

create function public.show_list(p_subject text, p_lang text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.may_read_lessons(p_subject) then raise exception 'no_lesson'; end if;
  return (select coalesce(jsonb_object_agg(s.id, jsonb_build_array(left(md5(md5(s.mp3) || s.scene::text), 8), s.secs,
      (select l.id from app.lessons l where l.subject = p_subject and l.data -> 'pages' @> jsonb_build_array(jsonb_build_object('pic', s.id)) order by l.ord limit 1))), '{}')
    from media.shows s where s.subject = p_subject and s.lang = p_lang);
end $$;
create function public.show(p_id text, p_lang text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s media.shows; begin
  select * into s from media.shows where id = p_id and lang = p_lang;
  if not app.may_read_lessons(s.subject) or s.id is null then raise exception 'no_lesson'; end if;
  return jsonb_build_object('scene', s.scene, 'mp3', replace(encode(s.mp3, 'base64'), E'\n', ''));
end $$;
create or replace function public.show_list(p_subject text) returns jsonb language sql stable security definer set search_path = '' as $$ select public.show_list(p_subject, 'ar') $$;
create or replace function public.show(p_id text) returns jsonb language sql stable security definer set search_path = '' as $$ select public.show(p_id, 'ar') $$;
-- p: {subject, shows: [{id, lang, secs, scene, b64}], drop: [ids]}; no lang is Arabic, drop takes both languages. Returns how many the subject has
create or replace function public.admin_shows(p jsonb) returns int language plpgsql security definer set search_path = '' as $$
declare s text := p ->> 'subject'; begin
  perform app.need_admin();
  insert into media.shows (id, lang, subject, secs, scene, mp3)
    select x.id, coalesce(x.lang, 'ar'), i.subject, x.secs, x.scene, decode(x.b64, 'base64') from jsonb_to_recordset(coalesce(p -> 'shows', '[]')) x(id text, lang text, secs smallint, scene jsonb, b64 text) join app.lesson_pics i on i.id = x.id and i.subject = s
    on conflict (id, lang) do update set secs = excluded.secs, scene = excluded.scene, mp3 = excluded.mp3;
  delete from media.shows where subject = s and id in (select jsonb_array_elements_text(coalesce(p -> 'drop', '[]')));
  return (select count(*) from media.shows where subject = s);
end $$;
revoke all on function public.show_list(text, text), public.show(text, text) from public, anon, authenticated;
grant execute on function public.show_list(text, text), public.show(text, text) to authenticated;
