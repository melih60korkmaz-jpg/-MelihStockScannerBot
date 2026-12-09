// Gizlilik / Koşullar / Destek sayfalarını uygulamadaki metinlerden üretir (App Store için herkese açık adresler)
import fs from 'node:fs';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function sections(file) {
  const src = fs.readFileSync(file, 'utf8');
  const upd = (src.match(/updated="([^"]+)"/) || [])[1] || '';
  const items = [];
  const re = /\{ h: '((?:[^'\\]|\\.)*)', p: \[([\s\S]*?)\] \}/g; let m;
  while ((m = re.exec(src))) {
    const ps = [...m[2].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((x) => x[1].replace(/\\'/g, "'"));
    items.push({ h: m[1].replace(/\\'/g, "'"), ps });
  }
  return { upd, items };
}
const css = `body{margin:0;background:#F5EBDD;color:#30251F;font:17px/1.6 Georgia,serif}main{max-width:720px;margin:0 auto;padding:28px 20px 60px}h1{font-size:30px}h2{font-size:19px;margin-top:28px}a{color:#8A5A2B}nav a{margin-right:14px}small{color:#70615A}`;
const page = (title, body) => `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Sayfiye</title><style>${css}</style></head><body><main><nav><a href="index.html">Sayfiye</a><a href="privacy.html">Gizlilik</a><a href="terms.html">Koşullar</a><a href="support.html">Destek</a></nav>${body}</main></body></html>`;
function doc(file, out, title) {
  const { upd, items } = sections(file);
  fs.writeFileSync(`site/${out}`, page(title, `<h1>${title}</h1><small>Son güncelleme: ${upd}</small>` + items.map((s) => `<h2>${esc(s.h)}</h2>` + s.ps.map((p) => `<p>${esc(p)}</p>`).join('')).join('')));
}
doc('app/legal/privacy.tsx', 'privacy.html', 'Gizlilik Politikası');
doc('app/legal/terms.tsx', 'terms.html', 'Kullanım Koşulları');
fs.writeFileSync('site/support.html', page('Destek', `<h1>Yardım ve destek</h1><p>Sayfiye ile ilgili sorun, öneri ya da veri talepleriniz için <a href="mailto:mlhkrkmz6061@gmail.com">mlhkrkmz6061@gmail.com</a> adresine yazabilirsiniz.</p><h2>Sık sorulanlar</h2><p><b>Hesabımı nasıl silerim?</b> Uygulamada Profil ekranından hesabınızı silebilirsiniz.</p><p><b>Verilerimi nasıl alırım?</b> Profil ekranındaki “Sayfiye verilerim” düğmesiyle tüm verilerinizin kopyasını alabilirsiniz.</p><p><b>Bir içeriği nasıl bildiririm?</b> İçeriğin menüsünden “Bildir”i seçin; moderatörler inceler.</p>`));
fs.writeFileSync('site/index.html', page('Sayfiye', `<h1>Sayfiye</h1><p>Oku, yaz, paylaş. Hikâyeni yaz, kitaplarını keşfet, okurlarınla buluş.</p><p><a href="privacy.html">Gizlilik Politikası</a> · <a href="terms.html">Kullanım Koşulları</a> · <a href="support.html">Destek</a></p>`));
