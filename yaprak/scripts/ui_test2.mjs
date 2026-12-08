// Okuyucu + arama arayüz testi: uygulamanın WEB derlemesi, Chromium (Playwright), GERÇEK Supabase.
// Tarayıcı istekleri Node üzerinden proxy'lenir (TLS doğrulaması açık). Önkoşul: npx expo export --platform web --output-dir /tmp/webout
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, ref = new URL(url).hostname.split('.')[0];
const ROOT = '/tmp/webout', PORT = 8097;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf', '.map': 'application/json' };
const srv = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(ROOT, 'index.html'); r.writeHead(200, { 'content-type': mime[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(PORT);
let pass = 0, fail = 0; const ck = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'OK  ' : 'FAIL'} ${n}${c ? '' : ' → ' + x}`); };
const run = Date.now().toString(36);
const mkUser = async (t) => { const c = createClient(url, key, { auth: { persistSession: false } }); const r = await c.auth.signUp({ email: `yaprak.ui2.${t}.${run}@gmail.com`, password: 'Test-' + run + '-Aa1!', options: { data: { username: `${t}_${run}`, birth_date: '1992-03-03' } } }); if (r.error) throw new Error(r.error.message); return { c, id: r.data.user.id, session: r.data.session }; };
const W = await mkUser('w2'), R = await mkUser('r2');
const title = 'Gümüş Ormanın Şarkısı ' + run;
const book = (await W.c.from('books').insert({ author_id: W.id, title, description: 'd', visibility: 'published' }).select('id').single()).data;
const para = 'Bu bölümün metni burada yer alıyor ve okuyucuda görünüyor. ';
const chs = []; for (const [i, n] of ['Bir', 'İki', 'Üç'].entries()) chs.push((await W.c.from('book_chapters').insert({ book_id: book.id, position: i + 1, title: n, content: para.repeat(25) + ` [${n}]`, status: 'published' }).select('id').single()).data);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 420, height: 860 } });
await ctx.route(`${url}/**`, async (route) => {
  const req = route.request(); const headers = { ...req.headers() }; delete headers['host']; delete headers['content-length'];
  try { const res = await fetch(req.url(), { method: req.method(), headers, body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer() });
    const h = {}; res.headers.forEach((v, k) => { if (!['content-encoding', 'content-length', 'transfer-encoding'].includes(k)) h[k] = v; });
    return route.fulfill({ status: res.status, headers: { ...h, 'access-control-allow-origin': '*' }, body: Buffer.from(await res.arrayBuffer()) }); } catch { return route.abort('failed'); }
});
await ctx.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, [`sb-${ref}-auth-token`, JSON.stringify(R.session)]);
const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const body = () => page.evaluate(() => document.body.innerText);
const open = async (p, waitText) => { await page.goto(`http://localhost:${PORT}${p}`); if (waitText) await page.getByText(waitText).first().waitFor({ timeout: 30000 }); };

// ---- Okuyucu ----
await open(`/read/${chs[0].id}`, '[Bir]');
ck('R1. bölüm metni ve başlığı görünür', (await body()).includes('Bir') && (await body()).includes('[Bir]'));
await page.waitForTimeout(2500); // bölüm listesi yüklensin (yüklenmeden basılırsa düğme bir şey yapmaz)
await page.getByText('Sonraki', { exact: true }).click();
await page.getByText('[İki]').first().waitFor({ timeout: 20000 }).catch(() => {});
ck('R2. "Sonraki" ile 2. bölüme geçilir (doğru sıra)', (await body()).includes('[İki]') && !(await body()).includes('[Bir]'));
await page.waitForTimeout(2500);
const prog = (await R.c.from('reading_progress').select('chapter_id, percent').eq('book_id', book.id).maybeSingle()).data;
ck('R3. okuma ilerlemesi sunucuya kaydedildi (2. bölüm)', prog?.chapter_id === chs[1].id, JSON.stringify(prog));
ck('R3b. bölüm okuma sayacı arttı', (await R.c.from('chapter_reads').select('chapter_id').eq('book_id', book.id)).data?.length >= 2);
await page.getByText('Önceki', { exact: true }).click();
await page.getByText('[Bir]').first().waitFor({ timeout: 20000 }).catch(() => {});
ck('R4. "Önceki" ile geri dönülür', (await body()).includes('[Bir]'));
// Kitap sayfası: kaldığı yerden devam
await open(`/book/${book.id}`, 'Bölümler');
await page.getByText('Okumaya devam et').first().waitFor({ timeout: 10000 }).catch(() => {});
ck('R5. kitap sayfasında "Okumaya devam et" görünür', (await body()).includes('Okumaya devam et'));
// Ayarlar kalıcılığı
await open(`/read/${chs[0].id}`, '[Bir]');
const fontPx = async () => page.evaluate(() => { const el = [...document.querySelectorAll('div,span')].find((e) => e.children.length === 0 && e.textContent.includes('Bu bölümün metni')); return el ? parseFloat(getComputedStyle(el).fontSize) : 0; });
const bgOf = async () => page.evaluate(() => { const el = [...document.querySelectorAll('div,span')].find((e) => e.children.length === 0 && e.textContent.includes('Bu bölümün metni')); let n = el; while (n) { const c = getComputedStyle(n).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)') return c; n = n.parentElement; } return ''; });
const f0 = await fontPx();
await page.getByText('Aa', { exact: true }).click();
await page.getByText('A+', { exact: true }).click(); await page.getByText('A+', { exact: true }).click();
await page.getByText('Koyu', { exact: true }).click();
await page.waitForTimeout(600);
const f1 = await fontPx(); const bg1 = await bgOf();
ck('R6. A+ yazı boyutunu büyütür', f1 > f0, `${f0} → ${f1}`);
ck('R6b. Koyu tema uygulanır', /rgb\((\d+), (\d+), (\d+)\)/.test(bg1) && bg1.match(/\d+/g).slice(0, 3).every((v) => +v < 90), bg1);
await open(`/read/${chs[0].id}`, '[Bir]'); await page.waitForTimeout(800);
const f2 = await fontPx(); const bg2 = await bgOf();
ck('R7. yazı boyutu uygulama yeniden açılınca korunur', Math.abs(f2 - f1) < 0.5 && f2 > f0, `${f0} → ${f1} → ${f2}`);
ck('R7b. tema uygulama yeniden açılınca korunur', bg2 === bg1, `${bg1} → ${bg2}`);

// ---- Arama (Keşfet) ----
await open('/explore', 'Keşfet');
const box = page.locator('input').first(); await box.click();
const reqs = []; page.on('request', (r) => { if (r.url().includes('/rpc/search_books')) reqs.push(r.url()); });
await page.keyboard.type('gumus ormanin sarkisi ' + run, { delay: 40 });
await page.getByText(title).first().waitFor({ timeout: 20000 }).catch(() => {});
ck('S1. Türkçe karaktersiz arama kitabı bulur', (await body()).includes(title));
ck('S1b. yazarken (debounce) tek tek harf için istek atılmadı', reqs.length <= 3, `istek sayısı: ${reqs.length}`);
await box.fill(''); await box.fill('Gumus Ormanin Sarkisii ' + run);
await page.waitForTimeout(2500);
ck('S2. yazım hatalı arama kitabı bulur', (await body()).includes(title));
await box.fill('zzqxjkvwpq');
await page.waitForTimeout(2500);
const b3 = await body();
ck('S3. sonuç yoksa kitap listelenmez ve hata gösterilmez', !b3.includes(title) && !/Sunucuda|İnternet bağlantısı yok|hata/i.test(b3), b3.slice(0, 200).replace(/\n/g, ' | '));
ck('S4. sayfa hatası yok (JS çökmesi)', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close(); srv.close();
console.log(`\nSonuç: ${pass} geçti, ${fail} başarısız`); process.exit(fail ? 1 : 0);
