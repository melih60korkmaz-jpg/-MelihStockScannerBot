# Forest Green temasinin metin/arka plan kontrastlari (WCAG): kucuk metin >= 4.5, buyuk metin/ikon >= 3
import re, sys
css = open('../../docs/pdf2epub/index.html', encoding='utf-8').read()
def vars_of(block): return dict(re.findall(r'--([a-z0-9-]+):(#[0-9A-Fa-f]{6})', block))
light = vars_of(re.search(r':root\{(.*?)\n\}', css, re.S).group(1)); dark = vars_of(re.search(r':root\[data-theme=dark\]\{(.*?)color-scheme:dark\}', css, re.S).group(1))
def lum(h):
    c = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]; c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]; return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
def cr(a, b): la, lb = sorted((lum(a), lum(b)), reverse=True); return (la + .05) / (lb + .05)
PAIRS = [('fg', 'bg', 4.5), ('fg', 'card', 4.5), ('mut-t', 'bg', 4.5), ('mut-t', 'card', 4.5), ('mut-t', 'soft', 4.5), ('on-pri', 'pri', 4.5), ('pri-ink', 'soft', 4.5), ('pri-ink', 'bg', 4.5), ('err', 'err-soft', 4.5), ('gold', '#173F35', 3.0)]
bad = []; rows = []
for name, th in (('acik', light), ('koyu', dark)):
    t = {**light, **th} if name == 'koyu' else th
    for a, b, need in PAIRS:
        v = cr(t[a], t[b] if not b.startswith('#') else b); rows.append(f'{name} {a}/{b} {v:.2f}')
        if v < need: bad.append(f'{name}: {a} on {b} = {v:.2f} (<{need})')
# sartnamedeki ikincil metin rengi (#78847B) kucuk metinde yetersiz: bilgi olarak raporla
info = f"sartname ikincil metin #78847B / #FAF9F5 = {cr('#78847B', '#FAF9F5'):.2f} (kucuk metin icin yetersiz, bu yuzden kucuk metinde #5F6C64 kullanildi)"
print(info)
print('KONTRAST:', 'TAMAM (' + str(len(rows)) + ' cift; kucuk metin >=4.5, buyuk/ikon >=3)' if not bad else 'FARK VAR ' + '; '.join(bad)); sys.exit(1 if bad else 0)
