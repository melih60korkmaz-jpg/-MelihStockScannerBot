create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000fd51','ic1@x.com','{"username":"icAuthor"}'),
 ('00000000-0000-0000-0000-00000000fd52','ic2@x.com','{"username":"icReader"}'),
 ('00000000-0000-0000-0000-00000000fd53','ic3@x.com','{"username":"icBlocked"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000fd5_';
insert into books(id, author_id, title, description, visibility, age_rating) values
 ('00000000-0000-0000-0000-0000000fd501','00000000-0000-0000-0000-00000000fd51','IC Kitap','x','published','all'),
 ('00000000-0000-0000-0000-0000000fd502','00000000-0000-0000-0000-00000000fd51','IC Taslak','x','draft','all');
insert into book_chapters(id, book_id, position, title, content, status) values
 ('00000000-0000-0000-0000-000000fd5c01','00000000-0000-0000-0000-0000000fd501',1,'B1','Merhaba dunya. Ikinci cumle burada.','published'),
 ('00000000-0000-0000-0000-000000fd5c02','00000000-0000-0000-0000-0000000fd501',2,'B2','Gizli son burada.','published');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd52');
do $$ declare c uuid; r uuid; n int; begin
  -- gecerli satir ici yorum
  insert into comments(book_id,chapter_id,user_id,body,anchor) values
   ('00000000-0000-0000-0000-0000000fd501','00000000-0000-0000-0000-000000fd5c01',auth.uid(),'Guzel cumle','{"p":0,"q":"Ikinci cumle","pre":"dunya. ","suf":" burada.","s":15,"e":26}') returning id into c;
  -- gecersiz: bos q, uzun q, bolumsuz, yanit uzerinde anchor
  begin insert into comments(book_id,chapter_id,user_id,body,anchor) values ('00000000-0000-0000-0000-0000000fd501','00000000-0000-0000-0000-000000fd5c01',auth.uid(),'x','{"p":0,"q":""}'); raise exception 'bos q kabul';
  exception when others then if sqlerrm like 'bos%' then raise; end if; end;
  begin insert into comments(book_id,chapter_id,user_id,body,anchor) values ('00000000-0000-0000-0000-0000000fd501','00000000-0000-0000-0000-000000fd5c01',auth.uid(),'x',jsonb_build_object('p',0,'q',repeat('a',301))); raise exception 'uzun q kabul';
  exception when others then if sqlerrm like 'uzun%' then raise; end if; end;
  begin insert into comments(book_id,user_id,body,anchor) values ('00000000-0000-0000-0000-0000000fd501',auth.uid(),'x','{"p":0,"q":"a"}'); raise exception 'bolumsuz kabul';
  exception when others then if sqlerrm like 'bolumsuz%' then raise; end if; end;
  begin insert into comments(book_id,chapter_id,user_id,body,anchor,parent_id) values ('00000000-0000-0000-0000-0000000fd501','00000000-0000-0000-0000-000000fd5c01',auth.uid(),'x','{"p":0,"q":"a"}',c); raise exception 'yanit anchor kabul';
  exception when others then if sqlerrm like 'yanit%' then raise; end if; end;
  begin insert into comments(book_id,chapter_id,user_id,body,anchor) values ('00000000-0000-0000-0000-0000000fd502','00000000-0000-0000-0000-000000fd5c01',auth.uid(),'x','{"p":0,"q":"a"}'); raise exception 'taslak kitap kabul';
  exception when others then if sqlerrm like 'taslak%' then raise; end if; end;
  -- yanit farkli bolumde reddedilir
  begin insert into comments(book_id,chapter_id,user_id,body,parent_id) values ('00000000-0000-0000-0000-0000000fd501','00000000-0000-0000-0000-000000fd5c02',auth.uid(),'x',c); raise exception 'farkli bolum yanit kabul';
  exception when others then if sqlerrm like 'farkli%' then raise; end if; end;
  -- gecerli yanit
  insert into comments(book_id,chapter_id,user_id,body,parent_id) values ('00000000-0000-0000-0000-0000000fd501','00000000-0000-0000-0000-000000fd5c01',auth.uid(),'Katiliyorum',c) returning id into r;
  -- anchor degistirilemez (okur zaten guncelleyemez: 0 satir; degismemis olmali)
  update comments set anchor = '{"p":1,"q":"z"}' where id = c;
  assert (select anchor->>'q' from comments where id = c) = 'Ikinci cumle', 'anchor degismedi';
  -- ilerleme yok + bolum 1 -> reached 0 < pos 1 ama kendi yorumu gorunur
  select count(*) into n from chapter_inline_comments('00000000-0000-0000-0000-000000fd5c01') where body is not null; assert n = 1, 'kendi yorumu gorunur';
  create temp table icc as select c as cid, r as rid;
  grant all on icc to authenticated;
end $$;
-- baska okur (ilerleme yok): bolum 1'in yorumu kilitli
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd53');
do $$ declare n int; l boolean; b text; cc int; begin
  select locked, body into l, b from chapter_inline_comments('00000000-0000-0000-0000-000000fd5c01') limit 1;
  assert l = true and b is null, 'ulasilmamis bolumun yorum govdesi gizli';
  reset role; insert into reading_progress(user_id,book_id,chapter_id,completed) values ('00000000-0000-0000-0000-00000000fd53','00000000-0000-0000-0000-0000000fd501','00000000-0000-0000-0000-000000fd5c01',false); set role authenticated;
  select locked, body into l, b from chapter_inline_comments('00000000-0000-0000-0000-000000fd5c01') limit 1;
  assert l = false and b = 'Guzel cumle', 'okuyan gorur';
  -- begeni: bir kez, sayac
  insert into book_comment_likes(comment_id,user_id) select cid, auth.uid() from icc;
  begin insert into book_comment_likes(comment_id,user_id) select cid, auth.uid() from icc; raise exception 'cift begeni kabul';
  exception when unique_violation then null; end;
  assert (select like_count from chapter_inline_comments('00000000-0000-0000-0000-000000fd5c01')) = 1, 'sayac 1';
  assert (select liked from chapter_inline_comments('00000000-0000-0000-0000-000000fd5c01')) = true, 'liked';
  assert (select reply_count from chapter_inline_comments('00000000-0000-0000-0000-000000fd5c01')) = 1, 'yanit sayisi';
  -- baskasi adina begeni atamaz
  begin insert into book_comment_likes(comment_id,user_id) select cid, '00000000-0000-0000-0000-00000000fd51' from icc; raise exception 'baskasi adina begeni';
  exception when others then if sqlerrm like 'baskasi%' then raise; end if; end;
  delete from book_comment_likes where user_id = auth.uid();
  assert (select like_count from chapter_inline_comments('00000000-0000-0000-0000-000000fd5c01')) = 0, 'sayac 0';
  -- baskasinin yorumunu silemez
  delete from comments where id = (select cid from icc);
  assert exists (select 1 from comments where id = (select cid from icc)), 'baskasinin yorumu silinemez';
end $$;
-- yazar: kilitsiz gorur ve silebilir; engellenen goremez
reset role;
insert into blocked_users(blocker_id, blocked_id) values ('00000000-0000-0000-0000-00000000fd53','00000000-0000-0000-0000-00000000fd52');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd53');
do $$ begin assert (select count(*) from chapter_inline_comments('00000000-0000-0000-0000-000000fd5c01')) = 0, 'engelli cift yonlu gizli'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd51');
do $$ begin
  assert (select count(*) from chapter_inline_comments('00000000-0000-0000-0000-000000fd5c01') where body is not null) = 1, 'yazar kilitsiz gorur';
  delete from comments where id = (select cid from icc);
  assert not exists (select 1 from comments where id = (select cid from icc)), 'yazar siler';
  assert not exists (select 1 from comments where parent_id = (select cid from icc)), 'yanitlar da gider';
  raise notice 'INLINE_COMMENTS_OK';
end $$;
reset role;
