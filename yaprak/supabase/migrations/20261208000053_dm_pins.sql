-- DM'de mesaj sabitleme: iki taraf da sabitleyebilir, sohbette en fazla 3 sabit mesaj.
alter table public.messages add column pinned_at timestamptz;
grant select (pinned_at) on public.messages to authenticated;

create or replace function public.pin_dm_message(p_id uuid, p_pinned boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m record;
begin
  if me is null then raise exception 'Giriş gerekli.'; end if;
  select sender_id, recipient_id into m from messages where id = p_id;
  if not found or me not in (m.sender_id, m.recipient_id) then raise exception 'Mesaj bulunamadı.'; end if;
  if p_pinned and (select count(*) from messages x
      where x.pinned_at is not null
        and ((x.sender_id = m.sender_id and x.recipient_id = m.recipient_id) or (x.sender_id = m.recipient_id and x.recipient_id = m.sender_id))) >= 3
    then raise exception 'En fazla 3 mesaj sabitlenebilir.'; end if;
  update messages set pinned_at = case when p_pinned then now() else null end where id = p_id;
end $$;
revoke all on function public.pin_dm_message(uuid, boolean) from public, anon;
grant execute on function public.pin_dm_message(uuid, boolean) to authenticated;
