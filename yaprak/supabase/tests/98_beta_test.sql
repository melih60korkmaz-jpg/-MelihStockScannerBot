-- m26: araştırma defteri, alternatif içerik, beta okuyucu (RLS + erişim)
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000ae01','b1@x.com','{"username":"betayazar"}'),
 ('00000000-0000-0000-0000-00000000ae02','b2@x.com','{"username":"betaokur"}'),
 ('00000000-0000-0000-0000-00000000ae03','b3@x.com','{"username":"yabanci"}');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ae01');
insert into books(id,author_id,title,visibility) values ('f7000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000ae01','Beta Kitap','draft');
insert into book_chapters(id,book_id,position,title,content,status) values
 ('f8000000-0000-0000-0000-000000000001','f7000000-0000-0000-0000-000000000001',1,'Gizli 1','taslak metin bir','draft'),
 ('f8000000-0000-0000-0000-000000000002','f7000000-0000-0000-0000-000000000001',2,'Gizli 2','taslak metin iki','draft');
insert into research_notes(book_id,title,body,source_url) values ('f7000000-0000-0000-0000-000000000001','Araştırma','özel not','https://ornek.com/x');
call pg_temp.expect_fail($q$insert into research_notes(book_id,title,source_url) values ('f7000000-0000-0000-0000-000000000001','x','javascript:alert(1)')$q$);
insert into alt_content(id,book_id,kind,title,content) values ('f9000000-0000-0000-0000-000000000001','f7000000-0000-0000-0000-000000000001','alt_ending','Alternatif final','o final');
insert into alt_content(id,book_id,kind,title,content,is_bonus) values ('f9000000-0000-0000-0000-000000000002','f7000000-0000-0000-0000-000000000001','deleted_scene','Silinen sahne','sahne',true);
do $$ begin assert (select published_at from alt_content where id='f9000000-0000-0000-0000-000000000001') is null, 'özel içeriğin yayın tarihi yok'; assert (select published_at from alt_content where id='f9000000-0000-0000-0000-000000000002') is not null, 'bonus yayın tarihi atanır'; end $$;
-- davet: kendi kendine / 2 davet
insert into beta_invites(book_id,reader_id,scope,chapter_ids) values ('f7000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000ae02','chapters',array['f8000000-0000-0000-0000-000000000001'::uuid]);
call pg_temp.expect_fail($q$insert into beta_invites(book_id,reader_id) values ('f7000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000ae01')$q$);
call pg_temp.expect_fail($q$insert into beta_invites(book_id,reader_id,expires_at) values ('f7000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000ae03', now()+interval '400 days')$q$);

-- davetli okur: kabulden önce hiçbir şey okuyamaz
select pg_temp.as_user('00000000-0000-0000-0000-00000000ae02');
do $$ begin
  assert (select count(*) from beta_my_invites())=1, 'davetini görür';
  assert (select count(*) from beta_chapters('f7000000-0000-0000-0000-000000000001'))=0, 'kabulden önce bölüm yok';
  assert (select count(*) from book_chapters where book_id='f7000000-0000-0000-0000-000000000001')=0, 'doğrudan tablodan taslak okunamaz';
  assert (select count(*) from research_notes)=0 and (select count(*) from alt_content)=0, 'araştırma/alt içerik gizli';
end $$;
call pg_temp.expect_fail($q$select * from beta_chapter('f8000000-0000-0000-0000-000000000001')$q$);
do $$ declare i uuid; begin select id into i from beta_my_invites(); perform beta_answer(i, true); end $$;
do $$ begin
  assert (select count(*) from beta_chapters('f7000000-0000-0000-0000-000000000001'))=1, 'yalnızca kapsamdaki bölüm';
  assert (select content from beta_chapter('f8000000-0000-0000-0000-000000000001'))='taslak metin bir', 'kapsamdaki bölümü okur';
  assert (select count(*) from book_chapters where book_id='f7000000-0000-0000-0000-000000000001')=0, 'tablo politikası hâlâ kapalı';
end $$;
call pg_temp.expect_fail($q$select * from beta_chapter('f8000000-0000-0000-0000-000000000002')$q$);   -- kapsam dışı
do $$ declare n uuid; begin n := beta_add_note('f8000000-0000-0000-0000-000000000001','suggestion',0,'taslak','Bence şöyle olsun','taslak metni'); end $$;
call pg_temp.expect_fail($q$select beta_add_note('f8000000-0000-0000-0000-000000000002','comment',0,'x','kapsam dışı',null)$q$);
call pg_temp.expect_fail($q$insert into beta_notes(book_id,chapter_id,reader_id,body) values ('f7000000-0000-0000-0000-000000000001','f8000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000ae02','doğrudan')$q$);
call pg_temp.expect_fail($q$select beta_resolve((select id from beta_notes limit 1),'accepted')$q$);   -- okur karar veremez
-- yabancı: hiçbir şey
select pg_temp.as_user('00000000-0000-0000-0000-00000000ae03');
do $$ begin assert (select count(*) from beta_notes)=0 and (select count(*) from beta_invites)=0, 'yabancı notları/davetleri göremez'; end $$;
call pg_temp.expect_fail($q$select * from beta_chapter('f8000000-0000-0000-0000-000000000001')$q$);
update beta_invites set status='accepted';
-- yazar: notları görür ve karar verir
select pg_temp.as_user('00000000-0000-0000-0000-00000000ae01');
do $$ begin
  assert (select count(*) from beta_notes)=1, 'yazar notu görür';
  perform beta_resolve((select id from beta_notes limit 1),'accepted');
  assert (select status from beta_notes limit 1)='accepted', 'öneri kabul edildi';
end $$;
-- süre dolunca erişim biter, iptal edilince de
reset role; update beta_invites set expires_at = now() - interval '1 minute'; set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ae02');
call pg_temp.expect_fail($q$select * from beta_chapter('f8000000-0000-0000-0000-000000000001')$q$);
do $$ begin assert (select count(*) from beta_my_invites())=0, 'süresi dolan davet listelenmez'; end $$;
reset role; update beta_invites set expires_at = now() + interval '5 days'; set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ae01');
update beta_invites set status='revoked';
select pg_temp.as_user('00000000-0000-0000-0000-00000000ae02');
call pg_temp.expect_fail($q$select * from beta_chapter('f8000000-0000-0000-0000-000000000001')$q$);
-- okur: yalnızca bonus içerik (kitap yayımlanınca)
reset role; update books set visibility='published' where id='f7000000-0000-0000-0000-000000000001'; set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ae03');
do $$ begin
  assert (select count(*) from alt_content)=1 and (select title from alt_content)='Silinen sahne', 'okur yalnızca bonusu görür';
  assert (select count(*) from research_notes)=0, 'araştırma yine gizli';
end $$;
-- m29: bildirimler
reset role;
do $$ begin
  assert (select count(*) from notifications where type='beta_invite' and user_id='00000000-0000-0000-0000-00000000ae02') >= 1, 'davet bildirimi okura gitti';
  assert (select count(*) from notifications where type='beta_invite' and user_id='00000000-0000-0000-0000-00000000ae01') = 0, 'yazara davet bildirimi gitmez';
  assert (select count(*) from notifications where type='beta_note' and user_id='00000000-0000-0000-0000-00000000ae01') >= 1, 'not bildirimi yazara gitti';
end $$;
