// Senaryo C (topluluk) + güvenlik/yetki senaryoları — GERÇEK Supabase, anon anahtarla, yeni test kullanıcılarıyla.
import { createClient } from '@supabase/supabase-js';
const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const mk = () => createClient(url, key, { auth: { persistSession: false } });
const run = Date.now().toString(36); const pw = 'Test-' + run + '-Aa1!';
let pass = 0, fail = 0; const ck = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'OK  ' : 'FAIL'} ${n}${c ? '' : ' → ' + x}`); };
const sx = async (t) => { const c = mk(); const r = await c.auth.signUp({ email: `yaprak.sc.${t}.${run}@gmail.com`, password: pw, options: { data: { username: `${t}_${run}`.slice(0, 24), birth_date: '1992-03-03' } } }); if (r.error) throw new Error(r.error.message); return { c, id: r.data.user.id }; };
const P = await sx('sp'), Q = await sx('sq'), R = await sx('sr'), ANON = { c: mk() };
const cnt = async (c, t, f) => { let q = c.from(t).select('*', { count: 'exact', head: true }); for (const [k, v] of Object.entries(f)) q = q.eq(k, v); return (await q).count; };

// ---- Senaryo C: topluluk ----
const post = (await P.c.from('posts').insert({ author_id: P.id, kind: 'post', body: 'Merhaba topluluk ' + run }).select('id').single()).data;
ck('C1. gönderi oluşturuldu', !!post?.id);
ck('C2. başka kullanıcı gönderiyi beğenir', !(await Q.c.from('post_likes').insert({ post_id: post.id, user_id: Q.id })).error);
ck('C2b. aynı kullanıcı ikinci kez beğenemez', !!(await Q.c.from('post_likes').insert({ post_id: post.id, user_id: Q.id })).error);
ck('C2c. beğeni sayısı 1', (await P.c.from('posts').select('like_count').eq('id', post.id).single()).data.like_count === 1);
ck('C2d. başkası adına beğeni atılamaz', !!(await R.c.from('post_likes').insert({ post_id: post.id, user_id: Q.id })).error);
await Q.c.from('post_likes').delete().eq('post_id', post.id).eq('user_id', Q.id);
ck('C2e. beğeni kaldırılınca sayı 0', (await P.c.from('posts').select('like_count').eq('id', post.id).single()).data.like_count === 0);
const cm = await Q.c.from('post_comments').insert({ post_id: post.id, user_id: Q.id, body: 'Güzel gönderi' });
ck('C3. yorum yapıldı + sayaç 1', !cm.error && (await P.c.from('posts').select('comment_count').eq('id', post.id).single()).data.comment_count === 1, cm.error?.message);
ck('C3b. gönderi sahibine yorum bildirimi gitti', (await cnt(P.c, 'notifications', { type: 'post_comment' })) === 1);
ck('C4. takip edilir', !(await Q.c.from('follows').insert({ follower_id: Q.id, followee_id: P.id })).error);
const prof = async (c, id) => (await c.from('profiles').select('id').eq('id', id)).data;
const fc = async () => { const r = await P.c.rpc('profile_with_counts', { p_id: P.id }); return r; };
ck('C4b. takip bildirimi gitti', (await cnt(P.c, 'notifications', { type: 'follow' })) === 1);
ck('C4c. aynı kişiyi ikinci kez takip edilemez', !!(await Q.c.from('follows').insert({ follower_id: Q.id, followee_id: P.id })).error);
const fl = (await Q.c.from('follows').select('follower_id').eq('followee_id', P.id)).data?.length;
ck('C4d. takipçi sayısı 1', fl === 1);
await Q.c.from('follows').delete().eq('follower_id', Q.id).eq('followee_id', P.id);
ck('C4e. takipten çıkınca sayı 0', ((await Q.c.from('follows').select('follower_id').eq('followee_id', P.id)).data?.length ?? 0) === 0);
await Q.c.from('follows').insert({ follower_id: Q.id, followee_id: P.id });
// bildirim okundu
const upd = await P.c.from('notifications').update({ read: true }).eq('user_id', P.id).eq('read', false).select('id');
ck('C5. bildirimler okundu işaretlenir', !upd.error && upd.data.length >= 2, upd.error?.message);
ck('C5b. başkasının bildirimi görünmez/değişmez', ((await R.c.from('notifications').select('id')).data ?? []).length === 0);
// mesajlaşma
ck('C6. özel mesaj gönderildi', !(await Q.c.from('messages').insert({ sender_id: Q.id, recipient_id: P.id, body: 'Selam P' })).error);
ck('C6b. alıcı mesajı görür', ((await P.c.from('messages').select('id').eq('sender_id', Q.id)).data ?? []).length === 1);
ck('C6c. üçüncü kişi mesajı okuyamaz', ((await R.c.from('messages').select('id')).data ?? []).length === 0);
ck('C6d. başkası adına mesaj gönderilemez', !!(await R.c.from('messages').insert({ sender_id: Q.id, recipient_id: P.id, body: 'sahte' })).error);
await P.c.rpc('mark_thread_read', { p_other: Q.id });
ck('C6e. alıcı okundu işaretler (mark_thread_read)', (await Q.c.from('messages').select('read_at').eq('sender_id', Q.id)).data?.[0]?.read_at != null);
ck('C6e2. alıcı doğrudan read_at yazamaz (yalnızca RPC)', ((await R.c.from('messages').update({ read_at: new Date().toISOString() }).eq('recipient_id', P.id).select('id')).data ?? []).length === 0);
ck('C6f. gönderen mesaj içeriğini değiştiremez', ((await Q.c.from('messages').update({ body: 'değişti' }).eq('sender_id', Q.id).select('id')).data ?? []).length === 0 || (await P.c.from('messages').select('body').eq('sender_id', Q.id).single()).data.body === 'Selam P');
// kulüp
const pubClub = (await P.c.from('reading_groups').insert({ owner_id: P.id, name: 'Açık ' + run, description: '', kind: 'public' }).select('id').single()).data;
ck('C7. okuma kulübüne katılma (açık)', !(await Q.c.rpc('join_club', { p_group: pubClub.id })).error);
ck('C7b. üye sayısı 2', (await P.c.from('reading_groups').select('member_count').eq('id', pubClub.id).single()).data.member_count === 2);

// ---- Güvenlik ----
const prvR = await P.c.from('reading_groups').insert({ owner_id: P.id, name: 'Özel ' + run, description: 'gizli', kind: 'private' }).select('id').single();
ck('C8. özel kulüp oluşturulur (sahibi kendi kulübünü görür)', !prvR.error, prvR.error?.message);
const prvClub = prvR.data ?? { id: '00000000-0000-0000-0000-000000000000' };
await P.c.from('group_posts').insert({ group_id: prvClub.id, user_id: P.id, body: 'Gizli kulüp mesajı' });
ck('S1. özel kulüp mesajları üye olmayana kapalı', ((await R.c.from('group_posts').select('id').eq('group_id', prvClub.id)).data ?? []).length === 0);
ck('S1b. üye olmayan özel kulübe yazamaz', !!(await R.c.from('group_posts').insert({ group_id: prvClub.id, user_id: R.id, body: 'sızma' })).error);
ck('S1c. özel kulübe join_club ile girilemez', !!(await R.c.rpc('join_club', { p_group: prvClub.id })).error);
ck('S1d. özel kulüp anon\'a kapalı', ((await ANON.c.from('group_posts').select('id').eq('group_id', prvClub.id)).data ?? []).length === 0);
const draft = (await P.c.from('books').insert({ author_id: P.id, title: 'Gizli Taslak ' + run, description: 'd', visibility: 'draft' }).select('id').single()).data;
const dch = (await P.c.from('book_chapters').insert({ book_id: draft.id, position: 1, title: 'x', content: 'gizli içerik', status: 'draft' }).select('id').single()).data;
ck('S2. başkasının taslak kitabı görünmez', ((await R.c.from('books').select('id').eq('id', draft.id)).data ?? []).length === 0);
ck('S2b. başkasının taslak bölümü görünmez', ((await R.c.from('book_chapters').select('id').eq('id', dch.id)).data ?? []).length === 0);
ck('S2c. anon taslağı göremez', ((await ANON.c.from('books').select('id').eq('id', draft.id)).data ?? []).length === 0);
ck('S3. başkasının kitabı düzenlenemez', ((await R.c.from('books').update({ title: 'ele geçirildi' }).eq('id', draft.id).select('id')).data ?? []).length === 0);
ck('S3b. başkasının bölümü düzenlenemez', ((await R.c.from('book_chapters').update({ content: 'x' }).eq('id', dch.id).select('id')).data ?? []).length === 0);
ck('S3c. başkasının bölümü silinemez', ((await R.c.from('book_chapters').delete().eq('id', dch.id).select('id')).data ?? []).length === 0);
ck('S4. başkasının profili değiştirilemez', ((await R.c.from('profiles').update({ display_name: 'Hacklendi' }).eq('id', P.id).select('id')).data ?? []).length === 0);
ck('S4b. kendi rolünü yükseltemez', ((await R.c.from('profiles').update({ role: 'admin' }).eq('id', R.id).select('id')).data ?? []).length === 0 || (await R.c.from('profiles').select('role').eq('id', R.id).single()).data.role === 'user');
// engelleme
await P.c.from('blocked_users').insert({ blocker_id: P.id, blocked_id: R.id });
const pub = (await P.c.from('books').insert({ author_id: P.id, title: 'Engel Testi ' + run, description: 'd', visibility: 'published' }).select('id').single()).data;
await P.c.from('book_chapters').insert({ book_id: pub.id, position: 1, title: 'x', content: 'metin', status: 'published' });
ck('S5. engellenen kullanıcı engelleyeni takip edemez', !!(await R.c.from('follows').insert({ follower_id: R.id, followee_id: P.id })).error);
ck('S5b. engellenen kullanıcı engelleyene mesaj atamaz', !!(await R.c.from('messages').insert({ sender_id: R.id, recipient_id: P.id, body: 'merhaba' })).error);
ck('S5c. engellenen kullanıcı engelleyenin kitabına yorum yapamaz', !!(await R.c.from('comments').insert({ book_id: pub.id, user_id: R.id, body: 'yorum' })).error);
ck('S5d. engellenen kullanıcı engelleyenin gönderisini göremez', ((await R.c.from('posts').select('id').eq('id', post.id)).data ?? []).length === 0);
ck('S5e. engellenen kullanıcı gönderiyi beğenemez', !!(await R.c.from('post_likes').insert({ post_id: post.id, user_id: R.id })).error);
ck('S5f. engellenen kullanıcı gönderiye yorum yapamaz', !!(await R.c.from('post_comments').insert({ post_id: post.id, user_id: R.id, body: 'x' })).error);
// anon görünürlük
ck('S6. anon yayımlı kitabı görür', ((await ANON.c.from('books').select('id').eq('id', pub.id)).data ?? []).length === 1);
ck('S6b. anon mesajları göremez', ((await ANON.c.from('messages').select('id')).data ?? []).length === 0);
ck('S6c. anon bildirimleri göremez', ((await ANON.c.from('notifications').select('id')).data ?? []).length === 0);
ck('S6d. anon kitaplık/ilerleme göremez', ((await ANON.c.from('reading_progress').select('book_id')).data ?? []).length === 0);
ck('S6e. anon doğum tarihi okuyamaz', !!(await ANON.c.from('profiles').select('birth_date').limit(1)).error);
ck('S6f. anon yazma yapamaz (gönderi)', !!(await ANON.c.from('posts').insert({ author_id: P.id, kind: 'post', body: 'x' })).error);
// ---- Senaryo B ek: kitap tamamlama → kitaplık / dünya verileri ----
const cb = (await P.c.from('books').insert({ author_id: P.id, title: 'Tamamlanacak ' + run, description: 'd', visibility: 'published' }).select('id').single()).data;
const c1 = (await P.c.from('book_chapters').insert({ book_id: cb.id, position: 1, title: 'Bir', content: 'Birinci bölüm metni burada.', status: 'published' }).select('id').single()).data;
const c2 = (await P.c.from('book_chapters').insert({ book_id: cb.id, position: 2, title: 'İki', content: 'İkinci ve son bölüm.', status: 'published' }).select('id').single()).data;
await Q.c.rpc('record_read', { p_chapter: c1.id, p_percent: 100, p_offset: 0 });
let pr = (await Q.c.from('reading_progress').select('completed, percent').eq('book_id', cb.id).single()).data;
ck('B1. ilk bölüm bitince kitap henüz tamamlanmış sayılmaz', pr?.completed === false, JSON.stringify(pr));
await Q.c.rpc('record_read', { p_chapter: c2.id, p_percent: 100, p_offset: 0 });
pr = (await Q.c.from('reading_progress').select('completed, percent').eq('book_id', cb.id).single()).data;
ck('B2. son bölüm bitince kitap tamamlandı olarak işaretlenir', pr?.completed === true, JSON.stringify(pr));
const ov = (await Q.c.rpc('reader_overview')).data;
ck('B3. okuyucu özeti: tamamlanan kitap sayısı arttı', ov?.books_completed >= 1, JSON.stringify(ov));
const gd = (await Q.c.rpc('garden', { p_user: Q.id })).data;
ck('B4. Yaprak Dünyası (bahçe): tamamlanan kitap görünür', gd?.completed >= 1 && (gd?.trees ?? []).length >= 1, JSON.stringify({ completed: gd?.completed, trees: gd?.trees?.length }));
console.log(`\nSonuç: ${pass} geçti, ${fail} başarısız`); process.exit(fail ? 1 : 0);
