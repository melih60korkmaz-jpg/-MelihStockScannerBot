-- m30: push jetonları ve gönderim (pg_net taklidiyle)
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000bf01','p1@x.com','{"username":"pushalici"}'),
 ('00000000-0000-0000-0000-00000000bf02','p2@x.com','{"username":"pushgonderen"}');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000bf01');
select register_push_token('ExponentPushToken[abcdefghijklmnop]','ios');
call pg_temp.expect_fail($q$select register_push_token('gecersiz-jeton','ios')$q$);
call pg_temp.expect_fail($q$insert into push_tokens(user_id,token) values ('00000000-0000-0000-0000-00000000bf01','ExponentPushToken[zzzzzzzzzzzz]')$q$);
do $$ begin assert (select count(*) from push_tokens)=1, 'kendi jetonunu görür'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000bf02');
do $$ begin assert (select count(*) from push_tokens)=0, 'başkasının jetonunu görmez'; end $$;
call pg_temp.expect_fail($q$select push_test()$q$);
call pg_temp.expect_fail($q$select push_send('00000000-0000-0000-0000-00000000bf01','x','y')$q$);
-- takip -> bildirim -> push
insert into follows(follower_id, followee_id) values ('00000000-0000-0000-0000-00000000bf02','00000000-0000-0000-0000-00000000bf01');
reset role;
do $$ begin
  assert (select count(*) from net._calls where body->>'to'='ExponentPushToken[abcdefghijklmnop]' and body->>'body' like '%seni takip etmeye başladı%')=1, 'takip push gönderildi';
  assert (select count(*) from net._calls where body->>'body' like '%pushgonderen%' )=1, 'gönderen adı metinde';
end $$;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000bf01');
do $$ begin assert push_test()=1, 'test bildirimi 1 cihaza'; end $$;
select unregister_push_token('ExponentPushToken[abcdefghijklmnop]');
do $$ begin assert (select count(*) from push_tokens)=0, 'jeton silindi'; end $$;
-- jetonsuz kullanıcıya push gitmez
select pg_temp.as_user('00000000-0000-0000-0000-00000000bf02');
reset role;
do $$ declare n int; begin select count(*) into n from net._calls; delete from follows; insert into follows(follower_id, followee_id) values ('00000000-0000-0000-0000-00000000bf01','00000000-0000-0000-0000-00000000bf02'); assert (select count(*) from net._calls)=n, 'jetonsuz kullanıcıya push yok'; end $$;
