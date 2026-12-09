-- m40: yasaklı sözcük filtresi, yeni şikâyet türleri için yönetim eylemleri, yeni destek mesajında yönetici bildirimi

-- 1) Yasaklı sözcükler (yöneticiler SQL ile genişletebilir); grup/oda adı, açıklama ve kurallarında uygulanır
create table public.blocked_words (word text primary key check (word = lower(word)));
alter table public.blocked_words enable row level security;
revoke all on public.blocked_words from anon, authenticated;
insert into public.blocked_words values ('amk'),('aq'),('orospu'),('piç'),('siktir'),('sikik'),('yarrak'),('yarak'),('ibne'),('gavat'),('pezevenk'),('amına'),('amina'),('götveren'),('puşt');

create or replace function public.text_is_clean(t text) returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from blocked_words w where lower(coalesce(t, '')) ~ ('(^|[^[:alpha:]])' || w.word || '([^[:alpha:]]|$)')) $$;
revoke execute on function public.text_is_clean(text) from public, anon;
grant execute on function public.text_is_clean(text) to authenticated;

create or replace function public.chat_name_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not (text_is_clean(new.name) and text_is_clean(new.description) and text_is_clean(new.rules) and text_is_clean(new.category)) then
    raise exception 'Ad, açıklama veya kurallarda uygunsuz sözcük var. Lütfen düzenle.'; end if;
  return new;
end $$;
create trigger chat_groups_name_guard before insert or update of name, description, rules, category on public.chat_groups
  for each row execute function public.chat_name_guard();
revoke execute on function public.chat_name_guard() from public, anon, authenticated;

-- 2) Yönetim paneli: oda/grup/mesaj şikâyetleri
drop function public.admin_reports(text);
create function public.admin_reports(p_status text default 'open')
returns table (id uuid, target_type text, target_id uuid, reason text, status text, created_at timestamptz, reporter text, summary text, book_id uuid, owner_id uuid, owner_name text, same_target bigint, evidence text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_staff();
  return query
  select r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at, rp.username,
    case r.target_type when 'book' then b.title when 'chapter' then c.title when 'comment' then left(m.body, 200) when 'post' then left(po.body, 200) when 'quote' then left(q.body, 200)
      when 'chat_group' then cg.name when 'group_message' then left(coalesce(r.evidence, gm.body), 200) when 'dm_message' then left(r.evidence, 200) else u.username end,
    case r.target_type when 'book' then b.id when 'chapter' then c.book_id when 'comment' then m.book_id when 'post' then po.book_id when 'quote' then q.book_id else null end,
    case r.target_type when 'book' then b.author_id when 'chapter' then cb.author_id when 'comment' then m.user_id when 'post' then po.author_id when 'quote' then q.user_id
      when 'chat_group' then cg.owner_id when 'group_message' then gm.sender_id else u.id end,
    op.username,
    (select count(*) from reports x where x.target_type = r.target_type and x.target_id = r.target_id),
    r.evidence
  from reports r
  join profiles rp on rp.id = r.reporter_id
  left join books b on r.target_type = 'book' and b.id = r.target_id
  left join book_chapters c on r.target_type = 'chapter' and c.id = r.target_id
  left join books cb on cb.id = c.book_id
  left join comments m on r.target_type = 'comment' and m.id = r.target_id
  left join posts po on r.target_type = 'post' and po.id = r.target_id
  left join quotes q on r.target_type = 'quote' and q.id = r.target_id
  left join chat_groups cg on r.target_type = 'chat_group' and cg.id = r.target_id
  left join chat_group_messages gm on r.target_type = 'group_message' and gm.id = r.target_id
  left join profiles u on r.target_type in ('user','group_admin') and u.id = r.target_id
  left join profiles op on op.id = case r.target_type when 'book' then b.author_id when 'chapter' then cb.author_id when 'comment' then m.user_id when 'post' then po.author_id when 'quote' then q.user_id
      when 'chat_group' then cg.owner_id when 'group_message' then gm.sender_id else u.id end
  where p_status = 'all' or r.status = p_status
  order by r.created_at desc limit 100;
end $$;

create or replace function public.admin_act(p_report uuid, p_action text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r reports%rowtype; gid uuid;
begin
  perform public.require_staff();
  if p_action not in ('dismiss','resolve','remove') then raise exception 'Geçersiz işlem.'; end if;
  select * into r from reports where id = p_report;
  if not found then raise exception 'Bildirim bulunamadı.'; end if;
  if p_action = 'remove' then
    if r.target_type = 'book' then update books set visibility = 'removed' where id = r.target_id;
    elsif r.target_type = 'chapter' then update book_chapters set status = 'draft' where id = r.target_id;
    elsif r.target_type = 'comment' then delete from comments where id = r.target_id;
    elsif r.target_type = 'post' then delete from posts where id = r.target_id;
    elsif r.target_type = 'quote' then delete from quotes where id = r.target_id;
    elsif r.target_type = 'group_message' then delete from chat_group_messages where id = r.target_id;
    elsif r.target_type = 'chat_group' then
      update chat_groups set status = 'closed' where id = r.target_id and not official;
      if not found then raise exception 'Resmi oda kapatılamaz.'; end if;
    elsif r.target_type = 'group_admin' then -- yönetici yetkisini al (grup: delil alanındaki kimlik)
      if r.evidence ~ '^grup:[0-9a-f-]{36}$' then gid := substr(r.evidence, 6)::uuid;
        update chat_group_members set role = 'member' where group_id = gid and user_id = r.target_id and role in ('admin','moderator');
      else raise exception 'Grup bilgisi eksik; kullanıcıyı elle yönet.'; end if;
    elsif r.target_type = 'user' then
      if r.target_id = auth.uid() then raise exception 'Kendini askıya alamazsın.'; end if;
      if (select role from profiles where id = r.target_id) = 'admin' then raise exception 'Yönetici askıya alınamaz.'; end if;
      update profiles set suspended = true where id = r.target_id;
    end if;
  end if;
  update reports set status = case when p_action = 'dismiss' then 'dismissed' else 'resolved' end
   where target_type = r.target_type and target_id = r.target_id and status = 'open';
  perform public.admin_log_action('report_' || p_action, r.target_type, r.target_id, p_note);
end $$;
revoke execute on function public.admin_reports(text), public.admin_act(uuid,text,text) from public, anon;
grant execute on function public.admin_reports(text), public.admin_act(uuid,text,text) to authenticated;

-- 3) Yeni destek mesajı -> tüm yöneticilere bildirim (mevcut push tetikleyicisi telefona iletir)
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in
  ('follow','book_like','comment','new_chapter','new_book','badge','goal','club','goal_day','contest','collab','post_comment','garden','beta_invite','beta_note','appeal_result','support_reply','support_new'));
create or replace function public.notify_staff_support() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, actor_id, type)
    select p.id, new.user_id, 'support_new' from profiles p where p.role in ('admin','moderator') and not p.suspended and p.id <> new.user_id;
  return new;
end $$;
create trigger support_notify_staff after insert on public.support_requests for each row execute function public.notify_staff_support();
revoke execute on function public.notify_staff_support() from public, anon, authenticated;
