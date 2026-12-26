// Genis (cekimli) sozluk, duzeltmenin son denetimi ve kaynagi, EPUB son kontrolunun yeni maddeleri
import { _debug as D, sozlukBirlestir } from '../../docs/pdf2epub/reflow.mjs'; import { loadTrDict } from '../../docs/pdf2epub/trdict.mjs'; import { loadTrGenis } from '../../docs/pdf2epub/trgenis.mjs';
const g = await loadTrGenis(), d = await loadTrDict(), n0 = d.size; let hata = 0; const esit = (x, y, a) => { if (x !== y) { hata++; console.log('  HATA', a || '', JSON.stringify(x), 'beklenen', JSON.stringify(y)); } };
for (const w of ['yeteneğimizi', 'yönetmekteyiz', 'geliştirebilirsiniz', 'kitap']) esit(g.has(w), true, w); for (const w of ['olmadigi', 'oldugu', 'kitapx', '', 'fıkri']) esit(g.has(w), false, w);
esit(sozlukBirlestir(d, null), d); esit(d.size, n0, 'genis yoksa sozluk degismez'); sozlukBirlestir(d, g); esit(d.has('oldugu'), false); esit(d.has('olduğu'), true); esit(d.has('kâğıt'), true); esit(n0 - d.size < 1000, true, 'ayiklanan');
const P = (t, page = 1) => ({ type: 'p', cls: '', page, runs: [{ t }], text: t }), run = t => { const b = [P(t)]; D.kalanHarf(b, d, D.vocabOf(b), { corrected: 0, report: [] }); return b[0].text; };
for (const [x, y] of [['bunu hastaianma korkusu', 'bunu hastalanma korkusu'], ['onu geçirmernek için', 'onu geçirmemek için'], ['yanlış şeyi görmedigini sandı', 'yanlış şeyi görmediğini sandı'], ['çok endlşelenlyorsunuz ama', 'çok endişeleniyorsunuz ama']]) esit(run(x), y);
for (const t of ['bunu yeteneğimizi geliştirirken gördük', 'onun imkânlarımızdan biri', 'bir eristik ve sofistik tartışma']) esit(run(t), t);
// son denetim
const den = (t, x) => { const b = [P(t)], st = { report: [{ page: 1, seviye: 'yüksek', ...x }] }; D.duzeltmeDenetle(b, d, D.vocabOf(b), st); return [b[0].text, st.report[0]]; };
esit(den('için biyolojik biryatkınlığınız olabilir', { from: 'bir yatkınlığınız', to: 'biryatkınlığınız', act: 'birleştirildi' })[0], 'için biyolojik bir yatkınlığınız olabilir');
{ const [t, x] = den('görme açınından bakınca', { from: 'açısın dan', to: 'açınından', act: 'düzeltildi (sayfa görüntüsünden)' }); esit(t, 'görme açısından bakınca'); esit(x.to, 'açısından'); esit(!!x.denetim, true); }
for (const x of [{ from: 'aynca', to: 'ayrıca', act: 'düzeltildi' }, { from: 'imkan', to: 'imkân', act: 'düzeltildi' }, { from: 'eristi', to: 'eristik', act: 'düzeltildi (sayfa görüntüsünden)' }]) esit(den('bu ' + x.to + ' böyle', x)[0], 'bu ' + x.to + ' böyle');
esit(den('bir biryatkınlığınız ve biryatkınlığınız', { from: 'bir yatkınlığınız', to: 'biryatkınlığınız', act: 'birleştirildi' })[0], 'bir biryatkınlığınız ve biryatkınlığınız', 'yeri belirsiz');
esit(D.duzeltmeKaynak({ from: 'aynca', to: 'ayrıca', act: 'düzeltildi (n→rı)' }, d).kaynak, 'harf kalıbı + sıklık sözlüğü'); esit(D.duzeltmeKaynak({ from: 'a', to: 'b', act: 'düzeltildi', kaynak: 'x' }, d).kaynak, 'x');
console.log('GENIS SOZLUK/SON DENETIM: ' + (hata ? 'FARK VAR' : 'TAMAM')); process.exit(hata ? 1 : 0);
