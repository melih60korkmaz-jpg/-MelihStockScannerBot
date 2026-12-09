create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
grant select, insert, delete on storage.objects to authenticated;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000f701','m1@x.com','{"username":"stA"}'),   -- yazar
 ('00000000-0000-0000-0000-00000000f702','m2@x.com','{"username":"stB"}'),   -- takipçi
 ('00000000-0000-0000-0000-00000000f703','m3@x.com','{"username":"stC"}'),   -- yabancı
 ('00000000-0000-0000-0000-00000000f704','m4@x.com','{"username":"stD"}'),   -- arkadaş
 ('00000000-0000-0000-0000-00000000f705','m5@x.com','{"username":"stE"}');   -- engelli
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000f70_';
insert into follows(follower_id, followee_id) values ('00000000-0000-0000-0000-00000000f702','00000000-0000-0000-0000-00000000f701');
insert into friendships(user_a, user_b, requester, status) values ('00000000-0000-0000-0000-00000000f701','00000000-0000-0000-0000-00000000f704','00000000-0000-0000-0000-00000000f701','accepted');
set role authenticated;
create temp table sid(k text primary key, id uuid); grant all on sid to public;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f701');
insert into storage.objects(bucket_id, name) values ('story-media','00000000-0000-0000-0000-00000000f701/a.jpg');
call pg_temp.expect_fail($q$insert into storage.objects(bucket_id, name) values ('story-media','00000000-0000-0000-0000-00000000f702/x.jpg')$q$);
insert into sid select 'pub', create_story('text','Herkese açık','plum',null,null,'İstanbul','everyone');
insert into sid select 'fol', create_story('text','Takipçilere','sea',null,null,null,'followers');
insert into sid select 'fr',  create_story('image','','',  '00000000-0000-0000-0000-00000000f701/a.jpg',null,'Kadıköy','friends');
insert into books(id, author_id, title, description, visibility) values ('00000000-0000-0000-0000-0000000f7b01', auth.uid(), 'Hikaye kitabi', 'x', 'published');
insert into sid select 'book', create_story('book','Bu kitabı okuyun',null,null,'00000000-0000-0000-0000-0000000f7b01',null,'followers');
-- doğrulamalar
call pg_temp.expect_fail($q$select create_story('text','','plum',null,null,null,'everyone')$q$);                         -- boş metin
call pg_temp.expect_fail($q$select create_story('image','x',null,'00000000-0000-0000-0000-00000000f702/a.jpg',null,null,'everyone')$q$); -- başkasının klasörü
call pg_temp.expect_fail($q$select create_story('text','amk','plum',null,null,null,'everyone')$q$);                       -- yasaklı sözcük
call pg_temp.expect_fail($q$select create_story('text','x','plum',null,null,null,'herkes')$q$);                           -- geçersiz hedef kitle
do $$ begin assert (select count(*) from author_stories(auth.uid())) = 4, 'yazar hepsini görür'; end $$;
-- B (takipçi): herkese açık + takipçi + kitap; arkadaşa özel görünmez
select pg_temp.as_user('00000000-0000-0000-0000-00000000f702');
do $$ begin
  assert (select count(*) from author_stories('00000000-0000-0000-0000-00000000f701')) = 3, 'takipçi 3 hikâye görür';
  assert not exists (select 1 from author_stories('00000000-0000-0000-0000-00000000f701') where kind = 'image'), 'arkadaşa özel görsel görünmez';
  assert (select count(*) from stories) = 3, 'doğrudan tablo da aynı kuralı uygular';
  assert (select views from author_stories('00000000-0000-0000-0000-00000000f701') limit 1) is null, 'görüntülenme sayısı yalnızca yazara';
END $$;
-- C (yabancı): yalnızca herkese açık
select pg_temp.as_user('00000000-0000-0000-0000-00000000f703');
do $$ begin assert (select count(*) from author_stories('00000000-0000-0000-0000-00000000f701')) = 1, 'yabancı yalnızca herkese açığı görür'; end $$;
do $$ begin assert (select count(*) from story_tray()) = 0, 'takip etmediği kişinin hikâyesi tepsiye düşmez'; end $$;
-- D (arkadaş): hepsi, özel görsel dosyayı da indirebilir
select pg_temp.as_user('00000000-0000-0000-0000-00000000f704');
do $$ begin assert (select count(*) from author_stories('00000000-0000-0000-0000-00000000f701')) = 4, 'arkadaş hepsini görür'; assert exists (select 1 from storage.objects where name = '00000000-0000-0000-0000-00000000f701/a.jpg'), 'arkadaş medyayı görür'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f702');
do $$ begin assert not exists (select 1 from storage.objects where name = '00000000-0000-0000-0000-00000000f701/a.jpg'), 'takipçi arkadaşa özel medyayı göremez'; end $$;
-- engel: E, A'nın hikâyesini göremez
select pg_temp.as_user('00000000-0000-0000-0000-00000000f701');
insert into blocked_users(blocker_id, blocked_id) values (auth.uid(), '00000000-0000-0000-0000-00000000f705');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f705');
do $$ begin assert (select count(*) from author_stories('00000000-0000-0000-0000-00000000f701')) = 0, 'engelli göremez'; end $$;
-- görüntüleme + özet bildirim; kendi hikâyen sayılmaz
select pg_temp.as_user('00000000-0000-0000-0000-00000000f702');
select story_mark_viewed((select id from sid where k='pub'));
select story_mark_viewed((select id from sid where k='pub'));
do $$ begin assert (select count(*) from story_tray() where username = 'sta' and unseen = 2) = 1, 'tepsi: görülmeyen sayısı'; end $$;
select story_mark_viewed((select id from sid where k='image' ) ) where false;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f703');
select story_mark_viewed((select id from sid where k='fol'));  -- yabancı: görünmeyen hikâyeyi işaretleyemez
select pg_temp.as_user('00000000-0000-0000-0000-00000000f701');
select story_mark_viewed((select id from sid where k='pub'));
do $$ begin
  assert (select views from author_stories(auth.uid()) where id = (select id from sid where k='pub')) = 1, 'tekrar ve yabancı görüntüleme sayılmaz, yazarınki de';
  assert (select count(*) from notifications where user_id = auth.uid() and type = 'story_views') = 1, 'ilk görüntülemede özet bildirim';
  assert (select count(*) from story_viewers((select id from sid where k='pub'))) = 1, 'izleyen listesi';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f702');
