create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000f501','k1@x.com','{"username":"ntA"}'),
 ('00000000-0000-0000-0000-00000000f502','k2@x.com','{"username":"ntB"}'),
 ('00000000-0000-0000-0000-00000000f503','k3@x.com','{"username":"ntC"}');
update profiles set created_at = now() - interval '10 days' where id in ('00000000-0000-0000-0000-00000000f501','00000000-0000-0000-0000-00000000f502','00000000-0000-0000-0000-00000000f503');
-- B'nin telefonu kayıtlı (push sayımı için)
insert into push_tokens(user_id, token) values ('00000000-0000-0000-0000-00000000f502','ExponentPushToken[ntbbbbbbbbbbbbbb]');
create temp table pc(n int); grant all on pc to public;
create or replace function pg_temp.pushes() returns int language sql as $$ select count(*)::int from net._calls where body->>'to' = 'ExponentPushToken[ntbbbbbbbbbbbbbb]' $$;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
-- varsayılanlar
do $$ begin assert (select push_enabled and t_follows and not dnd_enabled from my_notif_prefs()), 'varsayılan tercihler'; end $$;
-- ---- DND zaman penceresi (gece yarısını aşan) ----
select set_notif_prefs('{"dnd_enabled":true,"dnd_start":"23:00","dnd_end":"08:00","tz":"Europe/Istanbul"}'::jsonb);
reset role;
do $$ declare b uuid := '00000000-0000-0000-0000-00000000f502'; begin
  assert notif_in_dnd(b, '2026-12-09 21:30:00+00'), 'gece 00:30 DND içinde';
  assert not notif_in_dnd(b, '2026-12-09 12:00:00+00'), 'öğleden sonra DND dışında';
  assert notif_in_dnd(b, '2026-12-09 20:00:00+00'), '23:00 DND içinde';
  assert not notif_in_dnd(b, '2026-12-10 05:00:00+00'), '08:00 sonrası dışında';
end $$;
-- belirli günler: yalnızca Cuma gecesi (pencere Cuma 23:00 → Cumartesi 08:00)
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
select set_notif_prefs('{"dnd_days":[5]}'::jsonb);
reset role;
do $$ declare b uuid := '00000000-0000-0000-0000-00000000f502'; begin
  assert notif_in_dnd(b, '2026-12-11 23:00:00+00'), 'Cumartesi 02:00 (Cuma penceresi) içinde';
  assert not notif_in_dnd(b, '2026-12-12 23:00:00+00'), 'Pazar 02:00 dışında';
  assert not notif_in_dnd(b, '2026-12-09 21:30:00+00'), 'Çarşamba gecesi dışında';
