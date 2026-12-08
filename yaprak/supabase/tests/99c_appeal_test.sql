-- m32: itiraz süreci + kaldırılmış kitabın yazarca geri açılamaması
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000cf01','c1@x.com','{"username":"itirazyazar"}'),
 ('00000000-0000-0000-0000-00000000cf02','c2@x.com','{"username":"itirazmod"}'),
 ('00000000-0000-0000-0000-00000000cf03','c3@x.com','{"username":"itirazbaska"}');
update profiles set role='moderator' where id='00000000-0000-0000-0000-00000000cf02';
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000cf01');
insert into books(id,author_id,title,description,visibility) values ('20000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-00000000cf01','İtiraz kitabı','d','published');
-- henüz kaldırılmamış kitaba itiraz edilemez
call pg_temp.expect_fail($q$select create_appeal('20000000-0000-0000-0000-0000000000c1','Bu kitap yayında, itiraz anlamsız')$q$);
reset role; update books set visibility='removed' where id='20000000-0000-0000-0000-0000000000c1'; set role authenticated;
-- yazar kaldırılmış kitabını kendi kendine geri açamaz
select pg_temp.as_user('00000000-0000-0000-0000-00000000cf01');
call pg_temp.expect_fail($q$update books set visibility='published' where id='20000000-0000-0000-0000-0000000000c1'$q$);
do $$ begin assert (select visibility from books where id='20000000-0000-0000-0000-0000000000c1')='removed', 'kitap hâlâ kaldırılmış'; end $$;
-- başkası itiraz edemez
select pg_temp.as_user('00000000-0000-0000-0000-00000000cf03');
call pg_temp.expect_fail($q$select create_appeal('20000000-0000-0000-0000-0000000000c1','Başkasının kitabı için itiraz')$q$);
call pg_temp.expect_fail($q$insert into appeals(book_id,author_id,message) values ('20000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-00000000cf03','doğrudan insert denemesi')$q$);
-- yazar itiraz eder; kısa gerekçe ve ikinci açık itiraz reddedilir
select pg_temp.as_user('00000000-0000-0000-0000-00000000cf01');
call pg_temp.expect_fail($q$select create_appeal('20000000-0000-0000-0000-0000000000c1','kısa')$q$);
select create_appeal('20000000-0000-0000-0000-0000000000c1','Bu kitap kendi özgün eserim, kural ihlali yok.');
call pg_temp.expect_fail($q$select create_appeal('20000000-0000-0000-0000-0000000000c1','İkinci açık itiraz denemesi')$q$);
do $$ begin assert (select count(*) from appeals)=1, 'yazar kendi itirazını görür'; end $$;
-- normal kullanıcı yönetici RPC'lerini çağıramaz, başkasının itirazını görmez
select pg_temp.as_user('00000000-0000-0000-0000-00000000cf03');
do $$ begin assert (select count(*) from appeals)=0, 'başkası itirazı görmez'; end $$;
call pg_temp.expect_fail($q$select * from admin_appeals('open')$q$);
call pg_temp.expect_fail($q$select admin_resolve_appeal(gen_random_uuid(), true)$q$);
-- moderatör reddeder, yazara bildirim gider; yazar tekrar itiraz edebilir (en çok 3)
select pg_temp.as_user('00000000-0000-0000-0000-00000000cf02');
do $$ declare aid uuid; begin
  select id into aid from admin_appeals('open') limit 1; assert aid is not null, 'moderatör itirazı listeler';
  perform admin_resolve_appeal(aid, false, 'Telif şüphesi sürüyor');
  assert (select visibility from books where id='20000000-0000-0000-0000-0000000000c1')='removed', 'reddedilince kitap kaldırılmış kalır';
  assert (select status from appeals where id=aid)='rejected', 'itiraz reddedildi';
end $$;
call pg_temp.expect_fail($q$select admin_resolve_appeal((select id from appeals limit 1), true)$q$);
select pg_temp.as_user('00000000-0000-0000-0000-00000000cf01');
do $$ begin assert (select count(*) from notifications where type='appeal_result')=1, 'yazara sonuç bildirimi'; end $$;
select create_appeal('20000000-0000-0000-0000-0000000000c1','Yeni kanıt ekledim, yeniden inceleyin lütfen.');
-- moderatör kabul eder → kitap taslak olarak döner
select pg_temp.as_user('00000000-0000-0000-0000-00000000cf02');
do $$ declare aid uuid; begin
  select id into aid from admin_appeals('open') limit 1;
  perform admin_resolve_appeal(aid, true, 'Kanıt yeterli');
  assert (select visibility from books where id='20000000-0000-0000-0000-0000000000c1')='draft', 'kabulde kitap taslak olur';
  assert (select count(*) from admin_log() where action in ('appeal_accepted','appeal_rejected'))=2, 'işlem günlüğü';
end $$;
