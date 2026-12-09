create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000ff01','fy1@x.com','{"username":"fyA"}'),
 ('00000000-0000-0000-0000-00000000ff02','fy2@x.com','{"username":"fyB"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000ff0_';
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ff02');
insert into posts(author_id, kind, body) values (auth.uid(), 'post', 'kedi sevenler #mavikedi');
insert into posts(author_id, kind, body) values (auth.uid(), 'post', 'başka konu #bambaska');
select pg_temp.as_user('00000000-0000-0000-0000-00000000ff01');
do $$ declare a uuid; begin
  insert into posts(author_id, kind, body) values (auth.uid(), 'post', 'benim #mavikedi gönderim') returning id into a;
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000ff02');
  -- ff02 kendi gönderisini görmez; ff01'in etiketli gönderisini beğenmemiş: önce nötr sıra
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000ff01');
  assert not exists (select 1 from posts_list('foryou') where author_id = auth.uid()), 'kendi gönderisi önerilmez';
  insert into post_likes(post_id, user_id) select id, auth.uid() from posts where body like 'kedi sevenler%';
  assert (select body from posts_list('foryou') order by rank desc limit 1) like 'kedi sevenler%', 'beğenilen etiket/yazar öne çıkar';
  raise notice 'FORYOU_OK';
end $$;
reset role;
