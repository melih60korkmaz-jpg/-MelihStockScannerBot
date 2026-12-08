-- Yaprak 2.0 / Aşama 2: yazar akademisi, ortak yazarlık, yarışmalar
-- ===================== Yazar Akademisi =====================
create table public.academy_lessons (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  title text not null check (char_length(title) between 3 and 120),
  summary text not null check (char_length(summary) <= 300),
  body text not null check (char_length(body) between 20 and 12000),
  exercise text check (char_length(exercise) <= 2000),
  minutes int not null default 5 check (minutes between 1 and 60),
  sort int not null default 0,
  author_id uuid references public.profiles(id) on delete set null,   -- ileride deneyimli yazarlar ders ekleyebilsin
  published boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.academy_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.academy_lessons(id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create index idx_academy_lessons_author on public.academy_lessons(author_id);
create index idx_academy_progress_lesson on public.academy_progress(lesson_id);
alter table public.academy_lessons enable row level security;
alter table public.academy_progress enable row level security;
create policy al_read on public.academy_lessons for select using (published or public.is_staff());
create policy al_write on public.academy_lessons for all using (public.is_staff()) with check (public.is_staff());
create policy ap_all on public.academy_progress for all using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from academy_lessons l where l.id = lesson_id and l.published));

insert into public.academy_lessons(slug, title, summary, body, exercise, minutes, sort) values
('romana-giris','Roman yazmaya giriş','Bir fikirden ilk taslağa giden en kısa yol.',
$b$Bir roman, bir soruya verilen uzun bir cevaptır. "Ya şöyle olsaydı?" sorusunu bul: Ya bir kasaba haritadan silinseydi? Ya iki kardeş aynı mektubu bulsaydı?

Üç şey yeterli: kimin hikâyesi (ana karakter), o ne istiyor (arzu) ve onu ne engelliyor (engel). Gerisi yazarken gelir.

Her gün az ama düzenli yaz. 300 kelimelik bir günlük hedef bile bir ayda kısa bir romanın iskeletini çıkarır. İlk taslak mükemmel olmak zorunda değil; yalnızca bitmek zorunda. Düzeltmeyi ikinci turda yaparsın.

Yaprak'ta bölümleri taslak olarak kaydedip hazır olduğunda yayımlayabilir, otomatik kaydedilen sürümlere geri dönebilirsin.$b$,
'Kitabının fikrini tek cümleyle yaz: "[Karakter], [arzu] ister ama [engel] yüzünden bunu başaramaz." Sonra ilk sahneyi 200 kelimeyle yaz.',6,1),
('karakter-olusturma','Karakter oluşturma','İnandırıcı karakterler arzuları ve çelişkileriyle yaşar.',
$b$İyi bir karakter bir özellik listesi değildir; bir karar verme biçimidir. Karakterinin üç şeyini bil: neyi çok istiyor, neden korkuyor, kendine hangi yalanı söylüyor.

Çelişki canlılık verir: cesur ama sevdiklerine karşı çekingen biri, düzenli ama duygularında dağınık biri. Karakter, hikâye boyunca bu yalanla yüzleşirse okur onunla birlikte değişir.

Yan karakterlerin de bir amacı olsun. Bir karakter yalnızca ana karaktere yardım etmek için varsa, okur bunu hisseder.

Karakter Ansiklopedisi bölümünü kullanarak bilgileri düzenli tut; spoiler vermemek için görünürlüğü belirli bir bölümden sonrasına ayarlayabilirsin.$b$,
'Karakterin için: en büyük arzusu, en büyük korkusu ve kendine söylediği yalan. Her biri için bir cümle yaz.',7,2),
('olay-orgusu','Olay örgüsü kurma','Başlangıç, kırılma, doruk ve çözüm: hikâyenin iskeleti.',
$b$Klasik yapı basittir ve işe yarar: durum tanıtılır, bir olay dengeyi bozar, karakter çözmeye çalışır ama işler zorlaşır, doruk noktasında büyük bir karar verilir, sonunda yeni bir denge kurulur.

Her sahneyi şu soruyla sına: Bu sahnede bir şey değişti mi? Değişmiyorsa çıkar ya da birleştir.

Nedensellik bağı kur: "ve sonra" değil, "bu yüzden" ya da "ama" ile ilerle. Olaylar birbirini doğurursa okur sayfayı çevirmeye devam eder.

Seçimli hikâyelerde aynı iskeleti dallara ayırırsın; her karar noktasının sonucu belirgin olsun.$b$,
'Hikâyeni beş cümleyle özetle: durum, bozan olay, zorlaşma, doruk, çözüm.',8,3),
('diyalog','Diyalog yazma','Gerçek gibi konuşan, hikâyeyi ilerleten diyaloglar.',
$b$Diyalog sohbeti kopyalamak değildir; sohbetin işe yarayan hâlidir. Her diyaloğun bir amacı olsun: bilgi vermek, çatışma yaratmak ya da karakteri göstermek.

İnsanlar söylemek istediklerini çoğu zaman dolaylı söyler. "Beni seviyor musun?" yerine "Bu akşam yine geç mi geleceksin?" daha gerçek duyulur.

Konuşana özgü ses ver: biri kısa cümleler kurar, biri uzun anlatır. Etiketleri sade tut: "dedi" çoğu zaman yeterlidir.

Okuyucunun gözünü yormamak için uzun konuşmaları hareketlerle böl.$b$,
'İki karakterin bir sırrı saklayarak konuştuğu 10 satırlık bir diyalog yaz; sırrı doğrudan söyleme.',6,4),
('tempo','Hikâye temposu','Ne zaman hızlanacağını, ne zaman yavaşlayacağını bil.',
$b$Tempo, okurun hissettiği hızdır. Kısa cümleler ve kısa paragraflar hızlandırır; betimleme ve iç ses yavaşlatır.

Aksiyon sahnelerinde ayrıntıyı azalt, duygusal sahnelerde zamanı genişlet. Sürekli yüksek tempo yorar, sürekli düşük tempo sıkar; ikisini dengele.

Bir bölümün ilk paragrafında okuru içeri çek, son paragrafında bir soru ya da gerilim bırak. Bölüm uzunluklarını birbirine yakın tut; mobilde 800-1800 kelime rahat okunur.$b$,
'Bir sahneyi önce 100 kelimeyle, sonra 300 kelimeyle yaz. Hangisi sahnenin duygusuna uyuyor?',5,5),
('bolum-sonlari','Bölüm sonlarını etkili hazırlama','Okuru bir sonraki bölüme taşıyan bitişler.',
$b$Güçlü bir bölüm sonu üç şekilde olabilir: cevaplanmamış bir soru, bir sürpriz ya da duygusal bir kırılma. Hepsinde ortak olan, okurda "sonra ne olacak?" hissi bırakmasıdır.

Her bölümü bir ipucu veya bir kapıyla bitirmek zorunda değilsin; bazen sessiz bir bitiş de etkilidir. Ama bölümün sonunda hikâye bir adım ilerlemiş olsun.

Yaprak'ta bölümleri zamanlayarak yayımlayabilirsin; düzenli yayın takvimi okurun geri dönmesini kolaylaştırır.$b$,
'Son yazdığın bölümün son paragrafını üç farklı şekilde yaz: soru, sürpriz, duygu.',5,6),
('duzenleme','Düzenleme ve yazım','İlk taslaktan yayımlanabilir metne.',
$b$Yazarken düzeltme yapma; bitirdikten sonra bir gün bekle. Sonra üç turda oku: önce yapı (sahneler yerinde mi?), sonra anlatım (gereksiz sözcükler, tekrarlar), son olarak yazım ve noktalama.

Sesli oku: kulağın takıldığı yerde metin de takılır. Yaprak'ın sesli okuma özelliğiyle kendi bölümünü dinleyebilirsin.

Gereksiz zarfları ve "çok", "bir şekilde" gibi dolguları ayıkla. Aynı sözcüğü yakın cümlelerde tekrar etme. Büyük/küçük harf, "de/da" ayrımı ve noktalama gibi temel yazım hatalarını yayından önce kontrol et.$b$,
'Bir bölümünü sesli oku ve takıldığın üç yeri işaretleyip düzelt.',6,7),
('okuyucu-kitlesi','Okuyucu kitlesi oluşturma','İlk okurlarını bul ve tut.',
$b$Okuyucu kitlesi düzenlilikle büyür. Belirli günlerde yeni bölüm yayımla, yorumlara içtenlikle cevap ver, okurların fikirlerini bölüm sonlarında karşıla.

Doğru kategori ve etiketleri seç; okurlar seni aramayla bulur. Kapak ve açıklama ilk izlenimdir: açıklamanın ilk iki cümlesi merak uyandırsın.

Yazar duyuruları ve kitap tartışmaları ile okurlarınla konuş. Okuma kulübü kurarak bir kitabı birlikte okuyabilirsin.$b$,
'Kitabın için 2 cümlelik, merak uyandıran bir açıklama yaz ve 5 etiket seç.',5,8),
('kitap-tanitimi','Kitap tanıtımı','Kitabını doğru insanlara göstermenin yolları.',
$b$Tanıtım, kitabını hikâyenin sevenlerine ulaştırmaktır; herkese ulaştırmak değil. Kitabının kimin için olduğunu belirle.

Etkili araçlar: çarpıcı bir alıntıyı Alıntı Stüdyosu ile kart yapıp paylaşmak, kapak tasarım stüdyosuyla özgün bir kapak hazırlamak, yarışmalara katılmak, profilindeki bahçeni sergilemek.

Spam yapma: aynı mesajı herkese göndermek güven kaybettirir. Dürüst ve samimi ol.$b$,
'Kitabından 200 karakteri geçmeyen en etkileyici alıntıyı seç ve bir paylaşım kartı hazırla.',5,9);

