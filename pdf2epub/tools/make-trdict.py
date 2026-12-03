#!/usr/bin/env python3
"""Türkçe sözcük listesini uygulamaya gömülecek küçük modüle (docs/pdf2epub/trdict.mjs) çevirir.
Kaynak: wordfreq 3.1.1 'small_tr' listesi (Robyn Speer ve katkıda bulunanlar; veri CC BY-SA 4.0, bkz. docs/pdf2epub/trdict.NOTICE.md).
Kullanım: pip download wordfreq --no-deps; unzip; python3 make-trdict.py small_tr.msgpack.gz ../../docs/pdf2epub/trdict.mjs
"""
import sys, gzip, base64, re, unicodedata, msgpack
src, dst = sys.argv[1], sys.argv[2]
d = msgpack.unpackb(gzip.open(src).read(), raw=False)
ok = re.compile(r"^[a-zçğıöşüâîû]+$")
seen, words = set(), []
for bucket in d[1:]:                      # sikliga gore azalan
    for w in bucket:
        w = unicodedata.normalize('NFC', w.replace('I', 'ı').replace('İ', 'i').lower())
        if w in seen or not ok.match(w): continue
        if len(w) < 2 and w != 'o': continue
        seen.add(w); words.append(w)
blob = gzip.compress('\n'.join(words).encode('utf-8'), 9, mtime=0)
open(dst, 'w', encoding='utf-8').write(
"// Otomatik uretildi (pdf2epub/tools/make-trdict.py). Kaynak: wordfreq small_tr (CC BY-SA 4.0), sikliga gore sirali.\n"
f"// {len(words)} kelime. Yalniz OCR/ayrisik harf onarimlarinda 'bu kelime gercek mi' sorusuna cevap vermek icin kullanilir; metne kelime eklemez.\n"
"const B64 = '" + base64.b64encode(blob).decode() + "';\n"
"export async function loadTrDict() {\n"
"  const bin = atob(B64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);\n"
"  const text = await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();\n"
"  const m = new Map(); text.split('\\n').forEach((w, i) => m.set(w, i)); return m;   // kelime -> siklik sirasi (0 = en sik)\n"
"}\n")
print(len(words), 'kelime,', len(blob), 'bayt gzip')
