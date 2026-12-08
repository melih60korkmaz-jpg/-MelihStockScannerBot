-- Aşama 2-5 özellik testleri (10_rls_test.sql verisinin üzerine): yazar = ...0a, okur = ...0b
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
\set A '00000000-0000-0000-0000-00000000000a'
\set B '00000000-0000-0000-0000-00000000000b'
\set BOOK '10000000-0000-0000-0000-000000000001'
\set CH1 '20000000-0000-0000-0000-000000000001'

-- ---- gizlilik ----
set role authenticated;
select pg_temp.as_user(:'A');
update profiles set bio = 'yazar biyo', is_private = true where id = :'A';
select pg_temp.as_user(:'B');
call pg_temp.expect_fail($q$select bio from profiles$q$);
do $$ begin
  assert (select bio from get_profile('00000000-0000-0000-0000-00000000000a')) is not null, 'takipçi özel profilin biyografisini görür (okur takipçi)';
end $$;
reset role; delete from follows; set role authenticated;
select pg_temp.as_user(:'B');
do $$ begin
  assert (select bio from get_profile('00000000-0000-0000-0000-00000000000a')) is null, 'özel profil biyografisi yabancıdan gizli';
  assert (select count(*) from follows) = 0, 'özel profilin takipçi listesi yabancıdan gizli';
end $$;
select pg_temp.as_user(:'A');
update profiles set is_private = false where id = :'A';
do $$ begin assert (select bio from get_profile('00000000-0000-0000-0000-00000000000a')) = 'yazar biyo', 'herkese açık profil'; end $$;

-- ---- zamanlama + sıralama ----
insert into book_chapters(id, book_id, position, title, content, status, scheduled_at)
  values ('20000000-0000-0000-0000-000000000009', :'BOOK', 3, 'Üç', 'zamanlı bölüm', 'scheduled', now() - interval '1 minute');
call pg_temp.expect_fail($q$insert into book_chapters(book_id, position, title, status) values ('10000000-0000-0000-0000-000000000001', 4, 'x', 'scheduled')$q$);
select pg_temp.as_user(:'B');
do $$ begin assert (select count(*) from book_chapters where id = '20000000-0000-0000-0000-000000000009') = 0, 'zamanlanmış bölüm okura görünmez'; end $$;
select publish_due();
do $$ begin assert (select status from book_chapters where id = '20000000-0000-0000-0000-000000000009') = 'published', 'vakti gelen bölüm yayımlandı'; end $$;
select pg_temp.as_user(:'A');
do $$ begin assert (select chapter_count from books where id = '10000000-0000-0000-0000-000000000001') = 3, 'yayım sonrası bölüm sayısı 3'; end $$;
select move_chapter('20000000-0000-0000-0000-000000000009', -1);
do $$ begin assert (select position from book_chapters where id = '20000000-0000-0000-0000-000000000009') = 2, 'bölüm yukarı taşındı'; end $$;
select pg_temp.as_user(:'B');
select move_chapter('20000000-0000-0000-0000-000000000009', 1);
do $$ begin assert (select position from book_chapters where id = '20000000-0000-0000-0000-000000000009') = 2, 'okur sırayı değiştiremez'; end $$;

-- ---- yer imi / vurgu / not ----
insert into bookmarks(user_id, book_id, chapter_id, para_index) values (:'B', :'BOOK', :'CH1', 0);
insert into highlights(user_id, book_id, chapter_id, para_index, quote, note) values (:'B', :'BOOK', :'CH1', 0, 'Bir varmış', 'güzel cümle');
call pg_temp.expect_fail($q$insert into highlights(user_id, book_id, chapter_id, para_index, quote) values ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 1, 'x')$q$);
select pg_temp.as_user(:'A');
do $$ begin assert (select count(*) from highlights) = 0 and (select count(*) from bookmarks) = 0, 'notlar yalnızca sahibine görünür'; end $$;

-- ---- okuma süresi, seri, hedef ----
select pg_temp.as_user(:'B');
update profiles set weekly_goal_minutes = 1 where id = :'B';
select log_reading(120);
reset role; update reading_log_state set last_at = now() - interval '300 seconds'; set role authenticated; select pg_temp.as_user(:'B');
select log_reading(9999);
do $$ declare s jsonb; begin
  s := reader_stats();
  assert (s->>'total_seconds')::int = 150, 'süre sınırlandırıldı (ilk çağrı 30 sn + tek çağrı en fazla 120 sn): ' || (s->>'total_seconds');
  assert (s->>'streak')::int = 1, 'seri 1 gün';
  assert jsonb_array_length(s->'daily') = 14, 'günlük grafik 14 gün';
  assert (select count(*) from notifications where type = 'goal') = 1, 'haftalık hedef bildirimi';
