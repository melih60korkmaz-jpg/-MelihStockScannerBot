// Senaryo B (okuyucu) arayüzden uçtan uca: kayıt → arama → takip → kitaplık → beğeni → yorum; sonra sunucu doğrulaması ve yeniden açılış: uygulamanın WEB derlemesi, Chromium (Playwright), GERÇEK Supabase.
// Tarayıcı istekleri Node üzerinden proxy'lenir (TLS doğrulaması açık). Önkoşul: npx expo export --platform web --output-dir /tmp/webout
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, ref = new URL(url).hostname.split('.')[0];
const ROOT = '/tmp/webout', PORT = 8096;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf', '.map': 'application/json' };
const srv = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(ROOT, 'index.html'); r.writeHead(200, { 'content-type': mime[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(PORT);
let pass = 0, fail = 0; const ck = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'OK  ' : 'FAIL'} ${n}${c ? '' : ' → ' + x}`); };
const run = Date.now().toString(36);
const mkApi = () => createClient(url, key, { auth: { persistSession: false } });
const W = mkApi(); const wr = await W.auth.signUp({ email: `yaprak.ui3.w.${run}@gmail.com`, password: 'Test-' + run + '-Aa1!', options: { data: { username: 'w3_' + run, birth_date: '1990-01-01' } } });
const wid = wr.data.user.id; const title = 'Mavi Sokak Hikâyesi ' + run;
const book = (await W.from('books').insert({ author_id: wid, title, description: 'Test kitabı', visibility: 'published' }).select('id').single()).data;
await W.from('book_chapters').insert({ book_id: book.id, position: 1, title: 'Bir', content: 'Sokağın sonunda mavi bir kapı vardı. '.repeat(20), status: 'published' });
const email = `yaprak.ui3.r.${run}@gmail.com`, pw = 'Test-' + run + '-Aa1!', uname = 'r3_' + run;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 420, height: 860 } });
await ctx.route(`${url}/**`, async (route) => {
  const req = route.request(); const headers = { ...req.headers() }; delete headers['host']; delete headers['content-length'];
  try { const res = await fetch(req.url(), { method: req.method(), headers, body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer() });
    const h = {}; res.headers.forEach((v, k) => { if (!['content-encoding', 'content-length', 'transfer-encoding'].includes(k)) h[k] = v; });
    return route.fulfill({ status: res.status, headers: { ...h, 'access-control-allow-origin': '*' }, body: Buffer.from(await res.arrayBuffer()) }); } catch { return route.abort('failed'); }
});
const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const body = () => page.evaluate(() => document.body.innerText);
const fieldByLabel = (label) => page.locator(`xpath=//*[normalize-space(text())="${label}"]/following::input[1]`).first();

// 1) Kayıt (arayüzden)
await page.goto(`http://localhost:${PORT}/`); await page.getByText('Hesabın yok mu? Kayıt ol').first().waitFor({ timeout: 30000 });
await page.getByText('Hesabın yok mu? Kayıt ol').first().click({ force: true });
await fieldByLabel('Kullanıcı adı').fill(uname);
await fieldByLabel('Doğum tarihi (YYYY-AA-GG)').fill('1993-04-04');
await fieldByLabel('E-posta').fill(email); await fieldByLabel('Şifre').fill(pw);
await page.getByText('Hesap oluştur', { exact: true }).click({ force: true });
await page.getByText('Keşfet', { exact: true }).first().waitFor({ timeout: 30000 }).catch(() => {});
const tabsVisible = (await body()).includes('Merhaba');
ck('B1. arayüzden kayıt olununca uygulamaya girilir (sekmeler görünür)', tabsVisible, (await body()).slice(0, 160).replace(/\n/g, ' | '));
// sunucu: kullanıcı ve profil
const RV = mkApi(); const li = await RV.auth.signInWithPassword({ email, password: pw });
ck('B1b. sunucuda hesap oluştu ve giriş yapılabilir', !li.error, li.error?.message);
const rid = li.data?.user?.id;
ck('B1c. profil tetikleyiciyle oluştu (kullanıcı adı doğru)', (await RV.from('profiles').select('username').eq('id', rid).single()).data?.username === uname);
// 2) Keşfet'te ara
await page.getByText('Keşfet', { exact: true }).first().click({ force: true });
const box = page.locator('input').first(); await box.click({ force: true }); await page.keyboard.type('mavi sokak hikayesi ' + run, { delay: 30 });
await page.waitForTimeout(3000); // debounce + sonuçlar
await page.getByText(title).first().waitFor({ timeout: 20000 }).catch(() => {});
ck('B2. Keşfet aramasında kitap bulunur', (await body()).includes(title));
await page.screenshot({ path: '/tmp/claude-0/s/495110032362/scratchpad/search.png' });
await page.getByRole('button', { name: new RegExp(title) }).first().click();
await page.waitForTimeout(3000); console.log('URL', page.url()); await page.screenshot({ path: '/tmp/claude-0/s/495110032362/scratchpad/afterclick.png' });
await page.getByText('İlk bölümü oku').first().waitFor({ timeout: 20000 });
ck('B3. kitap detayı açılır', (await body()).includes('Test kitabı'));
// 3) Beğen, kitaplığa ekle, yorum
await page.getByRole('button', { name: /^Beğen/ }).filter({ visible: true }).first().click({ force: true }); await page.waitForTimeout(1500);
await page.getByText('Kitaplığa ekle').filter({ visible: true }).first().click({ force: true }); await page.waitForTimeout(800);
const shelfRows = await page.locator('text=/Okumak istediklerim|Okuyorum|Favoriler|Okudum/').filter({ visible: true }).count();
if (shelfRows) await page.locator('text=/Okumak istediklerim|Okuyorum|Favoriler|Okudum/').filter({ visible: true }).first().click({ force: true });
await page.waitForTimeout(1500);
const cbox = page.locator('textarea, input').filter({ hasNot: page.locator('x') }); 
await page.getByPlaceholder('Yorum yaz…').filter({ visible: true }).first().fill('Harika bir başlangıç!');
await page.getByText('Gönder', { exact: true }).filter({ visible: true }).first().click({ force: true }); await page.waitForTimeout(2000);
// yazarı takip et
await page.getByText('@w3_' + run).filter({ visible: true }).first().click({ force: true });
await page.getByText('Takip et', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 20000 });
await page.getByText('Takip et', { exact: true }).filter({ visible: true }).first().click({ force: true }); await page.waitForTimeout(2000);
// 4) Sunucu doğrulaması
ck('B4. beğeni sunucuya kaydedildi', (await RV.from('book_likes').select('book_id').eq('book_id', book.id).eq('user_id', rid)).data?.length === 1);
ck('B5. kitap rafa eklendi', ((await RV.from('shelf_books').select('book_id').eq('book_id', book.id)).data ?? []).length === 1, 'raf satırı yok');
ck('B6. yorum sunucuya kaydedildi', ((await RV.from('comments').select('body').eq('book_id', book.id)).data ?? []).some((c) => c.body === 'Harika bir başlangıç!'));
ck('B7. yazar takip edildi', (await RV.from('follows').select('followee_id').eq('follower_id', rid).eq('followee_id', wid)).data?.length === 1);
const notes = (await W.from('notifications').select('type').eq('user_id', wid)).data?.map((n) => n.type) ?? [];
ck('B8. yazara gerçek bildirimler gitti (takip, beğeni, yorum)', ['follow', 'book_like', 'comment'].every((t) => notes.includes(t)), notes.join(','));
// 5) Uygulama yeniden açılınca durum korunur
await page.reload(); await page.waitForTimeout(3000);
await page.goto(`http://localhost:${PORT}/book/${book.id}`); await page.getByText('İlk bölümü oku').first().waitFor({ timeout: 30000 });
await page.waitForTimeout(2500);
const t2 = await body();
ck('B9. yeniden açılınca oturum korunur (giriş ekranı çıkmaz)', !t2.includes('Hesabın yok mu'));
ck('B9b. yeniden açılınca beğeni görünür (Beğen · 1)', /Beğen · 1/.test(t2) || /1/.test((t2.match(/Beğen[^\n]*/) ?? [''])[0]), (t2.match(/Beğen[^\n]*/) ?? [''])[0]);
ck('B9c. yeniden açılınca yorum görünür', t2.includes('Harika bir başlangıç!'));
ck('B10. sayfa hatası yok (JS çökmesi)', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close(); srv.close();
console.log(`\nSonuç: ${pass} geçti, ${fail} başarısız`); process.exit(fail ? 1 : 0);
