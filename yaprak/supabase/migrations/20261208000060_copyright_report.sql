-- Telif hakkı ihlal bildirimi: ayrı bir form; bildirim mevcut şikâyet kuyruğuna (reports) düşer, ayrıntılar delil alanında yalnızca yönetime/bildirene görünür.
-- Geri alma: drop function public.report_copyright(uuid, text, text, text, text, boolean);
create or replace function public.report_copyright(p_book uuid, p_name text, p_contact text, p_original text, p_statement text, p_declared boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); rid uuid; ev text;
begin
  if me is null then raise exception 'Giriş gerekli.'; end if;
  if not coalesce(p_declared, false) then raise exception 'Bildirimin doğruluğunu beyan etmelisin.'; end if;
  if char_length(btrim(coalesce(p_name, ''))) < 2 or char_length(btrim(coalesce(p_contact, ''))) < 5
     or char_length(btrim(coalesce(p_original, ''))) < 5 or char_length(btrim(coalesce(p_statement, ''))) < 20
    then raise exception 'Tüm alanları eksiksiz doldur (açıklama en az 20 karakter).'; end if;
  if not exists (select 1 from books where id = p_book) then raise exception 'Kitap bulunamadı.'; end if;
  ev := left('Hak sahibi: ' || btrim(p_name) || ' | İletişim: ' || btrim(p_contact) || ' | Özgün eser/kaynak: ' || btrim(p_original)
        || ' | Açıklama: ' || btrim(p_statement) || ' | Doğruluk beyanı: evet', 1000);
  insert into reports(reporter_id, target_type, target_id, reason, evidence)
    values (me, 'book', p_book, 'Telif hakkı ihlali bildirimi', ev) returning id into rid;
  return rid;
end $$;
revoke all on function public.report_copyright(uuid, text, text, text, text, boolean) from public, anon;
grant execute on function public.report_copyright(uuid, text, text, text, text, boolean) to authenticated;
