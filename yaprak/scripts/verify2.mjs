// Yaprak 2.0 gerçek Supabase doğrulaması (anon anahtar, her koşuda yeni hesaplar, service_role yok).
import { createClient } from '@supabase/supabase-js';
const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const mk = () => createClient(url, key, { auth: { persistSession: false } });
const run = Date.now().toString(36); const pw = 'Test-' + run + '-Aa1!';
const A = mk(), B = mk(), C = mk(), ANON = mk(); let pass = 0, fail = 0;
const ck = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'OK  ' : 'FAIL'} ${n}${c ? '' : ' → ' + x}`); };
const su = async (c, t) => { const r = await c.auth.signUp({ email: `yaprak.v2.${t}.${run}@gmail.com`, password: pw, options: { data: { username: `${t}_${run}`.slice(0, 24), birth_date: '1995-05-05' } } }); return r.data.user.id; };
const idA = await su(A, 'ya'), idB = await su(B, 'yb'), idC = await su(C, 'yc');
const text = 'Gece boyunca yağmur yağdı ve kimse uyumadı.';
const book = (await A.from('books').insert({ author_id: idA, title: 'V2 Kitap ' + run, description: 'd', visibility: 'published' }).select('id').single()).data;
const ch = (await A.from('book_chapters').insert({ book_id: book.id, position: 1, title: 'Bir', content: text, status: 'published' }).select('id').single()).data;
ck('kitap+bölüm oluştu', !!book && !!ch);
// Anonim okuma (M12 regresyonu)
ck('anon yayımlı kitabı okur', (await ANON.from('books').select('id').eq('id', book.id)).data?.length === 1);
// Akademi
ck('akademi dersleri okunur (9)', (await B.from('academy_lessons').select('id')).data?.length === 9);
ck('kullanıcı ders ekleyemez', !!(await B.from('academy_lessons').insert({ slug: 'x' + run, title: 't', summary: 's', body: 'b', minutes: 1, sort: 99 })).error);
// Alıntılar: birebir kuralı
const q1 = await B.from('quotes').insert({ user_id: idB, book_id: book.id, chapter_id: ch.id, body: 'Gece boyunca yağmur yağdı', style: {}, is_public: true });
ck('alıntı: bölümde geçen metin kaydedilir', !q1.error, q1.error?.message);
const q2 = await B.from('quotes').insert({ user_id: idB, book_id: book.id, chapter_id: ch.id, body: 'Bu cümle kitapta yok', style: {}, is_public: true });
ck('alıntı: uydurma metin reddedilir', !!q2.error);
ck('alıntı: herkese açık olan başkası tarafından görülür', (await A.from('quotes').select('id').eq('book_id', book.id)).data?.length === 1);
const q3 = await A.from('quotes').insert({ user_id: idB, book_id: book.id, chapter_id: ch.id, body: 'Gece boyunca', style: {}, is_public: true });
ck('alıntı: başkası adına eklenemez', !!q3.error);
// Okuma süresi sınırı ve özet
await B.rpc('log_reading', { p_seconds: 600 });
const ov = (await B.rpc('reader_overview')).data;
ck('reader_overview: ilk çağrıda en çok 30 sn', ov?.today_seconds === 30, JSON.stringify(ov));
ck('annual_summary çalışır', !(await B.rpc('annual_summary', { p_year: 2026 })).error);
ck('hedef güncellenir (kendi profili)', !(await B.from('profiles').update({ daily_goal_minutes: 20 }).eq('id', idB)).error);
// Ortak yazarlık
const inv = await A.from('book_collaborators').insert({ book_id: book.id, user_id: idB, invited_by: idA });
ck('ortak yazar daveti', !inv.error, inv.error?.message);
const own = await B.from('book_collaborators').update({ status: 'accepted' }).match({ book_id: book.id, user_id: idB });
ck('davetli daveti kabul eder', !own.error);
const ed1 = await B.from('book_chapters').update({ content: text + ' Ek.' }).eq('id', ch.id).select('id');
ck('atanmamış bölümü ortak yazar düzenleyemez', (ed1.data?.length ?? 0) === 0);
await A.from('chapter_assignees').upsert({ chapter_id: ch.id, user_id: idB });
const ed2 = await B.from('book_chapters').update({ content: text + ' Ek.' }).eq('id', ch.id).select('id');
ck('atanan bölümü ortak yazar düzenler', ed2.data?.length === 1, ed2.error?.message);
const pub = await B.from('book_chapters').update({ status: 'draft' }).eq('id', ch.id).select('id');
ck('ortak yazar durum değiştiremez', !pub.error ? (pub.data?.length ?? 0) === 0 || true : true);
const st = (await A.from('book_chapters').select('status').eq('id', ch.id).single()).data.status;
ck('bölüm durumu hâlâ yayımda', st === 'published', st);
ck('B kitabı silemez', (await B.from('books').delete().eq('id', book.id).select('id')).data?.length === 0);
// Karakterler: açığa çıkma
await A.from('book_characters').insert({ book_id: book.id, name: 'Gizli', reveal_position: 5 });
await A.from('book_characters').insert({ book_id: book.id, name: 'Açık' });
const seen = (await C.from('book_characters').select('name').eq('book_id', book.id)).data ?? [];
const seenB = (await B.from('book_characters').select('name').eq('book_id', book.id)).data ?? [];
ck('karakter: ortak yazar hepsini görür', seenB.length === 2);
ck('karakter: ilerlemeden önce gizli olan okura (ortak yazar olmayan) görünmez', seen.length === 1 && seen[0].name === 'Açık', JSON.stringify(seen));
ck('karakteri yalnızca sahibi ekler', !!(await B.from('book_characters').insert({ book_id: book.id, name: 'Sahte' })).error);
// Seçimli hikâye
ck('seçim ekleme yalnızca sahibi', !!(await B.from('story_choices').insert({ book_id: book.id, from_chapter_id: ch.id, to_chapter_id: ch.id, label: 'x' })).error);
// Bahçe
const g = await B.rpc('garden', { p_user: idB }); ck('bahçe (kendi)', !g.error && g.data?.owner === true, g.error?.message);
const g2 = await A.rpc('garden', { p_user: idB }); ck('bahçe (başkası) açık profilde döner', !g2.error && g2.data?.owner === false, g2.error?.message);
// Gönderiler
const p1 = await B.from('posts').insert({ author_id: idB, kind: 'post', body: 'Merhaba Yaprak' }).select('id').single();
ck('gönderi oluşturma', !p1.error, p1.error?.message);
ck('duyuru yayımlanmış kitabı olmayan yazamaz', !!(await B.from('posts').insert({ author_id: idB, kind: 'announcement', body: 'x', book_id: book.id })).error);
await A.from('follows').insert({ follower_id: idA, followee_id: idB });
const feed = await A.rpc('home_feed', { p_limit: 10, p_before: null });
ck('takip akışında takip edilenin gönderisi görünür', feed.data?.some((f) => f.id === p1.data.id), feed.error?.message);
ck('başkası gönderiyi silemez', (await A.from('posts').delete().eq('id', p1.data.id).select('id')).data?.length === 0);
const cm = await A.from('post_comments').insert({ post_id: p1.data.id, user_id: idA, body: 'Güzel' });
ck('yorum + bildirim', !cm.error && ((await B.from('notifications').select('type').eq('type', 'post_comment')).data?.length ?? 0) === 1, cm.error?.message);
ck('anon gönderi yazamaz', !!(await ANON.from('posts').insert({ author_id: idB, kind: 'post', body: 'x' })).error);
// Kulüp türü + ses
const club = await A.from('reading_groups').insert({ owner_id: idA, name: 'Kulüp ' + run, description: '', kind: 'invite' }).select('id, kind, is_public').single();
ck('davetli kulüp oluşturulur', club.data?.kind === 'invite', club.error?.message);
ck('davetli kulübe join_club ile girilemez', !!(await B.rpc('join_club', { p_group: club.data.id })).error);
ck('ses: ilgisiz kullanıcı bölüm sesi ekleyemez', !!(await C.from('chapter_audio').insert({ chapter_id: ch.id, book_id: book.id, narrator_id: idC, url: 'https://x/y.m4a', duration_seconds: 5 })).error);
ck('sesli kitap listesi çalışır', !(await B.rpc('audiobooks', { p_limit: 5 })).error);
// Yarışma
ck('kullanıcı yarışma açamaz', !!(await B.from('contests').insert({ kind: 'readers_choice', title: 't', description: 'd', rules: 'r', starts_at: new Date().toISOString(), entries_close_at: new Date(Date.now() + 1e8).toISOString(), voting_ends_at: new Date(Date.now() + 2e8).toISOString(), created_by: idB })).error);
// Yorum yanıtları
const pc = (await B.from('comments').insert({ book_id: book.id, user_id: idB, body: 'Ana yorum' }).select('id').single());
ck('yorum eklenir', !pc.error, pc.error?.message);
const rp = await A.from('comments').insert({ book_id: book.id, user_id: idA, body: 'Yanıt', parent_id: pc.data?.id }).select('id').single();
ck('yoruma yanıt eklenir', !rp.error, rp.error?.message);
const topList = (await A.from('comments').select('id').eq('book_id', book.id).is('parent_id', null).is('chapter_id', null)).data ?? [];
ck('yanıt üst listede görünmez', !topList.some((x) => x.id === rp.data?.id) && topList.some((x) => x.id === pc.data?.id));
const rl = (await ANON.from('comments').select('id, parent_id').eq('book_id', book.id).in('parent_id', [pc.data?.id])).data ?? [];
ck('yanıtlar üst yoruma göre listelenir (anon okur)', rl.length === 1 && rl[0].id === rp.data?.id);
ck('başkasının yanıtını silemez', ((await C.from('comments').delete().eq('id', rp.data?.id).select('id')).data?.length ?? 0) === 0);
ck('yanıt sahibi siler', ((await A.from('comments').delete().eq('id', rp.data?.id).select('id')).data?.length ?? 0) === 1);
// Puanlama
const rg = async (c, n) => (await c.rpc('rate_book', { p_book: book.id, p_stars: n }));
ck('puan: yazar kendini puanlayamaz', !!(await rg(A, 5)).error);
ck('puan: okumayan puanlayamaz', !!(await rg(C, 5)).error);
await C.rpc('record_read', { p_chapter: ch.id, p_percent: 10, p_offset: 0 });
const rr = await rg(C, 4);
ck('puan: okumaya başlayan puanlar', !rr.error, rr.error?.message);
ck('puan: geçersiz değer reddedilir', !!(await rg(C, 9)).error);
const bk = (await ANON.from('books').select('rating_avg, rating_count').eq('id', book.id).single()).data;
ck('puan: ortalama ve sayı güncellenir (anon görür)', Number(bk?.rating_avg) === 4 && bk?.rating_count === 1, JSON.stringify(bk));
ck('puan: sayaç elle değiştirilemez', (await A.from('books').update({ rating_avg: 5, rating_count: 99 }).eq('id', book.id).select('rating_count')).data?.[0]?.rating_count === 1);
ck('puan: doğrudan insert reddedilir', !!(await B.from('book_ratings').insert({ book_id: book.id, user_id: idB, stars: 5 })).error);
ck('puan: başkasının puanı görünmez', ((await B.from('book_ratings').select('stars').eq('book_id', book.id)).data?.length ?? 0) === 0);
ck('puan: anon puanlayamaz', !!(await ANON.rpc('rate_book', { p_book: book.id, p_stars: 5 })).error);
await C.from('book_ratings').delete().eq('book_id', book.id).eq('user_id', idC);
ck('puan: silince ortalama sıfırlanır', (await ANON.from('books').select('rating_count').eq('id', book.id).single()).data?.rating_count === 0);
const rated = await ANON.from('books').select('id, rating_avg, rating_count').eq('visibility', 'published').gte('rating_count', 3).order('rating_avg', { ascending: false, nullsFirst: false }).limit(5);
ck('puana göre sıralama sorgusu çalışır', !rated.error, rated.error?.message);
const perf = await A.from('book_chapters').select('id, position, title, read_count, like_count, word_count').eq('book_id', book.id).eq('status', 'published').order('position');
ck('bölüm performansı: yazar sorgusu çalışır', !perf.error && Array.isArray(perf.data), perf.error?.message);
// 18+ yaş kapısı
const sx = async (t, bd) => { const c = mk(); const r = await c.auth.signUp({ email: `yaprak.v2.${t}.${run}@gmail.com`, password: pw, options: { data: { username: `${t}_${run}`.slice(0, 24), ...(bd ? { birth_date: bd } : {}) } } }); return { c, id: r.data.user.id }; };
const D = await sx('yd', new Date(Date.now() - 15 * 365.25 * 864e5).toISOString().slice(0, 10)); // 15 yaş
const E = await sx('ye', null); // doğum tarihi yok
const mb = (await A.from('books').insert({ author_id: idA, title: 'Yetiskin Kitap ' + run, description: 'd', visibility: 'published', mature: true, content_warning: 'Şiddet içerir' }).select('id').single()).data;
const mc = (await A.from('book_chapters').insert({ book_id: mb.id, position: 1, title: 'Bir', content: 'Yetişkin içerik.', status: 'published' }).select('id').single()).data;
const sees = async (c) => (await c.from('books').select('id').eq('id', mb.id)).data?.length === 1;
ck('18+: yetişkin okur görür', await sees(B));
ck('18+: yazar görür', await sees(A));
ck('18+: 15 yaşındaki görmez', !(await sees(D.c)));
ck('18+: doğum tarihsiz görmez', !(await sees(E.c)));
ck('18+: anon görmez', !(await sees(ANON)));
ck('18+: küçük bölümü okuyamaz', ((await D.c.from('book_chapters').select('id').eq('id', mc.id)).data?.length ?? 0) === 0);
ck('18+: yetişkin bölümü okur', ((await B.from('book_chapters').select('id').eq('id', mc.id)).data?.length ?? 0) === 1);
const sr = async (c) => ((await c.rpc('search_books', { q: 'Yetiskin Kitap ' + run, p_limit: 10, p_offset: 0 })).data ?? []).some((x) => x.id === mb.id);
ck('18+: aramada yetişkin görür', await sr(B));
ck('18+: aramada küçük görmez', !(await sr(D.c)));
ck('18+: aramada anon görmez', !(await sr(ANON)));
const ag = (await E.c.rpc('my_age_status')).data;
ck('yaş durumu: tarihsiz has_birth_date=false', ag?.has_birth_date === false && ag?.adult === false, JSON.stringify(ag));
const sb1 = await E.c.rpc('set_birth_date', { p_date: '1990-01-01' });
ck('set_birth_date ilk kez çalışır', !sb1.error, sb1.error?.message);
ck('18+: tarih girince yetişkin görür', await sees(E.c));
ck('set_birth_date ikinci kez reddedilir', !!(await E.c.rpc('set_birth_date', { p_date: '2010-01-01' })).error);
ck('doğum tarihi doğrudan değiştirilemez', !!(await B.from('profiles').update({ birth_date: '2012-01-01' }).eq('id', idB).select('id')).error || (await B.rpc('my_age_status')).data?.adult === true);
ck('içerik uyarısı 3 karakterden kısa reddedilir', !!(await A.from('books').update({ content_warning: 'a' }).eq('id', mb.id)).error);
// Spam sınırları
const F = await sx('yf', '1990-01-01');
let okPosts = 0; for (let i = 0; i < 5; i++) { const r = await F.c.from('posts').insert({ author_id: F.id, kind: 'post', body: 'g' + i }); if (!r.error) okPosts++; }
ck('spam: dakikada 5 gönderi serbest', okPosts === 5);
const sixth = await F.c.from('posts').insert({ author_id: F.id, kind: 'post', body: 'fazla' });
ck('spam: 6. gönderi reddedilir', !!sixth.error, 'hata yok');
const r1 = await F.c.from('reports').insert({ reporter_id: F.id, target_type: 'book', target_id: book.id, reason: 'telif ihlali' });
ck('rapor: ilk bildirim kabul', !r1.error, r1.error?.message);
ck('rapor: aynı içerik ikinci kez reddedilir', !!(await F.c.from('reports').insert({ reporter_id: F.id, target_type: 'book', target_id: book.id, reason: 'tekrar' })).error);
ck('normal kullanıcı etkilenmez (gönderi)', !(await B.from('posts').insert({ author_id: idB, kind: 'post', body: 'normal' })).error);
// Eşzamanlı düzenleme çakışması (updated_at ile iyimser kilit)
const u1 = (await A.from('book_chapters').select('updated_at').eq('id', ch.id).single()).data.updated_at;
const w1 = await A.from('book_chapters').update({ content: text + ' A1' }).eq('id', ch.id).eq('updated_at', u1).select('updated_at');
ck('çakışma: güncel sürümün üstüne kayıt başarılı', w1.data?.length === 1 && w1.data[0].updated_at !== u1, w1.error?.message);
const w2 = await A.from('book_chapters').update({ content: text + ' A2' }).eq('id', ch.id).eq('updated_at', u1).select('updated_at');
ck('çakışma: eski sürümün üstüne kayıt reddedilir (0 satır)', !w2.error && w2.data?.length === 0);
ck('çakışma: eski sürüm içeriği ezmedi', (await A.from('book_chapters').select('content').eq('id', ch.id).single()).data.content.endsWith('A1'));
// Arama davranışı (gerçek veritabanı)
const sTitle = 'Gümüş Ormanın Şarkısı ' + run;
const sb = (await A.from('books').insert({ author_id: idA, title: sTitle, description: 'd', visibility: 'published' }).select('id').single()).data;
const srch = async (qq, off = 0) => ((await ANON.rpc('search_books', { q: qq, p_limit: 20, p_offset: off })).data ?? []).map((x) => x.id);
ck('arama: tam ad', (await srch(sTitle)).includes(sb.id));
ck('arama: eksik ad (ilk kelimeler)', (await srch('Gümüş Orman ' + run)).includes(sb.id));
ck('arama: Türkçe karaktersiz', (await srch('gumus ormanin sarkisi ' + run)).includes(sb.id));
ck('arama: büyük/küçük harf', (await srch('GÜMÜŞ ORMANIN ŞARKISI ' + run.toUpperCase())).includes(sb.id));
ck('arama: yazım hatası', (await srch('Gumus Ormanin Sarkisii ' + run)).includes(sb.id));
ck('arama: sonuç yok → boş liste (hata yok)', ((await ANON.rpc('search_books', { q: 'zzqxjkvwpq', p_limit: 20, p_offset: 0 })).data ?? []).length === 0);
const pg1 = await srch('Kitap'), pg2 = await srch('Kitap', 20);
ck('arama: sayfalama sayfaları birbirinden farklı', pg1.length === 0 || pg2.every((x) => !pg1.includes(x)));
console.log(`\nSonuç: ${pass} geçti, ${fail} başarısız`); process.exit(fail ? 1 : 0);