end $$;
select log_reading(60);
do $$ begin assert (select count(*) from notifications where type = 'goal') = 1, 'hedef bildirimi tekrarlanmaz'; end $$;
call pg_temp.expect_fail($q$insert into reading_days(user_id, seconds) values ('00000000-0000-0000-0000-00000000000b', 99999)$q$);

-- ---- yazar istatistikleri ----
select pg_temp.as_user(:'A');
do $$ declare s jsonb; begin
  s := author_stats(7);
  assert (s->>'reads_week')::int >= 1, 'haftalık okunma';
  assert (s->>'likes')::int = 1, 'beğeni';
  assert jsonb_array_length(s->'daily_reads') = 7, 'günlük seri uzunluğu';
  assert (s->'top_book'->>'title') like 'Test Kitabı%', 'en popüler kitap';
  assert jsonb_array_length(s->'completion') = 1, 'tamamlama oranı satırı';
end $$;
select pg_temp.as_user(:'B');
do $$ begin assert (author_stats(7)->>'likes')::int = 0, 'okurun kendi kitabı yok'; end $$;

-- ---- rozetler ----
select pg_temp.as_user(:'A');
select award_badges();
do $$ begin
  assert (select count(*) from user_badges where badge_key in ('first_book','first_chapter')) = 2, 'yazar rozetleri';
  assert not exists (select 1 from user_badges where badge_key in ('reads_100','followers_100')), 'koşul yokken rozet verilmez';
end $$;
select award_badges();
do $$ begin assert (select count(*) from notifications where type = 'badge') = 2, 'rozet bildirimi tekrarlanmaz'; end $$;
call pg_temp.expect_fail($q$insert into user_badges(user_id, badge_key) values ('00000000-0000-0000-0000-00000000000a', 'reads_10000')$q$);
select pg_temp.as_user(:'B');
call pg_temp.expect_fail($q$insert into user_badges(user_id, badge_key) values ('00000000-0000-0000-0000-00000000000b', 'finished_10')$q$);

-- ---- kulüpler ----
select pg_temp.as_user(:'A');
insert into reading_groups(id, owner_id, name, description, is_public, book_id) values ('30000000-0000-0000-0000-000000000001', :'A', 'Gece Okurları', 'test', false, :'BOOK');
insert into reading_groups(id, owner_id, name, is_public) values ('30000000-0000-0000-0000-000000000002', :'A', 'Herkese Açık Kulüp', true);
do $$ begin
  assert (select member_count from reading_groups where id = '30000000-0000-0000-0000-000000000001') = 1, 'sahip üye olarak eklendi';
  perform award_badges(); assert exists (select 1 from user_badges where badge_key = 'club_founder'), 'kulüp kurucusu rozeti';
end $$;
select pg_temp.as_user(:'B');
do $$ begin
  assert (select count(*) from reading_groups) = 1, 'özel kulüp dışarıya görünmez';
