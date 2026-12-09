create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000fa11','ag1@x.com','{"username":"agAuthor"}'),
 ('00000000-0000-0000-0000-00000000fa12','ag2@x.com','{"username":"ag14"}'),
 ('00000000-0000-0000-0000-00000000fa13','ag3@x.com','{"username":"ag17"}'),
 ('00000000-0000-0000-0000-00000000fa14','ag4@x.com','{"username":"ag25"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000fa1_';
update profiles set birth_date = current_date - interval '14 years' where id = '00000000-0000-0000-0000-00000000fa12';
update profiles set birth_date = current_date - interval '17 years' where id = '00000000-0000-0000-0000-00000000fa13';
update profiles set birth_date = current_date - interval '25 years' where id = '00000000-0000-0000-0000-00000000fa14';
insert into books(id, author_id, title, description, visibility, age_rating) values
 ('00000000-0000-0000-0000-0000000fa101','00000000-0000-0000-0000-00000000fa11','Genel kitap','x','published','all'),
 ('00000000-0000-0000-0000-0000000fa102','00000000-0000-0000-0000-00000000fa11','On uc arti','x','published','13'),
 ('00000000-0000-0000-0000-0000000fa103','00000000-0000-0000-0000-00000000fa11','On alti arti','x','published','16'),
 ('00000000-0000-0000-0000-0000000fa104','00000000-0000-0000-0000-00000000fa11','On sekiz arti','x','published','18');
do $$ begin
  assert (select mature from books where id='00000000-0000-0000-0000-0000000fa104'), 'mature 18+ ile senkron';
  assert not (select mature from books where id='00000000-0000-0000-0000-0000000fa103'), '16+ mature degil';
  update books set mature = true where id='00000000-0000-0000-0000-0000000fa101';
  assert (select age_rating from books where id='00000000-0000-0000-0000-0000000fa101') = '18', 'eski istemci mature -> 18';
  update books set mature = false where id='00000000-0000-0000-0000-0000000fa101';
  assert (select age_rating from books where id='00000000-0000-0000-0000-0000000fa101') = 'all', 'mature kapat -> genel';
end $$;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fa12'); -- 14 yaş
do $$ begin assert (select count(*) from books where title in ('Genel kitap','On uc arti','On alti arti','On sekiz arti')) = 2, '14 yaş: genel + 13+'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fa13'); -- 17 yaş
do $$ begin assert (select count(*) from books where title in ('Genel kitap','On uc arti','On alti arti','On sekiz arti')) = 3, '17 yaş: 18+ yok'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fa14'); -- 25 yaş
do $$ begin assert (select count(*) from books where title in ('Genel kitap','On uc arti','On alti arti','On sekiz arti')) = 4, '25 yaş: hepsi'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fa11'); -- yazar
do $$ begin assert (select count(*) from books where title in ('Genel kitap','On uc arti','On alti arti','On sekiz arti')) = 4, 'yazar hepsini görür'; end $$;
reset role;
do $$ declare c int; begin
  select count(*) into c from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.prokind='f' and pg_get_functiondef(p.oid) like '%not b.mature or b.author_id = auth.uid()%';
  assert c = 0, 'eski 18+ kosulu kalmadi';
  raise notice 'AGE_RATING_OK';
end $$;
