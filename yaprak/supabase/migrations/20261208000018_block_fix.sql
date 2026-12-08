-- ENGELLEME DÜZELTMESİ: politikalar blocked_users'ı çağıran kullanıcının yetkisiyle sorguluyordu; RLS yüzünden
-- engelleyenin satırı engellenene görünmüyor, engelleme fiilen işlemiyordu (takip, yorum, gönderi, beğeni).
-- Çözüm: tüm politikalar SECURITY DEFINER is_blocked_pair() kullanır (iki yönlü). anon da çağırabilmeli (politikalar anon için de değerlendirilir).
grant execute on function public.is_blocked_pair(uuid, uuid) to anon, authenticated;

drop policy if exists fol_ins on public.follows;
create policy fol_ins on public.follows for insert with check (follower_id = auth.uid() and not public.is_blocked_pair(follower_id, followee_id));

drop policy if exists com_read on public.comments;
create policy com_read on public.comments for select using (
  exists (select 1 from books b where b.id = book_id and (b.visibility = 'published' or b.author_id = auth.uid()))
  and not public.is_blocked_pair(auth.uid(), comments.user_id));
drop policy if exists com_ins on public.comments;
create policy com_ins on public.comments for insert with check (user_id = auth.uid() and pinned = false
  and exists (select 1 from books b where b.id = book_id and b.visibility = 'published' and not public.is_blocked_pair(auth.uid(), b.author_id))
  and not exists (select 1 from profiles where id = auth.uid() and suspended));

drop policy if exists q_read on public.quotes;
create policy q_read on public.quotes for select using (
  user_id = auth.uid() or (is_public and exists (select 1 from books b where b.id = book_id and b.visibility = 'published')
    and not public.is_blocked_pair(auth.uid(), quotes.user_id)));

drop policy if exists bc_ins on public.book_collaborators;
create policy bc_ins on public.book_collaborators for insert with check (
  public.book_owner(book_id) = auth.uid() and invited_by = auth.uid() and status = 'invited' and user_id <> auth.uid()
  and not public.is_blocked_pair(user_id, auth.uid())
  and public.collab_count(book_id) < 8);

drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts for select using (
  not public.is_blocked_pair(auth.uid(), posts.author_id)
  and (book_id is null or exists (select 1 from books b where b.id = posts.book_id and b.visibility = 'published') or author_id = auth.uid()));

drop policy if exists pl_ins on public.post_likes;
create policy pl_ins on public.post_likes for insert with check (user_id = auth.uid()
  and exists (select 1 from posts p where p.id = post_id and not public.is_blocked_pair(auth.uid(), p.author_id)));

drop policy if exists pc_read on public.post_comments;
create policy pc_read on public.post_comments for select using (exists (select 1 from posts p where p.id = post_id)
  and not public.is_blocked_pair(auth.uid(), post_comments.user_id));
drop policy if exists pc_ins on public.post_comments;
create policy pc_ins on public.post_comments for insert with check (user_id = auth.uid()
  and exists (select 1 from posts p where p.id = post_id and not public.is_blocked_pair(auth.uid(), p.author_id))
  and not exists (select 1 from profiles where id = auth.uid() and suspended));

-- ÖZEL KULÜP: sahibi, üyelik satırı tetikleyiciyle eklenmeden önce RETURNING ile kendi kulübünü okuyabilmeli
-- (aksi hâlde özel kulüp oluşturma RLS hatası veriyordu).
drop policy if exists g_read on public.reading_groups;
create policy g_read on public.reading_groups for select using (is_public or owner_id = auth.uid() or public.is_group_member(id, auth.uid()));
