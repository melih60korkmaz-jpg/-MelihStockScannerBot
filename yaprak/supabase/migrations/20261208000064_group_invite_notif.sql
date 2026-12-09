-- Yaprak m64: grup daveti bildirimi (davet edilen kişiye). Bildirim tercihi: "Grup ve oda" anahtarı.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in
  ('follow','book_like','comment','new_chapter','new_book','badge','goal','club','goal_day','contest','collab','post_comment','garden','beta_invite','beta_note','appeal_result',
   'support_reply','support_new','dm','group_reply','group_announce','friend_request','friend_accept','sanction','story_views','story_react','follow_request','follow_accept','mention','post_like','comment_reply',
   'book_comment_like','book_comment_reply','group_invite'));

create or replace function public.notif_type_on(p_user uuid, p_type text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_type in ('support_reply','support_new','appeal_result','sanction') then true else coalesce((
    select case
      when p_type in ('follow','follow_request','follow_accept') then t_follows when p_type in ('book_like','story_react','story_views','post_like','book_comment_like') then t_likes
      when p_type in ('comment','post_comment','mention','comment_reply','book_comment_reply') then t_comments when p_type in ('new_chapter','new_book') then t_chapters
      when p_type = 'dm' then t_messages when p_type in ('friend_request','friend_accept') then t_friends
      when p_type in ('group_reply','group_announce','group_invite') then t_groups else t_reading end
    from notif_prefs where user_id = p_user), true) end $$;

create or replace function public.on_group_invite() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, actor_id, type, ref_id) values (new.invitee, new.inviter, 'group_invite', new.group_id);
  return null;
end $$;
drop trigger if exists group_invite_notify on public.chat_group_invites;
create trigger group_invite_notify after insert on public.chat_group_invites for each row execute function public.on_group_invite();
revoke execute on function public.on_group_invite() from public, anon, authenticated;
