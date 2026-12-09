create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000fb21','sh1@x.com','{"username":"shA"}'),
 ('00000000-0000-0000-0000-00000000fb22','sh2@x.com','{"username":"shB"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000fb2_';
insert into books(id, author_id, title, description, visibility) select ('00000000-0000-0000-0000-0000000fb2' || g || '0')::uuid, '00000000-0000-0000-0000-00000000fb22', 'Raf kitabi ' || g, 'x', 'published' from generate_series(1,3) g;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fb21');
do $$ declare s uuid; begin
  insert into reading_shelves(user_id, name) values (auth.uid(), 'Ozel') returning id into s;
  insert into shelf_books(shelf_id, book_id) select s, id from books where title like 'Raf kitabi%';
  perform reorder_shelf(s, array['00000000-0000-0000-0000-0000000fb230','00000000-0000-0000-0000-0000000fb210','00000000-0000-0000-0000-0000000fb220']::uuid[]);
  assert (select book_id from shelf_books where shelf_id = s order by position limit 1) = '00000000-0000-0000-0000-0000000fb230', 'sira uygulandi';
  update reading_shelves set name = 'Yeni ad' where id = s;
  assert (select name from reading_shelves where id = s) = 'Yeni ad', 'ozel raf yeniden adlandirilir';
  update reading_shelves set name = 'Hack' where user_id = auth.uid() and system_key is not null;
  assert (select count(*) from reading_shelves where name = 'Hack') = 0, 'sistem rafi adlandirilamaz';
  perform set_config('app.shelf', s::text, false);
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fb22');
do $$ begin
  begin perform reorder_shelf(current_setting('app.shelf')::uuid, array[]::uuid[]); raise exception 'baskasinin rafi siralandi';
  exception when others then if sqlerrm like 'baskasinin%' then raise; end if; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fb21');
do $$ begin
  delete from reading_shelves where id = current_setting('app.shelf')::uuid;
  assert not exists (select 1 from reading_shelves where id = current_setting('app.shelf')::uuid), 'ozel raf silinir';
  assert (select count(*) from reading_shelves where user_id = auth.uid() and system_key is not null) >= 5, 'sistem raflari duruyor';
  raise notice 'SHELF_OK';
end $$;
reset role;
