-- m52: hikâye etiket bildirimi gönderi bahsetmesinden ayırt edilsin (badge_key = 'story')
create or replace function public.create_story(p_kind text, p_body text, p_bg text, p_media text, p_ref uuid, p_place text, p_audience text, p_overlays jsonb default '[]', p_tags jsonb default '[]', p_selected uuid[] default '{}') returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sid uuid; v text := btrim(coalesce(p_body, '')); acc_new boolean; o jsonb; t jsonb; ov jsonb := '[]'; tg jsonb := '[]'; lbl text; u uuid; tid uuid;
begin
  if me is null then raise exception 'Giriş yapmalısın.'; end if;
  if exists (select 1 from profiles where id = me and suspended) then raise exception 'Hesabın askıda.'; end if;
  if chat_restricted(me) then raise exception 'Sohbet özelliklerin kısıtlandı.'; end if;
  acc_new := (select created_at from profiles where id = me) > now() - interval '1 day';
  if (select count(*) from stories where author_id = me and created_at > now() - interval '24 hours') >= (case when acc_new then 5 else 30 end) then
    raise exception 'Günlük hikâye sınırına ulaştın.'; end if;
  if not (text_is_clean(v) and text_is_clean(p_place)) then raise exception 'Metinde uygunsuz sözcük var.'; end if;
  if acc_new and (v ~* '(https?://|www\.)' or p_place ~* '(https?://|www\.)') then raise exception 'Yeni hesaplar hikâyede bağlantı paylaşamaz.'; end if;
  if p_kind = 'image' and (p_media is null or split_part(p_media, '/', 1) <> me::text) then raise exception 'Geçersiz görsel.'; end if;
  if coalesce(jsonb_typeof(p_overlays), 'array') <> 'array' or coalesce(jsonb_typeof(p_tags), 'array') <> 'array' then raise exception 'Geçersiz hikâye verisi.'; end if;
  for o in select * from jsonb_array_elements(coalesce(p_overlays, '[]')) loop
    lbl := btrim(coalesce(o->>'t', ''));
    if char_length(lbl) not between 1 and 100 then raise exception 'Yazı katmanı 1-100 karakter olmalı.'; end if;
    if not text_is_clean(lbl) then raise exception 'Metinde uygunsuz sözcük var.'; end if;
    if acc_new and lbl ~* '(https?://|www\.)' then raise exception 'Yeni hesaplar hikâyede bağlantı paylaşamaz.'; end if;
    ov := ov || jsonb_build_object('t', lbl, 'x', least(greatest(coalesce((o->>'x')::numeric, 0.5), 0), 1), 'y', least(greatest(coalesce((o->>'y')::numeric, 0.5), 0), 1),
      's', least(greatest(coalesce((o->>'s')::numeric, 0.06), 0.03), 0.15), 'c', case when (o->>'c') ~ '^#[0-9a-fA-F]{6}$' then o->>'c' else '#FFFFFF' end);
  end loop;
  for t in select * from jsonb_array_elements(coalesce(p_tags, '[]')) loop
    tid := (t->>'id')::uuid;
    if t->>'type' = 'user' then
      select username into lbl from profiles where id = tid and not suspended;
      if lbl is null or is_blocked_pair(me, tid) then raise exception 'Etiketlenen kullanıcı bulunamadı.'; end if;
      tg := tg || jsonb_build_object('type', 'user', 'id', tid, 'label', lbl);
    elsif t->>'type' = 'book' then
      select title into lbl from books where id = tid and visibility = 'published';
      if lbl is null then raise exception 'Etiketlenen kitap bulunamadı.'; end if;
      tg := tg || jsonb_build_object('type', 'book', 'id', tid, 'label', left(lbl, 60));
    else raise exception 'Geçersiz etiket.'; end if;
  end loop;
  if p_audience = 'selected' and coalesce(array_length(p_selected, 1), 0) not between 1 and 50 then raise exception '"Seçtiğim kişiler" için 1-50 kişi seç.'; end if;
  insert into stories (author_id, kind, body, bg, media_path, ref_id, place, audience, overlays, tags)
    values (me, p_kind, v, nullif(p_bg, ''), case when p_kind = 'image' then p_media end, case when p_kind in ('book','quote','post') then p_ref end, nullif(btrim(p_place), ''), p_audience, ov, tg) returning id into sid;
  if p_audience = 'selected' then
    insert into story_selected (story_id, user_id) select sid, x from unnest(p_selected) x where x <> me and exists (select 1 from profiles where id = x and not suspended) and not is_blocked_pair(me, x) on conflict do nothing;
  end if;
  for t in select * from jsonb_array_elements(tg) loop
    if t->>'type' = 'user' and (t->>'id')::uuid <> me then insert into notifications (user_id, actor_id, type, ref_id, badge_key) values ((t->>'id')::uuid, me, 'mention', sid, 'story'); end if;
  end loop;
  return sid;
end $$;
