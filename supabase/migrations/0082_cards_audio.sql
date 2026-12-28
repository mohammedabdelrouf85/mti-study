-- The voice files of the cards (src/listen.jsx): a private bucket. A signed-in student can read; nobody can add, change or remove
-- through the site. Files are loaded with a temporary policy that is not kept here and ends by itself.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cards-audio', 'cards-audio', false, 1048576, array['audio/mpeg']) on conflict (id) do nothing;
create policy "cards audio read" on storage.objects for select to authenticated using (bucket_id = 'cards-audio');
