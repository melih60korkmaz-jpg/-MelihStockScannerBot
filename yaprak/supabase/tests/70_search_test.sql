\set W '00000000-0000-0000-0000-0000000000a1'
insert into auth.users(id,email,raw_user_meta_data) values (:'W','w7@x.com','{"username":"gumusyazar","birth_date":"1990-01-01"}');
update profiles set display_name = 'Şükrü Çağlayan' where id = :'W';
insert into books(author_id,title,description,category_id,visibility) values
 (:'W','Gümüş Ormanın Şarkısı','a',(select id from book_categories where slug='roman'),'published'),
 (:'W','İstanbul Geceleri','a',(select id from book_categories where slug='roman'),'published');
insert into book_tags(book_id,tag) select id,'büyülü orman' from books where title like 'Gümüş%';
do $$ begin
  assert (select count(*) from search_books('gumus ormanin sarkisi')) = 1, 'karaktersiz tam ad';
  assert (select count(*) from search_books('GÜMÜŞ ORMANIN')) = 1, 'büyük harf';
  assert (select count(*) from search_books('istanbul')) = 1, 'İ/ı katlama';
  assert (select count(*) from search_books('ISTANBUL geceleri')) = 1, 'I→i';
  assert (select count(*) from search_books('buyulu orman')) >= 1, 'etiket karaktersiz';
  assert (select count(*) from search_books('sukru caglayan')) = 2, 'yazar adı karaktersiz';
  assert (select count(*) from search_books('gumus ormanin sarkisii')) = 1, 'yazım hatası';
  assert (select count(*) from search_books('zzqxjkv')) = 0, 'sonuç yok';
  assert (select count(*) from search_profiles('sukru')) = 1, 'kullanıcı arama karaktersiz';
  assert (select count(*) from search_profiles('GUMUSYAZAR')) = 1, 'kullanıcı adı büyük harf';
end $$;
select 'turkce arama testleri OK' as sonuc;
