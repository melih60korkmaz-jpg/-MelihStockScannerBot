create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000fe01','im1@x.com','{"username":"imA"}'),
 ('00000000-0000-0000-0000-00000000fe02','im2@x.com','{"username":"imB"}'),
 ('00000000-0000-0000-0000-00000000fe03','im3@x.com','{"username":"imC"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000fe0_';
update profiles set is_private = true where id = '00000000-0000-0000-0000-00000000fe01';
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fe01');
do $$ declare pid uuid; begin
  insert into posts(author_id, kind, body) values (auth.uid(), 'post', 'gizli resimli') returning id into pid;
  insert into post_media(post_id, url, position) values (pid, 'https://x.supabase.co/storage/v1/object/public/post-images/00000000-0000-0000-0000-00000000fe01/a-1.jpg', 0);
end $$;
reset role;
insert into storage.objects(bucket_id, name) values ('post-images','00000000-0000-0000-0000-00000000fe01/a-1.jpg');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fe02');
do $$ begin assert (select count(*) from storage.objects where bucket_id='post-images') = 0, 'takipçi olmayan gizli hesabın görselini göremez'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fe01');
do $$ begin assert (select count(*) from storage.objects where bucket_id='post-images') = 1, 'sahibi görür'; end $$;
reset role;
insert into follows(follower_id, followee_id) values ('00000000-0000-0000-0000-00000000fe03','00000000-0000-0000-0000-00000000fe01');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fe03');
do $$ begin assert (select count(*) from storage.objects where bucket_id='post-images') = 1, 'takipçi görür'; raise notice 'IMG_POLICY_OK'; end $$;
reset role;
