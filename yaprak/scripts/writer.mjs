// Yazar ekosistemi (m19/m20) — GERÇEK Supabase, anon anahtarla, yeni test kullanıcılarıyla.
import { createClient } from '@supabase/supabase-js';
const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const mk = () => createClient(url, key, { auth: { persistSession: false } });
const run = Date.now().toString(36); const pw = 'Test-' + run + '-Aa1!';
let pass = 0, fail = 0; const ck = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'OK  ' : 'FAIL'} ${n}${c ? '' : ' → ' + x}`); };
const sx = async (t) => { const c = mk(); const r = await c.auth.signUp({ email: `yaprak.wr.${t}.${run}@gmail.com`, password: pw, options: { data: { username: `${t}_${run}`.slice(0, 24), birth_date: '1990-01-01' } } });
  if (r.error) throw new Error('signUp ' + r.error.message); if (!r.data.session) throw new Error('oturum yok (Confirm email açık?)'); return { c, id: r.data.user.id }; };
const A = await sx('wa'), B = await sx('wb'); const ANON = mk();

// Kitap + seri
const ser = await A.c.from('book_series').insert({ author_id: A.id, title: 'Karanlık Şehir ' + run, description: 'Üçlemenin ilk serisi' }).select('id').single();
ck('W1. seri oluşturuldu', !ser.error, ser.error?.message);
const mkBook = async (t, order, vis) => (await A.c.from('books').insert({ author_id: A.id, title: t, visibility: vis, series_id: ser.data.id, series_order: order, long_description: 'Uzun tanıtım ' + t, language: 'tr' }).select('id').single());
const b1 = await mkBook('Kitap 1 ' + run, 1, 'draft'), b2 = await mkBook('Kitap 2 ' + run, 2, 'draft'), b3 = await mkBook('Kitap 3 ' + run, 3, 'draft');
ck('W2. seriye 3 kitap bağlandı (uzun tanıtım + dil)', !b1.error && !b2.error && !b3.error, b1.error?.message);
const ch = await A.c.from('book_chapters').insert({ book_id: b1.data.id, position: 1, title: 'Bir', content: 'Karanlık bir şehirde bir gece başladı.', summary: 'Açılış', status: 'published' }).select('id').single();
ck('W3. bölüm açıklaması ile bölüm oluşturuldu', !ch.error, ch.error?.message);
const upd = await A.c.from('book_chapters').update({ writing_seconds: 300 }).eq('id', ch.data.id).select('writing_seconds');
ck('W3b. yazım süresi kaydedildi', upd.data?.[0]?.writing_seconds === 300, upd.error?.message);
// Yayın: sadece 1 ve 3 yayımlı
await A.c.from('books').update({ visibility: 'published' }).eq('id', b1.data.id); await A.c.from('books').update({ visibility: 'published' }).eq('id', b3.data.id);
const sb = await B.c.from('books').select('id, series_order').eq('series_id', ser.data.id).order('series_order');
ck('W4. okur seride yalnızca yayımlı kitapları görür (taslak 2. kitap gizli)', sb.data?.length === 2 && sb.data[0].series_order === 1 && sb.data[1].series_order === 3, JSON.stringify(sb.data));
ck('W4b. okur seri kaydını okur', ((await B.c.from('book_series').select('id').eq('id', ser.data.id)).data ?? []).length === 1);
ck('W4c. oturumsuz kullanıcı seri kaydını okur (yayımlı kitap var)', ((await ANON.from('book_series').select('id').eq('id', ser.data.id)).data ?? []).length === 1);
ck('W4d. okur seriyi değiştiremez', ((await B.c.from('book_series').update({ title: 'ele geçirildi' }).eq('id', ser.data.id).select('id')).data ?? []).length === 0);
ck('W4e. okur seriyi silemez', ((await B.c.from('book_series').delete().eq('id', ser.data.id).select('id')).data ?? []).length === 0);
ck('W4f. başkasının serisine kitap bağlanamaz', !!(await B.c.from('books').insert({ author_id: B.id, title: 'sızma ' + run, series_id: ser.data.id }).select('id').single()).error);
// Plan
const pl = await A.c.from('book_plans').upsert({ book_id: b1.data.id, premise: 'Ana fikir', conflict: 'Çatışma', ending: 'Final' });
ck('W5. hikâye planı kaydedildi', !pl.error, pl.error?.message);
ck('W5b. plan okura/oturumsuza görünmez', ((await B.c.from('book_plans').select('book_id').eq('book_id', b1.data.id)).data ?? []).length === 0 && ((await ANON.from('book_plans').select('book_id')).data ?? []).length === 0);
ck('W5c. başkası plana yazamaz', !!(await B.c.from('book_plans').upsert({ book_id: b1.data.id, premise: 'sızma' })).error);
// Dünya
const w1 = await A.c.from('world_entries').insert({ book_id: b1.data.id, kind: 'city', name: 'Gizli Şehir', description: 'Yazarın notu', is_public: false }).select('id').single();
const w2 = await A.c.from('world_entries').insert({ book_id: b1.data.id, kind: 'rule', name: 'Büyü Kuralı', description: 'Herkese açık', is_public: true }).select('id').single();
ck('W6. dünya kayıtları oluşturuldu', !w1.error && !w2.error, w1.error?.message);
const rw = (await B.c.from('world_entries').select('name').eq('book_id', b1.data.id)).data ?? [];
ck('W6b. okur yalnızca yayımlanan dünya kaydını görür', rw.length === 1 && rw[0].name === 'Büyü Kuralı', JSON.stringify(rw));
ck('W6c. oturumsuz kullanıcı gizli kaydı göremez', ((await ANON.from('world_entries').select('name').eq('book_id', b1.data.id)).data ?? []).every((x) => x.name !== 'Gizli Şehir'));
ck('W6d. okur dünya kaydı ekleyemez', !!(await B.c.from('world_entries').insert({ book_id: b1.data.id, kind: 'city', name: 'sızma' })).error);
// Karakter + özel alanlar
const chr = await A.c.from('book_characters').insert({ book_id: b1.data.id, name: 'Ayşe', appearance: 'Uzun boylu', personality: 'Sakin', goals: 'Şehri kurtarmak' }).select('id').single();
const pv = await A.c.from('character_private').insert({ character_id: chr.data.id, book_id: b1.data.id, fears: 'Karanlık', secrets: 'Büyük sır' });
ck('W7. karakter + özel korku/sır kaydedildi', !chr.error && !pv.error, chr.error?.message ?? pv.error?.message);
const rc = (await B.c.from('book_characters').select('name, appearance, goals').eq('book_id', b1.data.id)).data ?? [];
ck('W7b. okur karakteri ve herkese açık alanlarını görür', rc.length === 1 && rc[0].goals === 'Şehri kurtarmak');
ck('W7c. sır/korku okura ve oturumsuza GÖRÜNMEZ', ((await B.c.from('character_private').select('secrets').eq('book_id', b1.data.id)).data ?? []).length === 0 && ((await ANON.from('character_private').select('secrets')).data ?? []).length === 0);
ck('W7d. yazar kendi sırlarını okur', ((await A.c.from('character_private').select('secrets').eq('book_id', b1.data.id)).data ?? [])[0]?.secrets === 'Büyük sır');
// Profil alanları
const pf = await A.c.from('profiles').update({ cover_url: 'https://example.com/c.jpg', accent: 'plum' }).eq('id', A.id).select('accent');
ck('W8. profil kapak/vurgu rengi kaydedildi', pf.data?.[0]?.accent === 'plum', pf.error?.message);
ck('W8b. geçersiz vurgu rengi reddedilir', !!(await A.c.from('profiles').update({ accent: 'neon' }).eq('id', A.id)).error);
const gp = (await B.c.rpc('get_profile', { p_id: A.id })).data?.[0];
ck('W8c. get_profile kapak, vurgu ve toplam okunma döner', gp?.accent === 'plum' && gp?.cover_url && typeof gp?.total_reads !== 'undefined', JSON.stringify(gp));
// Keşif RPC'leri
const bal = await B.c.rpc('balanced_books', { p_limit: 10, p_offset: 0 });
ck('W9. dengeli keşif sıralaması çalışır', !bal.error && Array.isArray(bal.data), bal.error?.message);
const ris = await B.c.rpc('rising_authors', { p_limit: 5 });
ck('W9b. yükselen yazarlar çalışır', !ris.error && Array.isArray(ris.data), ris.error?.message);
const rp = await B.c.rpc('reader_picks', { p_limit: 5 });
ck('W9c. okurların önerdikleri çalışır', !rp.error && Array.isArray(rp.data), rp.error?.message);
// Okuma → analitik
await B.c.rpc('record_read', { p_chapter: ch.data.id, p_percent: 1, p_offset: 0 });
const bs = (await A.c.rpc('author_book_stats')).data ?? []; const mine = bs.find((x) => x.id === b1.data.id);
ck('W10. yazar kitap analitiği gerçek okunmayı yansıtır (1 okuyucu, 300 sn yazım)', mine && Number(mine.readers) === 1 && Number(mine.writing_seconds) === 300, JSON.stringify(mine));
ck('W10b. okur yazar analitiğinde kitap görmez', ((await B.c.rpc('author_book_stats')).data ?? []).every((x) => x.id !== b1.data.id));
const cs = (await A.c.rpc('author_chapter_stats', { p_book: b1.data.id })).data ?? [];
ck('W10c. bölüm analitiği döner', cs.length === 1 && cs[0].reads >= 1, JSON.stringify(cs));
ck('W10d. başkasının bölüm analitiği boş', ((await B.c.rpc('author_chapter_stats', { p_book: b1.data.id })).data ?? []).length === 0);
// Kitap önerisi (m22)
const recBody = { author_id: B.id, kind: 'recommendation', body: 'Çok sevdim ' + run, book_id: b1.data.id };
const rr = await B.c.from('posts').insert(recBody).select('id').single();
ck('W12. okur okuduğu kitabı önerir', !rr.error, rr.error?.message);
ck('W12b. yazar kendi kitabını öneremez', !!(await A.c.from('posts').insert({ ...recBody, author_id: A.id }).select('id').single()).error);
ck('W12c. okumadığı kitabı öneremez', !!(await A.c.from('posts').insert({ ...recBody, author_id: A.id, book_id: b3.data.id }).select('id').single()).error);
ck('W12d. öneri kitap sayfasında listelenir', ((await ANON.from('posts').select('id').eq('book_id', b1.data.id).eq('kind', 'recommendation')).data ?? []).length === 1);
// Doğrudan yayımlı oluşturma (m23)
await B.c.from('follows').insert({ follower_id: B.id, followee_id: A.id });
const dp = await A.c.from('books').insert({ author_id: A.id, title: 'Doğrudan yayımlı ' + run, visibility: 'published' }).select('id, published_at').single();
ck('W13. doğrudan yayımlı kitap published_at alır', !dp.error && !!dp.data?.published_at, dp.error?.message);
ck('W13b. takipçi "yeni kitap" bildirimi alır', ((await B.c.from('notifications').select('id').eq('book_id', dp.data?.id ?? '00000000-0000-0000-0000-000000000000').eq('type', 'new_book')).data ?? []).length === 1);
await A.c.from('books').delete().eq('id', dp.data.id);
// Seri silinince kitaplar silinmez, seri bağı kalkar
await A.c.from('book_series').delete().eq('id', ser.data.id);
const left = (await A.c.from('books').select('id, series_id').in('id', [b1.data.id, b2.data.id, b3.data.id])).data ?? [];
ck('W11. seri silinince 3 kitap durur ve seri bağı kalkar', left.length === 3 && left.every((x) => x.series_id === null), JSON.stringify(left));
await A.c.from('books').delete().in('id', [b1.data.id, b2.data.id, b3.data.id]);
console.log(`\nSONUÇ: ${pass} geçti, ${fail} başarısız`); process.exit(fail ? 1 : 0);
