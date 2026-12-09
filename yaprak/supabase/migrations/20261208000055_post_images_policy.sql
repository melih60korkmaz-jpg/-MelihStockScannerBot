-- Gönderi görselleri için "görebilen okuyabilir" kuralı (kova özel yapılmadan önce hazırlık).
alter table public.post_media add column if not exists path text
  generated always as (substring(url from '/post-images/(.*)$')) stored;
create index if not exists post_media_path_idx on public.post_media (path);

drop policy if exists st_post_sel on storage.objects;
create policy st_post_sel on storage.objects for select to authenticated using (
  bucket_id = 'post-images' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.post_media pm where pm.path = name
               and exists (select 1 from public.posts p where p.id = pm.post_id))));
