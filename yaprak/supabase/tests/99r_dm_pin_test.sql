create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
 ('fc010000-0000-0000-0000-000000000001','dmpina@t.dev'),('fc010000-0000-0000-0000-000000000002','dmpinb@t.dev'),('fc010000-0000-0000-0000-000000000003','dmpinc@t.dev');
insert into messages (id, sender_id, recipient_id, body, kind) select ('fc02000' || g || '-0000-0000-0000-000000000000')::uuid, 'fc010000-0000-0000-0000-000000000001','fc010000-0000-0000-0000-000000000002','m'||g,'text' from generate_series(1,4) g;
set local role authenticated;
select pg_temp.as_user('fc010000-0000-0000-0000-000000000002');
select pin_dm_message('fc020001-0000-0000-0000-000000000000', true);
select pin_dm_message('fc020002-0000-0000-0000-000000000000', true);
select pin_dm_message('fc020003-0000-0000-0000-000000000000', true);
do $$ begin
  begin perform pin_dm_message('fc020004-0000-0000-0000-000000000000', true); raise exception 'limit yok'; exception when others then if sqlerrm like 'limit yok' then raise; end if; end;
  perform pin_dm_message('fc020001-0000-0000-0000-000000000000', false);
  perform pin_dm_message('fc020004-0000-0000-0000-000000000000', true);
end $$;
select pg_temp.as_user('fc010000-0000-0000-0000-000000000003');
do $$ begin
  begin perform pin_dm_message('fc020002-0000-0000-0000-000000000000', false); raise exception 'yabanci sabitledi'; exception when others then if sqlerrm like 'yabanci sabitledi' then raise; end if; end;
end $$;
reset role;
do $$ begin
  if (select count(*) from messages where pinned_at is not null and sender_id = 'fc010000-0000-0000-0000-000000000001') <> 3 then raise exception 'sabit sayisi yanlis'; end if;
  raise notice 'DM_PIN_OK';
end $$;
rollback;
