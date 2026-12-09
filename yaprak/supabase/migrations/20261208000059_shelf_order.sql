-- Raf içi kitap sıralaması. Geri alma: alter table public.shelf_books drop column position; drop function public.reorder_shelf(uuid, uuid[]);
alter table public.shelf_books add column if not exists position int check (position is null or position >= 0);

create or replace function public.reorder_shelf(p_shelf uuid, p_books uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Giriş gerekli.'; end if;
  if not exists (select 1 from reading_shelves where id = p_shelf and user_id = me) then raise exception 'Raf bulunamadı.'; end if;
  if cardinality(coalesce(p_books, '{}')) > 500 then raise exception 'Çok fazla kitap.'; end if;
  update shelf_books sb set position = o.ord - 1
    from unnest(p_books) with ordinality as o(book_id, ord)
    where sb.shelf_id = p_shelf and sb.book_id = o.book_id;
end $$;
revoke all on function public.reorder_shelf(uuid, uuid[]) from public, anon;
grant execute on function public.reorder_shelf(uuid, uuid[]) to authenticated;
