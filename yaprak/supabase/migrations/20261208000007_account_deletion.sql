-- Hesap silme: kullanıcı kendi hesabını ve tüm verisini kalıcı olarak siler.
-- profiles.id -> auth.users(id) on delete cascade olduğundan bağlı tüm veri zincirleme silinir.
-- Depolama dosyaları istemci tarafından (storage API ile) önce silinir.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Oturum gerekli'; end if;
  if (select role from public.profiles where id = uid) = 'admin'
     and (select count(*) from public.profiles where role = 'admin' and id <> uid) = 0 then
    raise exception 'Son yönetici hesabı silinemez; önce başka bir yönetici atayın.';
  end if;
  delete from auth.users where id = uid;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
