create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
\set W '00000000-0000-0000-0000-0000000000e1'
\set R1 '00000000-0000-0000-0000-0000000000e2'
\set R2 '00000000-0000-0000-0000-0000000000e3'
\set NOREAD '00000000-0000-0000-0000-0000000000e4'
\set MINOR '00000000-0000-0000-0000-0000000000e5'
\set B '10000000-0000-0000-0000-0000000000e1'
\set MB '10000000-0000-0000-0000-0000000000e2'
insert into auth.users(id,email,raw_user_meta_data) values
 (:'W','w5@x.com','{"username":"yazar5","birth_date":"1985-01-01"}'),
 (:'R1','r1@x.com','{"username":"okur51","birth_date":"1990-01-01"}'),
 (:'R2','r2@x.com','{"username":"okur52","birth_date":"1990-01-01"}'),
 (:'NOREAD','r3@x.com','{"username":"okur53","birth_date":"1990-01-01"}'),
 (:'MINOR','r4@x.com',jsonb_build_object('username','kucuk5','birth_date',(current_date - interval '15 years')::date::text));
set role authenticated; select pg_temp.as_user(:'W');
insert into books(id,author_id,title,description,category_id,visibility,mature) values
 (:'B',:'W','Puanlanan Kitap','a',(select id from book_categories where slug='roman'),'published',false),
 (:'MB',:'W','Puanlanan 18','a',(select id from book_categories where slug='roman'),'published',true);
reset role;
insert into reading_progress(user_id,book_id) values (:'R1',:'B'),(:'R2',:'B'),(:'MINOR',:'MB'),(:'R1',:'MB');
set role authenticated;
-- Yazar kendini puanlayamaz
call pg_temp.expect_fail($q$select rate_book('10000000-0000-0000-0000-0000000000e1', 5)$q$);
-- Okumayan puanlayamaz
select pg_temp.as_user(:'NOREAD');
call pg_temp.expect_fail($q$select rate_book('10000000-0000-0000-0000-0000000000e1', 5)$q$);
-- Geçersiz değer
select pg_temp.as_user(:'R1');
call pg_temp.expect_fail($q$select rate_book('10000000-0000-0000-0000-0000000000e1', 6)$q$);
call pg_temp.expect_fail($q$select rate_book('10000000-0000-0000-0000-0000000000e1', 0)$q$);
select rate_book(:'B', 5);
select pg_temp.as_user(:'R2');
select rate_book(:'B', 2);
do $$ begin
  assert (select rating_count from books where id = '10000000-0000-0000-0000-0000000000e1') = 2, 'sayı 2';
  assert (select rating_avg from books where id = '10000000-0000-0000-0000-0000000000e1') = 3.5, 'ortalama 3.5';
end $$;
-- Güncelleme sayıyı artırmaz
select rate_book(:'B', 4);
do $$ begin
  assert (select rating_count from books where id = '10000000-0000-0000-0000-0000000000e1') = 2, 'sayı hâlâ 2';
  assert (select rating_avg from books where id = '10000000-0000-0000-0000-0000000000e1') = 4.5, 'ortalama 4.5';
end $$;
-- Doğrudan yazma / sayaç sahteciliği engelli
call pg_temp.expect_fail($q$insert into book_ratings(book_id,user_id,stars) values ('10000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000e4',5)$q$);
call pg_temp.expect_fail($q$update book_ratings set stars = 1 where user_id = '00000000-0000-0000-0000-0000000000e3'$q$);
update books set rating_avg = 5, rating_count = 999 where id = '10000000-0000-0000-0000-0000000000e1';
do $$ begin assert (select rating_count from books where id = '10000000-0000-0000-0000-0000000000e1') = 2, 'sayaç değişmez'; end $$;
-- Başkasının puanını göremez
select pg_temp.as_user(:'R1');
do $$ begin assert (select count(*) from book_ratings) = 1, 'yalnızca kendi puanı'; end $$;
-- Anon rate_book çağıramaz
reset role; set role anon; select set_config('request.jwt.claim.sub','',false);
call pg_temp.expect_fail($q$select rate_book('10000000-0000-0000-0000-0000000000e1', 5)$q$);
-- Reşit olmayan 18+ puanlayamaz
reset role; set role authenticated; select pg_temp.as_user(:'MINOR');
call pg_temp.expect_fail($q$select rate_book('10000000-0000-0000-0000-0000000000e2', 5)$q$);
-- Silince ortalama güncellenir
select pg_temp.as_user(:'R2'); delete from book_ratings where user_id = :'R2';
do $$ begin assert (select rating_count from books where id = '10000000-0000-0000-0000-0000000000e1') = 1 and (select rating_avg from books where id = '10000000-0000-0000-0000-0000000000e1') = 5, 'silince yeniden hesap'; end $$;
reset role;
select 'puanlama testleri OK' as sonuc;
