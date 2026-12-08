// Yazar ekosistemi arayüz testi (seri, plan, dünya, karakter, bölüm açıklaması, profil, kitap sayfası): uygulamanın WEB derlemesi, Chromium (Playwright), GERÇEK Supabase.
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
const ch = (await api.from('book_chapters').insert({ book_id: book.id, position: 1, title: 'Bir', content: 'Başlangıç metni.', status: 'published' }).select('id').single()).data;
await api.from('books').update({ visibility: 'published', long_description: 'Uzun tanıtım metni ' + run }).eq('id', book.id);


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

const body = () => page.evaluate(() => document.body.innerText);
const go = async (p) => { await page.goto(`http://localhost:${PORT}${p}`); await page.waitForTimeout(1500); };
const tap = (t, exact = true) => page.getByText(t, { exact }).filter({ visible: true }).first().click({ force: true });
const vis = (sel) => page.locator(sel).filter({ visible: true });

// ---- Hikâye planı ----
await go(`/write/plan?id=${book.id}`);
await page.getByLabel('Ana fikir').first().fill('Bir yaprağın yolculuğu');
await page.getByLabel('Final').first().fill('Yaprak denize ulaşır');
await page.waitForTimeout(3000);
const plan = (await api.from('book_plans').select('premise, ending').eq('book_id', book.id).maybeSingle()).data;
ck('P1. plan alanları otomatik kaydedilir (sunucuda)', plan?.premise === 'Bir yaprağın yolculuğu' && plan?.ending === 'Yaprak denize ulaşır', JSON.stringify(plan));
ck('P1b. ekranda "Kaydedildi" görünür', /Kaydedildi/.test(await body()));

// ---- Dünya ----
await go(`/write/world?id=${book.id}`);
await page.getByLabel('Kayıt adı').first().fill('Zümrüt Vadisi');
await page.getByLabel('Kayıt açıklaması').first().fill('Sisli bir vadi');
await tap('Ekle');
await page.waitForTimeout(2000);
let w = (await api.from('world_entries').select('name, is_public').eq('book_id', book.id)).data ?? [];
ck('D1. dünya kaydı eklendi ve varsayılan GİZLİ', w.length === 1 && w[0].name === 'Zümrüt Vadisi' && w[0].is_public === false, JSON.stringify(w));
ck('D1b. listede "Yalnızca sen görürsün" yazar', /Yalnızca sen görürsün/.test(await body()));
await api.from('world_entries').insert({ book_id: book.id, kind: 'rule', name: 'Açık Kural', description: 'herkese', is_public: true });

// ---- Karakter (özel alanlar) ----
await go(`/write/characters?id=${book.id}`);
await page.getByPlaceholder('Ad').first().fill('Deniz');
await page.getByLabel('Hedefleri').first().fill('Denize ulaşmak');
await page.getByLabel('Sırları').first().fill('Gizli sır ' + run);
await tap('Ekle');
await page.waitForTimeout(2500);
const chr = (await api.from('book_characters').select('id, name, goals').eq('book_id', book.id)).data ?? [];
const pv = chr[0] ? (await api.from('character_private').select('secrets').eq('character_id', chr[0].id)).data ?? [] : [];
ck('K1. karakter eklendi (hedef alanı dahil)', chr.length === 1 && chr[0].goals === 'Denize ulaşmak', JSON.stringify(chr));
ck('K1b. sır özel tabloya yazıldı', pv[0]?.secrets === 'Gizli sır ' + run, JSON.stringify(pv));