end $$;
call pg_temp.expect_fail($q$select join_club('30000000-0000-0000-0000-000000000001')$q$);
call pg_temp.expect_fail($q$select invite_code from reading_groups$q$);
select pg_temp.as_user(:'A');
do $$ begin assert length(club_invite_code('30000000-0000-0000-0000-000000000001')) = 8, 'yönetici davet kodunu görür'; end $$;
select pg_temp.as_user(:'B');
do $$ begin assert club_invite_code('30000000-0000-0000-0000-000000000001') is null, 'üye olmayan davet kodunu göremez'; end $$;
call pg_temp.expect_fail($q$select join_club_by_code('yanlis00')$q$);
select join_club('30000000-0000-0000-0000-000000000002');
reset role; update reading_groups set invite_code = 'abcd1234' where id = '30000000-0000-0000-0000-000000000001'; set role authenticated;
select pg_temp.as_user(:'B');
select join_club_by_code('abcd1234');
do $$ begin assert (select count(*) from reading_groups) = 2 and (select member_count from reading_groups where id = '30000000-0000-0000-0000-000000000001') = 2, 'davet koduyla katılım'; end $$;
insert into group_posts(group_id, user_id, body) values ('30000000-0000-0000-0000-000000000001', :'B', 'Bu bölümü çok sevdim');
call pg_temp.expect_fail($q$insert into group_events(group_id, title, starts_at, created_by) values ('30000000-0000-0000-0000-000000000001', 'Etkinlik', now(), '00000000-0000-0000-0000-00000000000b')$q$);
call pg_temp.expect_fail($q$select set_member_role('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'admin')$q$);
select pg_temp.as_user(:'A');
select set_member_role('30000000-0000-0000-0000-000000000001', :'B', 'admin');
insert into group_events(group_id, title, starts_at, created_by) values ('30000000-0000-0000-0000-000000000001', 'Cuma buluşması', now() + interval '2 day', :'A');
select pg_temp.as_user(:'B');
insert into group_events(group_id, title, starts_at, created_by) values ('30000000-0000-0000-0000-000000000001', 'Yönetici etkinliği', now() + interval '3 day', :'B');
do $$ begin assert (select count(*) from group_events) = 2, 'etkinlikler'; end $$;
delete from group_members where user_id = :'B' and group_id = '30000000-0000-0000-0000-000000000002';
do $$ begin assert (select member_count from reading_groups where id = '30000000-0000-0000-0000-000000000002') = 1, 'ayrılınca üye sayısı düşer'; end $$;
delete from group_members where user_id = :'A' and group_id = '30000000-0000-0000-0000-000000000001';
do $$ begin assert exists (select 1 from group_members where user_id = '00000000-0000-0000-0000-00000000000a'), 'sahip kulüpten ayrılamaz'; end $$;

-- ---- spam koruması ----
reset role; delete from blocked_users; set role authenticated;  -- test 10'dan kalan engeller (engelleme artık gerçekten uygulanıyor)
select pg_temp.as_user(:'B');
insert into comments(book_id, user_id, body) select :'BOOK', :'B', 'spam ' || g from generate_series(1, 3) g;
call pg_temp.expect_fail($q$insert into comments(book_id, user_id, body) select '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'spam' from generate_series(1, 6)$q$);
reset role;
\echo 'TÜM ÖZELLİK TESTLERİ GEÇTİ'

-- ---- özel mesajlaşma ----
reset role; delete from blocked_users; set role authenticated;
select pg_temp.as_user(:'A');
insert into messages(sender_id, recipient_id, body) values (:'A', :'B', 'selam');
call pg_temp.expect_fail($q$insert into messages(sender_id, recipient_id, body) values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a', 'sahte gönderici')$q$);
call pg_temp.expect_fail($q$update messages set body = 'değişti'$q$);
select pg_temp.as_user(:'B');
do $$ begin
  assert (select count(*) from messages) = 1, 'alıcı mesajı görür';
  assert (select unread from inbox() limit 1) = 1, 'okunmamış sayısı 1';
  perform mark_thread_read('00000000-0000-0000-0000-00000000000a');
  assert unread_messages() = 0, 'okundu işaretlendi';
end $$;
insert into blocked_users(blocker_id, blocked_id) values (:'B', :'A');
select pg_temp.as_user(:'A');
call pg_temp.expect_fail($q$insert into messages(sender_id, recipient_id, body) values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b', 'engelli')$q$);
do $$ begin assert (select count(*) from inbox()) = 0, 'engellenen konuşma gelen kutusunda görünmez'; end $$;
reset role; delete from blocked_users; delete from messages;

-- ---- kelime düzeyinde vurgu ----
reset role; delete from highlights; set role authenticated;
select pg_temp.as_user(:'B');
insert into highlights(user_id, book_id, chapter_id, para_index, quote, start_char, end_char) values (:'B', :'BOOK', :'CH1', 0, 'bir', 0, 3);
insert into highlights(user_id, book_id, chapter_id, para_index, quote, start_char, end_char) values (:'B', :'BOOK', :'CH1', 0, 'yokmuş', 12, 18);
insert into highlights(user_id, book_id, chapter_id, para_index, quote) values (:'B', :'BOOK', :'CH1', 0, 'tüm paragraf');
call pg_temp.expect_fail($q$insert into highlights(user_id, book_id, chapter_id, para_index, quote, start_char, end_char) values ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 0, 'x', 5, 5)$q$);
call pg_temp.expect_fail($q$insert into highlights(user_id, book_id, chapter_id, para_index, quote) values ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 0, 'çift tüm paragraf')$q$);
do $$ begin assert (select count(*) from highlights where user_id = '00000000-0000-0000-0000-00000000000b') >= 3, 'aynı paragrafta birden çok vurgu'; end $$;
reset role; delete from highlights; set role authenticated;

-- ---- yönetim paneli ----
select pg_temp.as_user(:'B');
call pg_temp.expect_fail($q$select admin_overview()$q$);
call pg_temp.expect_fail($q$select * from admin_reports()$q$);
call pg_temp.expect_fail($q$select admin_set_role('00000000-0000-0000-0000-00000000000b', 'admin')$q$);
insert into reports(reporter_id, target_type, target_id, reason) values (:'B', 'book', :'BOOK', 'telif ihlali şüphesi');
reset role; update profiles set role = 'moderator' where id = :'A'; set role authenticated;
select pg_temp.as_user(:'A');
do $$ declare rid uuid; begin
  assert (admin_overview()->>'open_reports')::int >= 1, 'moderatör özeti görür';
  select id into rid from admin_reports('open') where target_type = 'book' limit 1;
  assert rid is not null, 'bildirim listelenir';
  perform admin_act(rid, 'remove', 'test');
  assert (select visibility from books where id = '10000000-0000-0000-0000-000000000001') = 'removed', 'kitap kaldırıldı';
  assert (select count(*) from admin_removed_books()) = 1, 'kaldırılanlar listesi';
  perform admin_restore_book('10000000-0000-0000-0000-000000000001');
  assert (select visibility from books where id = '10000000-0000-0000-0000-000000000001') = 'draft', 'taslak olarak geri yüklendi';
  assert (select count(*) from admin_log()) >= 2, 'işlem günlüğü';
end $$;
call pg_temp.expect_fail($q$select admin_set_role('00000000-0000-0000-0000-00000000000b', 'moderator')$q$);
call pg_temp.expect_fail($q$select admin_set_suspended('00000000-0000-0000-0000-00000000000a', true)$q$);
select admin_set_suspended(:'B', true, 'test');
do $$ begin assert (select suspended from profiles where id = '00000000-0000-0000-0000-00000000000b'), 'kullanıcı askıya alındı'; end $$;
reset role; update profiles set role = 'user', suspended = false where id in (:'A', :'B'); update books set visibility = 'published' where id = :'BOOK'; delete from reports;

-- ---- sertleştirme (6. migration) ----
reset role; delete from comments; set role authenticated;
select pg_temp.as_user(:'B');
insert into comments(id, book_id, user_id, body) values ('30000000-0000-0000-0000-000000000099', :'BOOK', :'B', 'orijinal yorum');
call pg_temp.expect_fail($q$insert into comments(book_id, user_id, body) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', '   ')$q$);
select pg_temp.as_user(:'A');
update comments set body = 'yazar değiştirdi', pinned = true where id = '30000000-0000-0000-0000-000000000099';
do $$ begin
  assert (select body from comments where id = '30000000-0000-0000-0000-000000000099') = 'orijinal yorum', 'yazar yorum metnini değiştiremez';
  assert (select pinned from comments where id = '30000000-0000-0000-0000-000000000099'), 'yazar yorumu sabitleyebilir';
end $$;
call pg_temp.expect_fail($q$insert into book_chapters(book_id, position, title, content) values ('10000000-0000-0000-0000-000000000001', 77, '  ', 'x')$q$);
reset role; delete from comments;

-- ---- hesap silme (7. migration) ----
reset role; update profiles set role = 'admin' where id = :'A'; set role authenticated;
select pg_temp.as_user(:'A');
call pg_temp.expect_fail($q$select delete_my_account()$q$);  -- son yönetici silinemez
reset role; set role anon; select set_config('request.jwt.claim.sub', '', false);
call pg_temp.expect_fail($q$select delete_my_account()$q$);  -- anon çağıramaz
reset role; set role authenticated;
select pg_temp.as_user(:'B');
insert into comments(book_id, user_id, body) values (:'BOOK', :'B', 'silinecek yorum');
select delete_my_account();
reset role;
do $$ begin
  assert not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000b'), 'kullanıcı silindi';
  assert not exists (select 1 from profiles where id = '00000000-0000-0000-0000-00000000000b'), 'profil silindi';
  assert not exists (select 1 from comments where user_id = '00000000-0000-0000-0000-00000000000b'), 'yorumlar silindi';
  assert exists (select 1 from profiles where id = '00000000-0000-0000-0000-00000000000a'), 'diğer kullanıcı etkilenmedi';
end $$;
