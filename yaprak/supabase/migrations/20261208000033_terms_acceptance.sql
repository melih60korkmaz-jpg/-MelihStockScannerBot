-- m33: kayıtta Kullanım Koşulları + Gizlilik Politikası onayının kaydı
alter table public.profiles add column if not exists terms_accepted_at timestamptz;
alter table public.profiles add column if not exists terms_version text check (terms_version is null or char_length(terms_version) <= 20);
-- Sütun yetkisi verilmez: yalnızca sunucu (SECURITY DEFINER tetikleyici) yazar, kimse API'den okuyamaz/yazamaz.

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare uname text; tv text;
begin
  uname := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', split_part(new.email,'@',1)), '[^a-zA-Z0-9_]', '', 'g'));
  if char_length(uname) < 3 then uname := 'okur' || substr(new.id::text,1,6); end if;
  if exists (select 1 from profiles where username = uname) then uname := left(uname,17) || substr(new.id::text,1,6); end if;
  tv := nullif(left(new.raw_user_meta_data->>'terms_version', 20), '');
  insert into profiles(id, username, display_name, birth_date, terms_version, terms_accepted_at)
  values (new.id, uname, coalesce(new.raw_user_meta_data->>'display_name', uname),
          nullif(new.raw_user_meta_data->>'birth_date','')::date,
          tv, case when tv is null then null else now() end);   -- zaman damgasını istemci değil sunucu verir
  insert into reading_shelves(user_id, name, system_key) values
    (new.id,'Okuyacaklarım','want'),(new.id,'Okuyorum','reading'),(new.id,'Okuduklarım','read'),
    (new.id,'Yarım Bıraktıklarım','dropped'),(new.id,'Favorilerim','favorites');
  return new;
end $$;

-- Onay kaydı sonradan istemci tarafından değiştirilemez (yalnızca kayıt anında sunucu yazar).
create or replace function public.terms_lock() returns trigger language plpgsql as $$
begin
  if current_user in ('anon','authenticated') then
    new.terms_version := old.terms_version; new.terms_accepted_at := old.terms_accepted_at;
  end if;
  return new;
end $$;
drop trigger if exists profiles_terms_lock on public.profiles;
create trigger profiles_terms_lock before update on public.profiles for each row execute function public.terms_lock();
