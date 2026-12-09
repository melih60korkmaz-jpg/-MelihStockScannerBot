-- Spam sınırları: hikâye (24 saatte 30) ve takip isteği (saatte 40, bekleyen en çok 200).
create or replace function public.limit_stories() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from stories where author_id = new.author_id and created_at > now() - interval '24 hours') >= 30
    then raise exception 'Bir günde en fazla 30 hikâye paylaşabilirsin.'; end if;
  return new;
end $$;
create trigger stories_limit before insert on public.stories for each row execute function public.limit_stories();

create or replace function public.limit_follow_requests() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from follow_requests where requester_id = new.requester_id and created_at > now() - interval '1 hour') >= 40
    then raise exception 'Çok fazla takip isteği gönderdin. Biraz sonra tekrar dene.'; end if;
  if (select count(*) from follow_requests where requester_id = new.requester_id) >= 200
    then raise exception 'Bekleyen takip isteği sınırına ulaştın.'; end if;
  return new;
end $$;
create trigger follow_requests_limit before insert on public.follow_requests for each row execute function public.limit_follow_requests();
