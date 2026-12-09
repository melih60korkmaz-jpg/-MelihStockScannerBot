create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000f601','l1@x.com','{"username":"snA"}'),
 ('00000000-0000-0000-0000-00000000f602','l2@x.com','{"username":"snB"}'),
 ('00000000-0000-0000-0000-00000000f603','l3@x.com','{"username":"snC"}'),
 ('00000000-0000-0000-0000-00000000f604','l4@x.com','{"username":"snAdmin"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000f60_';
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000f604';
set role authenticated;
-- A, B'ye yazar; B kabul eder; A küfürlü mesaj atar
select pg_temp.as_user('00000000-0000-0000-0000-00000000f601');
select send_dm('00000000-0000-0000-0000-00000000f602','selam');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f602');
select accept_dm('00000000-0000-0000-0000-00000000f601');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f601');
select send_dm('00000000-0000-0000-0000-00000000f602','kötü bir mesaj');
-- B mesajı şikâyet eder: delil sunucuda oluşur, istemci delil yazamaz/uyduramaz
select pg_temp.as_user('00000000-0000-0000-0000-00000000f602');
insert into reports (reporter_id, target_type, target_id, reason, evidence)
  values (auth.uid(), 'dm_message', (select id from messages where body = 'kötü bir mesaj'), 'Hakaret', 'UYDURMA DELİL');
do $$ begin
  assert (select evidence from reports where reporter_id = auth.uid() and target_type = 'dm_message') = '@sna: kötü bir mesaj', 'delil sunucuda oluştu';
  assert (select subject_user from reports where reporter_id = auth.uid() and target_type = 'dm_message') = '00000000-0000-0000-0000-00000000f601', 'hedef kullanıcı';
end $$;
-- kendi mesajını veya ilgisiz mesajı şikâyet edemez
select pg_temp.as_user('00000000-0000-0000-0000-00000000f601');
call pg_temp.expect_fail($q$insert into reports (reporter_id, target_type, target_id, reason) values (auth.uid(), 'dm_message', (select id from messages where body = 'kötü bir mesaj'), 'kendi mesajımı bildiriyorum')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f603');
call pg_temp.expect_fail($q$insert into reports (reporter_id, target_type, target_id, reason) values (auth.uid(), 'dm_message', (select id from messages where body = 'kötü bir mesaj'), 'ilgisiz kişi')$q$);
-- yönetici dışı yaptırım veremez
call pg_temp.expect_fail($q$select admin_sanction('00000000-0000-0000-0000-00000000f601','mute',24,'deneme')$q$);
-- yönetici: şikâyet panelde delilli görünür, 24 saat susturur
select pg_temp.as_user('00000000-0000-0000-0000-00000000f604');
do $$ declare rid uuid; begin
  assert (select count(*) from admin_reports('open') where target_type = 'dm_message' and evidence like '%kötü bir mesaj%' and owner_name = 'sna') = 1, 'panelde delil ve hedef';
  rid := (select id from admin_reports('open') where target_type = 'dm_message' limit 1);
  perform admin_sanction('00000000-0000-0000-0000-00000000f601', 'mute', 24, 'Hakaret', rid);
  assert (select count(*) from admin_reports('open') where target_type = 'dm_message') = 0, 'şikâyet çözüldü';
end $$;
call pg_temp.expect_fail($q$select admin_sanction('00000000-0000-0000-0000-00000000f604','ban',null,'kendime')$q$);
call pg_temp.expect_fail($q$select admin_sanction('00000000-0000-0000-0000-00000000f601','mute',null,'süresiz susturma')$q$);
-- A artık yazamaz: DM, grup mesajı, arkadaşlık isteği; okuyabilir
select pg_temp.as_user('00000000-0000-0000-0000-00000000f601');
call pg_temp.expect_fail($q$select send_dm('00000000-0000-0000-0000-00000000f602','yine yazıyorum')$q$);
call pg_temp.expect_fail($q$select send_friend_request('00000000-0000-0000-0000-00000000f603')$q$);
do $$ begin assert (select count(*) from messages) >= 2, 'mesajları okuyabilir'; assert exists (select 1 from notifications where user_id = auth.uid() and type = 'sanction'), 'bildirim'; end $$;
do $$ begin assert (select count(*) from my_sanctions() where kind = 'mute' and active) = 1, 'yaptırımlarım'; end $$;
-- itiraz: kısa mesaj reddi, geçerli itiraz, ikinci açık itiraz reddi
call pg_temp.expect_fail($q$select create_chat_appeal((select id from my_sanctions() limit 1), 'kısa')$q$);
select create_chat_appeal((select id from my_sanctions() limit 1), 'Bu mesaj şaka amaçlıydı, özür dilerim.');
call pg_temp.expect_fail($q$select create_chat_appeal((select id from my_sanctions() limit 1), 'Tekrar itiraz ediyorum, lütfen bakın.')$q$);
-- başkası başkasının yaptırımına itiraz edemez
select pg_temp.as_user('00000000-0000-0000-0000-00000000f603');
call pg_temp.expect_fail($q$select create_chat_appeal((select id from chat_sanctions limit 1), 'Bu benim yaptırımım değil ama itiraz ediyorum')$q$);
do $$ begin assert (select count(*) from chat_sanctions) = 0, 'başkasının yaptırımı görünmez'; end $$;
-- yönetici itirazı kabul eder -> yaptırım kalkar, A yazabilir
select pg_temp.as_user('00000000-0000-0000-0000-00000000f604');
select admin_resolve_chat_appeal((select id from admin_chat_appeals('open') limit 1), true, 'Haklı bulundu');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f601');
select send_dm('00000000-0000-0000-0000-00000000f602','özür dilerim');
do $$ begin assert exists (select 1 from notifications where user_id = auth.uid() and type = 'appeal_result'), 'itiraz sonucu bildirimi'; end $$;
-- uyarı kısıtlamaz; yasak süresizdir ve yönetici kaldırır
select pg_temp.as_user('00000000-0000-0000-0000-00000000f604');
select admin_sanction('00000000-0000-0000-0000-00000000f601','warning',null,'İlk uyarı');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f601');
select send_dm('00000000-0000-0000-0000-00000000f602','uyarıdan sonra yazabilirim');
call pg_temp.expect_fail($q$select create_chat_appeal((select id from my_sanctions() where kind = 'warning'), 'Uyarıya itiraz etmek istiyorum lütfen')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f604');
select admin_sanction('00000000-0000-0000-0000-00000000f601','ban',null,'Tekrarlayan taciz');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f601');
call pg_temp.expect_fail($q$select send_dm('00000000-0000-0000-0000-00000000f602','yasaklıyım')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f604');
do $$ begin assert (select count(*) from admin_chat_sanctions(true) where username = 'sna' and kind = 'ban') = 1, 'aktif yaptırım listesi'; end $$;
select admin_lift_sanction((select id from admin_chat_sanctions(true) where kind = 'ban' limit 1));
select pg_temp.as_user('00000000-0000-0000-0000-00000000f601');
select send_dm('00000000-0000-0000-0000-00000000f602','yasak kalktı');
select 1;
