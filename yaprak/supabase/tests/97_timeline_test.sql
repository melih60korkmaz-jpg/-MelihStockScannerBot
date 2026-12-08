-- m25: zaman çizelgesi RLS
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000ad01','tl1@x.com','{"username":"zaman1"}'),
 ('00000000-0000-0000-0000-00000000ad02','tl2@x.com','{"username":"zaman2"}');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ad01');
insert into books(id,author_id,title,visibility) values
 ('f3000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000ad01','Zaman A','published'),
 ('f3000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000ad01','Zaman B','draft');
insert into book_chapters(id,book_id,position,title,content,status) values ('f4000000-0000-0000-0000-000000000001','f3000000-0000-0000-0000-000000000002',1,'x','y','draft');
insert into timeline_events(id,book_id,title,day_index,start_min,place) values ('f5000000-0000-0000-0000-000000000001','f3000000-0000-0000-0000-000000000001','Olay 1',1,600,'Liman');
insert into timeline_events(id,book_id,title,day_index,after_id,character_ids) values ('f5000000-0000-0000-0000-000000000002','f3000000-0000-0000-0000-000000000001','Olay 2',2,'f5000000-0000-0000-0000-000000000001',array['f6000000-0000-0000-0000-000000000001'::uuid]);
do $$ begin assert (select count(*) from timeline_events)=2, 'sahip olaylarını görür'; end $$;
-- başka kitabın olayına/bölümüne bağlanamaz
call pg_temp.expect_fail($q$insert into timeline_events(book_id,title,after_id) values ('f3000000-0000-0000-0000-000000000002','x','f5000000-0000-0000-0000-000000000001')$q$);
call pg_temp.expect_fail($q$insert into timeline_events(book_id,title,chapter_id) values ('f3000000-0000-0000-0000-000000000001','x','f4000000-0000-0000-0000-000000000001')$q$);
call pg_temp.expect_fail($q$insert into timeline_events(book_id,title,start_min) values ('f3000000-0000-0000-0000-000000000001','x',1500)$q$);
-- önceki olay silinince bağlantı boşalır
delete from timeline_events where id='f5000000-0000-0000-0000-000000000001';
do $$ begin assert (select after_id from timeline_events where id='f5000000-0000-0000-0000-000000000002') is null, 'bağlantı boşaldı'; end $$;
-- başkası: göremez, yazamaz, silemez (yayımlı kitapta bile)
select pg_temp.as_user('00000000-0000-0000-0000-00000000ad02');
do $$ begin assert (select count(*) from timeline_events)=0, 'başkası göremez'; end $$;
call pg_temp.expect_fail($q$insert into timeline_events(book_id,title) values ('f3000000-0000-0000-0000-000000000001','sızma')$q$);
update timeline_events set title='hack' where id='f5000000-0000-0000-0000-000000000002';
delete from timeline_events where id='f5000000-0000-0000-0000-000000000002';
select pg_temp.as_user('00000000-0000-0000-0000-00000000ad01');
do $$ begin assert (select title from timeline_events where id='f5000000-0000-0000-0000-000000000002')='Olay 2', 'başkası değiştiremedi/silemedi'; end $$;
reset role;
set role anon;
do $$ begin begin perform count(*) from timeline_events; raise exception 'anon okuyabildi'; exception when insufficient_privilege then null; end; end $$;
