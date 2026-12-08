// Gerçek Supabase projesine karşı uçtan uca akış testi. .env değerlerini ortamdan okur.
import { createClient } from '@supabase/supabase-js';
const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const mk = () => createClient(url, key, { auth: { persistSession: false } });
const run = Date.now().toString(36);
let pass = 0, fail = 0;
const ck = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${cond ? '' : ' → ' + extra}`); };
const must = (r, name) => { if (r.error) { ck(name, false, r.error.message); throw new Error('dur: ' + name); } return r.data; };

const A = mk(), B = mk();
const pw = 'Test-' + run + '-Aa1!';
async function signup(c, tag) {
  const r = await c.auth.signUp({ email: `yaprak.${tag}.${run}@gmail.com`, password: pw, options: { data: { username: `${tag}_${run}`.slice(0, 24), birth_date: '1995-05-05' } } });
  if (r.error) { ck(`1. kayıt ${tag}`, false, r.error.message); throw new Error('kayıt'); }
  if (!r.data.session) { ck(`1. kayıt ${tag}`, false, 'oturum yok → e-posta doğrulaması açık (Auth > Providers > Email > Confirm email kapatılmalı)'); throw new Error('onay'); }
  ck(`1. kayıt ${tag} (oturum açıldı)`, true); return r.data.user.id;
}
try {
  const a = await signup(A, 'yazar'), b = await signup(B, 'okur');
  const pa = must(await A.from('profiles').select('username').eq('id', a).single(), 'profil'); ck('3. profil tetikleyiciyle oluştu', !!pa.username);
  must(await A.from('profiles').update({ bio: 'Merhaba' }).eq('id', a), 'profil düzenle');
  ck('3. profil düzenlendi', (await A.from('profiles').select('bio').eq('id', a).single()).data.bio === 'Merhaba');
  const sh = must(await A.from('reading_shelves').select('id').eq('user_id', a), 'raflar'); ck('sistem rafları (5)', sh.length === 5, sh.length);

  const cat = must(await A.from('book_categories').select('id').eq('slug', 'fantastik').single(), 'kategori');
  const png = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1,8,6,0,0,0,31,21,196,137,0,0,0,10,73,68,65,84,120,156,99,0,1,0,0,5,0,1,13,10,45,180,0,0,0,0,73,69,78,68,174,66,96,130]);
  const up = await A.storage.from('covers').upload(`${a}/kapak.png`, png, { contentType: 'image/png' });
  ck('5. kapak yüklendi', !up.error, up.error?.message);
  const bad = await A.storage.from('covers').upload(`${b}/x.png`, png, { contentType: 'image/png' });
  ck('5b. başkasının klasörüne yükleme reddedildi', !!bad.error);
  const cover = A.storage.from('covers').getPublicUrl(`${a}/kapak.png`).data.publicUrl;
  const book = must(await A.from('books').insert({ author_id: a, title: 'E2E Kitap ' + run, description: 'test', category_id: cat.id, cover_url: cover, visibility: 'published' }).select('id').single(), '4. kitap');
  ck('4. kitap oluşturuldu', !!book.id);
  const ch = must(await A.from('book_chapters').insert({ book_id: book.id, position: 1, title: 'Bir', content: 'Bir varmış bir yokmuş' }).select('id').single(), '6. bölüm');
  ck('6. taslak bölüm kaydedildi', true);
  ck('6b. okur taslağı göremez', (await B.from('book_chapters').select('id').eq('id', ch.id)).data.length === 0);
  must(await A.from('book_chapters').update({ status: 'published' }).eq('id', ch.id), '7. yayım');
  ck('7. bölüm yayımlandı', (await A.from('books').select('chapter_count').eq('id', book.id).single()).data.chapter_count === 1);

  ck('9. okur kitabı keşfeder', (await B.from('books').select('id').eq('visibility', 'published').eq('id', book.id)).data.length === 1);
  const rb = must(await B.from('reading_shelves').select('id').eq('system_key', 'want').single(), 'raf');
  must(await B.from('shelf_books').insert({ shelf_id: rb.id, book_id: book.id }), '10. raf');
  ck('10. kitaplığa eklendi', true);
  const gch = must(await B.from('book_chapters').select('content').eq('id', ch.id).single(), '11. oku'); ck('11. bölüm okundu', gch.content.includes('varmış'));
  must(await B.rpc('record_read', { p_chapter: ch.id, p_percent: 0.6, p_offset: 321 }), '12. ilerleme');
  const pr = must(await B.from('reading_progress').select('scroll_offset').eq('book_id', book.id).single(), 'ilerleme oku'); ck('12. okuma konumu kaydedildi', pr.scroll_offset === 321);
  must(await B.from('book_likes').insert({ book_id: book.id, user_id: b }), '13. beğeni'); ck('13. beğenildi', true);
  must(await B.from('follows').insert({ follower_id: b, followee_id: a }), '14. takip'); ck('14. yazar takip edildi', true);
  must(await B.from('comments').insert({ book_id: book.id, user_id: b, body: 'Çok güzel!' }), '15. yorum'); ck('15. yorum yazıldı', true);

  const n = must(await A.from('notifications').select('type'), '16. bildirim'); const types = n.map((x) => x.type).sort();
  ck('16. yazar bildirimleri (takip, beğeni, yorum)', ['book_like', 'comment', 'follow'].every((t) => types.includes(t)), types.join(','));
  const bk = must(await A.from('books').select('read_count,like_count,comment_count').eq('id', book.id).single(), '17');
  ck('17. istatistik: 1 okunma, 1 beğeni, 1 yorum', bk.read_count === 1 && bk.like_count === 1 && bk.comment_count === 1, JSON.stringify(bk));
  const reads = must(await A.from('chapter_reads').select('user_id').eq('book_id', book.id), '17b'); ck('17b. yazar tekil okuyucuyu görür', reads.length === 1);

  // güvenlik
  await B.from('books').update({ title: 'hack' }).eq('id', book.id);
  ck('S1. okur kitabı düzenleyemez', (await A.from('books').select('title').eq('id', book.id).single()).data.title.startsWith('E2E'));
  await A.from('books').update({ read_count: 9999 }).eq('id', book.id);
  ck('S2. yazar sayacı sahteleyemez', (await A.from('books').select('read_count').eq('id', book.id).single()).data.read_count === 1);
  const r = await B.from('profiles').update({ role: 'admin' }).eq('id', b);
  ck('S3. kullanıcı kendini admin yapamaz', (await B.from('profiles').select('role').eq('id', b).single()).data.role === 'user');
  ck('S4. başkasının ilerlemesi görünmez', (await A.from('reading_progress').select('*')).data.length === 0);

  // 18. başka cihaz
  const B2 = mk(); must(await B2.auth.signInWithPassword({ email: `yaprak.okur.${run}@gmail.com`, password: pw }), '18. giriş');
  const p2 = must(await B2.from('reading_progress').select('scroll_offset').eq('book_id', book.id).single(), '18');
  const l2 = must(await B2.from('book_likes').select('book_id').eq('user_id', b), '18b');
  ck('18. yeni cihazdan girişte ilerleme, beğeni korunuyor', p2.scroll_offset === 321 && l2.length === 1);
  // temizlik: kitabı sil (kullanıcılar auth panelinden silinebilir)
  await A.from('books').delete().eq('id', book.id); await A.storage.from('covers').remove([`${a}/kapak.png`]);
} catch (e) { if (!/^(dur|kayıt|onay)/.test(e.message)) { console.log('HATA', e.message); fail++; } }
console.log(`\nSonuç: ${pass} geçti, ${fail} başarısız`); process.exit(fail ? 1 : 0);
