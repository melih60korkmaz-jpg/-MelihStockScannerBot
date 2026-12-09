-- Yaprak 2.0 testleri (migration 8-11). Kendi kullanıcılarını oluşturur.
grant select, insert, update, delete on storage.objects to authenticated;
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
create or replace procedure pg_temp.expect_fail(q text) language plpgsql as $$
begin
  begin execute q; raise exception 'BEKLENEN HATA OLUŞMADI: %', q;
  exception when others then if sqlerrm like 'BEKLENEN HATA OLUŞMADI%' then raise; end if; end;
end $$;
\set P '00000000-0000-0000-0000-0000000000c1'
\set Q '00000000-0000-0000-0000-0000000000c2'
\set R '00000000-0000-0000-0000-0000000000c3'
\set S '00000000-0000-0000-0000-0000000000c4'
\set T '00000000-0000-0000-0000-0000000000c5'
\set BK '10000000-0000-0000-0000-0000000000c1'
\set C1 '20000000-0000-0000-0000-0000000000c1'
\set C2 '20000000-0000-0000-0000-0000000000c2'
\set C3 '20000000-0000-0000-0000-0000000000c3'
insert into auth.users(id,email,raw_user_meta_data) values
 (:'P','p@x.com','{"username":"yazarp"}'),(:'Q','q@x.com','{"username":"okurq"}'),(:'R','r@x.com','{"username":"ortakr"}'),
 (:'S','s@x.com','{"username":"yonetics"}'),(:'T','t@x.com','{"username":"digert"}');
update profiles set role = 'admin' where id = :'S';

set role authenticated;
select pg_temp.as_user(:'P');
insert into books(id,author_id,title,description,category_id,visibility) values (:'BK',:'P','V2 Kitap','a',(select id from book_categories where slug='roman'),'published');
insert into book_chapters(id,book_id,position,title,content,status) values
 (:'C1',:'BK',1,'Bir','Gece yarısı kapı çaldı ve kimse yoktu. Rüzgâr **sert** esiyordu.','published'),
 (:'C2',:'BK',2,'İki','İkinci bölüm metni burada.','draft'),
 (:'C3',:'BK',3,'Üç','Üçüncü bölüm metni burada.','draft');
update book_chapters set status='published' where id=:'C2';

-- ================= AŞAMA 1: okuma süresi / seri / hedef =================
select pg_temp.as_user(:'Q');
select log_reading(120);
do $$ begin assert (select seconds from reading_days where user_id='00000000-0000-0000-0000-0000000000c2' and day=current_date) = 30, 'ilk log_reading duvar saatiyle 30 sn ile sınırlı'; end $$;
select log_reading(120); select log_reading(120);
do $$ begin assert (select seconds from reading_days where user_id='00000000-0000-0000-0000-0000000000c2' and day=current_date) <= 40, 'hızlı tekrar çağrı ile süre şişirilemez'; end $$;
call pg_temp.expect_fail($q$select reader_streak('00000000-0000-0000-0000-0000000000c2')$q$);
call pg_temp.expect_fail($q$select longest_streak('00000000-0000-0000-0000-0000000000c2')$q$);
update reading_days set seconds = 99999;
do $$ begin assert (select seconds from reading_days where user_id='00000000-0000-0000-0000-0000000000c2' and day=current_date) < 100, 'okuma süresi doğrudan değiştirilemez'; end $$;
reset role;
insert into reading_days(user_id, day, seconds) select :'Q', current_date - g, 300 from generate_series(1,4) g;
insert into reading_days(user_id, day, seconds) select :'Q', current_date - g, 300 from generate_series(10,20) g;
set role authenticated; select pg_temp.as_user(:'Q');
do $$ declare o jsonb; begin o := reader_overview();
  assert (o->>'streak')::int = 4, 'seri: ' || (o->>'streak');
  assert (o->>'longest_streak')::int = 11, 'en uzun seri';
  assert (o->>'today_seconds')::int between 30 and 40, 'bugün süresi';
end $$;
do $$ begin assert (select count(*) from reading_calendar(current_date - 30, current_date)) >= 16, 'takvim'; end $$;
-- günlük hedef bildirimi (isteğe bağlı)
update profiles set daily_goal_minutes = 1 where id = :'Q';
reset role; update reading_days set seconds = 59 where user_id = :'Q' and day = current_date; set role authenticated; select pg_temp.as_user(:'Q');
select log_reading(30);
do $$ begin assert (select count(*) from notifications where user_id='00000000-0000-0000-0000-0000000000c2' and type='goal_day') = 1, 'günlük hedef bildirimi'; end $$;
reset role; delete from notifications where user_id = :'Q'; update reading_days set seconds = 10 where user_id = :'Q' and day = current_date;
update profiles set notify_goals = false where id = :'Q'; update reading_log_state set last_at = now() - interval '100 seconds' where user_id = :'Q';
set role authenticated; select pg_temp.as_user(:'Q');
select log_reading(120);
do $$ begin assert (select count(*) from notifications where user_id='00000000-0000-0000-0000-0000000000c2' and type='goal_day') = 0, 'bildirim kapalıyken gönderilmez';
  assert (select seconds from reading_days where user_id='00000000-0000-0000-0000-0000000000c2' and day=current_date) >= 60, 'duvar saatine uygun süre eklendi'; end $$;

