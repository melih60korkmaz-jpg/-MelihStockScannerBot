// Yazar stüdyosu arayüz testi: uygulamanın WEB derlemesi, Chromium (Playwright), GERÇEK Supabase.
// Tarayıcı istekleri Node üzerinden proxy'lenir (TLS doğrulaması açık). Önkoşul: npx expo export --platform web --output-dir /tmp/webout
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, ref = new URL(url).hostname.split('.')[0];
const ROOT = '/tmp/webout', PORT = 8099;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf', '.map': 'application/json' };
const srv = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(ROOT, 'index.html'); r.writeHead(200, { 'content-type': mime[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(PORT);
let pass = 0, fail = 0; const ck = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'OK  ' : 'FAIL'} ${n}${c ? '' : ' → ' + x}`); };
const run = Date.now().toString(36);
const api = createClient(url, key, { auth: { persistSession: false } });
const su = await api.auth.signUp({ email: `yaprak.ui.${run}@gmail.com`, password: 'Test-' + run + '-Aa1!', options: { data: { username: 'ui_' + run, birth_date: '1992-03-03' } } });
if (su.error) throw new Error(su.error.message);
const uid = su.data.user.id;
const book = (await api.from('books').insert({ author_id: uid, title: 'UI Test ' + run, description: 'd', visibility: 'draft' }).select('id').single()).data;
const ch = (await api.from('book_chapters').insert({ book_id: book.id, position: 1, title: 'Bir', content: 'Başlangıç metni.', status: 'draft' }).select('id').single()).data;
const server = async () => (await api.from('book_chapters').select('content, updated_at').eq('id', ch.id).single()).data;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 420, height: 860 } });
let offline = false;
await ctx.route(`${url}/**`, async (route) => {
  if (offline) return route.abort('internetdisconnected');
  const req = route.request(); const headers = { ...req.headers() }; delete headers['host']; delete headers['content-length'];
  try {
    const res = await fetch(req.url(), { method: req.method(), headers, body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer() });
    const h = {}; res.headers.forEach((v, k) => { if (!['content-encoding', 'content-length', 'transfer-encoding'].includes(k)) h[k] = v; });
    return route.fulfill({ status: res.status, headers: { ...h, 'access-control-allow-origin': '*' }, body: Buffer.from(await res.arrayBuffer()) });
  } catch { return route.abort('failed'); }
});
await ctx.addInitScript(([k, s]) => { localStorage.setItem(k, s); }, [`sb-${ref}-auth-token`, JSON.stringify(su.data.session)]);
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const goEditor = async () => { await page.goto(`http://localhost:${PORT}/write/chapter?id=${ch.id}`); await page.waitForSelector('textarea', { timeout: 30000 }); await page.waitForFunction(() => document.querySelector('textarea').value.length > 0, null, { timeout: 15000 }); };
const draftKey = `yaprak.draft.${ch.id}`;
const status = async () => (await page.locator('text=/Kaydedildi|Kaydedilmedi|Kaydediliyor|Kaydedilemedi/').first().textContent({ timeout: 8000 }).catch(() => ''));
const type = async (t) => { const ta = page.locator('textarea').first(); await ta.click(); await page.keyboard.press('End'); await page.keyboard.type(t, { delay: 5 }); };

await goEditor();
ck('U1. editör açılır ve sunucudaki metni gösterir', (await page.locator('textarea').first().inputValue()).includes('Başlangıç metni.'));
// Normal otomatik kayıt
await type(' Birinci ekleme.');
await page.waitForFunction(() => /Kaydedildi/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
ck('U2. otomatik kayıt: ekranda "Kaydedildi" görünür', /Kaydedildi/.test(await page.evaluate(() => document.body.innerText)));
ck('U2b. sunucuda metin gerçekten kayıtlı', (await server()).content.includes('Birinci ekleme.'));
ck('U2c. kayıt sonrası yerel yedek temizlenir', (await page.evaluate((k) => localStorage.getItem(k), draftKey)) === null);
// Bağlantı kesilir
offline = true;
await type(' Çevrimdışı yazı.');
await page.waitForTimeout(3500);
ck('U3. çevrimdışı: yerel yedek yazıldı', ((await page.evaluate((k) => localStorage.getItem(k), draftKey)) ?? '').includes('Çevrimdışı yazı.'));
ck('U3b. çevrimdışı: kullanıcıya "Kaydedilemedi, tekrar denenecek" gösterilir', /Kaydedilemedi, tekrar denenecek/.test(await page.evaluate(() => document.body.innerText)));
ck('U3c. çevrimdışı: sunucudaki metin değişmedi', !(await server()).content.includes('Çevrimdışı'));
// Uygulama kapanıp açılır (yeniden yükleme) — hâlâ çevrimdışı
await page.close(); const page2 = await ctx.newPage();
ck('U4. sayfa kapanınca yedek cihazda durur', ((await page2.goto(`http://localhost:${PORT}/`).then(() => page2.evaluate((k) => localStorage.getItem(k), draftKey))) ?? '').includes('Çevrimdışı yazı.'));
await page2.close();
// Bağlantı geri gelir; editör yeniden açılır → yedek bulunur ve geri yüklenir (Alert web'de çizilmez; Alert.alert'i yakalıyoruz)
offline = false;
const page3 = await ctx.newPage(); page3.on('pageerror', (e) => errors.push(e.message));
await page3.goto(`http://localhost:${PORT}/write/chapter?id=${ch.id}`); await page3.waitForSelector('textarea', { timeout: 30000 });
await page3.waitForTimeout(4000);
const afterOpen = await page3.locator('textarea').first().inputValue();
ck('U5. bağlantı gelince yedek korunur (kaybolmaz)', ((await page3.evaluate((k) => localStorage.getItem(k), draftKey)) ?? '').includes('Çevrimdışı yazı.') || (await server()).content.includes('Çevrimdışı yazı.'), afterOpen.slice(-40));
// Çakışma: başka cihaz sunucuyu değiştirir
const base = await server();
await api.from('book_chapters').update({ content: base.content + ' [BAŞKA CİHAZ]' }).eq('id', ch.id);
const page4 = page3; // açık editör eski sürümde
const ta = page4.locator('textarea').first(); await ta.click(); await page4.keyboard.press('End'); await page4.keyboard.type(' Benim çakışan yazım.', { delay: 5 });
await page4.waitForTimeout(4000);
const s = await server();
ck('U6. çakışma: başka cihazın metni EZİLMEDİ', s.content.includes('[BAŞKA CİHAZ]') && !s.content.includes('Benim çakışan yazım.'), s.content.slice(-80));
ck('U6b. çakışma: yazılan metin yerel yedekte duruyor', ((await page4.evaluate((k) => localStorage.getItem(k), draftKey)) ?? '').includes('Benim çakışan yazım.'));
ck('U7. sayfa hatası yok (JS çökmesi)', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close(); srv.close();
console.log(`\nSonuç: ${pass} geçti, ${fail} başarısız`); process.exit(fail ? 1 : 0);
