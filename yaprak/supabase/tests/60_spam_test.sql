create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
\set U '00000000-0000-0000-0000-0000000000f1'
\set V '00000000-0000-0000-0000-0000000000f2'
\set B '10000000-0000-0000-0000-0000000000f1'
insert into auth.users(id,email,raw_user_meta_data) values
 (:'U','u6@x.com','{"username":"spamci6","birth_date":"1990-01-01"}'),
 (:'V','v6@x.com','{"username":"hedef6","birth_date":"1990-01-01"}');
set role authenticated; select pg_temp.as_user(:'V');
insert into books(id,author_id,title,description,category_id,visibility) values (:'B',:'V','Hedef Kitap','a',(select id from book_categories where slug='roman'),'published');
select pg_temp.as_user(:'U');
-- Gönderi: dakikada 5
insert into posts(author_id,kind,body) select :'U','post','g'||i from generate_series(1,5) i;
call pg_temp.expect_fail($q$insert into posts(author_id,kind,body) values ('00000000-0000-0000-0000-0000000000f1','post','fazla')$q$);
-- Rapor: aynı içerik ikinci kez
insert into reports(reporter_id,target_type,target_id,reason) values (:'U','book',:'B','telif ihlali');
call pg_temp.expect_fail($q$insert into reports(reporter_id,target_type,target_id,reason) values ('00000000-0000-0000-0000-0000000000f1','book','10000000-0000-0000-0000-0000000000f1','tekrar')$q$);
-- Rapor: saatte 15
insert into reports(reporter_id,target_type,target_id,reason) select :'U','comment',gen_random_uuid(),'spam' from generate_series(1,14);
call pg_temp.expect_fail($q$insert into reports(reporter_id,target_type,target_id,reason) values ('00000000-0000-0000-0000-0000000000f1','comment',gen_random_uuid(),'on altıncı')$q$);
-- Normal kullanıcı (V) etkilenmez
select pg_temp.as_user(:'V');
insert into posts(author_id,kind,body) values (:'V','post','merhaba');
insert into follows(follower_id,followee_id) values (:'V',:'U');
reset role;
select 'spam sinirlari testleri OK' as sonuc;
