-- m27: spoiler kontrollü yorumlar + portfolyo alıntıları
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000af01','s1@x.com','{"username":"spoyazar"}'),
 ('00000000-0000-0000-0000-00000000af02','s2@x.com','{"username":"spookur"}'),
 ('00000000-0000-0000-0000-00000000af03','s3@x.com','{"username":"spookur2"}');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000af01');
insert into books(id,author_id,title,visibility) values ('fa000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000af01','Spoiler Kitap','published');
insert into book_chapters(id,book_id,position,title,content,status) values
 ('fb000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001',1,'Bir','a','published'),
 ('fb000000-0000-0000-0000-000000000002','fa000000-0000-0000-0000-000000000001',2,'İki','b','published'),
 ('fb000000-0000-0000-0000-000000000003','fa000000-0000-0000-0000-000000000001',3,'Üç','c','published');
update profiles set featured_quotes = array['Bir alıntı','İkinci alıntı'] where id='00000000-0000-0000-0000-00000000af01';
call pg_temp.expect_fail($q$update profiles set featured_quotes = array['a','b','c','d'] where id='00000000-0000-0000-0000-00000000af01'$q$);
-- yorumlar (okur 3 de yazar da yorum bırakır)
select pg_temp.as_user('00000000-0000-0000-0000-00000000af03');
insert into comments(book_id,chapter_id,user_id,body) values
 ('fa000000-0000-0000-0000-000000000001','fb000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000af03','bir hakkında'),
 ('fa000000-0000-0000-0000-000000000001','fb000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000af03','üç hakkında katil kim');
insert into comments(book_id,chapter_id,user_id,body,is_spoiler) values ('fa000000-0000-0000-0000-000000000001','fb000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000af03','bir ama spoiler',true);
do $$ begin  -- kendi yorumları kilitli değil
  assert (select count(*) from book_chapter_comments('fa000000-0000-0000-0000-000000000001') where locked)=0, 'kendi yorumları açık';
end $$;
-- okur 2: 2. bölümde
select pg_temp.as_user('00000000-0000-0000-0000-00000000af02');
select record_read('fb000000-0000-0000-0000-000000000002', 50, 0);
do $$ declare r record; begin
  assert (select count(*) from book_chapter_comments('fa000000-0000-0000-0000-000000000001'))=3, 'hepsi listelenir';
  assert (select body from book_chapter_comments('fa000000-0000-0000-0000-000000000001') where body='bir hakkında') is not null, 'ulaştığı bölümün normal yorumu açık';
  assert (select count(*) from book_chapter_comments('fa000000-0000-0000-0000-000000000001') where pos=3 and locked and body is null)=1, 'ulaşılmayan bölümün yorumu kilitli ve gövdesi yok';
  assert (select count(*) from book_chapter_comments('fa000000-0000-0000-0000-000000000001') where is_spoiler and locked and body is null)=1, 'spoiler işaretli yorum kilitli';
  assert (select count(*) from book_chapter_comments('fa000000-0000-0000-0000-000000000001', true) where locked)=0, 'tümünü göster açık';
  assert (select count(*) from book_chapter_comments('fa000000-0000-0000-0000-000000000001', true) where body is null)=0, 'tümünü göster gövdeleri verir';
end $$;
-- kitabı bitirince kilit kalkar
reset role; update reading_progress set completed=true where user_id='00000000-0000-0000-0000-00000000af02'; set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-00000000af02');
do $$ begin assert (select count(*) from book_chapter_comments('fa000000-0000-0000-0000-000000000001') where locked)=0, 'bitiren her şeyi görür'; end $$;
-- hiç okumamış okur: bölüm 1'in normal yorumu bile kilitli (ilerleme yok)
select pg_temp.as_user('00000000-0000-0000-0000-00000000af01');   -- yazar: her şeyi görür
do $$ begin assert (select count(*) from book_chapter_comments('fa000000-0000-0000-0000-000000000001') where locked)=0, 'yazar her şeyi görür'; end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values ('00000000-0000-0000-0000-00000000af04','s4@x.com','{"username":"spookur4"}');
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-00000000af04');
do $$ begin assert (select count(*) from book_chapter_comments('fa000000-0000-0000-0000-000000000001') where locked)=3, 'hiç okumayan için hepsi kilitli'; end $$;
-- anon çağıramaz; portfolyo alıntıları herkese görünür
reset role; set role anon;
do $$ begin begin perform * from book_chapter_comments('fa000000-0000-0000-0000-000000000001'); raise exception 'anon çağırabildi'; exception when insufficient_privilege then null; end; end $$;
do $$ begin assert (select cardinality(featured_quotes) from profiles where id='00000000-0000-0000-0000-00000000af01')=2, 'seçili alıntılar herkese açık'; end $$;
