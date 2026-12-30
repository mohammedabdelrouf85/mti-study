-- The explanation films (src/films.jsx): one short film for one idea or one written question.
-- The files are course content: a private bucket, read by a signed-in student only. Nobody can add, change or remove through the site; files are loaded
-- with a temporary policy that is not kept here (like 0082_cards_audio.sql). The list follows the lock of the lessons.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('films', 'films', false, 12582912, array['video/mp4', 'image/jpeg']) on conflict (id) do nothing;
create policy "films read" on storage.objects for select to authenticated using (bucket_id = 'films');

create table media.films (
  id text primary key check (id ~ '^[a-z0-9_-]+$'),
  subject text not null references app.subjects,
  ord smallint not null default 0,
  title text not null,
  secs smallint not null check (secs between 5 and 600),
  path text not null,                      -- the file in the bucket, without .mp4 and .jpg. A new version gets a new path
  essays text[] not null default '{}'      -- the written questions it explains
);
create index on media.films (subject);
alter table media.films enable row level security;
revoke all on media.films from public, anon, authenticated;

create function public.film_list(p_subject text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.may_read_lessons(p_subject) then return '[]'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'secs', secs, 'path', path, 'essays', essays) order by ord, id), '[]') from media.films where subject = p_subject);
end $$;
revoke all on function public.film_list(text) from public, anon, authenticated;
grant execute on function public.film_list(text) to authenticated;
