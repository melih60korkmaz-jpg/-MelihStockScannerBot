#!/usr/bin/env python3
"""Taranmış kitap taklidi: sayfa görüntüsü + üstünde GÖRÜNMEZ (render modu 3) OCR metin katmanı. Katmana gerçek OCR'ın yaptığı hatalar enjekte edilir:
bölünmüş kelimeler (sa hiptir), ın->m (sınıf -> smıf), r->n, ı<->i. Doğru metin: ocr.pdf.txt (sayfalar \\f ile ayrılır).
Kullanım: python mkocr.py cikti_klasoru [sayfa_sayisi]"""
import os, random, sys, pymupdf
OUT = sys.argv[1]; NP = int(sys.argv[2]) if len(sys.argv) > 2 else 40; os.makedirs(OUT, exist_ok=True)
random.seed(11)
STEMS = "öğren çalış anla düşün hatırla unut tekrar yönet geliş değerlendir karşılaştır sınıfla uygula araştır oluştur kullan başar belirle gözlemle ifade et açıkla geliştir paylaş planla uygula deney hazırla sorgula incele bul kabul söyle göster yaz oku dinle iste ver al bırak başla bitir devam eder sakla yap kur çöz sor anlat bil gör sev dene seç ayır birleştir toplan ölç say tut koru artır azalt değiş yenile hızlan yavaşla".split()
NOUNS = "bilgi bellek öğrenme hafıza dikkat strateji sınav öğrenci öğretmen araştırma sonuç kanıt yöntem teknik süreç zihin beyin deney örnek problem çözüm kavram ilke kural alışkanlık motivasyon başarı hata geri bildirim zaman aralık sınıf kitap bölüm sayfa konu soru cevap yanıt düşünce duygu beceri uzman acemi fark benzerlik ilişki neden etki sistem model plan hedef amaç değer ölçüt davranış tutum deneyim uygulama çalışma okuma yazma anlama hatırlama unutma tekrarlama".split()
FUNC = "ve ile ama fakat çünkü ancak bu şu o bir her çok daha en gibi için kadar sadece bile da de ki mi ne nasıl neden hangi bazı birçok hiç hep sık çoğu".split()
SUFF = ["", "ler", "lar", "in", "ın", "ı", "i", "de", "da", "den", "dan", "e", "a", "lerin", "ların", "ları", "leri", "yi", "yı", "nın", "nin", "ında", "inde", "ından", "inden", "sı", "si", "lık", "lik", "lığı", "liği", "sel", "sal", "ca", "ce", "dır", "dir", "ıyor", "iyor", "mak", "mek", "ması", "mesi", "ımız", "imiz", "unuz", "ınız", "iniz"]
VERBS = ["mak","mek","ıyor","iyor","dı","di","du","dü","tı","ti","mış","miş","muş","müş","acak","ecek","malı","meli","abilir","ebilir","ır","ir","ur","ür","ıl","il","ın","in","ıştır","iştır"]
rnd = random.Random(5)
def noun_form(): 
    n = rnd.choice(NOUNS); return n + rnd.choice(SUFF)
def verb_form():
    v = rnd.choice(STEMS); return v + rnd.choice(VERBS)
vocab = list({noun_form() for _ in range(900)} | {verb_form() for _ in range(500)})
rnd.shuffle(vocab); ws = [1.0 / (i + 3) ** 0.9 for i in range(len(vocab))]
rare = list({noun_form() + rnd.choice(["cılık", "sızlık", "laştır", "leşme"]) for _ in range(160)})
def sentence():
    n = rnd.randint(7, 15); w = []
    for _ in range(n):
        r = rnd.random()
        w.append(rnd.choice(FUNC) if r < 0.22 else rnd.choices(vocab, ws)[0])
    if rnd.random() < 0.08: w[rnd.randrange(len(w))] = rnd.choice(rare)      # nadir ama gercek kelime (bir kez gecebilir)
    s = ' '.join(w); return s[0].upper() + s[1:] + '.'
FONT = [f for f in (os.path.join(r, 'LiberationSerif-Regular.ttf') for r, _, fs in os.walk('/usr/share/fonts') if 'LiberationSerif-Regular.ttf' in fs)][0]
f = pymupdf.Font(fontfile=FONT)
W, H, X0, FS, LEAD = 420, 595, 40, 11, 16
def wrap(text, width):
    out, cur = [], ''
    for w in text.split():
        t = (cur + ' ' + w).strip()
        if f.text_length(t, FS) <= width: cur = t
        else: out.append(cur); cur = w
    out.append(cur); return out
