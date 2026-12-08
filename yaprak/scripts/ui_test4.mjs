// Senaryo A (yazar) arayüzden uçtan uca: kayıt → kitap oluştur → bölüm yaz (otomatik kayıt) → yayımla → yeni bölüm; sunucu doğrulaması: uygulamanın WEB derlemesi, Chromium (Playwright), GERÇEK Supabase.
// Tarayıcı istekleri Node üzerinden proxy'lenir (TLS doğrulaması açık). Önkoşul: npx expo export --platform web --output-dir /tmp/webout
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, ref = new URL(url).hostname.split('.')[0];
const ROOT = '/tmp/webout', PORT = 8094;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf', '.map': 'application/json' };
const srv = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(ROOT, 'index.html'); r.writeHead(200, { 'content-type': mime[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(PORT);
let pass = 0, fail = 0; const ck = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'OK  ' : 'FAIL'} ${n}${c ? '' : ' → ' + x}`); };
const run = Date.now().toString(36);
const mkApi = () => createClient(url, key, { auth: { persistSession: false } });
const email = `yaprak.ui4.${run}@gmail.com`, pw = 'Test-' + run + '-Aa1!', uname = 'a4_' + run;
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
const vis = (loc) => loc.filter({ visible: true }).first();
const fieldByLabel = (label) => vis(page.locator(`xpath=//*[normalize-space(text())="${label}"]/following::*[self::input or self::textarea][1]`));
const tap = (text, exact = true) => vis(page.getByText(text, { exact })).click({ force: true });
const shot = (n) => page.screenshot({ path: `/tmp/claude-0/s/495110032362/scratchpad/ui4_${n}.png` });

// A1-2: kayıt (arayüz)
await page.goto(`http://localhost:${PORT}/`); await page.getByText('Hesabın yok mu? Kayıt ol').first().waitFor({ timeout: 30000 });
await tap('Hesabın yok mu? Kayıt ol');
await fieldByLabel('Kullanıcı adı').fill(uname); await fieldByLabel('Doğum tarihi (YYYY-AA-GG)').fill('1991-02-02');
await fieldByLabel('E-posta').fill(email); await fieldByLabel('Şifre').fill(pw);
await tap('Hesap oluştur');
await page.getByText('Merhaba').first().waitFor({ timeout: 30000 }).catch(() => {});
const U = mkApi(); const li = await U.auth.signInWithPassword({ email, password: pw }); const uid = li.data?.user?.id;
ck('A1. arayüzden kayıt (yazar hesabı)', !li.error && !!uid, li.error?.message);
// A3: profil düzenle
await page.goto(`http://localhost:${PORT}/profile`); await page.waitForTimeout(2500); await shot('profile');
// A4-5: yeni kitap
await page.goto(`http://localhost:${PORT}/write`); await page.getByText('+ Yeni kitap').first().waitFor({ timeout: 20000 });
await tap('+ Yeni kitap');
await fieldByLabel('Kitap adı').fill('Arayüz Kitabı ' + run);
await fieldByLabel('Açıklama').fill('Arayüzden yazılan açıklama.');
await fieldByLabel('Etiketler (virgülle ayırın, en fazla 10)').fill('deneme, ui');
await tap('Kaydet');
await page.getByText('+ Yeni bölüm').first().waitFor({ timeout: 20000 }).catch(() => {});
const bk = (await U.from('books').select('id, title, visibility, description').eq('author_id', uid)).data ?? [];
ck('A2. kitap sunucuya kaydedildi (taslak)', bk.length === 1 && bk[0].title === 'Arayüz Kitabı ' + run && bk[0].visibility === 'draft', JSON.stringify(bk));
const bid = bk[0]?.id;
const tg = (await U.from('book_tags').select('tag').eq('book_id', bid)).data?.map((t) => t.tag).sort();
ck('A2b. etiketler kaydedildi', JSON.stringify(tg) === JSON.stringify(['deneme', 'ui']), JSON.stringify(tg));
// A6-7: ilk bölüm, taslak
await tap('+ Yeni bölüm');
await page.locator('textarea').first().waitFor({ timeout: 20000 });
await vis(page.locator('input')).fill('Birinci Bölüm');
const ta = page.locator('textarea').first(); await ta.click(); await page.keyboard.type('Gün doğarken kasaba hâlâ uykudaydı. ', { delay: 5 }); await page.keyboard.type('Kimse kapıyı çalmadı.', { delay: 5 });
await page.waitForFunction(() => /Kaydedildi/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
const ch1 = (await U.from('book_chapters').select('id, title, content, status').eq('book_id', bid).order('position')).data ?? [];
ck('A3. bölüm otomatik kaydedildi (taslak) — başlık ve metin sunucuda', ch1.length === 1 && ch1[0].status === 'draft' && ch1[0].content.includes('Kimse kapıyı çalmadı.') && ch1[0].title === 'Birinci Bölüm', JSON.stringify(ch1).slice(0, 200));
const anon = mkApi();
ck('A3b. taslak bölümü okur (anon) göremez', ((await anon.from('book_chapters').select('id').eq('id', ch1[0]?.id)).data ?? []).length === 0);
// A8: yayımla
await tap('Yayımla');
await page.waitForTimeout(2500); await shot('publish');
const st = (await U.from('book_chapters').select('status, published_at').eq('id', ch1[0].id).single()).data;
ck('A4. bölüm yayımlandı (status=published, tarih var)', st?.status === 'published' && !!st?.published_at, JSON.stringify(st));
// Kitap yayını: Kitap ayarları → "Kitabı herkese yayımla"
await page.goBack().catch(() => {}); await page.waitForTimeout(1500);
await page.goto(`http://localhost:${PORT}/write/book?id=${bid}`); await page.getByText('Kitabı herkese yayımla').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
const sw = page.locator('[role="switch"]'); const n = await sw.count();
for (let i = 0; i < n; i++) { const lab = await sw.nth(i).evaluate((el) => el.closest('div')?.parentElement?.innerText ?? ''); if (/Kitabı herkese yayımla/.test(lab)) { const on = await sw.nth(i).getAttribute('aria-checked'); if (on !== 'true') await sw.nth(i).click({ force: true }); } }
await tap('Kaydet'); await page.waitForTimeout(3000);
const pub = (await U.from('books').select('visibility').eq('id', bid).single()).data;
ck('A5. kitap herkese yayımlandı', pub?.visibility === 'published', JSON.stringify(pub));
ck('A5b. yayımlanan kitabı anon görür', ((await anon.from('books').select('id').eq('id', bid)).data ?? []).length === 1);
ck('A5c. yayımlanan bölümü anon okur', ((await anon.from('book_chapters').select('id').eq('id', ch1[0].id)).data ?? []).length === 1);
// A9: yeni bölüm ekle
await page.goto(`http://localhost:${PORT}/write/chapters?id=${bid}`); await tap('+ Yeni bölüm');
await page.locator('textarea').first().waitFor({ timeout: 20000 });
await vis(page.locator('input')).fill('İkinci Bölüm'); await page.locator('textarea').first().click(); await page.keyboard.type('Ertesi sabah her şey değişti.', { delay: 5 });
await page.waitForFunction(() => /Kaydedildi/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
const all = (await U.from('book_chapters').select('position, title, status').eq('book_id', bid).order('position')).data ?? [];
ck('A6. ikinci bölüm eklendi, sıra 1-2, taslak', all.length === 2 && all[1].position === 2 && all[1].title === 'İkinci Bölüm' && all[1].status === 'draft', JSON.stringify(all));
ck('A6b. yayımlanmamış ikinci bölüm okura görünmez', ((await anon.from('book_chapters').select('id').eq('book_id', bid)).data ?? []).length === 1);
// A10: istatistik
const stats = await U.rpc('author_stats', { p_days: 30 });
ck('A7. yazar istatistiği (author_stats) çalışır', !stats.error && stats.data != null, stats.error?.message);
ck('A8. sayfa hatası yok (JS çökmesi)', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close(); srv.close();
console.log(`\nSonuç: ${pass} geçti, ${fail} başarısız`); process.exit(fail ? 1 : 0);
