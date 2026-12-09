-- m35: mesaj istekleri, gizlilik, DM zenginleştirme
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
grant select, insert, delete on storage.objects to authenticated;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000f001','f1@x.com','{"username":"dmA"}'),
 ('00000000-0000-0000-0000-00000000f002','f2@x.com','{"username":"dmB"}'),
 ('00000000-0000-0000-0000-00000000f003','f3@x.com','{"username":"dmC"}'),
 ('00000000-0000-0000-0000-00000000f004','f4@x.com','{"username":"dmD"}');
-- C, A'yı takip ediyor -> A'dan gelen mesaj doğrudan kabul edilir
insert into follows(follower_id, followee_id) values ('00000000-0000-0000-0000-00000000f003','00000000-0000-0000-0000-00000000f001');
set role authenticated;

-- A -> B: tanımadığı kişi -> istek; ikinci mesaj engellenir
select pg_temp.as_user('00000000-0000-0000-0000-00000000f001');
select send_dm('00000000-0000-0000-0000-00000000f002','Merhaba!');
call pg_temp.expect_fail($q$select send_dm('00000000-0000-0000-0000-00000000f002','Cevap versene')$q$);
do $$ begin assert (select status from dm_threads where initiator = auth.uid()) = 'pending', 'istek bekliyor'; end $$;
-- B: gelen kutusunda yok, isteklerde var
select pg_temp.as_user('00000000-0000-0000-0000-00000000f002');
do $$ begin
  assert (select count(*) from inbox2(false)) = 0, 'istek ana kutuda görünmez';
  assert (select count(*) from message_requests()) = 1, 'istek listede';
  assert pending_requests() = 1, 'sayaç';
end $$;
select accept_dm('00000000-0000-0000-0000-00000000f001');
select send_dm('00000000-0000-0000-0000-00000000f001','Selam, hoş geldin');
do $$ begin assert (select count(*) from inbox2(false)) = 1, 'kabulden sonra kutuda'; end $$;
-- A artık yazabilir
select pg_temp.as_user('00000000-0000-0000-0000-00000000f001');
select send_dm('00000000-0000-0000-0000-00000000f002','Teşekkürler');

-- Doğrudan INSERT kapalı
call pg_temp.expect_fail($q$insert into messages(sender_id,recipient_id,body) values (auth.uid(),'00000000-0000-0000-0000-00000000f002','kaçak')$q$);
-- read_at sızmaz
call pg_temp.expect_fail($q$select read_at from messages limit 1$q$);

-- Reddetme: B, D'nin isteğini reddeder; D tekrar yazamaz
select pg_temp.as_user('00000000-0000-0000-0000-00000000f004');
select send_dm('00000000-0000-0000-0000-00000000f002','Selam ben D');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f002');
select decline_dm('00000000-0000-0000-0000-00000000f004');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f004');
call pg_temp.expect_fail($q$select send_dm('00000000-0000-0000-0000-00000000f002','Lütfen cevap ver')$q$);

-- Takip edilen kişiden gelen mesaj doğrudan kabul
select pg_temp.as_user('00000000-0000-0000-0000-00000000f001');
select send_dm('00000000-0000-0000-0000-00000000f003','C selam');
do $$ begin assert (select status from dm_threads where user_a = '00000000-0000-0000-0000-00000000f001' and user_b = '00000000-0000-0000-0000-00000000f003') = 'accepted', 'takipçiye doğrudan'; end $$;

