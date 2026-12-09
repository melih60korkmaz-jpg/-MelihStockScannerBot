-- Yaprak m65: Davetli kulüplerin üye listesi yalnızca üyelere görünür (önceden is_public=true olduğu için herkese açıktı).
-- Kulübün kendisi (ad, açıklama, üye sayısı) keşifte görünmeye devam eder.
drop policy if exists gm_read on public.group_members;
create policy gm_read on public.group_members for select using (
  public.is_group_member(group_id, auth.uid())
  or exists (select 1 from reading_groups g where g.id = group_id and g.kind = 'public'));