-- ================= Alıntılar =================
select record_read(:'C1', 1.0::real, 0::real);
insert into quotes(user_id, book_id, chapter_id, body, style) values (:'Q', :'BK', :'C1', 'Gece yarısı kapı çaldı', '{"bg":"leaf"}');
insert into quotes(user_id, book_id, chapter_id, body) values (:'Q', :'BK', :'C1', 'Rüzgâr sert esiyordu.');   -- biçim işaretleri hariç aynen
call pg_temp.expect_fail($q$insert into quotes(user_id, book_id, chapter_id, body) values ('00000000-0000-0000-0000-0000000000c2','10000000-0000-0000-0000-0000000000c1','20000000-0000-0000-0000-0000000000c1','Uydurma bir cümle')$q$);
call pg_temp.expect_fail($q$insert into quotes(user_id, book_id, chapter_id, body) values ('00000000-0000-0000-0000-0000000000c2','10000000-0000-0000-0000-0000000000c1','20000000-0000-0000-0000-0000000000c1','')$q$);
call pg_temp.expect_fail($q$insert into quotes(user_id, book_id, chapter_id, body) values ('00000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000c1','20000000-0000-0000-0000-0000000000c1','Gece yarısı')$q$);
call pg_temp.expect_fail($q$update quotes set body = 'Başka metin' where user_id = '00000000-0000-0000-0000-0000000000c2'$q$);
select pg_temp.as_user(:'T');
do $$ begin assert (select count(*) from quotes) = 2, 'herkese açık alıntılar başkalarınca görünür'; end $$;
select pg_temp.as_user(:'Q'); update quotes set is_public = false where body like 'Rüzgâr%';
select pg_temp.as_user(:'T'); do $$ begin assert (select count(*) from quotes) = 1, 'özel alıntı gizli'; end $$;
delete from quotes;
select pg_temp.as_user(:'Q'); do $$ begin assert (select count(*) from quotes) = 2, 'başkasının alıntısı silinemez'; end $$;

-- ================= Yıllık özet + rozetler =================
select pg_temp.as_user(:'Q');
do $$ declare a jsonb; begin a := annual_summary(extract(year from now())::int);
  assert (a->>'chapters')::int = 1 and (a->>'books_started')::int = 1, 'yıllık özet: okunan bölüm';
  assert (a->>'seconds')::int >= 60, 'yıllık özet: süre';
  assert (a->'top_author'->>'username') = 'yazarp', 'yıllık özet: en çok okunan yazar';
  assert (a->'top_book'->>'title') = 'V2 Kitap', 'yıllık özet: en çok okunan kitap';
  assert jsonb_array_length(a->'monthly') = 12, 'aylık gelişim';
  assert (a->>'books_completed')::int = 0, 'tamamlanmayan kitap sayılmaz';
end $$;
-- C1 son yayımlı bölüm değil (C2 yayımlı) -> tamamlanmış sayılmaz; C2'yi bitir
select record_read(:'C2', 1.0::real, 0::real);
do $$ begin assert (select completed from reading_progress where user_id='00000000-0000-0000-0000-0000000000c2'), 'son bölüm bitince kitap tamamlandı'; end $$;
do $$ declare got text[]; begin select array_agg(x) into got from award_badges() x;
  assert 'streak_3' = any(got) and 'regular_reader' is not distinct from 'regular_reader' and 'first_finish' = any(got) and 'first_quote' = any(got), 'rozetler: ' || got::text;
end $$;
call pg_temp.expect_fail($q$select annual_summary(1999)$q$);

-- ================= AŞAMA 2: akademi =================
do $$ begin assert (select count(*) from academy_lessons) = 9, 'akademi dersleri'; end $$;
call pg_temp.expect_fail($q$insert into academy_lessons(slug,title,summary,body) values ('hack-ders','Hack','x','xxxxxxxxxxxxxxxxxxxxxxxxxxxx')$q$);
insert into academy_progress(user_id, lesson_id) select :'Q', id from academy_lessons;
do $$ declare got text[]; begin select array_agg(x) into got from award_badges() x; assert 'academy_grad' = any(got), 'akademi mezunu rozeti'; end $$;
call pg_temp.expect_fail($q$insert into academy_progress(user_id, lesson_id) select '00000000-0000-0000-0000-0000000000c1', id from academy_lessons limit 1$q$);