-- "Hiç kimse" ayarı: yeni konuşma açılamaz
select pg_temp.as_user('00000000-0000-0000-0000-00000000f004');
select set_chat_prefs('nobody','everyone',false,false,false);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f001');
call pg_temp.expect_fail($q$select send_dm('00000000-0000-0000-0000-00000000f004','D?')$q$);
-- "Arkadaşlar" ve "takip ettiklerim" ayarı
select pg_temp.as_user('00000000-0000-0000-0000-00000000f003');
select set_chat_prefs('following','everyone',false,false,false);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f004');
-- (D, C ile hiç yazışmadı; C, D'yi takip etmiyor)
call pg_temp.expect_fail($q$select send_dm('00000000-0000-0000-0000-00000000f003','C ben D')$q$);

-- Engel
select pg_temp.as_user('00000000-0000-0000-0000-00000000f002');
insert into blocked_users(blocker_id, blocked_id) values (auth.uid(), '00000000-0000-0000-0000-00000000f001');
call pg_temp.expect_fail($q$select send_dm('00000000-0000-0000-0000-00000000f001','engelledim ama')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f001');
call pg_temp.expect_fail($q$select send_dm('00000000-0000-0000-0000-00000000f002','engeli aşayım')$q$);
do $$ begin assert (select count(*) from inbox2(false) where other_id = '00000000-0000-0000-0000-00000000f002') = 0, 'engelli çift kutuda yok'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f002');
delete from blocked_users where blocker_id = auth.uid();

-- Yanıt, kitap paylaşımı, arşiv, sessize alma
do $$ declare m uuid; r uuid; begin
  m := (select id from messages where body = 'Teşekkürler');
  r := send_dm('00000000-0000-0000-0000-00000000f001','Rica ederim','text', m);
  assert (select reply_to from messages where id = r) = m, 'yanıt bağlandı';
  perform send_dm('00000000-0000-0000-0000-00000000f001','','book', null, gen_random_uuid());
end $$;
call pg_temp.expect_fail($q$select send_dm('00000000-0000-0000-0000-00000000f001','','book')$q$);
call pg_temp.expect_fail($q$select send_dm('00000000-0000-0000-0000-00000000f001','x','text', gen_random_uuid())$q$);
select set_dm_state('00000000-0000-0000-0000-00000000f001', true, true);
do $$ begin
  assert (select count(*) from inbox2(false) where other_id = '00000000-0000-0000-0000-00000000f001') = 0, 'arşivlenen ana kutuda yok';
  assert (select count(*) from inbox2(true) where other_id = '00000000-0000-0000-0000-00000000f001') = 1, 'arşivde var';
end $$;
-- yeni mesaj gelince arşivden çıkar
select pg_temp.as_user('00000000-0000-0000-0000-00000000f001');
select send_dm('00000000-0000-0000-0000-00000000f002','Arşivden çıkar');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f002');
do $$ begin assert (select count(*) from inbox2(false) where other_id = '00000000-0000-0000-0000-00000000f001') = 1, 'yeni mesajla arşivden çıktı'; end $$;

-- Okundu bilgisi gizliliği: varsayılan kapalı -> görünmez; ikisi de açınca görünür
select mark_thread_read('00000000-0000-0000-0000-00000000f001');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f001');
do $$ begin assert (select other_read_upto from dm_thread_info('00000000-0000-0000-0000-00000000f002')) is null, 'varsayılan: okundu görünmez'; end $$;
select set_chat_prefs('everyone','everyone',false,false,true);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f002');
select set_chat_prefs('everyone','everyone',false,false,true);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f001');
do $$ begin assert (select other_read_upto from dm_thread_info('00000000-0000-0000-0000-00000000f002')) is not null, 'karşılıklı açıkken görünür'; end $$;
-- çevrimiçi: ikisi de kapalıyken null
do $$ begin assert (select other_online from dm_thread_info('00000000-0000-0000-0000-00000000f002')) is null, 'çevrimiçi gizli'; end $$;

-- Özel görsel kovası: gönderen yükler; yalnızca konuşma tarafları görür
reset role; grant select, insert, delete on storage.objects to authenticated; set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f001');
insert into storage.objects(bucket_id, name) values ('chat-images','00000000-0000-0000-0000-00000000f001/p.jpg');
call pg_temp.expect_fail($q$insert into storage.objects(bucket_id, name) values ('chat-images','00000000-0000-0000-0000-00000000f002/p.jpg')$q$);
call pg_temp.expect_fail($q$select send_dm('00000000-0000-0000-0000-00000000f002','','image', null, null, '00000000-0000-0000-0000-00000000f002/p.jpg')$q$);
select send_dm('00000000-0000-0000-0000-00000000f002','','image', null, null, '00000000-0000-0000-0000-00000000f001/p.jpg');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f002');
do $$ begin assert exists (select 1 from storage.objects where name = '00000000-0000-0000-0000-00000000f001/p.jpg'), 'alıcı görseli görür'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f003');
do $$ begin assert not exists (select 1 from storage.objects where name = '00000000-0000-0000-0000-00000000f001/p.jpg'), 'üçüncü kişi göremez'; end $$;

-- Başkasının mesajını silemez
call pg_temp.expect_fail($q$do $d$ begin if (select count(*) from (delete from messages where sender_id = '00000000-0000-0000-0000-00000000f001' returning 1) x) = 0 then raise exception 'silinemedi'; end if; end $d$$q$);
select 1;
