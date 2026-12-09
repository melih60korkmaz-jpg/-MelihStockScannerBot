create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000fd61','cn1@x.com','{"username":"cnAuthor"}'),
 ('00000000-0000-0000-0000-00000000fd62','cn2@x.com','{"username":"cnA"}'),
 ('00000000-0000-0000-0000-00000000fd63','cn3@x.com','{"username":"cnB"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000fd6_';
insert into books(id, author_id, title, description, visibility, age_rating) values
 ('00000000-0000-0000-0000-0000000fd601','00000000-0000-0000-0000-00000000fd61','CN Kitap','x','published','all');
insert into book_chapters(id, book_id, position, title, content, status) values
 ('00000000-0000-0000-0000-000000fd6c01','00000000-0000-0000-0000-0000000fd601',1,'B1','Merhaba dunya.','published');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd62');
do $$ declare c uuid; begin
  insert into comments(book_id,chapter_id,user_id,body,anchor) values ('00000000-0000-0000-0000-0000000fd601','00000000-0000-0000-0000-000000fd6c01',auth.uid(),'Yorum A','{"p":0,"q":"Merhaba"}') returning id into c;
  create temp table cn as select c as cid; grant all on cn to authenticated;
  -- kendi yorumunu begenmek bildirim uretmez
  insert into book_comment_likes(comment_id,user_id) select cid, auth.uid() from cn;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd63');
do $$ begin
  insert into book_comment_likes(comment_id,user_id) select cid, auth.uid() from cn;
  -- yanit
  insert into comments(book_id,chapter_id,user_id,body,parent_id) select '00000000-0000-0000-0000-0000000fd601','00000000-0000-0000-0000-000000fd6c01',auth.uid(),'Yanit B',cid from cn;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd62');
do $$ begin
  assert (select count(*) from notifications where type='book_comment_like') = 1, 'sahip tek begeni bildirimi alir (kendi begenisi yok)';
  assert (select count(*) from notifications where type='book_comment_reply') = 1, 'yanit bildirimi';
  -- begeni geri al + tekrar: tekrar bildirim yok
  assert (select ref_id from notifications where type='book_comment_like') = (select cid from cn), 'ref yorum';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd63');
do $$ begin
  delete from book_comment_likes where user_id = auth.uid();
  insert into book_comment_likes(comment_id,user_id) select cid, auth.uid() from cn;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd62');
do $$ begin
  assert (select count(*) from notifications where type='book_comment_like') = 1, 'tekrar begenide ikinci bildirim yok';
end $$;
-- kitap yazari yanitlarsa: yorum sahibine yanit bildirimi, kendisine ek 'comment' gitmez
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd61');
do $$ begin
  insert into comments(book_id,chapter_id,user_id,body,parent_id) select '00000000-0000-0000-0000-0000000fd601','00000000-0000-0000-0000-000000fd6c01',auth.uid(),'Yazar yaniti',cid from cn;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd62');
do $$ begin
  assert (select count(*) from notifications where type='book_comment_reply') = 2, 'yazar yaniti da bildirilir';
  raise notice 'COMMENT_NOTIF_OK';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd61');
do $$ begin
  -- yazar: A'nin yorumu ve B'nin yanitindan 'comment' bildirimleri (yanit bildirimi almaz: kendi kitabi)
  assert (select count(*) from notifications where type='book_comment_reply') = 0, 'yazar yanit bildirimi almaz';
end $$;
reset role;
