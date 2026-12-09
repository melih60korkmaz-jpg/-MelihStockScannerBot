create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000fa01','x1@x.com','{"username":"exAna"}'),
 ('00000000-0000-0000-0000-00000000fa02','x2@x.com','{"username":"exBeyza"}'),
 ('00000000-0000-0000-0000-00000000fa03','x3@x.com','{"username":"exCan"}'),
 ('00000000-0000-0000-0000-00000000fa04','x4@x.com','{"username":"exGizli"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000fa0_';
update profiles set is_private = true where id = '00000000-0000-0000-0000-00000000fa04';
set role authenticated;
create temp table pid(k text primary key, id uuid); grant all on pid to public;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fa01');
with i as (insert into posts(author_id, kind, body) values (auth.uid(), 'post', 'Bugün #İstanbul sokaklarında #kitap okudum @exbeyza ile') returning id) insert into pid select 'p1', id from i;
with i as (insert into posts(author_id, kind, body) values (auth.uid(), 'post', 'İkinci #kitap paylaşımı') returning id) insert into pid select 'p2', id from i;
insert into post_media(post_id, url, position) values ((select id from pid where k='p2'), 'http://x/post-images/00000000-0000-0000-0000-00000000fa01/a.jpg', 0);
do $$ begin
  assert (select array_agg(tag order by tag) from post_hashtags where post_id = (select id from pid where k='p1')) = array['istanbul','kitap'], 'Türkçe etiket normalize';
  assert extract_tags('#ABC #abc #x') = array['abc'], 'tekrarsız, kısa etiket yok';
end $$;
-- @bahsetme bildirimi
reset role; do $$ begin assert (select count(*) from notifications where user_id = '00000000-0000-0000-0000-00000000fa02' and type = 'mention') = 1, 'bahsetme bildirimi'; end $$; set role authenticated;
-- düzenleyince etiketler güncellenir, aynı kişiye ikinci bildirim gitmez
update posts set body = 'Düzenlendi #roman @exbeyza' where id = (select id from pid where k='p1');
do $$ begin assert (select array_agg(tag) from post_hashtags where post_id = (select id from pid where k='p1')) = array['roman']; end $$;
reset role; do $$ begin assert (select count(*) from notifications where user_id = '00000000-0000-0000-0000-00000000fa02' and type = 'mention') = 1, 'tekrar bildirim yok'; end $$; set role authenticated;
-- gizli hesap gönderisi
select pg_temp.as_user('00000000-0000-0000-0000-00000000fa04');
with i as (insert into posts(author_id, kind, body) values (auth.uid(), 'post', 'Gizli #kitap gönderisi') returning id) insert into pid select 'priv', id from i;
-- B: keşfet
select pg_temp.as_user('00000000-0000-0000-0000-00000000fa02');
do $$ begin
  assert (select count(*) from posts_list('tag', '#KİTAP')) = 1, 'etiket sayfası (gizli hesap dışlanır), büyük/küçük harf duyarsız';
  assert (select count(*) from posts_list('search', 'ikinci')) = 1;
  assert (select count(*) from posts_list('search', 'a')) = 0, 'çok kısa arama boş';
  assert (select count(*) from posts_list('search', '%')) = 0, 'joker kaçırılır';
  assert (select count(*) from posts_list('photos')) = 1;
  assert (select count(*) from posts_list('author', '00000000-0000-0000-0000-00000000fa01')) = 2;
  assert (select count(*) from posts_list('author', '00000000-0000-0000-0000-00000000fa04')) = 0, 'gizli yazarın listesi boş';
  assert (select count(*) from posts_list('tagged', '00000000-0000-0000-0000-00000000fa02')) = 1, 'bahsedildiği gönderiler';
  assert exists (select 1 from trending_hashtags(5) where tag = 'kitap') and exists (select 1 from trending_hashtags(5) where tag = 'roman');
  assert (select count(*) from search_hashtags('#kit')) = 1;
  assert exists (select 1 from suggested_users() where username = 'exana');
  assert not exists (select 1 from suggested_users() where username = 'exgizli'), 'gizli hesap önerilmez';
  assert profile_post_count('00000000-0000-0000-0000-00000000fa01') = 2;
end $$;
call pg_temp.expect_fail($q$select * from posts_list('hepsi')$q$);
-- popülerlik sırası: beğeni arttıkça üste çıkar
select pg_temp.as_user('00000000-0000-0000-0000-00000000fa03');
insert into post_likes(post_id, user_id) values ((select id from pid where k='p2'), auth.uid());
do $$ begin assert (select id from posts_list('popular') limit 1) = (select id from pid where k='p2'), 'popüler sıra'; end $$;
-- sessize alma keşfetten çıkarır; takipçi gizli gönderiyi etiket sayfasında görür
select pg_temp.as_user('00000000-0000-0000-0000-00000000fa02');
select mute_user('00000000-0000-0000-0000-00000000fa01');
do $$ begin assert (select count(*) from posts_list('new') where username = 'exana') = 0, 'sessize alınan yeni listede yok'; assert not exists (select 1 from suggested_users() where username = 'exana'); end $$;
select unmute_user('00000000-0000-0000-0000-00000000fa01');
select follow_user('00000000-0000-0000-0000-00000000fa04');
select pg_temp.as_user('00000000-0000-0000-0000-00000000fa04');
select respond_follow_request('00000000-0000-0000-0000-00000000fa02', true);
select pg_temp.as_user('00000000-0000-0000-0000-00000000fa02');
do $$ begin assert (select count(*) from posts_list('tag', 'kitap')) = 2, 'takipçi gizli hesabın etiketli gönderisini görür'; end $$;
reset role;
select 1;
