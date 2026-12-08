// Aşama 1 gerçek Supabase doğrulaması. ORTAM: gerçek Supabase projesi (.env), yayımlanabilir (anon) anahtar, her çalıştırmada YENİ test hesapları.
// service_role kullanılmaz; mevcut kullanıcı verisine dokunulmaz. Çıktı: kategori bazlı rapor tablosu.
import { createClient } from '@supabase/supabase-js';
const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const mk = (u = url) => createClient(u, key, { auth: { persistSession: false } });
const run = Date.now().toString(36);
const cats = {}; const fails = [];
let cur = '';
const cat = (n) => { cur = n; cats[n] ??= { p: 0, f: 0 }; };
const ck = (name, cond, extra = '') => { cats[cur][cond ? 'p' : 'f']++; console.log(`${cond ? 'OK  ' : 'FAIL'} [${cur}] ${name}${cond ? '' : ' → ' + extra}`); if (!cond) fails.push(`[${cur}] ${name}: ${extra}`); };
const pw = 'Test-' + run + '-Aa1!';
const A = mk(), B = mk(), ANON = mk();
const mail = (t) => `yaprak.v.${t}.${run}@gmail.com`;
async function signup(c, tag) {
  const r = await c.auth.signUp({ email: mail(tag), password: pw, options: { data: { username: `${tag}_${run}`.slice(0, 24), birth_date: '1995-05-05' } } });
  return r;
}
const TABLES = ['badges','blocked_users','book_categories','book_chapters','book_likes','book_tags','bookmarks','books','chapter_likes','chapter_reads','chapter_versions','comments','editor_picks','follows','group_events','group_members','group_posts','highlights','messages','notifications','profiles','reading_days','reading_groups','reading_progress','reading_shelves','reports','shelf_books','user_badges'];
console.log(`Ortam: gerçek Supabase (${new URL(url).host}), anon anahtar, Node ${process.version}, test koşusu ${run}\n`);
try {
  // ---- 1. veritabanı tabloları
  cat('Veritabanı tabloları');
  const missing = [];
  for (const t of TABLES) { const r = await ANON.from(t).select('*', { head: true, count: 'exact' }); if (r.error?.code === 'PGRST205' || /does not exist|schema cache/i.test(r.error?.message ?? '')) missing.push(t); }
  ck(`${TABLES.length} tablonun tamamı mevcut`, !missing.length, 'eksik: ' + missing.join(', '));
  const seed = await ANON.from('book_categories').select('id,parent_id,name');
  ck('16 ana kategori tohumlandı', (seed.data ?? []).filter((c) => !c.parent_id).length === 16, String((seed.data ?? []).length));
  ck('alt türler ana kategorilerden ayrı', (seed.data ?? []).filter((c) => c.parent_id).length >= 8);
  const pend = await ANON.rpc('admin_overview'); ck('(bilgi) 5. migration uygulanmış mı', !/schema cache/.test(pend.error?.message ?? ''), '5. migration (yönetim+kelime vurgusu) henüz çalıştırılmamış');

  // ---- 2. kayıt/giriş
  cat('Kullanıcı kayıt ve giriş');
  const ra = await signup(A, 'yazar'), rb = await signup(B, 'okur');
  ck('A kaydı + oturum', !ra.error && !!ra.data.session, ra.error?.message ?? 'oturum yok (e-posta onayı açık olabilir)');
  ck('B kaydı + oturum', !rb.error && !!rb.data.session, rb.error?.message ?? 'oturum yok');
  if (!ra.data.session || !rb.data.session) throw new Error('oturum yok');
  const a = ra.data.user.id, b = rb.data.user.id;
  ck('profil tetikleyiciyle oluştu', !!(await A.from('profiles').select('username').eq('id', a).single()).data?.username);
  const dup = await mk().auth.signUp({ email: mail('yazar'), password: pw });
  ck('aynı e-posta ikinci kez kayıt olamaz (oturum açmaz)', !!dup.error || !dup.data.session);
  const wrong = await mk().auth.signInWithPassword({ email: mail('yazar'), password: 'yanlis-Sifre1!' });
  ck('yanlış şifre reddedilir', !!wrong.error);
  const weak = await mk().auth.signUp({ email: mail('zayif'), password: '123' });
  ck('zayıf şifre reddedilir', !!weak.error, 'kabul edildi');
  ck('kullanıcı adı kuralı: geçersiz ad reddedilir/temizlenir', await (async () => { const c = mk(); const r = await c.auth.signUp({ email: mail('bad'), password: pw, options: { data: { username: 'a b!', birth_date: '1995-05-05' } } }); if (r.error || !r.data.session) return true; const p = (await c.from('profiles').select('username').eq('id', r.data.user.id).single()).data; return /^[a-z0-9_]{3,}$/.test(p.username); })());
  must0: {
    const up = await A.from('profiles').update({ display_name: 'Test Yazar', bio: 'Merhaba bio' }).eq('id', a);
    ck('profil bilgileri kaydedilir', !up.error && (await A.rpc('get_profile', { p_id: a })).data?.[0]?.bio === 'Merhaba bio', up.error?.message);
  }

  // ---- 3. kitap oluşturma
  cat('Kitap oluşturma');
  const fant = (await A.from('book_categories').select('id').eq('slug', 'fantastik').single()).data;
  const sub = (await A.from('book_categories').select('id').eq('slug', 'epik-fantastik').single()).data;
  const png = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1,8,6,0,0,0,31,21,196,137,0,0,0,10,73,68,65,84,120,156,99,0,1,0,0,5,0,1,13,10,45,180,0,0,0,0,73,69,78,68,174,66,96,130]);
  const up = await A.storage.from('covers').upload(`${a}/kapak.png`, png, { contentType: 'image/png' });
  ck('kapak yükleme', !up.error, up.error?.message);
  ck('kapak: yanlış dosya türü reddedilir', !!(await A.storage.from('covers').upload(`${a}/x.txt`, new Uint8Array([1,2,3]), { contentType: 'text/plain' })).error);
  ck('kapak: 5 MB üstü reddedilir', !!(await A.storage.from('covers').upload(`${a}/buyuk.png`, new Uint8Array(5 * 1024 * 1024 + 10), { contentType: 'image/png' })).error);
  const cover = A.storage.from('covers').getPublicUrl(`${a}/kapak.png`).data.publicUrl;
  const mkBook = (o = {}) => A.from('books').insert({ author_id: a, title: 'Doğrulama Kitabı ' + run, description: 'Açıklama metni', category_id: fant.id, subcategory_id: sub.id, cover_url: cover, visibility: 'draft', ...o }).select('id, visibility').single();
  const bk = await mkBook(); ck('taslak kitap oluşturuldu', !bk.error && bk.data.visibility === 'draft', bk.error?.message);
  const book = bk.data;
  ck('boş başlık reddedilir', !!(await mkBook({ title: '' })).error);
  ck('çok uzun başlık reddedilir', !!(await mkBook({ title: 'x'.repeat(300) })).error);
  ck('geçersiz kategori reddedilir', !!(await mkBook({ category_id: 999999 })).error);
  const tg = await A.from('book_tags').insert(['aşk', 'macera'].map((t) => ({ book_id: book.id, tag: t })));
  ck('etiketler kaydedilir', !tg.error, tg.error?.message);
  ck('aynı etiket iki kez eklenemez', !!(await A.from('book_tags').insert({ book_id: book.id, tag: 'aşk' })).error);
  // yayımla / kaldır
  const pubOK = await A.from('books').update({ visibility: 'published' }).eq('id', book.id);
  ck('kitap yayımlanır', !pubOK.error && (await B.from('books').select('id').eq('id', book.id)).data?.length === 1, pubOK.error?.message);
  await A.from('books').update({ visibility: 'draft' }).eq('id', book.id);
  ck('yayından kaldırılınca (taslak) okur göremez', (await B.from('books').select('id').eq('id', book.id)).data?.length === 0);
  await A.from('books').update({ visibility: 'published' }).eq('id', book.id);

  // ---- 4. bölüm oluşturma
  cat('Bölüm oluşturma');
  const ch = (await A.from('book_chapters').insert({ book_id: book.id, position: 1, title: 'Birinci bölüm', content: 'Bir varmış bir yokmuş.' }).select('id,status').single());
  ck('taslak bölüm oluşturuldu', !ch.error && ch.data.status === 'draft', ch.error?.message);
  const c1 = ch.data.id;
  ck('taslak bölümü okur göremez', (await B.from('book_chapters').select('id').eq('id', c1)).data?.length === 0);
  ck('taslak bölümün içeriğine okur doğrudan ulaşamaz (id ile)', (await B.from('book_chapters').select('content').eq('id', c1).maybeSingle()).data === null);
  const ed = await A.from('book_chapters').update({ content: 'Bir varmış bir yokmuş. Düzenlendi.' }).eq('id', c1);
  ck('bölüm metni düzenlenir', !ed.error && (await A.from('book_chapters').select('content').eq('id', c1).single()).data.content.includes('Düzenlendi'), ed.error?.message);
  ck('düzenleme sürüm geçmişine yazıldı', ((await A.from('chapter_versions').select('id').eq('chapter_id', c1)).data ?? []).length >= 1);
  ck('boş bölüm başlığı reddedilir', !!(await A.from('book_chapters').insert({ book_id: book.id, position: 9, title: '', content: 'x' })).error);
  const big = 'Uzun paragraf. '.repeat(14000); // ~210.000 karakter
  const lg = await A.from('book_chapters').insert({ book_id: book.id, position: 2, title: 'Çok uzun bölüm', content: big }).select('id').single();
  ck(`uzun metin (${big.length} karakter) kaydedilir`, !lg.error, lg.error?.message);
  const back = lg.data ? (await A.from('book_chapters').select('content').eq('id', lg.data.id).single()).data : null;
  ck('uzun metin eksiksiz geri okunur', back?.content?.length === big.length, String(back?.content?.length));
  const dupPos = await A.from('book_chapters').insert({ book_id: book.id, position: 1, title: 'Aynı sıra', content: 'x' });
  ck('aynı sıra numarası ikinci kez kullanılamaz (mükerrer önleme)', !!dupPos.error);
  const pubC = await A.from('book_chapters').update({ status: 'published' }).eq('id', c1);
  ck('bölüm yayımlanır', !pubC.error && (await B.from('book_chapters').select('id').eq('id', c1)).data?.length === 1, pubC.error?.message);
  ck('yayımlayınca kitabın bölüm sayısı güncellenir', (await A.from('books').select('chapter_count').eq('id', book.id).single()).data.chapter_count === 1);

  // ---- 5. okuma
  cat('Kitap okuma');
  const disc = await B.from('books').select('id,title').eq('visibility', 'published').order('published_at', { ascending: false }).limit(50);
  ck('B kitabı keşif listesinde bulur', (disc.data ?? []).some((x) => x.id === book.id), disc.error?.message);
  const det = await B.from('books').select('id, title, description, profiles!books_author_id_fkey(username), book_categories!books_category_id_fkey(name)').eq('id', book.id).single();
  ck('B kitap detayını açar (yazar, kategori ilişkileri)', !det.error && det.data.profiles?.username && det.data.book_categories?.name, det.error?.message);
  const chs = await B.from('book_chapters').select('id,title').eq('book_id', book.id).eq('status', 'published').order('position');
  ck('B yalnızca yayımlanmış bölümleri görür', chs.data?.length === 1);
  const rd = await B.rpc('record_read', { p_chapter: c1, p_percent: 0.42, p_offset: 777 });
  ck('okuma kaydı (record_read)', !rd.error, rd.error?.message);
  const rp = (await B.from('reading_progress').select('percent,scroll_offset,chapter_id').eq('book_id', book.id).single()).data;
  ck('okuma konumu kaydedildi', Math.abs(rp.percent - 0.42) < 0.001 && rp.scroll_offset === 777 && rp.chapter_id === c1, JSON.stringify(rp));
  await B.rpc('record_read', { p_chapter: c1, p_percent: 0.5, p_offset: 800 });
  ck('aynı bölümü tekrar okumak okunma sayısını şişirmez', (await A.from('books').select('read_count').eq('id', book.id).single()).data.read_count === 1);
  ck('taslak bölümün okuma kaydı reddedilir', !!(await B.rpc('record_read', { p_chapter: lg.data.id, p_percent: 0.1, p_offset: 0 })).error);
  ck('A, B\'nin okuma konumunu göremez', ((await A.from('reading_progress').select('*')).data ?? []).length === 0);

  // ---- 6. takip / beğeni
  cat('Takip ve beğeni');
  const f1 = await B.from('follows').insert({ follower_id: b, followee_id: a }); ck('B, A\'yı takip eder', !f1.error, f1.error?.message);
  ck('aynı takip ikinci kez eklenemez', !!(await B.from('follows').insert({ follower_id: b, followee_id: a })).error);
  const pA = (await B.rpc('get_profile', { p_id: a })).data?.[0]; const pB = (await B.rpc('get_profile', { p_id: b })).data?.[0];
  ck('takipçi sayısı (A=1) ve takip edilen (B=1) doğru', Number(pA.followers) === 1 && Number(pB.following) === 1, `${pA.followers}/${pB.following}`);
  ck('kendini takip edemez', !!(await A.from('follows').insert({ follower_id: a, followee_id: a })).error);
  ck('A\'ya "yeni takipçi" bildirimi düştü', ((await A.from('notifications').select('type').eq('type', 'follow')).data ?? []).length === 1);
  const l1 = await B.from('book_likes').insert({ user_id: b, book_id: book.id }); ck('B kitabı beğenir', !l1.error, l1.error?.message);
  for (let i = 0; i < 3; i++) await B.from('book_likes').insert({ user_id: b, book_id: book.id });
  ck('tekrar tekrar beğeni sayıyı artırmaz (like_count=1)', (await A.from('books').select('like_count').eq('id', book.id).single()).data.like_count === 1);
  await B.from('book_likes').delete().eq('user_id', b).eq('book_id', book.id);
  ck('beğeni geri alınınca sayı 0', (await A.from('books').select('like_count').eq('id', book.id).single()).data.like_count === 0);
  await B.from('book_likes').insert({ user_id: b, book_id: book.id });
  await B.from('follows').delete().eq('follower_id', b).eq('followee_id', a);
  ck('takip bırakılınca sayı 0', Number((await B.rpc('get_profile', { p_id: a })).data[0].followers) === 0);
  await B.from('follows').insert({ follower_id: b, followee_id: a });
  const cm = await B.from('comments').insert({ user_id: b, book_id: book.id, body: 'Harika kitap!' }).select('id').single();
  ck('yorum yazılır, sayaç 1', !cm.error && (await A.from('books').select('comment_count').eq('id', book.id).single()).data.comment_count === 1, cm.error?.message);
  ck('boş yorum reddedilir', !!(await B.from('comments').insert({ user_id: b, book_id: book.id, body: '   ' })).error);

  // ---- 7. arama / kitaplık
  cat('Arama ve kitaplık');
  const sb = await B.rpc('search_books', { q: 'Doğrulama Kitabı ' + run, p_limit: 10 });
  ck('kitap adına göre arama', (sb.data ?? []).some((x) => x.id === book.id), sb.error?.message);
  const typo = await B.rpc('search_books', { q: 'Dogrulama Kıtabı ' + run, p_limit: 10 });
  ck('yazım hatasına toleranslı arama', (typo.data ?? []).some((x) => x.id === book.id), typo.error?.message);
  const sp = await B.rpc('search_profiles', { q: `yazar_${run}`.slice(0, 20), p_limit: 10 });
  ck('kullanıcı/yazar adına göre arama', (sp.data ?? []).some((x) => x.id === a), sp.error?.message);
  const tagSearch = await B.from('book_tags').select('book_id').eq('tag', 'macera');
  ck('etikete göre arama', (tagSearch.data ?? []).some((x) => x.book_id === book.id));
  const shelves = (await B.from('reading_shelves').select('id,name,system_key').eq('user_id', b)).data ?? [];
  ck('5 sistem rafı hazır', shelves.length === 5, String(shelves.length));
  const sh = shelves.find((s) => s.system_key === 'reading') ?? shelves[0];
  ck('kitap rafa eklenir', !(await B.from('shelf_books').insert({ shelf_id: sh.id, book_id: book.id })).error);
  ck('aynı kitap aynı rafa iki kez eklenmez', !!(await B.from('shelf_books').insert({ shelf_id: sh.id, book_id: book.id })).error);
  ck('rafta tek kayıt', ((await B.from('shelf_books').select('book_id').eq('shelf_id', sh.id)).data ?? []).length === 1);
  const cs = await B.from('reading_shelves').insert({ user_id: b, name: 'Özel Rafım' }).select('id').single();
  ck('özel raf oluşturulur', !cs.error, cs.error?.message);
  ck('kitap raftan çıkarılır', !(await B.from('shelf_books').delete().eq('shelf_id', sh.id).eq('book_id', book.id)).error && ((await B.from('shelf_books').select('book_id').eq('shelf_id', sh.id)).data ?? []).length === 0);
  await B.from('shelf_books').insert({ shelf_id: sh.id, book_id: book.id });

  // ---- 8. RLS güvenliği
  cat('RLS güvenliği');
  const draftBook = (await A.from('books').insert({ author_id: a, title: 'Gizli Taslak ' + run, description: 'x', category_id: fant.id, visibility: 'draft' }).select('id').single()).data;
  ck('B, A\'nın taslak kitabını göremez', (await B.from('books').select('id').eq('id', draftBook.id)).data.length === 0);
  ck('B, A\'nın taslak bölümünü göremez', (await B.from('book_chapters').select('id').eq('id', lg.data.id)).data.length === 0);
  await B.from('books').update({ title: 'HACKLENDİ', description: 'hack' }).eq('id', book.id);
  ck('B, A\'nın kitabını değiştiremez', (await A.from('books').select('title').eq('id', book.id).single()).data.title.startsWith('Doğrulama'));
  await B.from('book_chapters').update({ content: 'HACK' }).eq('id', c1);
  ck('B, A\'nın bölümünü değiştiremez', (await A.from('book_chapters').select('content').eq('id', c1).single()).data.content.includes('Düzenlendi'));
  ck('B, A\'nın kitabına bölüm ekleyemez', !!(await B.from('book_chapters').insert({ book_id: book.id, position: 7, title: 'x', content: 'y' })).error);
  await B.from('profiles').update({ display_name: 'HACK', bio: 'HACK' }).eq('id', a);
  ck('B, A\'nın profilini düzenleyemez', (await A.from('profiles').select('display_name').eq('id', a).single()).data.display_name === 'Test Yazar');
  ck('B kendini admin yapamaz', (await B.from('profiles').update({ role: 'admin' }).eq('id', b), (await B.from('profiles').select('role').eq('id', b).single()).data.role === 'user'));
  ck('B, A adına takip kaydı oluşturamaz', !!(await B.from('follows').insert({ follower_id: a, followee_id: b })).error);
  ck('B, A adına beğeni oluşturamaz', !!(await B.from('book_likes').insert({ user_id: a, book_id: book.id })).error);
  ck('B, A adına yorum yazamaz', !!(await B.from('comments').insert({ user_id: a, book_id: book.id, body: 'sahte' })).error);
  ck('B, A adına okuma konumu yazamaz', !!(await B.from('reading_progress').insert({ user_id: a, book_id: book.id, chapter_id: c1, percent: 1, scroll_offset: 1 })).error);
  ck('B, A\'nın raflarını göremez', ((await B.from('reading_shelves').select('id').eq('user_id', a)).data ?? []).length === 0);
  ck('B, A\'nın raflarına kitap ekleyemez', !!(await B.from('shelf_books').insert({ shelf_id: (await A.from('reading_shelves').select('id').eq('user_id', a).limit(1)).data[0].id, book_id: book.id })).error);
  await B.from('books').delete().eq('id', book.id); await B.from('book_chapters').delete().eq('id', c1);
  ck('B, A\'nın kitap/bölümünü silemez', (await A.from('books').select('id').eq('id', book.id)).data.length === 1 && (await A.from('book_chapters').select('id').eq('id', c1)).data.length === 1);
  await B.from('follows').delete().eq('follower_id', b).eq('followee_id', a); // kendi kaydı (silinebilir), sonra geri ekle
  await B.from('follows').insert({ follower_id: b, followee_id: a });
  await A.from('follows').delete().eq('follower_id', b);
  ck('A, B\'nin takip kaydını silemez', ((await B.from('follows').select('follower_id').eq('follower_id', b)).data ?? []).length === 1);
  await A.from('comments').update({ body: 'A düzenledi' }).eq('id', cm.data.id);
  ck('A, B\'nin yorumunu düzenleyemez', (await B.from('comments').select('body').eq('id', cm.data.id).single()).data.body === 'Harika kitap!');
  const stor = await B.storage.from('covers').upload(`${a}/saldiri.png`, png, { contentType: 'image/png' });
  ck('B, A\'nın klasörüne dosya yükleyemez', !!stor.error);
  ck('B, A\'nın dosyasını silemez', (await B.storage.from('covers').remove([`${a}/kapak.png`])).data?.length === 0);
  const cnt = await A.from('books').update({ read_count: 99999, like_count: 99999 }).eq('id', book.id);
  ck('yazar sayaçları (okunma/beğeni) elle değiştiremez', (await A.from('books').select('read_count,like_count').eq('id', book.id).single()).data.read_count < 99999);
  // anonim
  ck('anonim: yayımlı kitapları okuyabilir', (await ANON.from('books').select('id').eq('id', book.id)).data?.length === 1);
  ck('anonim: taslak kitabı göremez', (await ANON.from('books').select('id').eq('id', draftBook.id)).data.length === 0);
  ck('anonim: bölüm içeriğini okuyabilir (yayımlı bölüm herkese açık)', (await ANON.from('book_chapters').select('id').eq('id', c1)).data?.length === 1);
  ck('anonim: taslak bölümü göremez', (await ANON.from('book_chapters').select('id').eq('id', lg.data.id)).data.length === 0);
  ck('anonim: doğum tarihi okunamaz', !!(await ANON.from('profiles').select('birth_date').limit(1)).error);
  ck('anonim: bio sütunu doğrudan okunamaz', !!(await ANON.from('profiles').select('bio').limit(1)).error);
  for (const t of ['reading_progress', 'notifications', 'reading_shelves', 'messages', 'highlights', 'bookmarks', 'blocked_users']) ck(`anonim: ${t} boş/yasak`, (await ANON.from(t).select('*')).data?.length ? false : true, 'veri sızdı');
  ck('anonim: yazma yapamaz (kitap, beğeni, takip)', !!(await ANON.from('books').insert({ author_id: a, title: 'anon kitap', description: 'x' })).error && !!(await ANON.from('book_likes').insert({ user_id: a, book_id: book.id })).error && !!(await ANON.from('follows').insert({ follower_id: a, followee_id: b })).error);
  ck('anonim: RPC record_read çağıramaz', !!(await ANON.rpc('record_read', { p_chapter: c1, p_percent: 1, p_offset: 1 })).error);
  ck('anonim: başkasının bildirimleri/okuma geçmişi yok', ((await ANON.from('notifications').select('id')).data ?? []).length === 0);

  // ---- 9. veri kalıcılığı + hata davranışı
  cat('Veri kalıcılığı');
  await A.auth.signOut();
  ck('çıkış sonrası oturum yok, taslak gizli', (await A.from('books').select('id').eq('id', draftBook.id)).data?.length === 0);
  const A2 = mk(); const si = await A2.auth.signInWithPassword({ email: mail('yazar'), password: pw });
  ck('yeniden girişte giriş başarılı', !si.error, si.error?.message);
  const mine = (await A2.from('books').select('id,title,visibility').eq('author_id', a)).data ?? [];
  ck('çıkış-giriş sonrası kitaplar duruyor (yayımlı+taslak)', mine.length === 2 && mine.some((x) => x.id === draftBook.id), JSON.stringify(mine));
  ck('çıkış-giriş sonrası uzun bölüm eksiksiz', (await A2.from('book_chapters').select('content').eq('id', lg.data.id).single()).data.content.length === big.length);
  ck('profil bilgisi kalıcı', (await A2.rpc('get_profile', { p_id: a })).data[0].bio === 'Merhaba bio');
  const B2 = mk(); await B2.auth.signInWithPassword({ email: mail('okur'), password: pw });
  const pr2 = (await B2.from('reading_progress').select('percent,scroll_offset').eq('book_id', book.id).single()).data;
  ck('okuma konumu yeni cihazda duruyor', pr2.scroll_offset === 800, JSON.stringify(pr2));
  ck('beğeni, takip, raf yeni cihazda duruyor', ((await B2.from('book_likes').select('book_id').eq('user_id', b)).data ?? []).length === 1 && ((await B2.from('follows').select('followee_id').eq('follower_id', b)).data ?? []).length === 1 && ((await B2.from('shelf_books').select('book_id')).data ?? []).length === 1);
  cat('Hata davranışı');
  const off = mk('https://bu-adres-yok.invalid'); const offR = await off.from('books').select('id').limit(1);
  ck('bağlantı yokken istemci hata döndürür (uygulama "İnternet bağlantısı yok" mesajına çevirir)', !!offR.error && /network|fetch|failed to/i.test(offR.error.message), offR.error?.message);
  const dr = await Promise.all([1, 2, 3].map(() => B2.from('follows').insert({ follower_id: b, followee_id: a })));
  ck('aynı işlem eşzamanlı 3 kez gönderilse de tek takip kaydı kalır', ((await B2.from('follows').select('followee_id').eq('follower_id', b)).data ?? []).length === 1 && dr.every((r) => r.error));
  const dl = await Promise.all([1, 2, 3].map(() => B2.from('book_likes').insert({ user_id: b, book_id: book.id })));
  ck('eşzamanlı 3 beğeni isteği: sayı 1', (await A2.from('books').select('like_count').eq('id', book.id).single()).data.like_count === 1 && dl.every((r) => r.error));
  const dc = await Promise.all([1, 2].map(() => B2.from('comments').insert({ user_id: b, book_id: book.id, body: 'çift gönderim' })));
  ck('(bilgi) yorum çift gönderimi: sunucu iki kayıt kabul eder; istemci Gönder düğmesini kilitlemeli', dc.filter((r) => !r.error).length >= 1);
  cat('Hesap silme');
  { const D = mk(); const dr0 = await signup(D, 'silinecek'); const did = dr0.data.user?.id;
    ck('silinecek test kullanıcısı oturum açtı', !!dr0.data.session && !!did, dr0.error?.message);
    const anonDel = await ANON.rpc('delete_my_account');
    ck('anon hesap silme çağıramaz', !!anonDel.error);
    const bk = (await D.from('books').insert({ author_id: did, title: 'silinecek kitap' }).select('id').single()).data;
    await D.from('comments').insert({ user_id: did, book_id: bk.id, body: 'silinecek yorum' });
    await D.storage.from('avatars').upload(`${did}/a.png`, new Uint8Array([137,80,78,71,13,10,26,10]), { contentType: 'image/png' });
    const lst = await D.storage.from('avatars').list(did); ck('silmeden önce dosya var', (lst.data ?? []).length === 1);
    await D.storage.from('avatars').remove((lst.data ?? []).map((f) => `${did}/${f.name}`));
    ck('kendi depolama dosyasını silebilir', ((await D.storage.from('avatars').list(did)).data ?? []).length === 0);
    const del = await D.rpc('delete_my_account'); ck('delete_my_account başarılı', !del.error, del.error?.message);
    const login = await mk().auth.signInWithPassword({ email: mail('silinecek'), password: pw });
    ck('silinen hesapla giriş yapılamaz', !!login.error);
    ck('silinen kullanıcının kitabı/profili görünmez', !(await ANON.from('books').select('id').eq('id', bk.id)).data?.length && !(await ANON.from('profiles').select('id').eq('id', did)).data?.length);
  }
  // temizlik: kendi test kitaplarımızı sil (kullanıcı hesapları service_role olmadan silinemez)
  await A2.from('books').delete().eq('id', book.id); await A2.from('books').delete().eq('id', draftBook.id); await A2.storage.from('covers').remove([`${a}/kapak.png`]);
} catch (e) { if (!/oturum yok/.test(e.message)) { console.log('HATA', e.stack); cats[cur] ??= { p: 0, f: 0 }; cats[cur].f++; fails.push('beklenmeyen: ' + e.message); } }
console.log('\n| Test | Sonuç |\n|---|---|');
for (const [k, v] of Object.entries(cats)) console.log(`| ${k} | ${v.f ? 'KALDI' : 'Geçti'} (${v.p} geçti, ${v.f} kaldı) |`);
if (fails.length) console.log('\nBaşarısızlar:\n' + fails.map((f) => ' - ' + f).join('\n'));
process.exit(fails.length ? 1 : 0);
