-- photos: anyone can view one by its link, only its owner can add or remove it
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 102400, array['image/jpeg']) on conflict (id) do nothing;
create policy "own photo add" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own photo see" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own photo delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- a copy of everyone's progress every 6 hours; it also keeps a free project awake
create extension if not exists pg_cron;
select cron.schedule('snapshot', '15 */6 * * *', 'select app.snapshot()');
