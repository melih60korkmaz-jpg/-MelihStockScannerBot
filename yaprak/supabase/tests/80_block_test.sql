create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
\set P '00000000-0000-0000-0000-0000000000b1'
\set R '00000000-0000-0000-0000-0000000000b2'
\set BK '10000000-0000-0000-0000-0000000000b1'
\set PO '30000000-0000-0000-0000-0000000000b1'
insert into auth.users(id,email,raw_user_meta_data) values
 (:'P','p8@x.com','{"username":"engelleyen","birth_date":"1990-01-01"}'),
 (:'R','r8@x.com','{"username":"engellenen","birth_date":"1990-01-01"}');
set role authenticated; select pg_temp.as_user(:'P');
insert into books(id,author_id,title,description,category_id,visibility) values (:'BK',:'P','Engel Kitap','a',(select id from book_categories where slug='roman'),'published');
insert into posts(id,author_id,kind,body) values (:'PO',:'P','post','merhaba');
-- Özel kulüp: RETURNING ile oluşturma
create temp table _g as with g as (insert into reading_groups(owner_id,name,description,kind) values (:'P','Özel','x','private') returning id) select id from g;
do $$ begin assert (select count(*) from _g) = 1, 'özel kulüp RETURNING ile döner'; end $$;
insert into blocked_users(blocker_id,blocked_id) values (:'P',:'R');
-- Engellenen (R) engelleyene (P) etkileşemez
select pg_temp.as_user(:'R');
call pg_temp.expect_fail($q$insert into follows(follower_id,followee_id) values ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000b1')$q$);
call pg_temp.expect_fail($q$insert into comments(book_id,user_id,body) values ('10000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b2','yorum')$q$);
call pg_temp.expect_fail($q$insert into post_likes(post_id,user_id) values ('30000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b2')$q$);
call pg_temp.expect_fail($q$insert into post_comments(post_id,user_id,body) values ('30000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b2','x')$q$);
call pg_temp.expect_fail($q$insert into messages(sender_id,recipient_id,body) values ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000b1','x')$q$);
do $$ begin assert (select count(*) from posts where id = '30000000-0000-0000-0000-0000000000b1') = 0, 'engellenen engelleyenin gönderisini görmez'; end $$;
-- Engelleme kalkınca yeniden mümkün
select pg_temp.as_user(:'P'); delete from blocked_users where blocker_id = :'P';
select pg_temp.as_user(:'R');
insert into follows(follower_id,followee_id) values (:'R',:'P');
insert into comments(book_id,user_id,body) values (:'BK',:'R','yorum');
do $$ begin assert (select count(*) from posts where id = '30000000-0000-0000-0000-0000000000b1') = 1, 'engel kalkınca görür'; end $$;
-- anon: politikalar hata vermeden çalışır
reset role; set role anon; select set_config('request.jwt.claim.sub','',false);
do $$ begin assert (select count(*) from comments where book_id = '10000000-0000-0000-0000-0000000000b1') = 1, 'anon yorumu okur'; end $$;
reset role;
select 'engelleme testleri OK' as sonuc;