do $$ begin assert (select count(*) from story_viewers((select id from sid where k='pub'))) = 0, 'yazar olmayan izleyen listesini göremez'; end $$;
-- tepki
select story_react((select id from sid where k='pub'), '🔥');
select story_react((select id from sid where k='pub'), '👏');
call pg_temp.expect_fail($q$select story_react((select id from sid where k='pub'), '💩')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f701');
do $$ begin
  assert (select emoji from story_viewers((select id from sid where k='pub')) limit 1) = '👏', 'son tepki geçerli';
  assert (select count(*) from notifications where user_id = auth.uid() and type = 'story_react') = 1, 'tepki bildirimi tek';
  assert (select reactions from author_stories(auth.uid()) where id = (select id from sid where k='pub')) = 1;
end $$;
call pg_temp.expect_fail($q$select story_react((select id from sid where k='pub'), '🔥')$q$);  -- kendi hikâyesi
-- süre dolumu
reset role;
update stories set expires_at = now() - interval '1 hour' where id in (select id from sid where k in ('pub','fol'));
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f702');
do $$ begin assert (select count(*) from author_stories('00000000-0000-0000-0000-00000000f701')) = 1, 'süresi dolanlar görünmez'; end $$;
-- öne çıkan: yazar süresi dolan hikâyeyi öne çıkana ekler, takipçi görür, yabancı (followers) göremez
select pg_temp.as_user('00000000-0000-0000-0000-00000000f701');
insert into sid select 'hl', create_highlight('Favoriler', array[(select id from sid where k='pub'), (select id from sid where k='fol')]);
call pg_temp.expect_fail($q$select create_highlight('amk', '{}')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f702');
do $$ begin
  assert (select total from author_highlights('00000000-0000-0000-0000-00000000f701')) = 2, 'takipçi öne çıkanı görür';
  assert (select count(*) from highlight_stories((select id from sid where k='hl'))) = 2;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f703');
do $$ begin
  assert (select count(*) from highlight_stories((select id from sid where k='hl'))) = 1, 'yabancı yalnızca herkese açık olanı görür';
end $$;
call pg_temp.expect_fail($q$select highlight_add((select id from sid where k='hl'), (select id from sid where k='pub'))$q$);  -- başkasının öne çıkanı
select delete_highlight((select id from sid where k='hl'));
reset role; do $$ begin assert (select count(*) from story_highlights where title = 'Favoriler') = 1, 'başkası silemez'; end $$; set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f701');
do $$ begin assert (select count(*) from my_story_archive()) = 4; end $$;
select highlight_remove((select id from sid where k='hl'), (select id from sid where k='fol'));
-- silme
delete from stories where id = (select id from sid where k='book');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f702');
delete from stories where id = (select id from sid where k='fr');
reset role;
do $$ begin assert exists (select 1 from stories s where s.kind = 'image' and s.author_id = '00000000-0000-0000-0000-00000000f701'), 'başkası silemez'; assert not exists (select 1 from stories where kind='book' and author_id = '00000000-0000-0000-0000-00000000f701'), 'yazar siler'; end $$;
-- temizlik: 30 günden eski ve öne çıkanda olmayan silinir
update stories set expires_at = now() - interval '40 days' where author_id = '00000000-0000-0000-0000-00000000f701';
do $$ declare n int; begin n := purge_old_stories(); assert exists (select 1 from stories where id = (select id from sid where k='pub')), 'öne çıkandaki kalır'; assert not exists (select 1 from stories where id = (select id from sid where k='fr')), 'diğeri silinir'; end $$;
-- hız sınırı
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f705');
do $$ begin for i in 1..30 loop perform create_story('text','x'||i,'sand',null,null,null,'followers'); end loop; end $$;
call pg_temp.expect_fail($q$select create_story('text','fazla','sand',null,null,null,'followers')$q$);
reset role;
select 1;
