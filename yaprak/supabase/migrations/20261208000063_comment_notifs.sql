-- Yaprak m63: kitap/satır içi yorum beğenisi ve yanıtı için bildirimler.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in
  ('follow','book_like','comment','new_chapter','new_book','badge','goal','club','goal_day','contest','collab','post_comment','garden','beta_invite','beta_note','appeal_result',
   'support_reply','support_new','dm','group_reply','group_announce','friend_request','friend_accept','sanction','story_views','story_react','follow_request','follow_accept','mention','post_like','comment_reply',
   'book_comment_like','book_comment_reply'));

create or replace function public.notif_type_on(p_user uuid, p_type text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_type in ('support_reply','support_new','appeal_result','sanction') then true else coalesce((
    select case
      when p_type in ('follow','follow_request','follow_accept') then t_follows when p_type in ('book_like','story_react','story_views','post_like','book_comment_like') then t_likes
      when p_type in ('comment','post_comment','mention','comment_reply','book_comment_reply') then t_comments when p_type in ('new_chapter','new_book') then t_chapters
      when p_type = 'dm' then t_messages when p_type in ('friend_request','friend_accept') then t_friends
      when p_type in ('group_reply','group_announce') then t_groups else t_reading end
    from notif_prefs where user_id = p_user), true) end $$;

-- Beğeni: yorum sahibine (kendisi değilse, engelli çift değilse, aynı kişiden tekrar yoksa) bildirim.
create or replace function public.bcl_count() returns trigger
language plpgsql security definer set search_path = public as $$
declare o uuid; b uuid; c uuid;
begin
  if tg_op = 'INSERT' then
    update comments set like_count = like_count + 1 where id = new.comment_id returning user_id, book_id, chapter_id into o, b, c;
    if o is not null and o <> new.user_id and not public.is_blocked_pair(o, new.user_id)
       and not exists (select 1 from notifications where user_id = o and actor_id = new.user_id and type = 'book_comment_like' and ref_id = new.comment_id) then
      insert into notifications (user_id, actor_id, type, ref_id, book_id, chapter_id) values (o, new.user_id, 'book_comment_like', new.comment_id, b, c);
    end if;
  else update comments set like_count = greatest(like_count - 1, 0) where id = old.comment_id; end if;
  return null;
end $$;

-- Yanıt: ana yorumun sahibine bildirim (kitap yazarıysa zaten 'comment' bildirimi alır, ikincisi gönderilmez).
create or replace function public.on_book_comment_reply() returns trigger
language plpgsql security definer set search_path = public as $$
declare po uuid; ba uuid;
begin
  if new.parent_id is null then return null; end if;
  select user_id into po from comments where id = new.parent_id;
  select author_id into ba from books where id = new.book_id;
  if po is not null and po <> new.user_id and po is distinct from ba and not public.is_blocked_pair(po, new.user_id) then
    insert into notifications (user_id, actor_id, type, ref_id, book_id, chapter_id) values (po, new.user_id, 'book_comment_reply', new.parent_id, new.book_id, new.chapter_id);
  end if;
  return null;
end $$;
drop trigger if exists comment_reply_notify on public.comments;
create trigger comment_reply_notify after insert on public.comments for each row execute function public.on_book_comment_reply();
revoke execute on function public.on_book_comment_reply() from public, anon, authenticated;
