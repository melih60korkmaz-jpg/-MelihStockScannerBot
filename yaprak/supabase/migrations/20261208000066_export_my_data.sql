-- Yaprak m66: KVKK — kullanıcının kendi verilerini JSON olarak dışa aktarması. Yalnızca çağıranın kendi satırları döner.
-- Başkalarına ait içerik (örn. başkasının yorumu) dahil edilmez; gizli alanlar (push token vb.) dahil edilmez.
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); r jsonb;
begin
  if me is null then raise exception 'Giriş gerekli.' using errcode = '28000'; end if;
  select jsonb_build_object(
    'olusturulma', now(),
    'profil', (select to_jsonb(p) - 'role' - 'suspended' from profiles p where p.id = me),
    'kitaplar', coalesce((select jsonb_agg(to_jsonb(b)) from books b where b.author_id = me), '[]'),
    'bolumler', coalesce((select jsonb_agg(to_jsonb(c)) from book_chapters c join books b on b.id = c.book_id where b.author_id = me), '[]'),
    'yorumlar', coalesce((select jsonb_agg(to_jsonb(c)) from comments c where c.user_id = me), '[]'),
    'gonderiler', coalesce((select jsonb_agg(to_jsonb(p)) from posts p where p.author_id = me), '[]'),
    'gonderi_yorumlari', coalesce((select jsonb_agg(to_jsonb(c)) from post_comments c where c.user_id = me), '[]'),
    'alintilar', coalesce((select jsonb_agg(to_jsonb(q)) from quotes q where q.user_id = me), '[]'),
    'vurgular', coalesce((select jsonb_agg(to_jsonb(h)) from highlights h where h.user_id = me), '[]'),
    'yer_imleri', coalesce((select jsonb_agg(to_jsonb(b)) from bookmarks b where b.user_id = me), '[]'),
    'raflar', coalesce((select jsonb_agg(jsonb_build_object('ad', s.name, 'kitaplar', coalesce((select jsonb_agg(sb.book_id) from shelf_books sb where sb.shelf_id = s.id), '[]'))) from reading_shelves s where s.user_id = me), '[]'),
    'okuma_ilerlemesi', coalesce((select jsonb_agg(to_jsonb(rp)) from reading_progress rp where rp.user_id = me), '[]'),
    'takip_ettiklerim', coalesce((select jsonb_agg(f.followee_id) from follows f where f.follower_id = me), '[]'),
    'takipcilerim', coalesce((select jsonb_agg(f.follower_id) from follows f where f.followee_id = me), '[]'),
    'engellediklerim', coalesce((select jsonb_agg(b.blocked_id) from blocked_users b where b.blocker_id = me), '[]'),
    'hikayeler', coalesce((select jsonb_agg(to_jsonb(s) - 'media_path') from stories s where s.author_id = me), '[]')
  ) into r;
  return r;
end $$;
grant execute on function public.export_my_data() to authenticated;
revoke execute on function public.export_my_data() from anon, public;
