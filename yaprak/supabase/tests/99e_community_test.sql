-- m34: topluluk gönderileri (görsel, cevap, kaydetme, düzenleme izi, etiket, akış)
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
grant select, insert, delete on storage.objects to authenticated;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000ef01','e1@x.com','{"username":"topA"}'),
 ('00000000-0000-0000-0000-00000000ef02','e2@x.com','{"username":"topB"}'),
 ('00000000-0000-0000-0000-00000000ef03','e3@x.com','{"username":"topC"}');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ef01');

-- görsel kovası: yalnızca kendi klasörüne yükleme
insert into storage.objects(bucket_id, name) values ('post-images','00000000-0000-0000-0000-00000000ef01/a.jpg');
call pg_temp.expect_fail($q$insert into storage.objects(bucket_id, name) values ('post-images','00000000-0000-0000-0000-00000000ef02/b.jpg')$q$);

-- A: iki görselli gönderi (+ B'yi etiketler)
select create_post_media('post','Okuma köşem', null, '00000000-0000-0000-0000-00000000ef02',
  array['https://x.supabase.co/storage/v1/object/public/post-images/00000000-0000-0000-0000-00000000ef01/a.jpg','https://x.supabase.co/storage/v1/object/public/post-images/00000000-0000-0000-0000-00000000ef01/b.jpg']);
do $$ begin
  assert (select count(*) from posts where author_id = auth.uid()) = 1, 'gönderi oluştu';
  assert (select count(*) from post_media) = 2, 'iki görsel kaydedildi';
end $$;
-- başkasının klasöründeki görsel reddedilir; 7 görsel reddedilir; kendini etiketleme reddedilir
call pg_temp.expect_fail($q$select create_post_media('post','Sahte görsel', null, null, array['https://x.supabase.co/storage/v1/object/public/post-images/00000000-0000-0000-0000-00000000ef02/z.jpg'])$q$);
call pg_temp.expect_fail($q$select create_post_media('post','Çok görsel', null, null, array_fill('https://x.supabase.co/storage/v1/object/public/post-images/00000000-0000-0000-0000-00000000ef01/a.jpg'::text, array[7]))$q$);
call pg_temp.expect_fail($q$select create_post_media('post','Kendimi etiketledim', null, '00000000-0000-0000-0000-00000000ef01', '{}')$q$);
call pg_temp.expect_fail($q$select create_post_media('quote','Tür uygun değil', null, null, '{}')$q$);
-- düzenleme izi
do $$ declare pid uuid; begin
  select id into pid from posts where author_id = auth.uid();
  assert (select edited_at is null from posts where id = pid), 'ilk hâlinde düzenleme izi yok';
  update posts set body = 'Okuma köşem (güncellendi)' where id = pid;
  assert (select edited_at is not null from posts where id = pid), 'düzenleyince iz oluşur';
end $$;

-- B: okur, düzenleyemez, görsel ekleyemez/silemez
select pg_temp.as_user('00000000-0000-0000-0000-00000000ef02');
do $$ declare n int; pid uuid; begin
  select id into pid from posts where author_id = '00000000-0000-0000-0000-00000000ef01'; assert pid is not null, 'B gönderiyi görür';
  assert (select count(*) from post_media) = 2, 'B görselleri görür';
  update posts set body = 'ele geçirildi' where id = pid; get diagnostics n = row_count; assert n = 0, 'B başkasının gönderisini düzenleyemez';
  delete from post_media; get diagnostics n = row_count; assert n = 0, 'B başkasının görselini silemez';
end $$;
call pg_temp.expect_fail($q$insert into post_media(post_id, url, position) select id, 'https://x/storage/v1/object/public/post-images/00000000-0000-0000-0000-00000000ef02/q.jpg', 3 from posts where author_id = '00000000-0000-0000-0000-00000000ef01'$q$);

-- yoruma cevap: tek seviye, aynı gönderi
do $$ declare pid uuid; c1 uuid; begin
  select id into pid from posts where author_id = '00000000-0000-0000-0000-00000000ef01';
  insert into post_comments(post_id, user_id, body) values (pid, auth.uid(), 'Güzel köşe!') returning id into c1;
  perform set_config('t.c1', c1::text, false);
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ef01');
do $$ declare pid uuid; r1 uuid; begin
  select id into pid from posts where author_id = '00000000-0000-0000-0000-00000000ef01';
  insert into post_comments(post_id, user_id, body, parent_id) values (pid, auth.uid(), 'Teşekkürler!', current_setting('t.c1')::uuid) returning id into r1;
  perform set_config('t.r1', r1::text, false);
  assert (select comment_count from posts where id = pid) = 2, 'cevaplar da yorum sayısına girer';
end $$;
call pg_temp.expect_fail($q$insert into post_comments(post_id, user_id, body, parent_id) select id, auth.uid(), 'cevabın cevabı', current_setting('t.r1')::uuid from posts where author_id = '00000000-0000-0000-0000-00000000ef01'$q$);

-- kaydetme: yalnızca sahibi görür
select pg_temp.as_user('00000000-0000-0000-0000-00000000ef02');
insert into post_saves(user_id, post_id) select auth.uid(), id from posts where author_id = '00000000-0000-0000-0000-00000000ef01';
call pg_temp.expect_fail($q$insert into post_saves(user_id, post_id) select '00000000-0000-0000-0000-00000000ef01', id from posts where author_id = '00000000-0000-0000-0000-00000000ef01'$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000ef01');
do $$ begin assert (select count(*) from post_saves) = 0, 'A, B nin kaydettiklerini görmez'; end $$;

-- akış: C daha yeni bir gönderi yazar; B, A yı takip ediyorsa A nın gönderisi önde olur
select pg_temp.as_user('00000000-0000-0000-0000-00000000ef03');
select create_post_media('post','C nin yeni gönderisi', null, null, '{}');
select pg_temp.as_user('00000000-0000-0000-0000-00000000ef02');
do $$ declare first_id uuid; begin
  select id into first_id from community_feed('all', 10) limit 1;
  assert (select author_id from posts where id = first_id) = '00000000-0000-0000-0000-00000000ef03', 'takipsiz: en yeni gönderi önde';
end $$;
insert into follows(follower_id, followee_id) values (auth.uid(), '00000000-0000-0000-0000-00000000ef01');
do $$ declare f record; begin
  select * into f from community_feed('all', 10) limit 1;
  assert f.author_id = '00000000-0000-0000-0000-00000000ef01', 'takip edilen yazar öncelikli';
  assert f.followed and f.saved and not f.liked, 'takip/kaydedildi/beğenilmedi bayrakları';
  assert array_length(f.media, 1) = 2, 'akış görselleri getirir';
  assert f.tagged_username = 'topb', 'etiketli yazar adı';
  assert (select count(*) from community_feed('following', 10) where author_id in ('00000000-0000-0000-0000-00000000ef01','00000000-0000-0000-0000-00000000ef02','00000000-0000-0000-0000-00000000ef03')) = 1, 'takip filtresi yalnızca takip edilenleri getirir';
  assert (select count(*) from community_feed('quotes', 10) where author_id in ('00000000-0000-0000-0000-00000000ef01','00000000-0000-0000-0000-00000000ef02','00000000-0000-0000-0000-00000000ef03')) = 0, 'alıntı filtresi boş';
  assert (select count(*) from community_feed('all', 30, f.rank) where author_id in ('00000000-0000-0000-0000-00000000ef01','00000000-0000-0000-0000-00000000ef02','00000000-0000-0000-0000-00000000ef03')) = 1, 'sayfalama: imleçten sonrası gelir';
end $$;
-- engelleme: B, A yı engelleyince A nın gönderisi B nin akışında görünmez
insert into blocked_users(blocker_id, blocked_id) values (auth.uid(), '00000000-0000-0000-0000-00000000ef01');
do $$ begin assert (select count(*) from community_feed('all', 10) where author_id = '00000000-0000-0000-0000-00000000ef01') = 0, 'engellenen kullanıcının gönderisi akışta yok'; end $$;
-- anon akışı çağıramaz
reset role; set role anon;
call pg_temp.expect_fail($q$select * from community_feed('all', 10)$q$);
reset role;
-- yazar kendi gönderisini silince görseller de gider
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-00000000ef01');
delete from posts where author_id = auth.uid();
do $$ begin assert (select count(*) from post_media) = 0, 'gönderi silinince görseller de silinir'; end $$;
