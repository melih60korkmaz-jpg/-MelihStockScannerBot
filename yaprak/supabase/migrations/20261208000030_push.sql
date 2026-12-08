-- m30: telefon bildirimleri (Expo Push). Jetonlar yalnızca sahibine görünür; gönderim uygulama içi bildirimin tetikleyicisinden (pg_net).
do $$ begin create extension if not exists pg_net with schema extensions; exception when others then null; end $$;

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token text not null check (token ~ '^(Exponent|Expo)PushToken\[[^\]]{8,200}\]$'),
  platform text not null default 'ios' check (platform in ('ios','android','web')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (token)
);
create index idx_push_tokens_user on public.push_tokens(user_id);
alter table public.push_tokens enable row level security;
create policy pt_sel on public.push_tokens for select using (user_id = auth.uid());
create policy pt_del on public.push_tokens for delete using (user_id = auth.uid());
-- ekleme/güncelleme yalnızca RPC ile (jeton başka hesaptan devralınabilsin diye)
revoke insert, update on public.push_tokens from authenticated, anon;
revoke all on public.push_tokens from anon;

create or replace function public.register_push_token(p_token text, p_platform text default 'ios') returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'oturum gerekli'; end if;
  insert into push_tokens(user_id, token, platform) values (auth.uid(), p_token, coalesce(nullif(p_platform,''),'ios'))
  on conflict (token) do update set user_id = auth.uid(), platform = excluded.platform, updated_at = now();
end $$;
create or replace function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path = public as $$
  delete from push_tokens where token = p_token and user_id = auth.uid();
$$;
revoke execute on function public.register_push_token(text, text), public.unregister_push_token(text) from anon, public;
grant execute on function public.register_push_token(text, text), public.unregister_push_token(text) to authenticated;

-- Gönderici: tek noktada Expo Push API'ye POST (hata uygulama içi bildirimi asla bozmaz)
create or replace function public.push_send(p_user uuid, p_title text, p_body text, p_data jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare t record;
begin
  for t in select token from push_tokens where user_id = p_user limit 5 loop
    begin
      perform net.http_post(url := 'https://exp.host/--/api/v2/push/send',
        headers := '{"Content-Type":"application/json","Accept":"application/json"}'::jsonb,
        body := jsonb_build_object('to', t.token, 'title', p_title, 'body', p_body, 'sound', 'default', 'data', p_data));
    exception when others then null;
    end;
  end loop;
end $$;
revoke execute on function public.push_send(uuid, text, text, jsonb) from anon, authenticated, public;

create or replace function public.push_on_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare actor text; body text;
begin
  if not exists (select 1 from push_tokens where user_id = new.user_id) then return new; end if;
  select coalesce(display_name, username) into actor from profiles where id = new.actor_id;
  body := coalesce('@' || actor || ' ', '') || case new.type
    when 'follow' then 'seni takip etmeye başladı'
    when 'book_like' then 'kitabını beğendi'
    when 'comment' then 'yorum yaptı'
    when 'new_chapter' then 'yeni bir bölüm yayımladı'
    when 'new_book' then 'yeni bir kitap yayımladı'
    when 'post_comment' then 'gönderine yorum yaptı'
    when 'beta_invite' then 'seni beta okuyucu olarak davet etti'
    when 'beta_note' then 'taslağına beta notu bıraktı'
    when 'collab' then 'ortak yazarlık hakkında bir gelişme var'
    when 'badge' then 'yeni bir rozet kazandın'
    when 'goal' then 'haftalık okuma hedefine ulaştın'
    when 'goal_day' then 'bugünkü okuma hedefine ulaştın'
    else 'yeni bir bildirimin var' end;
  perform public.push_send(new.user_id, 'Yaprak', body, jsonb_build_object('type', new.type, 'book_id', new.book_id));
  return new;
end $$;
drop trigger if exists trg_push_on_notification on public.notifications;
create trigger trg_push_on_notification after insert on public.notifications for each row execute function public.push_on_notification();

-- Deneme: kendi cihazlarına test bildirimi (uygulama içi bildirim kaydı oluşturmaz)
create or replace function public.push_test() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'oturum gerekli'; end if;
  select count(*) into n from push_tokens where user_id = auth.uid();
  if n = 0 then raise exception 'bu hesapta kayıtlı cihaz yok'; end if;
  perform public.push_send(auth.uid(), 'Yaprak', 'Test bildirimi: telefon bildirimleri çalışıyor.', '{"type":"test"}'::jsonb);
  return n;
end $$;
revoke execute on function public.push_test() from anon, public;
grant execute on function public.push_test() to authenticated;