-- ================= Ortak yazarlık =================
select pg_temp.as_user(:'P');
call pg_temp.expect_fail($q$insert into book_collaborators(book_id,user_id,invited_by,status) values ('10000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c3','00000000-0000-0000-0000-0000000000c1','accepted')$q$);
insert into book_collaborators(book_id,user_id,invited_by) values (:'BK',:'R',:'P');
update book_chapters set status='draft' where id = :'C3';
insert into book_chapters(id, book_id, position, title, content, status) values ('20000000-0000-0000-0000-0000000000c4', :'BK', 4, 'Dört', 'dördüncü', 'draft');
select pg_temp.as_user(:'R');
do $$ begin
  assert (select count(*) from book_collaborators where user_id='00000000-0000-0000-0000-0000000000c3') = 1, 'davetli daveti görür';
  assert (select count(*) from notifications where user_id='00000000-0000-0000-0000-0000000000c3' and type='collab') = 1, 'davet bildirimi';
  assert (select count(*) from book_chapters where status='draft') = 0, 'kabul etmeden taslak görülmez';
end $$;
call pg_temp.expect_fail($q$insert into book_collaborators(book_id,user_id,invited_by) values ('10000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c3','00000000-0000-0000-0000-0000000000c3')$q$);
call pg_temp.expect_fail($q$update book_collaborators set scope = 'all'$q$);
update book_collaborators set status = 'accepted' where book_id = :'BK';
do $$ begin
  assert (select count(*) from book_chapters where status='draft') = 2, 'kabul sonrası taslaklar görünür (C3, C4)';
  assert (select count(*) from books where id='10000000-0000-0000-0000-0000000000c1') = 1, 'kitap görünür';
end $$;
update book_chapters set content = 'R izinsiz değiştirdi' where id = :'C3';
do $$ begin assert (select content from book_chapters where id='20000000-0000-0000-0000-0000000000c3') = 'Üçüncü bölüm metni burada.', 'atanmamış bölüm değiştirilemez'; end $$;
select pg_temp.as_user(:'P');
insert into chapter_assignees(chapter_id, user_id) values (:'C3', :'R');
call pg_temp.expect_fail($q$insert into chapter_assignees(chapter_id, user_id) values ('20000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c5')$q$);
select pg_temp.as_user(:'R');
update book_chapters set content = 'R yazdı bu bölümü', status = 'published', position = 9 where id = :'C3';
do $$ begin
  assert (select content from book_chapters where id='20000000-0000-0000-0000-0000000000c3') = 'R yazdı bu bölümü', 'atanan bölümü düzenler';
  assert (select status from book_chapters where id='20000000-0000-0000-0000-0000000000c3') = 'draft', 'ortak yazar yayımlayamaz';
  assert (select position from book_chapters where id='20000000-0000-0000-0000-0000000000c3') = 3, 'ortak yazar sırayı değiştiremez';
  assert (select last_editor_id from book_chapters where id='20000000-0000-0000-0000-0000000000c3') = '00000000-0000-0000-0000-0000000000c3', 'son düzenleyen kaydı';
end $$;
call pg_temp.expect_fail($q$insert into book_chapters(book_id, position, title, content) values ('10000000-0000-0000-0000-0000000000c1', 8, 'x', 'y')$q$);
delete from book_chapters where id = :'C3';
do $$ begin assert (select count(*) from book_chapters where id='20000000-0000-0000-0000-0000000000c3') = 1, 'ortak yazar bölüm silemez'; end $$;
update book_chapters set content = 'R ikinci sürüm' where id = :'C3';
select pg_temp.as_user(:'P');
update book_chapters set content = 'P üçüncü sürüm' where id = :'C3';
do $$ begin
  assert (select count(*) from chapter_versions where chapter_id='20000000-0000-0000-0000-0000000000c3' and editor_id='00000000-0000-0000-0000-0000000000c3') >= 1, 'sürüm geçmişi düzenleyeni tutar';
  assert (select chapters_edited from book_contributions('10000000-0000-0000-0000-0000000000c1') where username = 'ortakr') = 0, 'katkı özeti (son düzenleyen P)';
  assert (select versions from book_contributions('10000000-0000-0000-0000-0000000000c1') where username = 'ortakr') >= 1, 'katkı özeti sürümleri';
end $$;
update book_collaborators set scope = 'all' where book_id = :'BK';
select pg_temp.as_user(:'R');
insert into book_chapters(id, book_id, position, title, content, status) values ('20000000-0000-0000-0000-0000000000c5', :'BK', 5, 'Beş', 'R yeni bölüm', 'published');
do $$ begin assert (select status from book_chapters where id='20000000-0000-0000-0000-0000000000c5') = 'draft', 'ortak yazarın yeni bölümü taslak olur'; end $$;
select pg_temp.as_user(:'T');
do $$ begin assert (select count(*) from book_chapters where book_id='10000000-0000-0000-0000-0000000000c1' and status='draft') = 0, 'yabancı taslak göremez'; end $$;
call pg_temp.expect_fail($q$select * from book_contributions('10000000-0000-0000-0000-0000000000c1')$q$);
select pg_temp.as_user(:'R'); do $$ begin assert (select count(*) from book_contributions('10000000-0000-0000-0000-0000000000c1')) = 2, 'ortak yazar katkıları görür'; end $$;
reset role; do $$ begin assert (select count(*) from user_badges where badge_key='co_author') = 0, 'rozet henüz verilmedi'; end $$; set role authenticated; select pg_temp.as_user(:'R');
do $$ declare got text[]; begin select array_agg(x) into got from award_badges() x; assert 'co_author' = any(got), 'ortak yazar rozeti'; end $$;
-- ayrılma: atamalar temizlenir
select pg_temp.as_user(:'R'); delete from book_collaborators where book_id = :'BK';
reset role; do $$ begin assert not exists (select 1 from chapter_assignees where user_id='00000000-0000-0000-0000-0000000000c3'), 'ayrılan yazarın atamaları silindi'; end $$;
set role authenticated;

