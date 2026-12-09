create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000fd41','sr1@x.com','{"username":"srA"}'),
 ('00000000-0000-0000-0000-00000000fd42','sr2@x.com','{"username":"srB"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000fd4_';
insert into books(id, author_id, title, description, visibility, age_rating) values
 ('00000000-0000-0000-0000-0000000fd401','00000000-0000-0000-0000-00000000fd41','Gercek Baslik','x','published','all'),
 ('00000000-0000-0000-0000-0000000fd402','00000000-0000-0000-0000-00000000fd41','Taslak Kitap','x','draft','all'),
 ('00000000-0000-0000-0000-0000000fd403','00000000-0000-0000-0000-00000000fd41','Yetiskin','x','published','18');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd42');
do $$ declare s uuid; begin
  s := create_story('book','Sahte baslik','plum',null,'00000000-0000-0000-0000-0000000fd401',null,'everyone');
  assert (select body from stories where id = s) = 'Gercek Baslik', 'kitap adi sunucuda duzeltilir';
  begin perform create_story('book','x','plum',null,'00000000-0000-0000-0000-0000000fd402',null,'everyone'); raise exception 'taslak kabul';
  exception when others then if sqlerrm like 'taslak%' then raise; end if; end;
  begin perform create_story('book','x','plum',null,'00000000-0000-0000-0000-0000000fd403',null,'everyone'); raise exception 'yasi yetmeyen kabul';
  exception when others then if sqlerrm like 'yasi%' then raise; end if; end;
  begin perform create_story('book','x','plum',null,gen_random_uuid(),null,'everyone'); raise exception 'olmayan kabul';
  exception when others then if sqlerrm like 'olmayan%' then raise; end if; end;
  raise notice 'STORY_REF_OK';
end $$;
reset role;
