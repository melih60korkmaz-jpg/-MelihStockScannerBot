create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
update app_flags set on_ = true;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000f301','i1@x.com','{"username":"rmA"}'),
 ('00000000-0000-0000-0000-00000000f302','i2@x.com','{"username":"rmB"}'),
 ('00000000-0000-0000-0000-00000000f303','i3@x.com','{"username":"rmAdmin"}'),
 ('00000000-0000-0000-0000-00000000f304','i4@x.com','{"username":"rmNew"}');
update profiles set created_at = now() - interval '10 days' where id in ('00000000-0000-0000-0000-00000000f301','00000000-0000-0000-0000-00000000f302','00000000-0000-0000-0000-00000000f303');
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000f303';
do $$ begin assert (select count(*) from chat_groups where official and is_room) = 21, '14 kategori + 7 kitap odası'; end $$;
set role authenticated;
create temp table rid(k text primary key, id uuid); grant all on rid to authenticated;
-- yeni hesap oda kuramaz
select pg_temp.as_user('00000000-0000-0000-0000-00000000f304');
call pg_temp.expect_fail($q$select create_chat_room('Yeni oda','','Genel Sohbet','')$q$);
-- A kendi odasını kurar (onay yok); aynı isim reddedilir; resmi oda adı da reddedilir
select pg_temp.as_user('00000000-0000-0000-0000-00000000f301');
insert into rid select 'mine', create_chat_room('Distopya Kulübü','Distopik romanlar','Bilim Kurgu','Saygı');
call pg_temp.expect_fail($q$select create_chat_room('distopya kulübü','','','')$q$);
call pg_temp.expect_fail($q$select create_chat_room('Genel Sohbet','','','')$q$);
-- B: odalar keşifte, gruplar keşfinde değil; resmî odaya katılıp yazar
select pg_temp.as_user('00000000-0000-0000-0000-00000000f302');
do $$ declare o uuid; begin
  assert (select count(*) from discover_rooms()) >= 1, 'odalar listelenir';
  assert (select count(*) from discover_chat_groups() where name = 'Distopya Kulübü') = 0, 'oda grup keşfinde yok';
  o := (select id from discover_rooms() where name = 'Genel Sohbet');
  assert join_chat_group(o) = 'member', 'resmi odaya katılım';
  perform send_group_message(o, 'Herkese merhaba');
  assert (select count(*) from chat_group_messages where group_id = o) = 1, 'mesaj görünür';
  insert into rid values ('official', o);
end $$;
-- oda sahibi olmayan odayı düzenleyemez
call pg_temp.expect_fail($q$select update_chat_group((select id from rid where k='mine'),'Ele geçirdim','','','','public')$q$);
-- yönetici (uygulama yöneticisi) odada örtük yönetici: B'nin mesajını siler, katılmadan
select pg_temp.as_user('00000000-0000-0000-0000-00000000f303');
select join_chat_group((select id from rid where k='official'));
select delete_group_message((select id from chat_group_messages where body = 'Herkese merhaba'));
do $$ begin assert (select count(*) from chat_group_messages where body = 'Herkese merhaba') = 0, 'yönetici mesajı sildi'; end $$;
-- yönetici bir odayı kapatır; resmi oda kapatılamaz
select admin_set_room_status((select id from rid where k='mine'), true, 'test');
call pg_temp.expect_fail($q$select admin_set_room_status((select id from rid where k='official'), true)$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f302');
call pg_temp.expect_fail($q$select admin_set_room_status((select id from rid where k='mine'), false)$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f301');
call pg_temp.expect_fail($q$select send_group_message((select id from rid where k='mine'),'kapalı oda')$q$);
-- DESTEK: kullanıcı yöneticiye yazar, yönetici yanıtlar, kullanıcı görür + bildirim
select pg_temp.as_user('00000000-0000-0000-0000-00000000f302');
call pg_temp.expect_fail($q$select create_support_request('ab','kısa')$q$);
select create_support_request('Odada taciz var','Kitap Severler odasında biri bana yazıyor','chat_group', (select id from rid where k='official'));
do $$ begin assert (select count(*) from support_requests where user_id = auth.uid()) = 1, 'kendi mesajını görür'; end $$;
call pg_temp.expect_fail($q$select * from admin_support()$q$);
call pg_temp.expect_fail($q$select admin_reply_support((select id from support_requests limit 1),'x yanıt')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f303');
do $$ begin assert (select count(*) from admin_support('open') where username = 'rmb') = 1, 'yönetici görür'; end $$;
select admin_reply_support((select id from admin_support('open') where username = 'rmb'), 'İnceliyorum, teşekkürler.');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f302');
do $$ begin
  assert (select admin_reply from support_requests where user_id = auth.uid()) = 'İnceliyorum, teşekkürler.', 'yanıt görünür';
  assert exists (select 1 from notifications where user_id = auth.uid() and type = 'support_reply'), 'bildirim';
end $$;
-- başkasının destek mesajını göremez
select pg_temp.as_user('00000000-0000-0000-0000-00000000f301');
do $$ begin assert (select count(*) from support_requests) = 0, 'başkasının destek mesajı görünmez'; end $$;
select 1;

-- m40: yasaklı sözcük, yönetim eylemleri, yönetici bildirimi
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000f305','i5@x.com','{"username":"rmMod"}');
update profiles set created_at = now() - interval '10 days' where id = '00000000-0000-0000-0000-00000000f305';
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f301');
call pg_temp.expect_fail($q$select create_chat_room('Siktir git odası','','','')$q$);
call pg_temp.expect_fail($q$select create_chat_room('Temiz isim','amk herkes','','')$q$);
select create_chat_room('Psikoloji ve Kitaplar','Yanlış alarm olmasın','Genel Sohbet','');   -- "psikoloji" içindeki "sik" sorun çıkarmaz
-- şikâyet türleri paneli: grup mesajı şikâyeti -> kaldır
select pg_temp.as_user('00000000-0000-0000-0000-00000000f302');
select send_group_message((select id from rid where k = 'official'), 'Uygunsuz mesaj');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f301');
select join_chat_group((select id from rid where k = 'official'));
insert into reports (reporter_id, target_type, target_id, reason)
  values (auth.uid(), 'group_message', (select id from chat_group_messages where body = 'Uygunsuz mesaj'), 'Hakaret içeriyor');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f303');
do $$ declare rid_ uuid; begin
  assert (select count(*) from admin_reports('open') where target_type = 'group_message' and summary like '%Uygunsuz%') = 1, 'panelde görünür';
  rid_ := (select id from admin_reports('open') where target_type = 'group_message' limit 1);
  perform admin_act(rid_, 'remove');
  assert (select count(*) from chat_group_messages where body = 'Uygunsuz mesaj') = 0, 'mesaj kaldırıldı';
end $$;
-- resmi oda şikâyetiyle kapatılamaz
select pg_temp.as_user('00000000-0000-0000-0000-00000000f302');
insert into reports (reporter_id, target_type, target_id, reason) values (auth.uid(), 'chat_group', (select id from rid where k = 'official'), 'deneme şikâyeti');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f303');
call pg_temp.expect_fail($q$select admin_act((select id from admin_reports('open') where target_type = 'chat_group' limit 1), 'remove')$q$);
-- destek mesajı yöneticiye bildirim düşürür
select pg_temp.as_user('00000000-0000-0000-0000-00000000f301');
select create_support_request('Yardım lazım','Odamda sorun var','chat_group', null);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f303');
do $$ begin assert exists (select 1 from notifications where user_id = auth.uid() and type = 'support_new'), 'yönetici bildirimi'; end $$;
select 1;
