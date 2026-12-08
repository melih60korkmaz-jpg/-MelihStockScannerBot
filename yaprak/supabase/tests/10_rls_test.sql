-- Çalıştır: psql -v ON_ERROR_STOP=1 -f 10_rls_test.sql (stub + migration yüklendikten sonra)
grant select, insert, update, delete on storage.objects to authenticated;

create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when insufficient_privilege or check_violation or raise_exception or others then
    if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if;
  end;
end $$;

insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','yazar@x.com','{"username":"yazar"}'),
 ('00000000-0000-0000-0000-00000000000b','okur@x.com','{"username":"okur"}');

do $$ begin
  assert (select count(*) from profiles)=2, 'profil tetikleyicisi';
  assert (select count(*) from reading_shelves where user_id='00000000-0000-0000-0000-00000000000a')=5, 'sistem rafları';
end $$;

-- 1) yazar: kitap + bölüm
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into books(id,author_id,title,description,category_id,visibility)
 values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','Test Kitabı','açıklama',(select id from book_categories where slug='roman'),'published');
insert into book_chapters(id,book_id,position,title,content,status)
 values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',1,'Bir','merhaba dünya nasılsın','draft');
do $$ begin assert (select chapter_count from books)=0, 'taslak sayılmamalı'; end $$;
update book_chapters set status='published' where id='20000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select chapter_count from books)=1, 'yayım sonrası bölüm sayısı';
  assert (select word_count from book_chapters)=3, 'kelime sayısı';
end $$;
-- sayaç sahteciliği (yazar kendi kitabında bile sayacı değiştiremez)
update books set read_count=999, visibility='published' where id='10000000-0000-0000-0000-000000000001';
update book_chapters set read_count=999 where id='20000000-0000-0000-0000-000000000001';
do $$ begin assert (select read_count from books)=0 and (select read_count from book_chapters)=0, 'sayaç korunmalı'; end $$;
call pg_temp.expect_fail($q$insert into books(author_id,title,read_count) values ('00000000-0000-0000-0000-00000000000a','x',999)$q$);
call pg_temp.expect_fail($q$update profiles set role='admin' where id='00000000-0000-0000-0000-00000000000a'$q$);

-- 2) okur
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin assert (select count(*) from books)=1, 'yayımlanmış kitap görünür'; end $$;
update books set title='hack' where id='10000000-0000-0000-0000-000000000001';  -- RLS: 0 satır
do $$ begin assert (select title from books)='Test Kitabı', 'başkası düzenleyemez'; end $$;
call pg_temp.expect_fail($q$insert into book_chapters(book_id,position,title) values ('10000000-0000-0000-0000-000000000001',2,'sızma')$q$);
select record_read('20000000-0000-0000-0000-000000000001', 0.5, 120);
select record_read('20000000-0000-0000-0000-000000000001', 0.9, 300);
do $$ begin
  assert (select read_count from books)=1, 'tekil okuma';
  assert (select percent from reading_progress)=0.9::real, 'ilerleme güncellendi';
end $$;
insert into book_likes values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b');
call pg_temp.expect_fail($q$insert into book_likes values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a')$q$);
insert into follows(follower_id,followee_id) values ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000a');
insert into comments(book_id,user_id,body) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','Harika!');
call pg_temp.expect_fail($q$insert into comments(book_id,user_id,body,pinned) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','x',true)$q$);
insert into shelf_books select id,'10000000-0000-0000-0000-000000000001' from reading_shelves where user_id='00000000-0000-0000-0000-00000000000b' and system_key='want';
do $$ declare sid uuid; begin
  select id into sid from reading_shelves where user_id='00000000-0000-0000-0000-00000000000a' and system_key='want';
  assert sid is null, 'başkasının rafı görünmez';
end $$;
do $$ begin assert (select count(*) from notifications)=0, 'başkasının bildirimi görünmez'; end $$;
call pg_temp.expect_fail($q$insert into storage.objects(bucket_id,name) values ('covers','00000000-0000-0000-0000-00000000000a/x.png')$q$);
insert into storage.objects(bucket_id,name) values ('covers','00000000-0000-0000-0000-00000000000b/x.png');

-- 3) yazar bildirimleri ve istatistik
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ begin
  assert (select count(*) from notifications where type='follow')=1, 'takip bildirimi';
  assert (select count(*) from notifications where type='book_like')=1, 'beğeni bildirimi';
  assert (select count(*) from notifications where type='comment')=1, 'yorum bildirimi';
  assert (select count(*) from chapter_reads)=1, 'yazar okuma kaydını görür';
  assert (select count(*) from reading_progress)=0, 'yazar okurun ilerlemesini görmez';
end $$;
-- sürüm geçmişi
update book_chapters set content='yeni içerik burada' where id='20000000-0000-0000-0000-000000000001';
do $$ begin assert (select count(*) from chapter_versions)=1, 'sürüm kaydı'; end $$;
-- yazar yorumu sabitler
update comments set pinned=true;
-- yeni bölüm takipçiye bildirim
insert into book_chapters(book_id,position,title,content,status) values ('10000000-0000-0000-0000-000000000001',2,'İki','x y','published');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin assert (select count(*) from notifications where type='new_chapter')=1, 'yeni bölüm bildirimi'; end $$;
-- engelleme
insert into blocked_users values ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000a');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into blocked_users values ('00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000b');
call pg_temp.expect_fail($q$insert into follows(follower_id,followee_id) values ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000a')$q$);
-- 002: keşif ve gizlilik
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
call pg_temp.expect_fail($q$select birth_date from profiles$q$);
do $$ begin
  assert (select count(*) from search_books('Test Kitabi'))=1, 'yazım hatalı arama (ı→i)';
  assert (select count(*) from search_books('Tset Kitabı'))=1, 'harf karışıklığı toleransı';
  assert (select count(*) from search_books('yazar'))=1, 'yazar adıyla arama';
  assert (select count(*) from search_books('alakasiz zzz'))=0, 'alakasız sonuç yok';
  assert (select count(*) from trending_books(7,10))=1, 'trend';
  assert (select count(*) from new_authors())=1, 'yeni yazarlar';
  assert (select count(*) from search_profiles('okur'))=1, 'kullanıcı arama';
end $$;
call pg_temp.expect_fail($q$insert into editor_picks(book_id) values ('10000000-0000-0000-0000-000000000001')$q$);
reset role;
\echo 'TÜM RLS TESTLERİ GEÇTİ'
