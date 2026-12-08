-- m19: seriler, plan, dünya, karakter sırları, profil alanları (RLS)
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000aa01','w1@x.com','{"username":"yazarw"}'),
 ('00000000-0000-0000-0000-00000000aa02','w2@x.com','{"username":"okurw"}');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000aa01');
insert into book_series(id,author_id,title) values ('e0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000aa01','Karanlık Şehir');
insert into books(id,author_id,title,series_id,series_order,visibility,long_description,language)
 values ('e1000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000aa01','Kitap 1','e0000000-0000-0000-0000-000000000001',1,'published','uzun tanıtım','tr'),
        ('e1000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000aa01','Kitap 2','e0000000-0000-0000-0000-000000000001',2,'draft','','tr');
insert into book_plans(book_id,premise,conflict) values ('e1000000-0000-0000-0000-000000000001','ana fikir','çatışma');
insert into world_entries(book_id,kind,name,description,is_public) values
 ('e1000000-0000-0000-0000-000000000001','city','Gizli Şehir','özel',false),
 ('e1000000-0000-0000-0000-000000000001','city','Açık Şehir','herkese',true);
insert into book_characters(id,book_id,name,goals) values ('e2000000-0000-0000-0000-000000000001','e1000000-0000-0000-0000-000000000001','Ayşe','intikam');
insert into character_private(character_id,book_id,fears,secrets) values ('e2000000-0000-0000-0000-000000000001','e1000000-0000-0000-0000-000000000001','karanlık','katil');
update profiles set cover_url='http://x/c.jpg', accent='plum' where id='00000000-0000-0000-0000-00000000aa01';
do $$ begin assert (select count(*) from world_entries)=2, 'yazar tüm dünya kayıtlarını görür'; end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000aa02');
do $$ begin
  assert (select count(*) from book_series where title='Karanlık Şehir')=1, 'okur yayımlı kitabı olan seriyi görür';
  assert (select count(*) from world_entries where book_id='e1000000-0000-0000-0000-000000000001')=1, 'okur yalnızca yayımlanan dünya kaydını görür';
  assert (select name from world_entries where book_id='e1000000-0000-0000-0000-000000000001')='Açık Şehir', 'doğru kayıt';
  assert (select count(*) from book_plans)=0, 'plan gizli';
  assert (select count(*) from character_private)=0, 'sır/korku gizli';
  assert (select count(*) from book_characters where name='Ayşe')=1, 'karakter görünür';
end $$;
call pg_temp.expect_fail($$insert into book_series(author_id,title) values ('00000000-0000-0000-0000-00000000aa01','sahte')$$);
call pg_temp.expect_fail($$insert into book_plans(book_id,premise) values ('e1000000-0000-0000-0000-000000000002','x')$$);
call pg_temp.expect_fail($$insert into world_entries(book_id,kind,name) values ('e1000000-0000-0000-0000-000000000001','city','x')$$);
call pg_temp.expect_fail($$insert into character_private(character_id,book_id,secrets) values ('e2000000-0000-0000-0000-000000000001','e1000000-0000-0000-0000-000000000001','x')$$);
-- başkasının serisine kitap bağlama
insert into books(id,author_id,title) values ('e1000000-0000-0000-0000-000000000009','00000000-0000-0000-0000-00000000aa02','Okurun kitabı');
call pg_temp.expect_fail($$update books set series_id='e0000000-0000-0000-0000-000000000001' where id='e1000000-0000-0000-0000-000000000009'$$);
do $$ begin
  update world_entries set name='ele geçirildi' where book_id='e1000000-0000-0000-0000-000000000001';
  assert (select count(*) from world_entries where name='ele geçirildi')=0, 'başkası dünya kaydını değiştiremez';
  delete from book_series; assert (select count(*) from book_series)=1, 'başkası seriyi silemez';
end $$;
-- taslak kitap serisi: okur yalnız yayımlı kitabı görür, seriyi o kitap taşır
select pg_temp.as_user('00000000-0000-0000-0000-00000000aa01');
update books set visibility='draft' where id='e1000000-0000-0000-0000-000000000001';
select pg_temp.as_user('00000000-0000-0000-0000-00000000aa02');
do $$ begin assert (select count(*) from book_series)=0, 'tüm kitaplar taslaksa seri gizli'; assert (select count(*) from world_entries)=0, 'kitap taslaksa dünya gizli'; end $$;
reset role;
-- m21: kapak/vurgu sütunları RETURNING ve select ile okunabilir (sütun düzeyi yetki)
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000aa01');
do $$ declare a text; begin
  update profiles set accent='teal' where id='00000000-0000-0000-0000-00000000aa01' returning accent into a;
  assert a='teal', 'accent RETURNING';
  assert (select cover_url from profiles where id='00000000-0000-0000-0000-00000000aa01') is not null, 'cover_url okunur';
end $$;
reset role;