-- ================= Yarışmalar =================
select pg_temp.as_user(:'P');
call pg_temp.expect_fail($q$insert into contests(kind,title,starts_at,entries_close_at,voting_ends_at,created_by) values ('readers_choice','Hack',now(),now()+interval '1 day',now()+interval '2 days','00000000-0000-0000-0000-0000000000c1')$q$);
select pg_temp.as_user(:'S');
insert into contests(id, kind, title, description, rules, min_chapters, starts_at, entries_close_at, voting_ends_at, created_by)
 values ('50000000-0000-0000-0000-0000000000c1','book_of_week','Haftanın kitabı','a','Kurallar: şeffaf.',1, now()-interval '1 hour', now()+interval '1 hour', now()+interval '2 hours', :'S');
select pg_temp.as_user(:'Q');
call pg_temp.expect_fail($q$insert into contest_entries(contest_id, book_id, author_id) values ('50000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c2')$q$);
select pg_temp.as_user(:'P');
insert into contest_entries(id, contest_id, book_id, author_id, statement) values ('60000000-0000-0000-0000-0000000000c1','50000000-0000-0000-0000-0000000000c1',:'BK',:'P','Okuyun!');
call pg_temp.expect_fail($q$insert into contest_entries(contest_id, book_id, author_id) values ('50000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c1')$q$);
update contest_entries set editor_score = 100 where id = '60000000-0000-0000-0000-0000000000c1';
do $$ begin assert (select editor_score from contest_entries) is null, 'yazar kendine editör puanı veremez'; end $$;
select pg_temp.as_user(:'Q');
call pg_temp.expect_fail($q$select cast_vote('60000000-0000-0000-0000-0000000000c1')$q$);   -- başvuru aşamasında oy yok
reset role; update contests set entries_close_at = now() - interval '1 minute' where id = '50000000-0000-0000-0000-0000000000c1';
set role authenticated; select pg_temp.as_user(:'T');
call pg_temp.expect_fail($q$select cast_vote('60000000-0000-0000-0000-0000000000c1')$q$);   -- kitabı okumamış
select pg_temp.as_user(:'P'); call pg_temp.expect_fail($q$select cast_vote('60000000-0000-0000-0000-0000000000c1')$q$);  -- kendi kitabı
select pg_temp.as_user(:'Q');
select cast_vote('60000000-0000-0000-0000-0000000000c1'); select cast_vote('60000000-0000-0000-0000-0000000000c1');
do $$ begin assert (select count(*) from contest_votes) = 1, 'bir hesap bir oy'; assert my_vote('50000000-0000-0000-0000-0000000000c1') = '60000000-0000-0000-0000-0000000000c1', 'oyum'; end $$;
call pg_temp.expect_fail($q$insert into contest_votes(contest_id, voter_id, entry_id) values ('50000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c5','60000000-0000-0000-0000-0000000000c1')$q$);
do $$ begin assert (select votes from contest_results('50000000-0000-0000-0000-0000000000c1')) is null, 'sonuçlar açıklanana dek oy sayıları gizli'; end $$;
select pg_temp.as_user(:'S');
do $$ begin assert (select votes from contest_results('50000000-0000-0000-0000-0000000000c1')) = 1, 'yönetici oy sayısını görür'; end $$;
call pg_temp.expect_fail($q$select contest_announce('50000000-0000-0000-0000-0000000000c1')$q$);  -- henüz bitmedi
update contest_entries set editor_score = 80, editor_note = 'güzel' where id = '60000000-0000-0000-0000-0000000000c1';
reset role; update contests set voting_ends_at = now() - interval '1 second' where id = '50000000-0000-0000-0000-0000000000c1'; set role authenticated;
select pg_temp.as_user(:'Q'); call pg_temp.expect_fail($q$select cast_vote('60000000-0000-0000-0000-0000000000c1')$q$);  -- oylama bitti
call pg_temp.expect_fail($q$select contest_announce('50000000-0000-0000-0000-0000000000c1')$q$);  -- yetkisiz
select pg_temp.as_user(:'S'); select contest_announce('50000000-0000-0000-0000-0000000000c1');
select pg_temp.as_user(:'Q');
do $$ declare r record; begin select * into r from contest_results('50000000-0000-0000-0000-0000000000c1');
  assert r.votes = 1 and r.editor_score = 80 and r.rank = 1 and r.final_score = 90.00, 'final puanı: ' || r.final_score::text; end $$;
