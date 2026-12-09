create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000f401','j1@x.com','{"username":"cuA"}'),
 ('00000000-0000-0000-0000-00000000f402','j2@x.com','{"username":"cuAdmin"}');
update profiles set created_at = now() - interval '10 days' where id in ('00000000-0000-0000-0000-00000000f401','00000000-0000-0000-0000-00000000f402');
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000f402';
update app_flags set on_ = false where key = 'user_chat_creation';
do $$ begin assert (select count(*) from chat_groups where book_id is null and category = 'Kitap Odaları' and official) = 7, '7 kitap odası'; end $$;
set role authenticated;
-- anahtar kapalı: kullanıcı oda ve grup kuramaz
select pg_temp.as_user('00000000-0000-0000-0000-00000000f401');
call pg_temp.expect_fail($q$select create_chat_room('Kendi odam','','Genel Sohbet','')$q$);
call pg_temp.expect_fail($q$select create_chat_group('Kendi grubum','','Genel Sohbet','','public')$q$);
do $$ begin assert (select user_creation from chat_flags()) = false, 'bayrak kapalı'; end $$;
-- yönetici olmayan yönetim RPC'lerini çağıramaz
call pg_temp.expect_fail($q$select admin_create_room('Sahte oda','','','')$q$);
call pg_temp.expect_fail($q$select * from admin_rooms()$q$);
call pg_temp.expect_fail($q$select admin_set_chat_creation(true)$q$);
-- kullanıcı kitap odasına katılıp yazabilir
do $$ declare o uuid; begin
  o := (select id from discover_rooms() where name = 'Genel Sohbet');
  assert join_chat_group(o) = 'member', 'odaya katılım';
  perform send_group_message(o, 'Raskolnikov hakkında ne düşünüyorsunuz?');
end $$;
-- yönetici oda açar, düzenler, kapatır, yeniden açar
select pg_temp.as_user('00000000-0000-0000-0000-00000000f402');
do $$ declare o uuid; begin
  o := admin_create_room('Test Kitabı', 'Deneme odası', 'Kitap Odaları', 'Kurallar');
  assert (select official from admin_rooms() where id = o), 'resmi oda';
  perform admin_update_room(o, 'Test Kitabı 2', 'Yeni açıklama', 'Kitap Odaları', 'Yeni kurallar');
  assert (select name from admin_rooms() where id = o) = 'Test Kitabı 2', 'düzenlendi';
  perform admin_toggle_room(o, true);
  assert (select status from admin_rooms() where id = o) = 'closed', 'kapandı';
  perform admin_toggle_room(o, false);
  assert (select count(*) from admin_rooms() where name = 'Test Kitabı 2' and messages = 0) = 1, 'listede';
end $$;
call pg_temp.expect_fail($q$select admin_create_room('suç ve ceza','','','')$q$); -- yinelenen ad
call pg_temp.expect_fail($q$select admin_create_room('Amk odası','','','')$q$);   -- yasaklı sözcük
-- anahtar açılınca kullanıcı oda kurabilir
select admin_set_chat_creation(true);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f401');
select create_chat_room('Anahtar açıkken oda','','Genel Sohbet','');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f402');
select admin_set_chat_creation(false);
select 1;
-- m42: yalnızca "Genel Sohbet" odası açık; kapatılan resmi odalar keşifte görünmez, panelde durur
reset role;
do $$ begin
  assert (select count(*) from chat_groups where is_room and official and status = 'active' and name <> 'Test Kitabı 2') = 1, 'tek açık resmi oda';
  assert (select name from chat_groups where is_room and official and status = 'active' and name <> 'Test Kitabı 2') = 'Genel Sohbet', 'açık oda Genel Sohbet';
  assert (select count(*) from chat_groups where is_room and official and status = 'closed') >= 20, 'diğerleri kapalı';
end $$;
