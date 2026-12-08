-- Spam / kötüye kullanım sınırları: gönderi, gönderi yorumu, bildirim (rapor) ve takip.
-- Sınırlar bilerek cömert; normal kullanımı etkilemez, otomatik saldırıyı yavaşlatır.
create or replace function public.limit_posts() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from posts where author_id = new.author_id and created_at > now() - interval '1 minute') >= 5 then
    raise exception 'Çok hızlı gönderi paylaşıyorsun, birkaç saniye bekle.'; end if;
  if (select count(*) from posts where author_id = new.author_id and created_at > now() - interval '1 day') >= 60 then
    raise exception 'Günlük gönderi sınırına ulaştın.'; end if;
  return new;
end $$;
create or replace function public.limit_post_comments() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from post_comments where user_id = new.user_id and created_at > now() - interval '1 minute') >= 8 then
    raise exception 'Çok hızlı yorum yapıyorsun, birkaç saniye bekle.'; end if;
  if (select created_at from profiles where id = new.user_id) > now() - interval '1 day'
     and (select count(*) from post_comments where user_id = new.user_id and created_at > now() - interval '1 day') >= 40 then
    raise exception 'Yeni hesaplar günde en fazla 40 yorum yapabilir.'; end if;
  return new;
end $$;
create or replace function public.limit_reports() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from reports where reporter_id = new.reporter_id and target_type = new.target_type and target_id = new.target_id and status = 'open') then
    raise exception 'Bu içeriği zaten bildirdin; inceleniyor.'; end if;
  if (select count(*) from reports where reporter_id = new.reporter_id and created_at > now() - interval '1 hour') >= 15 then
    raise exception 'Çok fazla bildirim gönderdin; lütfen sonra tekrar dene.'; end if;
  return new;
end $$;
create or replace function public.limit_follows() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from follows where follower_id = new.follower_id and created_at > now() - interval '1 hour') >= 100 then
    raise exception 'Çok hızlı takip ediyorsun; lütfen sonra tekrar dene.'; end if;
  return new;
end $$;
drop trigger if exists posts_limit on public.posts;
create trigger posts_limit before insert on public.posts for each row execute function public.limit_posts();
drop trigger if exists post_comments_limit on public.post_comments;
create trigger post_comments_limit before insert on public.post_comments for each row execute function public.limit_post_comments();
drop trigger if exists reports_limit on public.reports;
create trigger reports_limit before insert on public.reports for each row execute function public.limit_reports();
drop trigger if exists follows_limit on public.follows;
create trigger follows_limit before insert on public.follows for each row execute function public.limit_follows();
revoke execute on function public.limit_posts(), public.limit_post_comments(), public.limit_reports(), public.limit_follows() from public, anon, authenticated;
