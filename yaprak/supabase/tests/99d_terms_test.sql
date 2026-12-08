-- m33: kayıtta koşul onayı kaydı
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000df01','d1@x.com','{"username":"onayli","terms_version":"2026-12","terms_accepted_at":"1999-01-01"}'),
 ('00000000-0000-0000-0000-00000000df02','d2@x.com','{"username":"onaysiz"}');
do $$ begin
  assert (select terms_version from profiles where id='00000000-0000-0000-0000-00000000df01')='2026-12', 'sürüm kaydedildi';
  assert (select terms_accepted_at from profiles where id='00000000-0000-0000-0000-00000000df01') > now() - interval '1 minute', 'zaman damgasını sunucu verir (istemcinin 1999 değeri yok sayıldı)';
  assert (select terms_accepted_at is null from profiles where id='00000000-0000-0000-0000-00000000df02'), 'onay verilmediyse boş';
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000df01',false);
do $$ begin
  begin perform terms_version from profiles limit 1; raise exception 'OKUNABİLDİ';
  exception when insufficient_privilege then null; end;
end $$;
update profiles set terms_version='sahte', terms_accepted_at=now() - interval '10 years', display_name='yeni ad' where id='00000000-0000-0000-0000-00000000df01';
reset role;
do $$ begin
  assert (select display_name from profiles where id='00000000-0000-0000-0000-00000000df01')='yeni ad', 'normal alan güncellenir';
  assert (select terms_version from profiles where id='00000000-0000-0000-0000-00000000df01')='2026-12', 'istemci onay sürümünü değiştiremez';
  assert (select terms_accepted_at from profiles where id='00000000-0000-0000-0000-00000000df01') > now() - interval '1 minute', 'istemci onay zamanını değiştiremez';
end $$;