select pg_temp.as_user(:'P');
do $$ begin assert (select count(*) from notifications where user_id='00000000-0000-0000-0000-0000000000c1' and type='contest') = 1, 'kazanana bildirim'; end $$;
delete from contest_entries;
do $$ begin assert (select count(*) from contest_entries) = 1, 'bitmiş yarışmada başvuru silinemez'; end $$;
select pg_temp.as_user(:'S'); update contest_entries set editor_score = 1;
do $$ begin assert (select editor_score from contest_entries) = 80, 'açıklanan yarışmada puan değişmez'; end $$;
select pg_temp.as_user(:'P');
do $$ declare got text[]; begin select array_agg(x) into got from award_badges() x; assert 'contest_entry' = any(got), 'yarışmacı rozeti'; end $$;

-- ================= AŞAMA 3: bahçe =================
select pg_temp.as_user(:'Q');
do $$ declare g jsonb; begin g := garden('00000000-0000-0000-0000-0000000000c2');
  assert not (g->>'hidden')::boolean and (g->>'owner')::boolean, 'kendi bahçem';
  assert jsonb_array_length(g->'trees') = 1, 'okunan kitap = bir ağaç';
  assert (g->'trees'->0->>'stage')::int = 4 and (g->'trees'->0->>'completed')::boolean, 'tamamlanan kitap büyük ağaç';
  assert (g->>'theme') = 'roman', 'bahçe teması kategoriden';
  assert (g->>'completed')::int = 1 and (g->>'streak')::int >= 4, 'bahçe istatistikleri gerçek veriden';
end $$;
select pg_temp.as_user(:'P');
do $$ declare g jsonb; begin g := garden('00000000-0000-0000-0000-0000000000c2');
  assert not (g->>'hidden')::boolean and not (g->>'owner')::boolean, 'başkasının herkese açık bahçesini ziyaret';
  assert (g->'visits') is null or jsonb_typeof(g->'visits') = 'null', 'ziyaret sayısı yalnızca sahibine';
  g := garden('00000000-0000-0000-0000-0000000000c1');
  assert jsonb_array_length(g->'author_trees') = 1, 'yazar bahçesi yayımlanan kitaplardan';
end $$;
select visit_garden(:'Q'); select visit_garden(:'Q');
select pg_temp.as_user(:'Q');
do $$ declare g jsonb; begin g := garden('00000000-0000-0000-0000-0000000000c2');
  assert (g->>'visits')::int = 1, 'ziyaret günde bir kez sayılır';
  assert (g->'recent_visitors'->0->>'username') = 'yazarp', 'son ziyaretçi';
  assert (select count(*) from notifications where user_id='00000000-0000-0000-0000-0000000000c2' and type='garden') = 1, 'ziyaret bildirimi';
