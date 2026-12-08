-- m20: dengeli sıralama, yükselen yazarlar, okur önerileri, yazar analitiği, profil
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
reset role;
-- m19 testindeki kitap yayımlı değil; bu test kendi verisini kurar
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000ab01','d1@x.com','{"username":"yenisazar"}'),
 ('00000000-0000-0000-0000-00000000ab02','d2@x.com','{"username":"okurd"}');
insert into books(id,author_id,title,visibility,read_count,like_count,chapter_count,published_at) values
 ('ab100000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000ab01','Yeni Kitap','published',5,2,1,now()),
 ('ab100000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000ab01','Eski Büyük Kitap','published',5000,300,1,now() - interval '400 days');
insert into book_chapters(id,book_id,position,title,content,status,writing_seconds) values
 ('ab200000-0000-0000-0000-000000000001','ab100000-0000-0000-0000-000000000001',1,'Bir','a b c','published',120);
insert into chapter_reads(user_id,book_id,chapter_id) values ('00000000-0000-0000-0000-00000000ab02','ab100000-0000-0000-0000-000000000001','ab200000-0000-0000-0000-000000000001');
insert into follows(follower_id,followee_id) values ('00000000-0000-0000-0000-00000000ab02','00000000-0000-0000-0000-00000000ab01');
insert into shelf_books(shelf_id,book_id) select id,'ab100000-0000-0000-0000-000000000001' from reading_shelves where user_id='00000000-0000-0000-0000-00000000ab02' and system_key='favorites';
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ab02');
do $$ declare t text[]; begin
  select array_agg(title) into t from (select title from balanced_books(50, 0)) x;
  assert 'Yeni Kitap' = any(t) and 'Eski Büyük Kitap' = any(t), 'dengeli liste kitapları içerir';
  assert (select count(*) from rising_authors(30) where username='yenisazar' and reads_14d=1 and new_followers_14d=1)=1, 'yükselen yazar gerçek sayılarla';
  assert (select count(*) from reader_picks(50) where title='Yeni Kitap')=1, 'okur önerisi: favori rafı';
  assert (select count(*) from reader_picks(50) where title='Eski Büyük Kitap')=0, 'rafı olmayan kitap yok';
  assert (select total_reads from get_profile('00000000-0000-0000-0000-00000000ab01'))=5005, 'toplam okunma';
end $$;
do $$ begin assert (select count(*) from author_book_stats())=0, 'okur analitik görmez (kendi kitabı yok)'; end $$;
do $$ begin assert (select count(*) from author_chapter_stats('ab100000-0000-0000-0000-000000000001'))=0, 'başkasının bölüm analitiği yok'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ab01');
do $$ begin
  assert (select count(*) from author_book_stats())=2, 'yazar kendi 2 kitabını görür';
  assert (select writing_seconds from author_book_stats() where title='Yeni Kitap')=120, 'yazım süresi toplanır';
  assert (select readers from author_book_stats() where title='Yeni Kitap')=1, 'okuyucu sayısı';
  assert (select count(*) from author_chapter_stats('ab100000-0000-0000-0000-000000000001'))=1, 'bölüm analitiği';
end $$;
reset role;
-- m22: kitap önerisi gönderisi
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end; end $$;
reset role;
insert into reading_progress(user_id,book_id,chapter_id,percent) values ('00000000-0000-0000-0000-00000000ab02','ab100000-0000-0000-0000-000000000001','ab200000-0000-0000-0000-000000000001',0.5);
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ab02');
insert into posts(author_id,kind,body,book_id) values ('00000000-0000-0000-0000-00000000ab02','recommendation','Çok beğendim','ab100000-0000-0000-0000-000000000001');
call pg_temp.expect_fail($$insert into posts(author_id,kind,body,book_id) values ('00000000-0000-0000-0000-00000000ab02','recommendation','okumadan','ab100000-0000-0000-0000-000000000002')$$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000ab01');
call pg_temp.expect_fail($$insert into posts(author_id,kind,body,book_id) values ('00000000-0000-0000-0000-00000000ab01','recommendation','kendi kitabım','ab100000-0000-0000-0000-000000000001')$$);
reset role;
-- m23: yayımlı oluşturulan kitap published_at alır ve takipçiye bildirim gider
reset role;
insert into follows(follower_id,followee_id) values ('00000000-0000-0000-0000-00000000ab01','00000000-0000-0000-0000-00000000ab02') on conflict do nothing;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ab02');
insert into books(id,author_id,title,visibility) values ('ab100000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000ab02','Doğrudan yayımlı','published');
do $$ begin assert (select published_at from books where id='ab100000-0000-0000-0000-000000000003') is not null, 'published_at dolu'; end $$;
reset role;
do $$ begin assert (select count(*) from notifications where book_id='ab100000-0000-0000-0000-000000000003' and type='new_book' and user_id='00000000-0000-0000-0000-00000000ab01')=1, 'yeni kitap bildirimi takipçiye gitti'; end $$;
