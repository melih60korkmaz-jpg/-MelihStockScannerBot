create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
update app_flags set on_ = true;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000f201','h1@x.com','{"username":"grA"}'),
 ('00000000-0000-0000-0000-00000000f202','h2@x.com','{"username":"grB"}'),
 ('00000000-0000-0000-0000-00000000f203','h3@x.com','{"username":"grC"}'),
 ('00000000-0000-0000-0000-00000000f204','h4@x.com','{"username":"grD"}');
update profiles set created_at = now() - interval '10 days' where id in ('00000000-0000-0000-0000-00000000f201','00000000-0000-0000-0000-00000000f202','00000000-0000-0000-0000-00000000f203');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f201');
-- yeni hesap grup kuramaz (D)
select pg_temp.as_user('00000000-0000-0000-0000-00000000f204');
call pg_temp.expect_fail($q$select create_chat_group('Yeni hesap grubu','','Genel','','public')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f201');
create temp table gids(k text primary key, id uuid);
grant all on gids to authenticated;
insert into gids select 'pub', create_chat_group('Açık Grup','a','Kitap Severler','kural','public');
insert into gids select 'apr', create_chat_group('Onaylı Grup','a','Roman Dünyası','','approval');
insert into gids select 'prv', create_chat_group('Gizli Grup','a','Genel','','private');
call pg_temp.expect_fail($q$select create_chat_group('ab','','','','public')$q$);
-- B: keşifte açık+onaylı görünür, gizli görünmez; gizli gruba doğrudan katılamaz
select pg_temp.as_user('00000000-0000-0000-0000-00000000f202');
do $$ begin
  assert (select count(*) from discover_chat_groups() where name in ('Açık Grup','Onaylı Grup')) = 2, 'keşif';
  assert (select count(*) from discover_chat_groups() where name = 'Gizli Grup') = 0, 'gizli görünmez';
  assert join_chat_group((select id from gids where k='pub')) = 'member', 'açık katılım';
  assert join_chat_group((select id from gids where k='apr')) = 'requested', 'onaylı istek';
end $$;
call pg_temp.expect_fail($q$select join_chat_group((select id from gids where k='prv'))$q$);
-- üye olmayan mesajları okuyamaz / yazamaz; üye olan yazar
select pg_temp.as_user('00000000-0000-0000-0000-00000000f203');
call pg_temp.expect_fail($q$select send_group_message((select id from gids where k='pub'),'içeri sızdım')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f202');
select send_group_message((select id from gids where k='pub'),'Merhaba grup');
call pg_temp.expect_fail($q$select send_group_message((select id from gids where k='pub'),'Merhaba grup')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f203');
do $$ begin assert (select count(*) from chat_group_messages) = 0, 'üye olmayan mesaj göremez'; end $$;
-- B duyuru yapamaz; A yapar ve sabitler
select pg_temp.as_user('00000000-0000-0000-0000-00000000f202');
call pg_temp.expect_fail($q$select send_group_message((select id from gids where k='pub'),'duyuru','announcement')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f201');
do $$ declare m uuid; begin
  m := send_group_message((select id from gids where k='pub'),'Kurallara uyalım','announcement');
  perform pin_group_message(m, true);
  assert (select pinned from chat_group_messages where id = m), 'sabitlendi';
end $$;
-- onay isteği: A kabul eder
do $$ begin assert (select count(*) from group_requests((select id from gids where k='apr'))) = 1, 'istek listesi'; end $$;
select respond_join_request((select id from gids where k='apr'), '00000000-0000-0000-0000-00000000f202', true);
-- B yönetim işlemi yapamaz
select pg_temp.as_user('00000000-0000-0000-0000-00000000f202');
call pg_temp.expect_fail($q$select remove_chat_member((select id from gids where k='apr'), '00000000-0000-0000-0000-00000000f201')$q$);
call pg_temp.expect_fail($q$select set_chat_member_role((select id from gids where k='apr'), auth.uid(), 'admin')$q$);
call pg_temp.expect_fail($q$select create_group_link((select id from gids where k='prv'))$q$);
-- gizli grup: tek kullanımlık bağlantı
select pg_temp.as_user('00000000-0000-0000-0000-00000000f201');
create temp table lk(c text); grant all on lk to authenticated;
insert into lk select create_group_link((select id from gids where k='prv'), 24, 1);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f202');
select join_by_link((select c from lk));
select pg_temp.as_user('00000000-0000-0000-0000-00000000f203');
call pg_temp.expect_fail($q$select join_by_link((select c from lk))$q$); -- tek kullanım bitti
call pg_temp.expect_fail($q$select join_by_link('uydurma')$q$);
-- davet: kapalı tercih, reddedilen tekrar edilemez
select pg_temp.as_user('00000000-0000-0000-0000-00000000f203');
select set_chat_prefs('everyone','nobody',false,false,false,true);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f201');
call pg_temp.expect_fail($q$select invite_to_chat_group((select id from gids where k='pub'),'00000000-0000-0000-0000-00000000f203')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f203');
select set_chat_prefs('everyone','everyone',false,false,false,true);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f201');
select invite_to_chat_group((select id from gids where k='pub'),'00000000-0000-0000-0000-00000000f203');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f203');
do $$ begin assert (select count(*) from my_group_invites()) = 1, 'davet geldi'; end $$;
select respond_group_invite((select id from gids where k='pub'), false);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f201');
call pg_temp.expect_fail($q$select invite_to_chat_group((select id from gids where k='pub'),'00000000-0000-0000-0000-00000000f203')$q$);
-- moderasyon: B'yi sustur, mesaj atamaz; çıkar, tekrar katılamaz
select set_chat_member_role((select id from gids where k='pub'), '00000000-0000-0000-0000-00000000f202', 'member');
select mute_chat_member((select id from gids where k='pub'), '00000000-0000-0000-0000-00000000f202', 30);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f202');
call pg_temp.expect_fail($q$select send_group_message((select id from gids where k='pub'),'susturuldum ama yazıyorum')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f201');
select remove_chat_member((select id from gids where k='pub'), '00000000-0000-0000-0000-00000000f202');
select pg_temp.as_user('00000000-0000-0000-0000-00000000f202');
call pg_temp.expect_fail($q$select join_chat_group((select id from gids where k='pub'))$q$);
-- başkasının mesajını sadece yönetici siler; grup kapanınca yazılamaz
select pg_temp.as_user('00000000-0000-0000-0000-00000000f201');
select close_chat_group((select id from gids where k='apr'));
call pg_temp.expect_fail($q$select send_group_message((select id from gids where k='apr'),'kapalı grup')$q$);
-- çıkan üye mesajları göremez
select pg_temp.as_user('00000000-0000-0000-0000-00000000f202');
do $$ begin assert (select count(*) from chat_group_messages where group_id = (select id from gids where k='pub')) = 0, 'banlı eski üye göremez'; end $$;
select 1;
