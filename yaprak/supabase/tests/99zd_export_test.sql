create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000fd81','ex1@x.com','{"username":"exA"}'),
 ('00000000-0000-0000-0000-00000000fd82','ex2@x.com','{"username":"exB"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000fd8_';
insert into books(id, author_id, title, description, visibility, age_rating) values
 ('00000000-0000-0000-0000-0000000fd801','00000000-0000-0000-0000-00000000fd81','Ex A Kitap','x','published','all'),
 ('00000000-0000-0000-0000-0000000fd802','00000000-0000-0000-0000-00000000fd82','Ex B Kitap','x','published','all');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fd81');
do $$ declare j jsonb; begin
  j := export_my_data();
  assert jsonb_array_length(j->'kitaplar') = 1 and j->'kitaplar'->0->>'title' = 'Ex A Kitap', 'yalniz kendi kitaplari';
  assert j->'profil'->>'username' = 'exa', 'kendi profili';
  assert not (j->'profil' ? 'role'), 'rol alani yok';
  assert position('Ex B Kitap' in j::text) = 0, 'baskasinin verisi yok';
  raise notice 'EXPORT_OK';
end $$;
reset role;
set role anon;
do $$ begin begin perform export_my_data(); raise exception 'anon cagirdi'; exception when others then if sqlerrm like 'anon cagirdi%' then raise; end if; end; end $$;
reset role;
