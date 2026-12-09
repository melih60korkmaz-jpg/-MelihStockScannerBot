create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000f101','g1@x.com','{"username":"frA"}'),
 ('00000000-0000-0000-0000-00000000f102','g2@x.com','{"username":"frB"}'),
 ('00000000-0000-0000-0000-00000000f103','g3@x.com','{"username":"frC"}');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f101');
select send_friend_request('00000000-0000-0000-0000-00000000f102');
call pg_temp.expect_fail($q$select send_friend_request('00000000-0000-0000-0000-00000000f102')$q$);
call pg_temp.expect_fail($q$select send_friend_request('00000000-0000-0000-0000-00000000f101')$q$);
do $$ begin assert friend_state('00000000-0000-0000-0000-00000000f102') = 'outgoing', 'giden'; assert not are_friends(auth.uid(), '00000000-0000-0000-0000-00000000f102'), 'henüz arkadaş değil'; end $$;
-- istek sahibi kendi isteğini kabul edemez
call pg_temp.expect_fail($q$select respond_friend_request('00000000-0000-0000-0000-00000000f102', true)$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f102');
do $$ begin assert friend_state('00000000-0000-0000-0000-00000000f101') = 'incoming', 'gelen'; assert (select count(*) from my_friends('incoming')) = 1; end $$;
select respond_friend_request('00000000-0000-0000-0000-00000000f101', true);
do $$ begin assert are_friends(auth.uid(), '00000000-0000-0000-0000-00000000f101'), 'arkadaş'; assert (select count(*) from my_friends('friends')) = 1; end $$;
-- arkadaşlar "yalnızca arkadaşlar" ayarlı kişiye yazabilir
select set_chat_prefs('friends','everyone',false,false,false,true);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f101');
select send_dm('00000000-0000-0000-0000-00000000f102','arkadaş mesajı');
do $$ begin assert (select status from dm_threads where initiator = auth.uid()) = 'accepted', 'arkadaştan doğrudan kabul'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f103');
call pg_temp.expect_fail($q$select send_dm('00000000-0000-0000-0000-00000000f102','arkadaş değilim')$q$);
-- ret + 30 gün bekleme; kapalı istek ayarı
select send_friend_request('00000000-0000-0000-0000-00000000f101');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f101');
select respond_friend_request('00000000-0000-0000-0000-00000000f103', false);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f103');
call pg_temp.expect_fail($q$select send_friend_request('00000000-0000-0000-0000-00000000f101')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f101');
select set_chat_prefs('everyone','everyone',false,false,false,false);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f103');
call pg_temp.expect_fail($q$select send_friend_request('00000000-0000-0000-0000-00000000f101')$q$);
-- engel arkadaşlığı düşürür
select pg_temp.as_user('00000000-0000-0000-0000-00000000f102');
insert into blocked_users(blocker_id, blocked_id) values (auth.uid(), '00000000-0000-0000-0000-00000000f101');
do $$ begin assert not are_friends(auth.uid(), '00000000-0000-0000-0000-00000000f101'), 'engel arkadaşlığı kaldırdı'; end $$;
select 1;
