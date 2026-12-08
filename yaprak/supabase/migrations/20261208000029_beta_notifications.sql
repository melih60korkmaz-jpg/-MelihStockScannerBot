-- m29: beta davetinde okura, beta notunda yazara uygulama içi bildirim
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in
  ('follow','book_like','comment','new_chapter','new_book','badge','goal','club','goal_day','contest','collab','post_comment','garden','beta_invite','beta_note'));

create or replace function public.beta_invite_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if new.status = 'invited' then
    owner := public.book_owner(new.book_id);
    if owner is not null and owner <> new.reader_id then
      insert into notifications(user_id, actor_id, type, book_id) values (new.reader_id, owner, 'beta_invite', new.book_id);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_beta_invite_notify on public.beta_invites;
create trigger trg_beta_invite_notify after insert on public.beta_invites for each row execute function public.beta_invite_notify();

create or replace function public.beta_note_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  owner := public.book_owner(new.book_id);
  if owner is not null and owner <> new.reader_id then
    insert into notifications(user_id, actor_id, type, book_id, chapter_id) values (owner, new.reader_id, 'beta_note', new.book_id, new.chapter_id);
  end if;
  return new;
end $$;
drop trigger if exists trg_beta_note_notify on public.beta_notes;
create trigger trg_beta_note_notify after insert on public.beta_notes for each row execute function public.beta_note_notify();