-- ===================== Ortak yazarlık =====================
create table public.book_collaborators (
  book_id uuid not null references public.books(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'invited' check (status in ('invited','accepted','declined')),
  scope text not null default 'assigned' check (scope in ('all','assigned')),
  invited_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (book_id, user_id)
);
create table public.chapter_assignees (
  chapter_id uuid not null references public.book_chapters(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (chapter_id, user_id)
);
create index idx_bc_user on public.book_collaborators(user_id);
create index idx_bc_invited_by on public.book_collaborators(invited_by);
create index idx_ca_user on public.chapter_assignees(user_id);
alter table public.book_chapters add column if not exists last_editor_id uuid references public.profiles(id) on delete set null;
alter table public.chapter_versions add column if not exists editor_id uuid references public.profiles(id) on delete set null;
create index idx_chapters_last_editor on public.book_chapters(last_editor_id);
create index idx_cv_editor on public.chapter_versions(editor_id);
alter table public.book_collaborators enable row level security;
alter table public.chapter_assignees enable row level security;

create or replace function public.book_owner(b uuid) returns uuid language sql stable security definer set search_path = public as $$ select author_id from books where id = b $$;
create or replace function public.is_collab(b uuid, u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from book_collaborators where book_id = b and user_id = u and status = 'accepted') $$;
create or replace function public.can_edit_chapter(c uuid, u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from book_chapters ch join books b on b.id = ch.book_id where ch.id = c and b.author_id = u)
      or exists (select 1 from book_chapters ch join book_collaborators bc on bc.book_id = ch.book_id and bc.user_id = u and bc.status = 'accepted'
                 where ch.id = c and (bc.scope = 'all' or exists (select 1 from chapter_assignees a where a.chapter_id = c and a.user_id = u))) $$;
create or replace function public.collab_count(b uuid) returns int language sql stable security definer set search_path = public as $$ select count(*)::int from book_collaborators where book_id = b $$;
create or replace function public.is_collab_all(b uuid, u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from book_collaborators where book_id = b and user_id = u and status = 'accepted' and scope = 'all') $$;
revoke execute on function public.book_owner(uuid), public.is_collab(uuid, uuid), public.can_edit_chapter(uuid, uuid), public.collab_count(uuid), public.is_collab_all(uuid, uuid) from public, anon;
grant execute on function public.book_owner(uuid), public.is_collab(uuid, uuid), public.can_edit_chapter(uuid, uuid), public.collab_count(uuid), public.is_collab_all(uuid, uuid) to authenticated;

create policy bc_read on public.book_collaborators for select using (
  user_id = auth.uid() or public.book_owner(book_id) = auth.uid() or public.is_collab(book_id, auth.uid())
  or (status = 'accepted' and exists (select 1 from books b where b.id = book_id and b.visibility = 'published')));
create policy bc_ins on public.book_collaborators for insert with check (
  public.book_owner(book_id) = auth.uid() and invited_by = auth.uid() and status = 'invited' and user_id <> auth.uid()
  and not exists (select 1 from blocked_users x where (x.blocker_id = user_id and x.blocked_id = auth.uid()) or (x.blocker_id = auth.uid() and x.blocked_id = user_id))
  and public.collab_count(book_id) < 8);
create policy bc_upd on public.book_collaborators for update using (user_id = auth.uid() or public.book_owner(book_id) = auth.uid())
  with check (user_id = auth.uid() or public.book_owner(book_id) = auth.uid());
create policy bc_del on public.book_collaborators for delete using (user_id = auth.uid() or public.book_owner(book_id) = auth.uid());
create policy ca_read on public.chapter_assignees for select using (user_id = auth.uid() or exists (select 1 from book_chapters c where c.id = chapter_id and (public.book_owner(c.book_id) = auth.uid() or public.is_collab(c.book_id, auth.uid()))));
create policy ca_write on public.chapter_assignees for all using (exists (select 1 from book_chapters c where c.id = chapter_id and public.book_owner(c.book_id) = auth.uid()))
  with check (exists (select 1 from book_chapters c where c.id = chapter_id and public.book_owner(c.book_id) = auth.uid() and public.is_collab(c.book_id, user_id)));

-- Davetli yalnızca kendi durumunu (kabul/ret), sahip yalnızca kapsamı değiştirebilir
create or replace function public.collab_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid := public.book_owner(new.book_id);
begin
  if new.book_id <> old.book_id or new.user_id <> old.user_id or new.invited_by <> old.invited_by then raise exception 'Bu alanlar değiştirilemez.'; end if;
  if auth.uid() = owner then
    if new.status is distinct from old.status then raise exception 'Davet durumunu yalnızca davetli değiştirebilir.'; end if;
  elsif auth.uid() = old.user_id then
    if new.scope is distinct from old.scope then raise exception 'Kapsamı yalnızca kitap sahibi değiştirebilir.'; end if;
    if old.status <> 'invited' or new.status not in ('accepted','declined') then raise exception 'Geçersiz durum değişikliği.'; end if;
  else raise exception 'Yetkin yok.'; end if;
  return new;
end $$;
create trigger collab_guard_trg before update on public.book_collaborators for each row execute function public.collab_guard();
create or replace function public.collab_notify() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then insert into notifications(user_id, actor_id, type, book_id) values (new.user_id, new.invited_by, 'collab', new.book_id);
  elsif new.status = 'accepted' and old.status = 'invited' then insert into notifications(user_id, actor_id, type, book_id) values (new.invited_by, new.user_id, 'collab', new.book_id);
  end if;
  return null;
end $$;
create trigger collab_notify_trg after insert or update on public.book_collaborators for each row execute function public.collab_notify();
-- Atanmış bölümden çıkar: kabul edilen ortak yazar ayrılırsa atamalar silinir
create or replace function public.collab_cleanup() returns trigger language plpgsql security definer set search_path = public as $$
begin delete from chapter_assignees a using book_chapters c where a.chapter_id = c.id and c.book_id = old.book_id and a.user_id = old.user_id; return null; end $$;
create trigger collab_cleanup_trg after delete on public.book_collaborators for each row execute function public.collab_cleanup();
revoke execute on function public.collab_guard(), public.collab_notify(), public.collab_cleanup() from public, anon, authenticated;

-- Kitap ve bölüm erişimi: kabul edilen ortak yazarlar taslakları görür; yalnızca yetkili bölümü düzenler
create policy books_collab_read on public.books for select using (public.is_collab(id, auth.uid()));
create policy ch_collab_read on public.book_chapters for select using (public.is_collab(book_id, auth.uid()));
create policy ch_collab_upd on public.book_chapters for update using (public.can_edit_chapter(id, auth.uid())) with check (public.can_edit_chapter(id, auth.uid()));
create policy ch_collab_ins on public.book_chapters for insert with check (public.is_collab_all(book_id, auth.uid()));
create policy chv_collab_read on public.chapter_versions for select using (exists (select 1 from book_chapters c where c.id = chapter_id and public.is_collab(c.book_id, auth.uid())));

-- Ortak yazar yalnızca içerik (başlık/metin) yazar; yayın, sıra ve zamanlama kitap sahibine aittir
create or replace function public.chapter_collab_guard() returns trigger language plpgsql set search_path = public as $$
declare owner uuid := public.book_owner(new.book_id);
begin
  if current_user in ('anon','authenticated') and auth.uid() is distinct from owner then
    if tg_op = 'INSERT' then new.status := 'draft'; new.published_at := null; new.scheduled_at := null;
    else new.status := old.status; new.published_at := old.published_at; new.scheduled_at := old.scheduled_at; new.position := old.position; end if;
  end if;
  if tg_op = 'INSERT' or new.content is distinct from old.content or new.title is distinct from old.title then new.last_editor_id := auth.uid(); end if;
  return new;
end $$;
create trigger chapters_collab_guard before insert or update on public.book_chapters for each row execute function public.chapter_collab_guard();
revoke execute on function public.chapter_collab_guard() from public, anon, authenticated;

-- Sürüm geçmişi: eski metni kimin yazdığını sakla
create or replace function public.chapter_after() returns trigger language plpgsql security definer set search_path = public as $$
declare b books%rowtype; was_pub boolean;
begin
  select * into b from books where id = coalesce(new.book_id, old.book_id);
  update books set chapter_count = (select count(*) from book_chapters where book_id = b.id and status='published') where id = b.id;
  if tg_op <> 'DELETE' then
    was_pub := (tg_op = 'UPDATE' and old.status = 'published');
    if new.status = 'published' and not was_pub and b.visibility = 'published' then
      insert into notifications(user_id, actor_id, type, book_id, chapter_id)
        select follower_id, b.author_id, 'new_chapter', b.id, new.id from follows where followee_id = b.author_id;
    end if;
    if tg_op = 'UPDATE' and new.content is distinct from old.content and old.content <> '' then
      insert into chapter_versions(chapter_id, title, content, editor_id) values (new.id, old.title, old.content, coalesce(old.last_editor_id, b.author_id));
    end if;
  end if;
  return null;
end $$;

-- Sahibin katkı özeti: ortak yazar başına yazılan sürüm sayısı + son düzenlenen bölümler
create or replace function public.book_contributions(p_book uuid) returns table (user_id uuid, username text, chapters_edited bigint, versions bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not (public.book_owner(p_book) = auth.uid() or public.is_collab(p_book, auth.uid())) then raise exception 'Yetkin yok.'; end if;
  return query
  select p.id, p.username, (select count(*) from book_chapters c where c.book_id = p_book and c.last_editor_id = p.id),
         (select count(*) from chapter_versions v join book_chapters c on c.id = v.chapter_id where c.book_id = p_book and v.editor_id = p.id)
  from profiles p where p.id = public.book_owner(p_book) or public.is_collab(p_book, p.id) order by 3 desc;
end $$;
grant execute on function public.book_contributions(uuid) to authenticated;

-- ===================== Yarışmalar =====================
create table public.contests (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('author_of_month','book_of_week','best_new_author','best_fantasy','best_romance','best_crime','readers_choice')),
  title text not null check (char_length(title) between 3 and 100),
  description text not null default '' check (char_length(description) <= 1000),
  rules text not null default '' check (char_length(rules) <= 3000),
  category_id int references public.book_categories(id),
  min_chapters int not null default 1 check (min_chapters between 1 and 100),
  editor_weight int not null default 50 check (editor_weight between 0 and 100),
  starts_at timestamptz not null,
  entries_close_at timestamptz not null,
  voting_ends_at timestamptz not null,
  announced boolean not null default false,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (starts_at < entries_close_at and entries_close_at <= voting_ends_at)
);
create table public.contest_entries (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.contests(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  statement text check (char_length(statement) <= 300),
  editor_score int check (editor_score between 0 and 100),
  editor_note text check (char_length(editor_note) <= 500),
  created_at timestamptz not null default now(),
  unique (contest_id, author_id), unique (contest_id, book_id)
);
create table public.contest_votes (
  contest_id uuid not null references public.contests(id) on delete cascade,
  voter_id uuid not null references public.profiles(id) on delete cascade,
  entry_id uuid not null references public.contest_entries(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (contest_id, voter_id)
);
create index idx_contests_created_by on public.contests(created_by);
create index idx_contests_category on public.contests(category_id);
create index idx_ce_book on public.contest_entries(book_id);
create index idx_ce_author on public.contest_entries(author_id);
create index idx_cvotes_entry on public.contest_votes(entry_id);
create index idx_cvotes_voter on public.contest_votes(voter_id);
alter table public.contests enable row level security; alter table public.contest_entries enable row level security; alter table public.contest_votes enable row level security;

create or replace function public.contest_phase(c public.contests) returns text language sql stable as $$
  select case when now() < c.starts_at then 'upcoming' when now() < c.entries_close_at then 'entries' when now() < c.voting_ends_at then 'voting' else 'ended' end $$;
create policy c_read on public.contests for select using (true);
create policy c_staff on public.contests for all using (public.is_staff()) with check (public.is_staff() and created_by = auth.uid());
create policy ce_read on public.contest_entries for select using (exists (select 1 from books b where b.id = book_id and b.visibility = 'published') or author_id = auth.uid() or public.is_staff());
create policy ce_ins on public.contest_entries for insert with check (
  author_id = auth.uid() and editor_score is null and editor_note is null
  and exists (select 1 from contests c join books b on b.id = book_id where c.id = contest_id and public.contest_phase(c) = 'entries'
      and b.author_id = auth.uid() and b.visibility = 'published' and b.chapter_count >= c.min_chapters and (c.category_id is null or b.category_id = c.category_id)
      and not exists (select 1 from profiles where id = auth.uid() and suspended)));
create policy ce_del on public.contest_entries for delete using (author_id = auth.uid() and exists (select 1 from contests c where c.id = contest_id and public.contest_phase(c) in ('entries','upcoming')));
create policy ce_staff_upd on public.contest_entries for update using (public.is_staff() and exists (select 1 from contests c where c.id = contest_id and not c.announced))
  with check (public.is_staff());
create policy cv_own on public.contest_votes for select using (voter_id = auth.uid());   -- yazma yalnızca cast_vote()

create or replace function public.entry_guard() returns trigger language plpgsql as $$
begin
  if current_user in ('anon','authenticated') and not public.is_staff() then
    new.editor_score := old.editor_score; new.editor_note := old.editor_note;
  end if;
  if new.contest_id <> old.contest_id or new.book_id <> old.book_id or new.author_id <> old.author_id then raise exception 'Bu alanlar değiştirilemez.'; end if;
  return new;
end $$;
create trigger entry_guard_trg before update on public.contest_entries for each row execute function public.entry_guard();
revoke execute on function public.entry_guard() from public, anon, authenticated;

create or replace function public.cast_vote(p_entry uuid) returns void language plpgsql security definer set search_path = public as $$
declare e contest_entries%rowtype; c contests%rowtype; me uuid := auth.uid();
begin
  if me is null then raise exception 'oturum gerekli'; end if;
  select * into e from contest_entries where id = p_entry; if not found then raise exception 'Başvuru bulunamadı.'; end if;
  select * into c from contests where id = e.contest_id;
  if public.contest_phase(c) <> 'voting' then raise exception 'Oylama şu anda açık değil.'; end if;
  if exists (select 1 from profiles where id = me and suspended) then raise exception 'Hesabın kısıtlı.'; end if;
  if e.author_id = me or public.is_collab(e.book_id, me) then raise exception 'Kendi kitabına oy veremezsin.'; end if;
  if public.is_blocked_pair(me, e.author_id) then raise exception 'Bu başvuruya oy veremezsin.'; end if;
  -- manipülasyon önlemi: yalnızca kitabı gerçekten okumuş hesaplar oy verebilir; her yarışmada tek oy
  if not exists (select 1 from chapter_reads r where r.user_id = me and r.book_id = e.book_id) then raise exception 'Oy vermek için kitabı okumuş olmalısın.'; end if;
  insert into contest_votes(contest_id, voter_id, entry_id) values (c.id, me, p_entry)
    on conflict (contest_id, voter_id) do update set entry_id = excluded.entry_id, created_at = now();
end $$;
create or replace function public.my_vote(p_contest uuid) returns uuid language sql stable security definer set search_path = public as $$
  select entry_id from contest_votes where contest_id = p_contest and voter_id = auth.uid() $$;

create or replace function public.contest_results(p_contest uuid)
returns table (entry_id uuid, book_id uuid, title text, author text, author_id uuid, statement text, votes bigint, editor_score int, editor_note text, final_score numeric, rank bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare c contests%rowtype; show boolean;
begin
  select * into c from contests where id = p_contest; if not found then raise exception 'Yarışma bulunamadı.'; end if;
  show := c.announced or public.is_staff();
  return query
  with v as (select e.id, e.book_id, e.author_id, e.statement, e.editor_score, e.editor_note, (select count(*) from contest_votes x where x.entry_id = e.id) votes
             from contest_entries e where e.contest_id = p_contest),
  mx as (select greatest(max(votes), 1) m from v),
  sc as (select v.*, (v.votes::numeric / (select m from mx) * 100) * (100 - c.editor_weight) / 100.0 + coalesce(v.editor_score, 0) * c.editor_weight / 100.0 as fs from v)
  select sc.id, sc.book_id, b.title, p.username, sc.author_id, sc.statement,
         case when show then sc.votes end, case when show then sc.editor_score end, case when show then sc.editor_note end,
         case when show then round(sc.fs, 2) end, case when show then rank() over (order by sc.fs desc, sc.votes desc) end
  from sc join books b on b.id = sc.book_id join profiles p on p.id = sc.author_id
  order by case when show then sc.fs end desc nulls last, b.title;
end $$;

create or replace function public.contest_announce(p_contest uuid) returns void language plpgsql security definer set search_path = public as $$
declare c contests%rowtype; r record;
begin
  perform public.require_staff();
  select * into c from contests where id = p_contest; if not found then raise exception 'Yarışma bulunamadı.'; end if;
  if public.contest_phase(c) <> 'ended' then raise exception 'Yarışma henüz bitmedi.'; end if;
  if c.announced then raise exception 'Sonuçlar zaten açıklandı.'; end if;
  update contests set announced = true where id = p_contest;
  for r in select * from public.contest_results(p_contest) where rank <= 3 loop
    insert into notifications(user_id, type, book_id, ref_id) values (r.author_id, 'contest', r.book_id, p_contest);
  end loop;
  perform public.admin_log_action('contest_announce', 'contest', p_contest, c.title);
end $$;
revoke execute on function public.cast_vote(uuid), public.my_vote(uuid), public.contest_results(uuid), public.contest_announce(uuid), public.contest_phase(public.contests) from public, anon;
grant execute on function public.cast_vote(uuid), public.my_vote(uuid), public.contest_results(uuid), public.contest_announce(uuid), public.contest_phase(public.contests) to authenticated;

-- ===================== Rozetler (tüm tablolar hazır) =====================
create or replace function public.award_badges() returns setof text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); k text; reads bigint; st int; secs bigint; lessons bigint;
begin
  if me is null then return; end if;
  select coalesce(sum(read_count), 0) into reads from books where author_id = me;
  st := greatest(public.reader_streak(me), public.longest_streak(me));
  select coalesce(sum(seconds), 0) into secs from reading_days where user_id = me;
  select count(*) into lessons from academy_lessons where published;
  for k in
    select key from (values
      ('first_book', exists (select 1 from books where author_id = me and visibility = 'published')),
      ('first_chapter', exists (select 1 from book_chapters c join books b on b.id = c.book_id where b.author_id = me and c.status = 'published')),
      ('reads_100', reads >= 100), ('reads_1000', reads >= 1000), ('reads_10000', reads >= 10000),
      ('followers_100', (select count(*) from follows where followee_id = me) >= 100),
      ('active_writer', (select count(*) from book_chapters c join books b on b.id = c.book_id where b.author_id = me and c.status = 'published' and c.published_at > now() - interval '30 days') >= 10),
      ('club_founder', exists (select 1 from reading_groups where owner_id = me)),
      ('first_finish', exists (select 1 from reading_progress where user_id = me and completed)),
      ('regular_reader', st >= 7), ('streak_3', st >= 3), ('streak_30', st >= 30), ('streak_100', st >= 100), ('streak_365', st >= 365),
      ('finished_10', (select count(*) from reading_progress where user_id = me and completed) >= 10),
      ('read_10h', secs >= 36000), ('read_100h', secs >= 360000),
      ('chapters_100', (select count(*) from chapter_reads where user_id = me) >= 100),
      ('first_quote', exists (select 1 from quotes where user_id = me)),
      ('academy_grad', lessons > 0 and (select count(*) from academy_progress where user_id = me) >= lessons),
      ('co_author', exists (select 1 from book_collaborators where user_id = me and status = 'accepted')),
      ('contest_entry', exists (select 1 from contest_entries where author_id = me))
    ) v(key, ok) where ok
  loop
    insert into user_badges(user_id, badge_key) values (me, k) on conflict do nothing;
    if found then insert into notifications(user_id, type, badge_key) values (me, 'badge', k); return next k; end if;
  end loop;
end $$;
grant execute on function public.award_badges() to authenticated;
-- Yalnızca bu migration'ın tablolarına izin (sütun bazlı gizlilik yetkilerini ezmemek için 'all tables' kullanılmaz)
grant select, insert, update, delete on public.academy_lessons, public.academy_progress, public.book_collaborators, public.chapter_assignees, public.contests, public.contest_entries, public.contest_votes to authenticated;
revoke insert, update, delete on public.academy_lessons, public.academy_progress, public.book_collaborators, public.chapter_assignees, public.contests, public.contest_entries, public.contest_votes from anon;