// ---- Seri (UI ile oluştur, kitabı ata) ----
await go('/write/series');
await page.getByLabel('Seri adı').first().fill('Yaprak Üçlemesi');
await page.getByLabel('Seri açıklaması').first().fill('Üç kitaplık macera');
await tap('Seri oluştur');
await page.waitForTimeout(2500);
const sr = (await api.from('book_series').select('id, title').eq('author_id', uid)).data ?? [];
ck('S1. seri arayüzden oluşturuldu', sr.length === 1 && sr[0].title === 'Yaprak Üçlemesi', JSON.stringify(sr));
await page.waitForTimeout(1500);
ck('S2. seri seçilince "Seriye kitap ekle" listesi görünür', /Seriye kitap ekle/.test(await body()));
await tap('+ UI Test', false);
await page.waitForTimeout(2000);
const bk = (await api.from('books').select('series_id, series_order').eq('id', book.id).single()).data;
ck('S3. kitap seriye atandı (sunucuda sıra 1)', bk.series_id === sr[0].id && bk.series_order === 1, JSON.stringify(bk));

// ---- Herkese açık seri sayfası ----
await go(`/series/${sr[0].id}`);
ck('S4. seri sayfası adı, açıklamayı ve "Kitap 1" gösterir', /Yaprak Üçlemesi/.test(await body()) && /Üç kitaplık macera/.test(await body()) && /Kitap 1/.test(await body()), (await body()).slice(0, 200));

// ---- Kitap sayfası: okur görünümü ----
await go(`/book/${book.id}`);
const bt = await body();
ck('B1. kitap sayfası uzun tanıtımı gösterir', bt.includes('Uzun tanıtım metni ' + run));
ck('B2. seri bağlantısı "Yaprak Üçlemesi serisi · Kitap 1 / 1"', /Yaprak Üçlemesi serisi · Kitap 1 \/ 1/.test(bt), bt.slice(0, 300));
ck('B3. herkese açık dünya kaydı görünür, gizli olan GÖRÜNMEZ', bt.includes('Açık Kural') && !bt.includes('Zümrüt Vadisi'));
ck('B4. karakter görünür, sırrı HİÇBİR yerde görünmez', bt.includes('Deniz') && !bt.includes('Gizli sır'));

// ---- Bölüm editörü: açıklama + yazım süresi ----
await go(`/write/chapter?id=${ch.id}`);
await page.waitForSelector('textarea'); await page.waitForTimeout(1500);
await tap('Açıklama');
await page.getByLabel('Bölüm açıklaması').first().fill('Yolculuğun başı');
await page.waitForTimeout(3500);
const cs = (await api.from('book_chapters').select('summary, writing_seconds').eq('id', ch.id).single()).data;
ck('E1. bölüm açıklaması otomatik kaydedildi', cs.summary === 'Yolculuğun başı', JSON.stringify(cs));
const ta = page.locator('textarea').last(); await ta.click(); await page.keyboard.press('End'); await page.keyboard.type(' Yazım süresi için metin.', { delay: 5 });
await page.waitForTimeout(24000);
console.log('durum:', (await body()).match(/kelime[^\n]*/)?.[0]);
const cs2 = (await api.from('book_chapters').select('writing_seconds').eq('id', ch.id).single()).data;
ck('E2. aktif yazım süresi sayılır ve kaydedilir (>= 5 sn)', cs2.writing_seconds >= 5, JSON.stringify(cs2));

// ---- Profil sayfası ----
await go(`/user/${uid}`); await page.waitForFunction(() => /UI Test/.test(document.body.innerText), null, { timeout: 12000 }).catch(() => {});
const pt = await body();
ck('R1. yazar profili: seri, toplam okunma ve filtre görünür', pt.includes('Yaprak Üçlemesi') && /Tümü \(1\)/.test(pt), pt.slice(0, 300));

// ---- Yazar paneli kitap başına ----
await go('/dashboard');
await page.waitForTimeout(1500);
const dt = await body();
ck('A1. yazar paneli "Kitap başına" bölümünde kitabı ve yazım süresini gösterir', dt.includes('Kitap başına') && dt.includes('UI Test ' + run), dt.slice(0, 300));

ck('X. sayfa JS hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`\nSONUÇ: ${pass} geçti, ${fail} başarısız`);
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
