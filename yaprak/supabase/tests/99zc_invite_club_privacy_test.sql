reset role;
insert into auth.users(id,email,raw_user_meta_data) values ('00000000-0000-0000-0000-00000000ee02','cp@x.com','{"username":"cpStranger"}');
update profiles set created_at = now() - interval '10 days' where id='00000000-0000-0000-0000-00000000ee02';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000ee02',false);
do $$ begin
  assert (select count(*) from group_members gm join reading_groups g on g.id=gm.group_id where g.kind <> 'public') = 0, 'yabanci davetli/gizli kulup uyelerini goremez';
  assert exists (select 1 from reading_groups where kind = 'invite'), 'davetli kulup kesifte gorunur';
  raise notice 'CLUB_PRIVACY_OK';
end $$;
reset role;