end $$;
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
call pg_temp.expect_fail($q$select set_notif_prefs('{"tz":"Mars/Olimpos"}'::jsonb)$q$);
call pg_temp.expect_fail($q$select set_notif_prefs('{"dnd_level":"hepsi"}'::jsonb)$q$);
call pg_temp.expect_fail($q$select set_notif_prefs('{"bilinmeyen":true}'::jsonb)$q$);
call pg_temp.expect_fail($q$select set_notif_prefs('{"t_follows":"evet"}'::jsonb)$q$);
-- ---- push davranışı: tüm gün DND (UTC 00:00–23:59:59), seviye "hepsi" ----
select set_notif_prefs('{"tz":"UTC","dnd_enabled":true,"dnd_start":"00:00","dnd_end":"23:59:59","dnd_days":[1,2,3,4,5,6,7],"dnd_level":"all"}'::jsonb);
reset role;
create temp table base(n int); grant all on base to public; insert into base values (pg_temp.pushes());
insert into follows(follower_id, followee_id) values ('00000000-0000-0000-0000-00000000f501','00000000-0000-0000-0000-00000000f502');
do $$ begin assert pg_temp.pushes() = (select n from base), 'DND (hepsi): push gitmez'; assert (select count(*) from notifications where user_id = '00000000-0000-0000-0000-00000000f502' and type = 'follow') = 1, 'ama uygulama içi bildirim durur'; end $$;
-- "yalnızca önemli": arkadaştan DM geçer, tanımadıktan geçmez, destek yanıtı geçer
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
select set_notif_prefs('{"dnd_level":"important"}'::jsonb);
reset role;
update base set n = pg_temp.pushes();
insert into notifications (user_id, actor_id, type, ref_id) values ('00000000-0000-0000-0000-00000000f502','00000000-0000-0000-0000-00000000f503','dm','00000000-0000-0000-0000-00000000f503');
do $$ begin assert pg_temp.pushes() = (select n from base), 'önemli modu: tanımadıktan DM push yok'; end $$;
-- A ve B arkadaş olsun
insert into friendships (user_a, user_b, requester, status) values ('00000000-0000-0000-0000-00000000f501','00000000-0000-0000-0000-00000000f502','00000000-0000-0000-0000-00000000f501','accepted');
update base set n = pg_temp.pushes();
insert into notifications (user_id, actor_id, type, ref_id) values ('00000000-0000-0000-0000-00000000f502','00000000-0000-0000-0000-00000000f501','dm','00000000-0000-0000-0000-00000000f501');
do $$ begin assert pg_temp.pushes() = (select n from base) + 1, 'önemli modu: arkadaş DM push gider'; end $$;
update base set n = pg_temp.pushes();
insert into notifications (user_id, actor_id, type) values ('00000000-0000-0000-0000-00000000f502','00000000-0000-0000-0000-00000000f501','support_reply');
do $$ begin assert pg_temp.pushes() = (select n from base) + 1, 'önemli modu: destek yanıtı push gider'; end $$;
-- erteleme önemli olanı da susturur
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
select set_notif_prefs('{"snooze_minutes":60}'::jsonb);
reset role;
update base set n = pg_temp.pushes();
insert into notifications (user_id, actor_id, type) values ('00000000-0000-0000-0000-00000000f502','00000000-0000-0000-0000-00000000f501','support_reply');
do $$ begin assert pg_temp.pushes() = (select n from base), 'erteleme: önemli push da gitmez'; end $$;
-- DND kapalı + ana anahtar kapalı: push yok; açık: push var
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
select set_notif_prefs('{"snooze_minutes":0,"dnd_enabled":false,"push_enabled":false}'::jsonb);
reset role;
update base set n = pg_temp.pushes();
insert into notifications (user_id, actor_id, type) values ('00000000-0000-0000-0000-00000000f502','00000000-0000-0000-0000-00000000f501','badge');
do $$ begin assert pg_temp.pushes() = (select n from base), 'ana anahtar kapalı: push yok'; end $$;
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
select set_notif_prefs('{"push_enabled":true}'::jsonb);
reset role;
update base set n = pg_temp.pushes();
insert into notifications (user_id, actor_id, type) values ('00000000-0000-0000-0000-00000000f502','00000000-0000-0000-0000-00000000f501','badge');
do $$ begin assert pg_temp.pushes() = (select n from base) + 1, 'anahtar açık: push gider'; end $$;
-- ---- tür anahtarı: takip bildirimi kapalıysa satır hiç oluşmaz; destek yanıtı kapatılamaz ----
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
select set_notif_prefs('{"t_follows":false}'::jsonb);
reset role;
delete from follows; delete from notifications where user_id = '00000000-0000-0000-0000-00000000f502';
insert into follows(follower_id, followee_id) values ('00000000-0000-0000-0000-00000000f503','00000000-0000-0000-0000-00000000f502');
do $$ begin assert (select count(*) from notifications where user_id = '00000000-0000-0000-0000-00000000f502' and type = 'follow') = 0, 'kapalı tür: bildirim yok'; end $$;
-- ---- özel mesaj bildirimi ----
update notif_prefs set t_follows = true where user_id = '00000000-0000-0000-0000-00000000f502';
delete from friendships; delete from notifications;
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-00000000f503');
select send_dm('00000000-0000-0000-0000-00000000f502','merhaba 1');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
select accept_dm('00000000-0000-0000-0000-00000000f503');
do $$ begin assert (select count(*) from notifications where user_id = auth.uid() and type = 'dm' and not read) = 1, 'ilk mesaj bildirim üretir'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f503');
select send_dm('00000000-0000-0000-0000-00000000f502','merhaba 2');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
do $$ begin assert (select count(*) from notifications where user_id = auth.uid() and type = 'dm') = 1, 'okunmamışken yığılmaz'; end $$;
select mark_thread_read('00000000-0000-0000-0000-00000000f503');
do $$ begin assert (select count(*) from notifications where user_id = auth.uid() and type = 'dm' and not read) = 0, 'konuşma açılınca bildirim okundu'; end $$;
select set_dm_state('00000000-0000-0000-0000-00000000f503', null, true);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f503');
select send_dm('00000000-0000-0000-0000-00000000f502','merhaba 3 (sessize alınmış)');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
do $$ begin assert (select count(*) from notifications where user_id = auth.uid() and type = 'dm') = 1, 'sessize alınan konuşma bildirim üretmez'; end $$;
-- ---- arkadaşlık bildirimleri ----
select pg_temp.as_user('00000000-0000-0000-0000-00000000f501');
select send_friend_request('00000000-0000-0000-0000-00000000f503');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f503');
do $$ begin assert (select count(*) from notifications where user_id = auth.uid() and type = 'friend_request') = 1, 'istek bildirimi'; end $$;
select respond_friend_request('00000000-0000-0000-0000-00000000f501', true);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f501');
do $$ begin assert (select count(*) from notifications where user_id = auth.uid() and type = 'friend_accept') = 1, 'kabul bildirimi'; end $$;
-- ---- grup: yanıt ve duyuru; sessize alınan grup bildirim üretmez ----
reset role; update app_flags set on_ = true where key = 'user_chat_creation'; set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f501');
create temp table gg(id uuid); grant all on gg to public;
insert into gg select create_chat_group('Bildirim Grubu','','Genel Sohbet','','public');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
select join_chat_group((select id from gg));
create temp table gm(id uuid); grant all on gm to public;
insert into gm select send_group_message((select id from gg), 'B yazdı');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f503');
select join_chat_group((select id from gg));
select send_group_message((select id from gg), 'C yanıtladı', 'text', (select id from gm));
select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
do $$ begin assert (select count(*) from notifications where user_id = auth.uid() and type = 'group_reply') = 1, 'yanıt bildirimi'; end $$;
select set_chat_group_state((select id from gg), true, true);
do $$ begin assert (select count(*) from notifications where user_id = auth.uid() and type = 'group_reply' and not read) = 0, 'grup açılınca okundu'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f503');
select send_group_message((select id from gg), 'C tekrar yanıtladı', 'text', (select id from gm));
select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
do $$ begin assert (select count(*) from notifications where user_id = auth.uid() and type = 'group_reply') = 1, 'sessiz grup yeni yanıt bildirimi üretmez'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f501');
select send_group_message((select id from gg), 'Duyuru!', 'announcement');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f503');
do $$ begin assert (select count(*) from notifications where user_id = auth.uid() and type = 'group_announce') = 1, 'duyuru bildirimi üyeye gider'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f502');
do $$ begin assert (select count(*) from notifications where user_id = auth.uid() and type = 'group_announce') = 0, 'sessize alan üyeye duyuru bildirimi yok'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f501');
do $$ begin assert (select count(*) from notifications where user_id = auth.uid() and type = 'group_announce') = 0, 'gönderene bildirim yok'; end $$;
reset role; update app_flags set on_ = false where key = 'user_chat_creation';
select 1;
