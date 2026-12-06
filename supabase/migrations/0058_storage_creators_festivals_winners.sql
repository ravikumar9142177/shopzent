-- 0058: Storage upload policies for Admin (creators, festivals) and logged-in arcade game winners (game-winners/<uid>).
drop policy if exists shopzent_public_media_admin_extra on storage.objects;
create policy shopzent_public_media_admin_extra on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'public-media'
    and public.is_admin()
    and name !~ '\.\.'
    and (storage.foldername(name))[1] in ('creators', 'festivals')
  );

drop policy if exists shopzent_arcade_winner_photo_insert on storage.objects;
create policy shopzent_arcade_winner_photo_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'public-media'
    and name !~ '\.\.'
    and (storage.foldername(name))[1] = 'game-winners'
    and (storage.foldername(name))[2] = (auth.uid())::text
    and exists (select 1 from public.arcade_winners aw where aw.user_id = auth.uid())
  );
