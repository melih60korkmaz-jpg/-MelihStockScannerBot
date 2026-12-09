create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
reset role;
update app_flags set on_ = true;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000fd71','gi1@x.com','{"username":"giA"}'),
 ('00000000-0000-0000-0000-00000000fd72','gi2@x.com','{"username":"giB"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000fd7_';
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd71');
create temp table gi(id uuid); grant all on gi to authenticated;
insert into gi select create_chat_group('Davet Grubu','a','Genel','','public');
select invite_to_chat_group((select id from gi), '00000000-0000-0000-0000-00000000fd72');
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd72');
do $$ begin
  assert (select count(*) from notifications where type = 'group_invite' and ref_id = (select id from gi)) = 1, 'davet bildirimi gelir';
  assert (select count(*) from my_group_invites()) = 1, 'davet listede';
  raise notice 'GROUP_INVITE_NOTIF_OK';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd71');
do $$ begin assert (select count(*) from notifications where type = 'group_invite') = 0, 'davet eden bildirim almaz'; end $$;
reset role;