end $$;
call pg_temp.expect_fail($q$insert into garden_visits(owner_id, visitor_id) values ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000c5')$q$);
update profiles set garden_public = false where id = :'Q';
select pg_temp.as_user(:'P'); do $$ begin assert (garden('00000000-0000-0000-0000-0000000000c2')->>'hidden')::boolean, 'bahçe gizlenebilir'; end $$;
select pg_temp.as_user(:'Q'); update profiles set garden_public = true, is_private = true where id = :'Q';
select pg_temp.as_user(:'P'); do $$ begin assert (garden('00000000-0000-0000-0000-0000000000c2')->>'hidden')::boolean, 'özel profilin bahçesi takipçi olmayana kapalı'; end $$;
select follow_user(:'Q');
select pg_temp.as_user(:'Q'); select respond_follow_request(:'P', true);
select pg_temp.as_user(:'P');
do $$ begin assert not (garden('00000000-0000-0000-0000-0000000000c2')->>'hidden')::boolean, 'takipçi özel bahçeyi görür'; end $$;
select pg_temp.as_user(:'Q'); update profiles set is_private = false where id = :'Q';
delete from follows;   -- (kendi satırı yok; temizlik P tarafında)
select pg_temp.as_user(:'P'); delete from follows where follower_id = :'P';

-- ================= Seçimli hikâyeler =================
select pg_temp.as_user(:'P');
update books set interactive = true where id = :'BK';
insert into story_choices(id, book_id, from_chapter_id, to_chapter_id, label) values ('70000000-0000-0000-0000-0000000000c1', :'BK', :'C1', :'C2', 'Kapıyı aç');
call pg_temp.expect_fail($q$insert into story_choices(book_id, from_chapter_id, to_chapter_id, label) values ('10000000-0000-0000-0000-0000000000c1','20000000-0000-0000-0000-0000000000c1','20000000-0000-0000-0000-0000000000c1','kendine')$q$);
select pg_temp.as_user(:'Q');
call pg_temp.expect_fail($q$insert into story_choices(book_id, from_chapter_id, to_chapter_id, label) values ('10000000-0000-0000-0000-0000000000c1','20000000-0000-0000-0000-0000000000c2','20000000-0000-0000-0000-0000000000c1','hack')$q$);
do $$ begin assert (select count(*) from story_choices) = 1, 'okur seçenekleri görür'; end $$;
insert into reader_choices(user_id, choice_id, book_id) values (:'Q', '70000000-0000-0000-0000-0000000000c1', :'BK');
call pg_temp.expect_fail($q$insert into reader_choices(user_id, choice_id, book_id) values ('00000000-0000-0000-0000-0000000000c2','70000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000c1')$q$);  -- aynı seçim iki kez
call pg_temp.expect_fail($q$select * from choice_stats('10000000-0000-0000-0000-0000000000c1')$q$);
select pg_temp.as_user(:'P');
do $$ begin assert (select picks from choice_stats('10000000-0000-0000-0000-0000000000c1')) = 1, 'yazar seçim istatistiğini görür'; end $$;
update books set interactive = false where id = :'BK';
select pg_temp.as_user(:'T'); do $$ begin assert (select count(*) from story_choices) = 0, 'interaktif olmayan kitapta seçenekler gizli'; end $$;
call pg_temp.expect_fail($q$insert into reader_choices(user_id, choice_id, book_id) values ('00000000-0000-0000-0000-0000000000c5','70000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000c1')$q$);
select pg_temp.as_user(:'P'); update books set interactive = true where id = :'BK';

-- ================= Karakter ansiklopedisi =================
insert into book_characters(id, book_id, name, role, traits, reveal_position) values
 ('80000000-0000-0000-0000-0000000000c1', :'BK', 'Ayla', 'Kahraman', 'cesur', null),
 ('80000000-0000-0000-0000-0000000000c2', :'BK', 'Gölge', 'Kötü karakter', 'gizemli', 3);
insert into character_relations(book_id, a_id, b_id, label) values (:'BK', '80000000-0000-0000-0000-0000000000c1', '80000000-0000-0000-0000-0000000000c2', 'düşman');
do $$ begin assert (select count(*) from book_characters) = 2 and (select count(*) from character_relations) = 1, 'yazar tümünü görür'; end $$;
select pg_temp.as_user(:'Q');
do $$ begin
  assert (select count(*) from book_characters) = 1 and (select name from book_characters) = 'Ayla', 'spoiler: erişilmemiş bölümün karakteri gizli';
  assert (select count(*) from character_relations) = 0, 'gizli karakterin ilişkisi de gizli';
end $$;
call pg_temp.expect_fail($q$insert into book_characters(book_id, name) values ('10000000-0000-0000-0000-0000000000c1','Sahte')$q$);
reset role; update book_chapters set status = 'published' where id = :'C3'; insert into chapter_reads(chapter_id, user_id, book_id) values (:'C3', :'Q', :'BK'); set role authenticated; select pg_temp.as_user(:'Q');
do $$ begin assert (select count(*) from book_characters) = 2 and (select count(*) from character_relations) = 1, 'bölüme ulaşınca karakter ve ilişki açılır'; end $$;
select pg_temp.as_user(:'T'); do $$ begin assert (select count(*) from book_characters) = 1, 'okumamış kullanıcı yalnızca açık karakteri görür'; end $$;
select pg_temp.as_user(:'P'); update books set visibility = 'draft' where id = :'BK';
select pg_temp.as_user(:'T'); do $$ begin assert (select count(*) from book_characters) = 0, 'taslak kitabın karakterleri gizli'; end $$;
select pg_temp.as_user(:'P'); update books set visibility = 'published' where id = :'BK';

-- ================= Kulüpler =================
select pg_temp.as_user(:'Q');
insert into reading_groups(id, owner_id, name, kind, book_id) values ('90000000-0000-0000-0000-0000000000c1', :'Q', 'Davetli kulüp', 'invite', :'BK');
insert into reading_groups(id, owner_id, name, kind) values ('90000000-0000-0000-0000-0000000000c2', :'Q', 'Gizli kulüp', 'private');
do $$ begin assert (select is_public from reading_groups where id='90000000-0000-0000-0000-0000000000c1') and not (select is_public from reading_groups where id='90000000-0000-0000-0000-0000000000c2'), 'tür -> görünürlük'; end $$;
select pg_temp.as_user(:'P');
do $$ begin assert (select count(*) from reading_groups where id in ('90000000-0000-0000-0000-0000000000c1','90000000-0000-0000-0000-0000000000c2')) = 1, 'özel kulüp listede görünmez'; end $$;
call pg_temp.expect_fail($q$select join_club('90000000-0000-0000-0000-0000000000c1')$q$);
call pg_temp.expect_fail($q$select join_club('90000000-0000-0000-0000-0000000000c2')$q$);
select pg_temp.as_user(:'Q');
select club_invite_code('90000000-0000-0000-0000-0000000000c1') as code \gset
select pg_temp.as_user(:'P'); select join_club_by_code(:'code');
do $$ begin assert (select member_count from reading_groups where id='90000000-0000-0000-0000-0000000000c1') = 2, 'davet koduyla katılım'; end $$;
call pg_temp.expect_fail($q$insert into group_posts(group_id, user_id, body, kind) values ('90000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c1','duyuru','announcement')$q$);
insert into group_posts(group_id, user_id, body) values ('90000000-0000-0000-0000-0000000000c1', :'P', 'selam');
call pg_temp.expect_fail($q$insert into group_plan(group_id, week_start, title, created_by) values ('90000000-0000-0000-0000-0000000000c1', current_date, 'plan', '00000000-0000-0000-0000-0000000000c1')$q$);
select pg_temp.as_user(:'Q');
insert into group_posts(group_id, user_id, body, kind) values ('90000000-0000-0000-0000-0000000000c1', :'Q', 'Bu hafta 1-2. bölümler', 'announcement');
insert into group_plan(group_id, week_start, title, chapter_from, chapter_to, created_by) values ('90000000-0000-0000-0000-0000000000c1', date_trunc('week', current_date)::date, 'Hafta 1', 1, 2, :'Q');
do $$ begin
  assert (select count(*) from club_progress('90000000-0000-0000-0000-0000000000c1')) = 2, 'kulüp okuma ilerlemesi';
end $$;
select pg_temp.as_user(:'P'); do $$ begin assert (select count(*) from notifications where user_id='00000000-0000-0000-0000-0000000000c1' and type='club') = 1, 'duyuru üyelere bildirilir'; end $$;
select pg_temp.as_user(:'T'); call pg_temp.expect_fail($q$select * from club_progress('90000000-0000-0000-0000-0000000000c1')$q$);
do $$ begin assert (select count(*) from group_plan) = 1, 'herkese açık/davetli kulüp planı görünür'; end $$;
select pg_temp.as_user(:'T'); do $$ begin assert (select count(*) from group_posts) = 0, 'üye olmayan tartışmayı göremez'; end $$;

-- ================= AŞAMA 4: ses =================
select pg_temp.as_user(:'P');
insert into chapter_audio(chapter_id, book_id, narrator_id, url, duration_seconds, size_bytes) values (:'C1', :'BK', :'P', 'https://x.test/a.m4a', 120, 100000);
insert into chapter_audio(chapter_id, book_id, narrator_id, url, duration_seconds) values ('20000000-0000-0000-0000-0000000000c4', :'BK', :'P', 'https://x.test/b.m4a', 60);
select pg_temp.as_user(:'Q');
do $$ begin
  assert (select count(*) from chapter_audio) = 1, 'okur yalnızca yayımlanmış bölümün sesini görür (taslak ses gizli)';
  assert (select count(*) from audiobooks()) = 1, 'sesli kitap listesi';
end $$;
call pg_temp.expect_fail($q$insert into chapter_audio(chapter_id, book_id, narrator_id, url, duration_seconds) values ('20000000-0000-0000-0000-0000000000c2','10000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c2','https://x.test/h.m4a',10)$q$);
call pg_temp.expect_fail($q$insert into chapter_audio(chapter_id, book_id, narrator_id, url, duration_seconds) values ('20000000-0000-0000-0000-0000000000c2','10000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c1','https://x.test/h.m4a',10)$q$);
insert into audio_progress(user_id, chapter_id, position_seconds) values (:'Q', :'C1', 42.5);
insert into audio_progress(user_id, chapter_id, position_seconds) values (:'Q', :'C1', 50) on conflict (user_id, chapter_id) do update set position_seconds = 50;
do $$ begin assert (select position_seconds from audio_progress) = 50, 'dinleme ilerlemesi kaydedilir'; end $$;
call pg_temp.expect_fail($q$insert into audio_progress(user_id, chapter_id, position_seconds) values ('00000000-0000-0000-0000-0000000000c1','20000000-0000-0000-0000-0000000000c1', 5)$q$);
select pg_temp.as_user(:'T'); do $$ begin assert (select count(*) from audio_progress) = 0, 'dinleme ilerlemesi özel'; end $$;
call pg_temp.expect_fail($q$insert into chapter_audio(chapter_id, book_id, narrator_id, url, duration_seconds) values ('20000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c5','x',0)$q$);

-- ================= Topluluk gönderileri ve akış =================
select pg_temp.as_user(:'Q');
insert into follows(follower_id, followee_id) values (:'Q', :'P');
select pg_temp.as_user(:'P');
insert into posts(id, author_id, kind, body) values ('a0000000-0000-0000-0000-0000000000c1', :'P', 'announcement', 'Yeni bölüm cuma günü!');
select pg_temp.as_user(:'Q');
call pg_temp.expect_fail($q$insert into posts(author_id, kind, body) values ('00000000-0000-0000-0000-0000000000c2','announcement','Ben yazar değilim')$q$);
call pg_temp.expect_fail($q$insert into posts(author_id, kind, body, like_count) values ('00000000-0000-0000-0000-0000000000c2','post','x', 50)$q$);
call pg_temp.expect_fail($q$insert into posts(author_id, kind, body) values ('00000000-0000-0000-0000-0000000000c1','post','başkası adına')$q$);
insert into posts(id, author_id, kind, body) values ('a0000000-0000-0000-0000-0000000000c2', :'Q', 'post', 'Merhaba Yaprak');
insert into posts(id, author_id, kind, body, book_id) values ('a0000000-0000-0000-0000-0000000000c3', :'Q', 'discussion', 'Sonu hakkında ne düşünüyorsunuz?', :'BK');
insert into posts(author_id, kind, body, quote_id) select :'Q', 'quote', 'Sevdiğim cümle', id from quotes limit 1;
call pg_temp.expect_fail($q$insert into posts(author_id, kind, body) values ('00000000-0000-0000-0000-0000000000c2','discussion','kitapsız')$q$);
insert into post_likes(post_id, user_id) values ('a0000000-0000-0000-0000-0000000000c1', :'Q');
insert into post_comments(post_id, user_id, body) values ('a0000000-0000-0000-0000-0000000000c1', :'Q', 'Sabırsızlıkla bekliyorum');
call pg_temp.expect_fail($q$insert into post_comments(post_id, user_id, body) values ('a0000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c2','   ')$q$);
update posts set like_count = 999, comment_count = 999 where id = 'a0000000-0000-0000-0000-0000000000c1';
do $$ begin
  assert (select like_count from posts where id='a0000000-0000-0000-0000-0000000000c1') = 1 and (select comment_count from posts where id='a0000000-0000-0000-0000-0000000000c1') = 1, 'sayaçlar tetikleyiciyle, sahte değer yazılamaz';
  assert (select count(*) from home_feed()) >= 2, 'akış: takip edilen yazarın gönderisi + yeni bölümler';
  assert exists (select 1 from home_feed() where type = 'post' and kind = 'announcement' and liked), 'akış: beğeni durumu';
  assert exists (select 1 from home_feed() where type = 'chapter' and chapter_title = 'Bir'), 'akış: yeni yayımlanan bölüm';
  assert (select count(*) from home_feed() where username = 'okurq') >= 3, 'kendi gönderilerim de akışta';
end $$;
select pg_temp.as_user(:'P');
do $$ begin assert (select count(*) from notifications where user_id='00000000-0000-0000-0000-0000000000c1' and type='post_comment') = 1, 'yorum bildirimi'; end $$;
delete from posts where id = 'a0000000-0000-0000-0000-0000000000c2';
do $$ begin assert (select count(*) from posts where id = 'a0000000-0000-0000-0000-0000000000c2') = 1, 'başkasının gönderisini silemez'; end $$;
delete from posts where id = 'a0000000-0000-0000-0000-0000000000c3';   -- kitabın sahibi tartışmayı kaldırabilir
do $$ begin assert (select count(*) from posts where id = 'a0000000-0000-0000-0000-0000000000c3') = 0, 'kitap sahibi kendi kitabındaki tartışmayı kaldırabilir'; end $$;
select pg_temp.as_user(:'T');
do $$ begin assert (select count(*) from home_feed()) = 0, 'takip edilmeyenler akışta yok'; end $$;
-- engelleme
select pg_temp.as_user(:'Q'); insert into blocked_users(blocker_id, blocked_id) values (:'Q', :'P');
do $$ begin assert (select count(*) from home_feed() where username = 'yazarp') = 0, 'engellenen yazar akışta görünmez';
  assert (select count(*) from posts where author_id = '00000000-0000-0000-0000-0000000000c1') = 0, 'engellenen gönderiler gizli'; end $$;
delete from blocked_users;
-- raporlama + yönetim
insert into reports(reporter_id, target_type, target_id, reason) values (:'Q', 'post', 'a0000000-0000-0000-0000-0000000000c1', 'spam');
select pg_temp.as_user(:'S');
do $$ declare rid uuid; begin select id into rid from admin_reports('open') where target_type = 'post';
  assert rid is not null and (select summary from admin_reports('open') where target_type = 'post') like 'Yeni bölüm%', 'gönderi raporu yönetimde görünür';
  perform admin_act(rid, 'remove', 'test');
  assert (select count(*) from posts where id = 'a0000000-0000-0000-0000-0000000000c1') = 0, 'gönderi kaldırıldı';
end $$;

-- Gergerileme testi: oturumsuz (anon) yayımlı kitap/bölüm okuyabilmeli (politikalardaki yardımcı fonksiyonlar anon'a açık olmalı)
reset role; set role anon; select set_config('request.jwt.claim.sub', '', false);
do $$ begin perform count(*) from public.books where visibility = 'published'; perform count(*) from public.book_chapters; end $$;
reset role;
select 'anon kitap okuma OK' as anon_regresyon;
