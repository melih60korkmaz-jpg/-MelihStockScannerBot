create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000fc31','cp1@x.com','{"username":"cpA"}'),
 ('00000000-0000-0000-0000-00000000fc32','cp2@x.com','{"username":"cpB"}'),
 ('00000000-0000-0000-0000-00000000fc33','cp3@x.com','{"username":"cpC"}');
update profiles set created_at = now() - interval '10 days' where id::text like '00000000-0000-0000-0000-00000000fc3_';
insert into books(id, author_id, title, description, visibility) values ('00000000-0000-0000-0000-0000000fc301','00000000-0000-0000-0000-00000000fc31','Telifli','x','published');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fc32');
do $$ declare r uuid; begin
  begin perform report_copyright('00000000-0000-0000-0000-0000000fc301','Ali','a@b.com','Orijinal kitap','kisa',true); raise exception 'kisa aciklama kabul edildi';
  exception when others then if sqlerrm like 'kisa%' then raise; end if; end;
  begin perform report_copyright('00000000-0000-0000-0000-0000000fc301','Ali','a@b.com','Orijinal kitap','Bu eser benim yazdigim kitabin kopyasi olarak yayinlanmis.',false); raise exception 'beyansiz kabul edildi';
  exception when others then if sqlerrm like 'beyansiz%' then raise; end if; end;
  r := report_copyright('00000000-0000-0000-0000-0000000fc301','Ali','a@b.com','Orijinal kitap','Bu eser benim yazdigim kitabin kopyasi olarak yayinlanmis.',true);
  assert r is not null, 'bildirim olustu';
  assert (select count(*) from reports where id = r) = 1, 'bildiren kendi bildirimini gorur';
  perform set_config('app.rep', r::text, false);
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000fc33');
do $$ begin assert (select count(*) from reports where id = current_setting('app.rep')::uuid) = 0, 'baskasi bildirimi goremez'; end $$;
reset role;
do $$ begin
  assert (select evidence like '%Hak sahibi: Ali%' and status = 'open' and target_type = 'book' from reports where id = current_setting('app.rep')::uuid), 'delil kaydedildi';
  raise notice 'COPYRIGHT_OK';
end $$;
