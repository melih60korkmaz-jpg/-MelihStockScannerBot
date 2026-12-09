create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000fd91','in1@x.com','{"username":"inA"}'),
 ('00000000-0000-0000-0000-00000000fd92','in2@x.com','{"username":"inB"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000fd9_';
insert into books(id, author_id, title, description, visibility, age_rating) values ('00000000-0000-0000-0000-0000000fd901','00000000-0000-0000-0000-00000000fd91','In Kitap','x','published','all');
insert into book_chapters(id, book_id, position, title, content, status) values ('00000000-0000-0000-0000-000000fd9c01','00000000-0000-0000-0000-0000000fd901',1,'B1','Merhaba dunya.','published');
insert into reading_progress(user_id,book_id,chapter_id,completed,updated_at) values ('00000000-0000-0000-0000-00000000fd92','00000000-0000-0000-0000-0000000fd901','00000000-0000-0000-0000-000000fd9c01',false, now() - interval '30 days');
insert into comments(book_id,chapter_id,user_id,body,anchor,like_count) values ('00000000-0000-0000-0000-0000000fd901','00000000-0000-0000-0000-000000fd9c01','00000000-0000-0000-0000-00000000fd92','Guzel','{"p":0,"q":"Merhaba"}',3);
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd91');
do $$ begin
  assert (select inline_comments from author_chapter_insights('00000000-0000-0000-0000-0000000fd901')) = 1, 'satir ici sayisi';
  assert (select stalled from author_chapter_insights('00000000-0000-0000-0000-0000000fd901')) = 1, 'birakan okur';
  assert (select quote from author_top_passages('00000000-0000-0000-0000-0000000fd901')) = 'Merhaba', 'en cok tepki alan';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd92');
do $$ begin
  begin perform * from author_chapter_insights('00000000-0000-0000-0000-0000000fd901'); raise exception 'yazar disi gordu';
  exception when others then if sqlerrm like 'yazar disi%' then raise; end if; end;
  begin perform * from author_top_passages('00000000-0000-0000-0000-0000000fd901'); raise exception 'yazar disi gordu2';
  exception when others then if sqlerrm like 'yazar disi%' then raise; end if; end;
  raise notice 'INSIGHTS_OK';
end $$;
reset role;
