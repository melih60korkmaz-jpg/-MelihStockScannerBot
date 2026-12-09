create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000f901','e1@x.com','{"username":"edA"}'),
 ('00000000-0000-0000-0000-00000000f902','e2@x.com','{"username":"edB"}'),
 ('00000000-0000-0000-0000-00000000f903','e3@x.com','{"username":"edC"}'),
 ('00000000-0000-0000-0000-00000000f904','e4@x.com','{"username":"edD"}'),
 ('00000000-0000-0000-0000-00000000f905','e5@x.com','{"username":"edE"}'),
 ('00000000-0000-0000-0000-00000000f906','e6@x.com','{"username":"edAdmin"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000f90_';
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000f906';
insert into follows(follower_id, followee_id) select u, '00000000-0000-0000-0000-00000000f901' from (values ('00000000-0000-0000-0000-00000000f904'::uuid),('00000000-0000-0000-0000-00000000f905'::uuid)) v(u);
set role authenticated;
create temp table sid(k text primary key, id uuid); grant all on sid to public;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f901');
select set_close_friend('00000000-0000-0000-0000-00000000f902', true);
call pg_temp.expect_fail($q$select set_close_friend(auth.uid(), true)$q$);
insert into sid select 'cf',  create_story('text','Yakın arkadaşlara','plum',null,null,null,'close_friends');
insert into sid select 'sel', create_story('text','Seçili kişiler','sea',null,null,null,'selected','[]','[]', array['00000000-0000-0000-0000-00000000f903']::uuid[]);
insert into sid select 'pub', create_story('text','Herkese','sand',null,null,'Kadıköy','everyone',
  '[{"t":"Merhaba","x":0.3,"y":0.6,"s":0.08,"c":"#FF0000"},{"t":"İkinci","x":2,"y":-1,"s":9,"c":"zzz"}]',
  '[{"type":"user","id":"00000000-0000-0000-0000-00000000f902","label":"sahte"}]');
do $$ declare o jsonb; begin
  select overlays into o from author_stories(auth.uid()) where id = (select id from sid where k='pub');
  assert jsonb_array_length(o) = 2;
  assert (o->1->>'x')::numeric = 1 and (o->1->>'y')::numeric = 0 and (o->1->>'s')::numeric = 0.15 and o->1->>'c' = '#FFFFFF', 'değerler sınırlandırılır';
  assert (select tags->0->>'label' from author_stories(auth.uid()) where id = (select id from sid where k='pub')) = 'edb', 'etiket adı sunucudan gelir';
end $$;
call pg_temp.expect_fail($q$select create_story('text','x','plum',null,null,null,'selected')$q$);   -- seçili kişi yok
call pg_temp.expect_fail($q$select create_story('text','x','plum',null,null,null,'everyone','[{"t":"amk","x":0.5,"y":0.5}]')$q$);
call pg_temp.expect_fail($q$select create_story('text','x','plum',null,null,null,'everyone','[{"t":"","x":0.5,"y":0.5}]')$q$);
call pg_temp.expect_fail($q$select create_story('text','x','plum',null,null,null,'everyone','[]','[{"type":"user","id":"00000000-0000-0000-0000-000000000999"}]')$q$);
call pg_temp.expect_fail($q$select create_story('text','x','plum',null,null,null,'everyone','[]','[{"type":"film","id":"00000000-0000-0000-0000-000000000999"}]')$q$);
reset role; do $$ begin assert (select count(*) from notifications where user_id = '00000000-0000-0000-0000-00000000f902' and type = 'mention') = 1, 'etiket bildirimi'; end $$; set role authenticated;
-- kitle kuralları
select pg_temp.as_user('00000000-0000-0000-0000-00000000f902');
do $$ begin assert (select count(*) from author_stories('00000000-0000-0000-0000-00000000f901')) = 2, 'B: yakın arkadaş + herkese'; assert exists (select 1 from story_tray()); end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f903');
do $$ begin assert (select count(*) from author_stories('00000000-0000-0000-0000-00000000f901') where body = 'Seçili kişiler') = 1, 'C: seçili'; assert (select count(*) from author_stories('00000000-0000-0000-0000-00000000f901')) = 2; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f905');
do $$ begin assert (select count(*) from author_stories('00000000-0000-0000-0000-00000000f901')) = 1, 'takipçi: yalnızca herkese açık'; end $$;
-- belirli kişiden gizleme
select pg_temp.as_user('00000000-0000-0000-0000-00000000f901');
select hide_stories_from('00000000-0000-0000-0000-00000000f905', true);
do $$ begin assert (select count(*) from my_story_hidden()) = 1; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f905');
do $$ begin assert (select count(*) from author_stories('00000000-0000-0000-0000-00000000f901')) = 0, 'gizlenen göremez'; assert (select count(*) from stories where author_id = '00000000-0000-0000-0000-00000000f901') = 0; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f901');
select hide_stories_from('00000000-0000-0000-0000-00000000f905', false);
-- yakın arkadaşlıktan çıkarınca görmez
select set_close_friend('00000000-0000-0000-0000-00000000f902', false);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f902');
do $$ begin assert (select count(*) from author_stories('00000000-0000-0000-0000-00000000f901')) = 1; end $$;
-- şikâyet: kanıt sunucuda alınır; hikâye silinse de kanıt kalır
select pg_temp.as_user('00000000-0000-0000-0000-00000000f905');
insert into reports(reporter_id, target_type, target_id, reason) values (auth.uid(), 'story', (select id from sid where k='pub'), 'Uygunsuz içerik');
call pg_temp.expect_fail($q$insert into reports(reporter_id, target_type, target_id, reason) values (auth.uid(), 'story', (select id from sid where k='cf'), 'Uygunsuz içerik')$q$);  -- göremediğini bildiremez
select pg_temp.as_user('00000000-0000-0000-0000-00000000f901');
call pg_temp.expect_fail($q$insert into reports(reporter_id, target_type, target_id, reason) values (auth.uid(), 'story', (select id from sid where k='pub'), 'Kendi hikâyem')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000f906');
do $$ begin
  assert (select count(*) from admin_reports('open') where target_type = 'story' and summary like '%Herkese%' and evidence like '%Merhaba%' and owner_name = 'eda') = 1, 'yönetici özet/kanıt görür';
  perform admin_act((select id from admin_reports('open') where target_type = 'story' limit 1), 'remove', 'test');
end $$;
reset role;
do $$ begin assert not exists (select 1 from stories where body = 'Herkese'), 'yönetici hikâyeyi kaldırdı'; assert exists (select 1 from reports where target_type = 'story' and evidence like '%Merhaba%' and status = 'resolved'), 'kanıt kalır'; end $$;
select 1;
