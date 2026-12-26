-- The version of an explanation is worked out once, when it is loaded. Working it out from every voice each time the list was asked for took seconds.
alter table media.shows add column v text;
update media.shows set v = left(md5(md5(mp3) || scene::text), 8);
alter table media.shows alter column v set not null;
create function app.show_version() returns trigger language plpgsql set search_path = '' as $$ begin new.v := left(md5(md5(new.mp3) || new.scene::text), 8); return new; end $$;
create trigger show_version before insert or update of mp3, scene on media.shows for each row execute function app.show_version();
create or replace function public.show_list(p_subject text, p_lang text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.may_read_lessons(p_subject) then raise exception 'no_lesson'; end if;
  return (select coalesce(jsonb_object_agg(s.id, jsonb_build_array(s.v, s.secs, l.id)), '{}') from media.shows s
    left join (select distinct on (p ->> 'pic') p ->> 'pic' as pic, l.id from app.lessons l, jsonb_array_elements(l.data -> 'pages') p where l.subject = p_subject order by p ->> 'pic', l.ord) l on l.pic = s.id
    where s.subject = p_subject and s.lang = p_lang);
end $$;