def corrupt(tok):
    if len(tok) < 4: return tok
    r = rnd.random()
    if r < 0.020 and len(tok) >= 6:                         # bolunmus kelime
        k = rnd.randint(2, len(tok) - 2); return tok[:k] + ' ' + tok[k:]
    if 'ın' in tok and rnd.random() < 0.18: return tok.replace('ın', 'm', 1)
    if 'ır' in tok and rnd.random() < 0.10: return tok.replace('ır', 'ın', 1)
    if 'r' in tok and r < 0.032: i = tok.index('r'); return tok[:i] + 'n' + tok[i + 1:]
    if 'ı' in tok and r < 0.040: i = tok.index('ı'); return tok[:i] + 'i' + tok[i + 1:]
    return tok
truth_pages, clean_doc, ocr_doc = [], pymupdf.open(), pymupdf.open(); nerr = 0; ntok = 0
COVER = os.environ.get('COVER') == '1'
if COVER:   # kapak + suslu ikinci sayfa: gorselde dogru yazi, OCR katmaninda anlamsiz cop (gercek bir taramada gorulen turden)
    def cover_page(doc, big, junk, arc=False):
        tmp = pymupdf.open(); tp = tmp.new_page(width=W, height=H)
        y = 150
        for t, fs in big: tp.insert_text((50, y), t, fontsize=fs, fontfile=FONT, fontname='L'); y += fs * 1.8
        if arc: tp.draw_bezier((80, 330), (150, 200), (250, 150), (330, 120), width=3)
        pix = tp.get_pixmap(dpi=110); op = doc.new_page(width=W, height=H); op.insert_image(op.rect, pixmap=pix)
        for (x, yy, t, fs) in junk: op.insert_text((x, yy), t, fontsize=fs, fontfile=FONT, fontname='L', render_mode=3)
    cover_page(ocr_doc, [("HIZLI VE YAVAŞ", 30), ("DÜŞÜNME", 30), ("DANIEL KAHNEMAN", 20), ("-2002 Nobel Ekonomi Ödülü-", 14), ("VARLIK", 12)],
               [(50, 80, "/'", 20), (80, 110, "(", 20), (50, 150, "HIZ't\"l E YAVAŞ", 30), (80, 200, "•• ••", 20), (50, 240, "DUŞUNM'E", 30), (60, 290, "/", 20), (50, 330, "DANIEL I<AHNEMAN", 20), (50, 370, "-2002 Nobel Ekonomi Ödülü-", 14), (50, 400, "VARLIK", 12)])
    cover_page(ocr_doc, [("HIZLI VE YAVAŞ", 30)], [(40, 150, "\\", 20), (50, 250, "HIZ'L-1--\ufffd YAVAŞ", 30)], arc=True)
    ocr_doc.new_page  # sayfa sayisi 2 artti; dogru metin dosyasinda bu sayfalar bos
    truth_pages += ['', '']
for p in range(NP):
    lines = []; paras = []
    while len(lines) < 32:
        para = ' '.join(sentence() for _ in range(rnd.randint(3, 6))); ls = wrap(para, W - 2 * X0); lines += ls + ['']
    lines = lines[:32]
    cpage = clean_doc.new_page(width=W, height=H); y = 60; opage_lines = []
    for ln in lines:
        if ln: cpage.insert_text((X0, y), ln, fontsize=FS, fontfile=FONT, fontname='L'); opage_lines.append((y, ln))
        y += LEAD
    pix = cpage.get_pixmap(dpi=110); op = ocr_doc.new_page(width=W, height=H); op.insert_image(op.rect, pixmap=pix)
    page_truth = []
    for y, ln in opage_lines:
        toks = ln.split(); bad = [corrupt(t) for t in toks]; ntok += len(toks); nerr += sum(a != b for a, b in zip(toks, bad))
        op.insert_text((X0, y), ' '.join(bad), fontsize=FS, fontfile=FONT, fontname='L', render_mode=3)
        page_truth.append(ln)
    truth_pages.append('\n'.join(page_truth))
ocr_doc.save(f'{OUT}/ocr.pdf'); clean_doc.save(f'{OUT}/ocr_clean.pdf')
open(f'{OUT}/ocr.pdf.txt', 'w', encoding='utf-8').write('\f'.join(truth_pages))
print(f'{NP} sayfa, {ntok} kelime, enjekte edilen hata: {nerr} (%{100*nerr/ntok:.1f}); sozluk {len(vocab)}, nadir {len(rare)}')
