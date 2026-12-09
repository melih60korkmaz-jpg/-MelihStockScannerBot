create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000fb01','o1@x.com','{"username":"opAna"}'),
 ('00000000-0000-0000-0000-00000000fb02','o2@x.com','{"username":"opBeyza"}'),
 ('00000000-0000-0000-0000-00000000fb03','o3@x.com','{"username":"opCan"}'),
 ('00000000-0000-0000-0000-00000000fb04','o4@x.com','{"username":"opDeniz"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000fb0_';
insert into follows(follower_id, followee_id) values ('00000000-0000-0000-0000-00000000fb02','00000000-0000-0000-0000-00000000fb01');
set role authenticated;
create temp table pid(k text primary key, id uuid); grant all on pid to public;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fb01');
insert into pid select 'draft', create_post_media('post','Taslak gönderi', null, null, '{}', 'draft');
insert into pid select 'fol', create_post_media('post','Takipçilere özel', null, null, '{}', 'published', 'followers');
insert into pid select 'off', create_post_media('post','Yorumsuz gönderi', null, '00000000-0000-0000-0000-00000000fb04', '{}', 'published', 'everyone', true, 'Kadıköy');
insert into pid select 'open', create_post_media('post','Herkese açık gönderi #deneme', null, null, '{}');
call pg_temp.expect_fail($q$select create_post_media('post','Herkese açık gönderi #deneme', null, null, '{}')$q$);   -- aynı metin
call pg_temp.expect_fail($q$select create_post_media('post','amk gönderi', null, null, '{}')$q$);                       -- yasaklı sözcük
do $$ begin
  assert (select count(*) from posts_list('drafts')) = 1, 'taslaklarım';
  assert not exists (select 1 from community_feed('all', 30) where body = 'Taslak gönderi'), 'taslak akışta yok';
  assert not exists (select 1 from posts_list('author', auth.uid()::text) where body = 'Taslak gönderi'), 'taslak galeride yok';
end $$;
-- diğer kullanıcılar: taslak yok, "takipçilere" yalnızca takipçi
select pg_temp.as_user('00000000-0000-0000-0000-00000000fb03');
do $$ begin
  assert (select count(*) from posts where author_id = '00000000-0000-0000-0000-00000000fb01') = 2, 'yabancı: yalnızca açık + yorumsuz';
  assert not exists (select 1 from posts where body in ('Taslak gönderi','Takipçilere özel')), 'taslak ve takipçi gönderisi görünmez';
  assert (select count(*) from home_feed(30) where body = 'Takipçilere özel') = 0;
end $$;
call pg_temp.expect_fail($q$insert into post_comments(post_id, user_id, body) values ((select id from pid where k='off'), auth.uid(), 'Yorum')$q$);   -- yorumlar kapalı
select pg_temp.as_user('00000000-0000-0000-0000-00000000fb02');
do $$ begin
  assert (select count(*) from posts where author_id = '00000000-0000-0000-0000-00000000fb01') = 3, 'takipçi: takipçilere özel de görünür';
  assert (select count(*) from home_feed(30) where body = 'Takipçilere özel') = 1;
  assert (select place from posts_list('author', '00000000-0000-0000-0000-00000000fb01') where body = 'Yorumsuz gönderi') = 'Kadıköy';
end $$;
-- yorum, yanıt, beğeni, sıralama, bildirim
insert into post_comments(post_id, user_id, body) values ((select id from pid where k='open'), auth.uid(), 'İlk yorum @opcan');
insert into post_comments(post_id, user_id, body) values ((select id from pid where k='open'), auth.uid(), 'İkinci yorum');
call pg_temp.expect_fail($q$insert into post_comments(post_id, user_id, body) values ((select id from pid where k='open'), auth.uid(), 'İkinci yorum')$q$);   -- tekrar
call pg_temp.expect_fail($q$insert into post_comments(post_id, user_id, body) values ((select id from pid where k='open'), auth.uid(), 'orospu')$q$);
insert into post_likes(post_id, user_id) values ((select id from pid where k='open'), auth.uid());
select pg_temp.as_user('00000000-0000-0000-0000-00000000fb03');
insert into post_comments(post_id, user_id, body, parent_id) values ((select id from pid where k='open'), auth.uid(), 'Yanıt', (select id from post_comments_list((select id from pid where k='open'), 'old') limit 1));
insert into comment_likes(comment_id, user_id) select id, auth.uid() from post_comments_list((select id from pid where k='open'), 'old') where body = 'İkinci yorum';
do $$ begin
  assert (select body from post_comments_list((select id from pid where k='open'), 'top') limit 1) = 'İkinci yorum', 'en beğenilen önde';
  assert (select body from post_comments_list((select id from pid where k='open'), 'old') limit 1) = 'İlk yorum @opcan';
  assert (select liked from post_comments_list((select id from pid where k='open'), 'top') limit 1);
end $$;
call pg_temp.expect_fail($q$insert into comment_likes(comment_id, user_id) select id, '00000000-0000-0000-0000-00000000fb02' from post_comments limit 1$q$);   -- başkası adına
reset role;
do $$ begin
  assert (select count(*) from notifications where user_id = '00000000-0000-0000-0000-00000000fb01' and type = 'post_like') = 1, 'beğeni bildirimi';
  assert (select count(*) from notifications where user_id = '00000000-0000-0000-0000-00000000fb03' and type = 'mention') = 1, 'yorumda bahsetme';
  assert (select count(*) from notifications where user_id = '00000000-0000-0000-0000-00000000fb02' and type = 'comment_reply') = 1, 'yanıt bildirimi';
  assert (select count(*) from notifications where user_id = '00000000-0000-0000-0000-00000000fb04' and type = 'mention') = 1, 'gönderide etiketlenme bildirimi';
end $$;
set role authenticated;
-- yorum sahibi olmayan yorumu silemez, gönderi sahibi siler
select pg_temp.as_user('00000000-0000-0000-0000-00000000fb03');
delete from post_comments where body = 'İlk yorum @opcan';
reset role; do $$ begin assert exists (select 1 from post_comments where body = 'İlk yorum @opcan'), 'başkası silemez'; end $$; set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fb01');
delete from post_comments where body = 'Yanıt';
-- sabitleme: en çok 3, galeride önde
update posts set pinned_at = now() where id = (select id from pid where k='fol');
update posts set pinned_at = now() where id = (select id from pid where k='off');
update posts set pinned_at = now() where id = (select id from pid where k='open');
insert into pid select 'x4', create_post_media('post','Dördüncü', null, null, '{}');
call pg_temp.expect_fail($q$update posts set pinned_at = now() where id = (select id from pid where k='x4')$q$);
do $$ begin assert (select pinned from posts_list('author', auth.uid()::text) limit 1), 'sabitlenen önde'; end $$;
-- taslağı yayımla: akışa girer, etiketlenen bildirim alır
update posts set status = 'published' where id = (select id from pid where k='draft');
do $$ begin assert exists (select 1 from community_feed('all', 30) where body = 'Taslak gönderi'), 'yayımlanınca akışta'; end $$;
reset role;
select 1;
