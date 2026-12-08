-- m24: çöp kutusu + yazma hedefleri/günlük kelime (RLS ve davranış)
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000ac01','t1@x.com','{"username":"cop1"}'),
 ('00000000-0000-0000-0000-00000000ac02','t2@x.com','{"username":"cop2"}');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ac01');
insert into books(id,author_id,title,visibility) values ('f1000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000ac01','Çöp Kitap','published');
insert into book_tags(book_id,tag) values ('f1000000-0000-0000-0000-000000000001','gizem');
insert into book_chapters(id,book_id,position,title,content,status) values
 ('f2000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000001',1,'Bir','metin bir','published'),
 ('f2000000-0000-0000-0000-000000000002','f1000000-0000-0000-0000-000000000001',2,'İki','metin iki','draft');

-- bölüm silinir -> çöpe düşer, geri gelir (taslak, sona eklenir)
delete from book_chapters where id='f2000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select count(*) from trash_items where kind='chapter')=1, 'silinen bölüm çöpe düştü';
  assert (select count(*) from book_chapters where book_id='f1000000-0000-0000-0000-000000000001')=1, 'bölüm gerçekten silindi';
end $$;
do $$ declare t uuid; begin
  select id into t from trash_items where kind='chapter';
  perform trash_restore(t);
  assert (select count(*) from trash_items)=0, 'geri getirilince çöpten çıktı';
  assert (select status from book_chapters where id='f2000000-0000-0000-0000-000000000001')='draft', 'taslak olarak döndü';
  assert (select position from book_chapters where id='f2000000-0000-0000-0000-000000000001')=3, 'sona eklendi';
  assert (select content from book_chapters where id='f2000000-0000-0000-0000-000000000001')='metin bir', 'metin korundu';
end $$;

-- kitap silinir -> tek kayıt (bölümler ve etiketle), bölümler ayrıca çöpe düşmez
delete from books where id='f1000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select count(*) from trash_items)=1 and (select kind from trash_items)='book', 'yalnızca kitap kaydı var';
  assert (select jsonb_array_length(payload->'chapters') from trash_items)=2, 'bölümler kitapla saklandı';
end $$;
-- başkası göremez ve geri getiremez
select pg_temp.as_user('00000000-0000-0000-0000-00000000ac02');
do $$ begin assert (select count(*) from trash_items)=0, 'başkası çöpü göremez'; assert (select count(*) from trash_list())=0, 'başkası listeleyemez'; end $$;
do $$ declare t uuid; begin
  reset role; select id into t from trash_items; set role authenticated; perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000ac02',false);
  begin perform trash_restore(t); raise exception 'başkası geri getirebildi'; exception when others then if sqlerrm like 'başkası%' then raise; end if; end;
end $$;
call pg_temp.expect_fail($q$insert into trash_items(owner_id,kind,payload) values ('00000000-0000-0000-0000-00000000ac02','book','{}')$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000ac01');
do $$ declare t uuid; begin
  select id into t from trash_items where kind='book';
  perform trash_restore(t);
  assert (select visibility from books where id='f1000000-0000-0000-0000-000000000001')='draft', 'kitap taslak olarak döndü';
  assert (select count(*) from book_chapters where book_id='f1000000-0000-0000-0000-000000000001')=2, 'tüm bölümler döndü';
  assert (select count(*) from book_tags where book_id='f1000000-0000-0000-0000-000000000001')=1, 'etiket döndü';
  assert (select count(*) from trash_items)=0, 'çöp boşaldı';
end $$;
-- 30 günden eski kayıt listelemede temizlenir
reset role;
insert into trash_items(owner_id,kind,title,payload,deleted_at) values ('00000000-0000-0000-0000-00000000ac01','chapter','eski','{}', now()-interval '31 days');
set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-00000000ac01');
do $$ begin assert (select count(*) from trash_list())=0, 'eski çöp temizlendi'; end $$;

-- yazma hedefleri
insert into writing_goals(user_id,daily_words) values ('00000000-0000-0000-0000-00000000ac01',500);
select pg_temp.as_user('00000000-0000-0000-0000-00000000ac02');
do $$ begin assert (select count(*) from writing_goals)=0, 'başkası hedefi göremez'; end $$;
call pg_temp.expect_fail($q$insert into writing_goals(user_id,daily_words) values ('00000000-0000-0000-0000-00000000ac01',1)$q$);
call pg_temp.expect_fail($q$insert into writing_days(user_id,day,words) values ('00000000-0000-0000-0000-00000000ac02',current_date,999)$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000ac01');
do $$ begin
  assert log_writing(120)=120, 'ilk kayıt'; assert log_writing(80)=200, 'birikir'; assert log_writing(-5)=0, 'negatif yok sayılır';
  assert (writing_overview()->>'today')::int=200, 'bugün';
  assert (writing_overview()->>'streak')::int=1, 'seri';
  assert (writing_overview()->>'daily_goal')::int=500, 'hedef';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ac02');
do $$ begin assert (writing_overview()->>'today')::int=0, 'başkasının kelimesi görünmez'; end $$;
