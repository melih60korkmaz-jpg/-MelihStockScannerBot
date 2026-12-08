-- Aşama 4/5 tamamlama: raf adları, alt türler, özel mesajlaşma

-- 1) Raf adları (mevcut kullanıcılar dahil)
update public.reading_shelves set name = case system_key
  when 'want' then 'Okuyacaklarım' when 'reading' then 'Okuyorum' when 'read' then 'Okuduklarım'
  when 'dropped' then 'Yarım Bıraktıklarım' else name end
 where system_key in ('want','reading','read','dropped');

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare uname text;
begin
  uname := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', split_part(new.email,'@',1)), '[^a-zA-Z0-9_]', '', 'g'));
  if char_length(uname) < 3 then uname := 'okur' || substr(new.id::text,1,6); end if;
  if exists (select 1 from profiles where username = uname) then uname := left(uname,17) || substr(new.id::text,1,6); end if;
  insert into profiles(id, username, display_name, birth_date)
  values (new.id, uname, coalesce(new.raw_user_meta_data->>'display_name', uname),
          nullif(new.raw_user_meta_data->>'birth_date','')::date);
  insert into reading_shelves(user_id, name, system_key) values
    (new.id,'Okuyacaklarım','want'),(new.id,'Okuyorum','reading'),(new.id,'Okuduklarım','read'),
    (new.id,'Yarım Bıraktıklarım','dropped'),(new.id,'Favorilerim','favorites');
  return new;
end $$;

-- 2) Alt türler (ana kategoriden ayrı liste)
insert into public.book_categories(parent_id, slug, name, sort)
 select p.id, s.slug, s.name, s.n from public.book_categories p join (values
  ('roman','psikolojik-roman','Psikolojik roman',1),('roman','tarihi-roman','Tarihî roman',2),('roman','toplumsal-roman','Toplumsal roman',3),
  ('genclik','okul-hayati','Okul hayatı',1),('genclik','buyume-oykusu','Büyüme öyküsü',2),
  ('polisiye','dedektif','Dedektif hikâyesi',1),('polisiye','suc-draması','Suç draması',2),
  ('gizem','gizemli-kayboluş','Gizemli kayboluş',1),('gizem','kapali-oda','Kapalı oda gizemi',2),
  ('gerilim','siyasi-gerilim','Siyasi gerilim',2),('gerilim','aksiyon-gerilim','Aksiyon gerilim',3),
  ('korku','dogaustu','Doğaüstü korku',1),('korku','psikolojik-korku','Psikolojik korku',2),
  ('dram','aile-dramasi','Aile draması',1),('dram','toplumsal-dram','Toplumsal dram',2),
  ('tarih','savas-tarihi','Savaş tarihi',1),('tarih','biyografi','Biyografi',2),
  ('macera','hayatta-kalma','Hayatta kalma',1),('macera','kesif','Keşif macerası',2),
  ('siir','serbest-siir','Serbest şiir',1),('siir','klasik-siir','Klasik şiir',2),
  ('deneme','kisisel-deneme','Kişisel deneme',1),('deneme','felsefi-deneme','Felsefi deneme',2),
  ('cocuk','masal','Masal',1),('cocuk','resimli-hikaye','Resimli hikâye',2),
  ('akademik','makale','Makale',1),('akademik','ders-notu','Ders notu',2)
 ) as s(parent, slug, name, n) on p.slug = s.parent and p.parent_id is null
 on conflict do nothing;

-- 3) Özel mesajlaşma
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (sender_id <> recipient_id)
);
create index messages_recipient_idx on public.messages(recipient_id, created_at desc);
create index messages_sender_idx on public.messages(sender_id, created_at desc);
alter table public.messages enable row level security;
create policy msg_read on public.messages for select using (sender_id = auth.uid() or recipient_id = auth.uid());
create or replace function public.is_blocked_pair(x uuid, y uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocked_users b where (b.blocker_id = x and b.blocked_id = y) or (b.blocker_id = y and b.blocked_id = x)); $$;
grant execute on function public.is_blocked_pair(uuid, uuid) to authenticated;
create policy msg_send on public.messages for insert with check (
  sender_id = auth.uid() and read_at is null
  and not public.is_blocked_pair(sender_id, recipient_id)
  and not exists (select 1 from profiles p where p.id = auth.uid() and p.suspended));
create policy msg_del on public.messages for delete using (sender_id = auth.uid());
revoke update on public.messages from anon, authenticated;
revoke all on public.messages from anon;

create or replace function public.limit_messages() returns trigger language plpgsql as $$
begin
  if (select count(*) from messages where sender_id = new.sender_id and created_at > now() - interval '1 minute') >= 15 then
    raise exception 'Çok hızlı mesaj gönderiyorsun, biraz bekle.'; end if;
  if (select created_at from profiles where id = new.sender_id) > now() - interval '1 day'
     and (select count(*) from messages where sender_id = new.sender_id and created_at > now() - interval '1 day') >= 50 then
    raise exception 'Yeni hesaplar günde en fazla 50 mesaj gönderebilir.'; end if;
  return new;
end $$;
create trigger messages_limit before insert on public.messages for each row execute function public.limit_messages();
revoke execute on function public.limit_messages() from public, anon, authenticated;

create or replace function public.inbox() returns table (other_id uuid, username text, display_name text, avatar_url text, last_body text, last_at timestamptz, unread bigint)
language sql stable security definer set search_path = public as $$
  with m as (
    select case when sender_id = auth.uid() then recipient_id else sender_id end as other, id, sender_id, recipient_id, body, created_at, read_at
    from messages where auth.uid() in (sender_id, recipient_id)),
  last as (select distinct on (other) other, body, created_at from m order by other, created_at desc)
  select l.other, p.username, p.display_name, p.avatar_url, l.body, l.created_at,
         (select count(*) from m x where x.other = l.other and x.recipient_id = auth.uid() and x.read_at is null)
  from last l join profiles p on p.id = l.other
  where not exists (select 1 from blocked_users b where (b.blocker_id = auth.uid() and b.blocked_id = l.other) or (b.blocker_id = l.other and b.blocked_id = auth.uid()))
  order by l.created_at desc;
$$;
create or replace function public.mark_thread_read(p_other uuid) returns void language sql security definer set search_path = public as $$
  update messages set read_at = now() where recipient_id = auth.uid() and sender_id = p_other and read_at is null; $$;
create or replace function public.unread_messages() returns bigint language sql stable security definer set search_path = public as $$
  select count(*) from messages m where m.recipient_id = auth.uid() and m.read_at is null
   and not exists (select 1 from blocked_users b where (b.blocker_id = auth.uid() and b.blocked_id = m.sender_id) or (b.blocker_id = m.sender_id and b.blocked_id = auth.uid())); $$;
revoke execute on function public.inbox(), public.mark_thread_read(uuid), public.unread_messages() from public, anon;
grant execute on function public.inbox(), public.mark_thread_read(uuid), public.unread_messages() to authenticated;
grant select, insert, delete on public.messages to authenticated;
