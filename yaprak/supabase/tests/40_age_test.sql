-- Yaş kapısı testleri (migration 14). Kendi kullanıcılarını oluşturur.
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
\set W '00000000-0000-0000-0000-0000000000d1'
\set ADULT '00000000-0000-0000-0000-0000000000d2'
\set MINOR '00000000-0000-0000-0000-0000000000d3'
\set NOBD '00000000-0000-0000-0000-0000000000d4'
\set MB '10000000-0000-0000-0000-0000000000d1'
\set NB '10000000-0000-0000-0000-0000000000d2'
\set MC '20000000-0000-0000-0000-0000000000d1'
insert into auth.users(id,email,raw_user_meta_data) values
 (:'W','w@x.com','{"username":"yazarw","birth_date":"1985-01-01"}'),
 (:'ADULT','a@x.com','{"username":"yetiskin","birth_date":"1990-05-05"}'),
 (:'MINOR','m@x.com',jsonb_build_object('username','kucuk','birth_date',(current_date - interval '15 years')::date::text)),
 (:'NOBD','n@x.com','{"username":"tarihsiz"}');
set role authenticated; select pg_temp.as_user(:'W');
insert into books(id,author_id,title,description,category_id,visibility,mature,content_warning) values
 (:'MB',:'W','Karanlik Roman 18','a',(select id from book_categories where slug='roman'),'published',true,'Şiddet ve ağır dil içerir'),
 (:'NB',:'W','Genel Roman','a',(select id from book_categories where slug='roman'),'published',false,null);
insert into book_chapters(id,book_id,position,title,content,status) values (:'MC',:'MB',1,'Bir','Sert bir bölüm.','published');
do $$ begin
  assert (select count(*) from books where id = '10000000-0000-0000-0000-0000000000d1') = 1, 'yazar kendi 18+ kitabını görür';
  assert (select count(*) from book_chapters where id = '20000000-0000-0000-0000-0000000000d1') = 1, 'yazar kendi 18+ bölümünü görür';
end $$;
-- Yetişkin görür
select pg_temp.as_user(:'ADULT');
do $$ begin
  assert (select count(*) from books where id = '10000000-0000-0000-0000-0000000000d1') = 1, 'yetişkin 18+ kitabı görür';
  assert (select count(*) from book_chapters where book_id = '10000000-0000-0000-0000-0000000000d1') = 1, 'yetişkin 18+ bölümü okur';
  assert (select count(*) from search_books('Karanlik Roman') where id = '10000000-0000-0000-0000-0000000000d1') = 1, 'yetişkin aramada bulur';
end $$;
-- Çocuk göremez (liste, doğrudan, bölüm, arama, trend)
select pg_temp.as_user(:'MINOR');
do $$ begin
  assert (select count(*) from books where id = '10000000-0000-0000-0000-0000000000d1') = 0, 'reşit olmayan 18+ kitabı göremez';
  assert (select count(*) from books where id = '10000000-0000-0000-0000-0000000000d2') = 1, 'genel kitabı görür';
  assert (select count(*) from book_chapters where book_id = '10000000-0000-0000-0000-0000000000d1') = 0, 'reşit olmayan 18+ bölümü okuyamaz';
  assert (select count(*) from search_books('Karanlik Roman') where id = '10000000-0000-0000-0000-0000000000d1') = 0, 'aramada çıkmaz';
  assert (select count(*) from trending_books(30, 50) where id = '10000000-0000-0000-0000-0000000000d1') = 0, 'trendde çıkmaz';
end $$;
-- Doğum tarihi olmayan hesap göremez
select pg_temp.as_user(:'NOBD');
do $$ begin
  assert (select count(*) from books where id = '10000000-0000-0000-0000-0000000000d1') = 0, 'doğum tarihsiz hesap 18+ göremez';
  assert (select count(*) from books where id = '10000000-0000-0000-0000-0000000000d2') = 1, 'genel kitabı görür';
end $$;
-- Oturumsuz göremez
reset role; set role anon; select set_config('request.jwt.claim.sub','',false);
do $$ begin
  assert (select count(*) from books where id = '10000000-0000-0000-0000-0000000000d1') = 0, 'anon 18+ göremez';
  assert (select count(*) from book_chapters where book_id = '10000000-0000-0000-0000-0000000000d1') = 0, 'anon 18+ bölüm göremez';
  assert (select count(*) from books where id = '10000000-0000-0000-0000-0000000000d2') = 1, 'anon genel kitabı görür';
end $$;
-- Doğum tarihi kilidi: çocuk tarihini değiştiremez
reset role; set role authenticated; select pg_temp.as_user(:'MINOR');
update profiles set birth_date = '1990-01-01' where id = :'MINOR';
do $$ begin assert public.is_adult('00000000-0000-0000-0000-0000000000d3') = false, 'doğum tarihi sonradan değiştirilemez'; end $$;
call pg_temp.expect_fail($q$select set_birth_date('1990-01-01')$q$);       -- zaten kayıtlı
-- Tarihsiz hesap bir kez beyan eder
select pg_temp.as_user(:'NOBD');
do $$ begin assert (public.my_age_status()->>'has_birth_date')::boolean = false, 'tarih yok'; end $$;
call pg_temp.expect_fail($q$select set_birth_date(current_date - interval '10 years')$q$);  -- 13 yaş altı
select set_birth_date('1992-02-02');
do $$ begin assert (public.my_age_status()->>'adult')::boolean = true and public.is_adult('00000000-0000-0000-0000-0000000000d4'), 'beyan sonrası yetişkin';
  assert (select count(*) from books where id = '10000000-0000-0000-0000-0000000000d1') = 1, 'beyan sonrası 18+ görünür'; end $$;
call pg_temp.expect_fail($q$select set_birth_date('1980-01-01')$q$);       -- ikinci kez olmaz
-- Hassas içerik uyarısı uzunluk kuralı
select pg_temp.as_user(:'W');
call pg_temp.expect_fail($q$update books set content_warning = 'x' where id = '10000000-0000-0000-0000-0000000000d1'$q$);
reset role;
select 'yas kapisi testleri OK' as sonuc;
