create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000f801','p1@x.com','{"username":"prA"}'),   -- gizli hesap
 ('00000000-0000-0000-0000-00000000f802','p2@x.com','{"username":"prB"}'),
 ('00000000-0000-0000-0000-00000000f803','p3@x.com','{"username":"prC"}'),
 ('00000000-0000-0000-0000-00000000f804','p4@x.com','{"username":"prD"}');   -- herkese açık
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000f80_';
update profiles set is_private = true where id = '00000000-0000-0000-0000-00000000f801';
set role authenticated;
-- A gönderi ve hikâye paylaşır; D de gönderi paylaşır
select pg_temp.as_user('00000000-0000-0000-0000-00000000f801');
insert into posts(author_id, kind, body) values (auth.uid(), 'post', 'Gizli hesap gönderisi');
select create_story('text','Gizli hikâye','plum',null,null,null,'everyone');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f804');
insert into posts(author_id, kind, body) values (auth.uid(), 'post', 'Açık hesap gönderisi');
-- B: doğrudan takip kapalı, istek açılır
select pg_temp.as_user('00000000-0000-0000-0000-00000000f802');
call pg_temp.expect_fail($q$insert into follows(follower_id, followee_id) values (auth.uid(), '00000000-0000-0000-0000-00000000f801')$q$);
do $$ begin
  assert follow_user('00000000-0000-0000-0000-00000000f801') = 'requested';
  assert follow_user('00000000-0000-0000-0000-00000000f801') = 'requested', 'tekrar istek tek kayıt';
  assert follow_state('00000000-0000-0000-0000-00000000f801') = 'requested';
  assert (select count(*) from posts where body like 'Gizli hesap%') = 0, 'takipçi olmayan gizli gönderiyi görmez';
  assert (select count(*) from author_stories('00000000-0000-0000-0000-00000000f801')) = 0, 'gizli hesabın "herkes" hikâyesi bile görünmez';
  assert (select count(*) from community_feed('all', 30, null) where body like 'Gizli hesap%') = 0;
  assert follow_user('00000000-0000-0000-0000-00000000f804') = 'following', 'açık hesap anında takip';
end $$;
-- C de istek atar ama A reddeder
select pg_temp.as_user('00000000-0000-0000-0000-00000000f803');
select follow_user('00000000-0000-0000-0000-00000000f801');
call pg_temp.expect_fail($q$select follow_user(auth.uid())$q$);
-- A: istekleri görür, B'yi kabul, C'yi reddeder
select pg_temp.as_user('00000000-0000-0000-0000-00000000f801');
do $$ begin
  assert (select count(*) from my_follow_requests()) = 2;
  assert pending_follow_requests() = 2;
  assert (select count(*) from notifications where user_id = auth.uid() and type = 'follow_request') = 2, 'istek bildirimi';
end $$;
select respond_follow_request('00000000-0000-0000-0000-00000000f802', true);
select respond_follow_request('00000000-0000-0000-0000-00000000f803', false);
call pg_temp.expect_fail($q$select respond_follow_request('00000000-0000-0000-0000-00000000f803', true)$q$);
do $$ begin
  assert (select count(*) from notifications where user_id = auth.uid() and type = 'follow') = 0, 'kabulde "takip etti" bildirimi gitmez';
  assert pending_follow_requests() = 0;
end $$;
-- B artık görür; C hâlâ görmez
select pg_temp.as_user('00000000-0000-0000-0000-00000000f802');
do $$ begin
  assert follow_state('00000000-0000-0000-0000-00000000f801') = 'following';
  assert (select count(*) from posts where body like 'Gizli hesap%') = 1, 'takipçi gizli gönderiyi görür';
  assert (select count(*) from author_stories('00000000-0000-0000-0000-00000000f801')) = 1, 'takipçi hikâyeyi görür';
  assert exists (select 1 from notifications where user_id = auth.uid() and type = 'follow_accept'), 'kabul bildirimi';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f803');
do $$ begin
  assert (select count(*) from posts where body like 'Gizli hesap%') = 0;
  assert follow_state('00000000-0000-0000-0000-00000000f801') = 'none';
end $$;
-- takipçi çıkarma
select pg_temp.as_user('00000000-0000-0000-0000-00000000f801');
select remove_follower('00000000-0000-0000-0000-00000000f802');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f802');
do $$ begin assert (select count(*) from posts where body like 'Gizli hesap%') = 0, 'çıkarılan artık göremez'; end $$;
-- istek geri çekme
select follow_user('00000000-0000-0000-0000-00000000f801');
select unfollow_user('00000000-0000-0000-0000-00000000f801');
do $$ begin assert follow_state('00000000-0000-0000-0000-00000000f801') = 'none'; end $$;
-- hesap açılınca bekleyen istek otomatik kabul
select follow_user('00000000-0000-0000-0000-00000000f801');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f801');
update profiles set is_private = false where id = auth.uid();
select pg_temp.as_user('00000000-0000-0000-0000-00000000f802');
do $$ begin assert follow_state('00000000-0000-0000-0000-00000000f801') = 'following', 'hesap açılınca istek kabul'; end $$;
-- sessize alma: akıştan ve tepsiden çıkar
do $$ begin assert (select count(*) from community_feed('all', 30, null) where username = 'prd') = 1; end $$;
select mute_user('00000000-0000-0000-0000-00000000f804');
do $$ begin
  assert (select count(*) from community_feed('all', 30, null) where username = 'prd') = 0, 'sessize alınan akışta yok';
  assert (select count(*) from my_muted()) = 1;
end $$;
select unmute_user('00000000-0000-0000-0000-00000000f804');
do $$ begin assert (select count(*) from community_feed('all', 30, null) where username = 'prd') = 1; end $$;
call pg_temp.expect_fail($q$select mute_user(auth.uid())$q$);
-- engel: istek atılamaz
select pg_temp.as_user('00000000-0000-0000-0000-00000000f804');
insert into blocked_users(blocker_id, blocked_id) values (auth.uid(), '00000000-0000-0000-0000-00000000f803');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f803');
call pg_temp.expect_fail($q$select follow_user('00000000-0000-0000-0000-00000000f804')$q$);
reset role;
select 1;
