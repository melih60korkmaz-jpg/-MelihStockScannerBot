#!/usr/bin/env python3
"""Olcum aracinin KENDISININ dogrulugu: bilinen sayida birlesme/ayrilma/harf hatasi/kayip iceren sahte EPUB ile beklenen sayilar."""
import os, subprocess, sys, tempfile, json
d = tempfile.mkdtemp(); os.makedirs(d + '/e/OEBPS'); os.makedirs(d + '/r')
ref = ["Çocukluk yaşantıları bugünkü ilişkilerimizi derinden etkiler ve bu etkiyi fark etmek değişimin ilk adımıdır. Güvenli bağlanma sağlıklı ilişkilerin temelidir. Şemalarınızı anlamak yolunuzu açar.",
       "Duygularınızı bastırmayın onları fark edin. Karşılaştıkları büyüleyici sorunlar yüzünden insanlar uzaklaşır. Öğrendiklerimizi uygulamak güçlü bir dönüşüm sağlar. Kendinizi eleştirmek yerine anlamayı seçin."]
epub = ["Çocukluk yaşantıları bugünkü ilişkilerimizi derinden etkiler ve bu etkiyi fark etmek değişimin ilk adımıdır. Güvenli bağlanma sağlıklı ilişkilerin temelidir. Şemalarınızı anlamak yolunuzu açar.",
        "Duygularınızı bastırmayın onları farkedin. Karşılaştıklarıbüyüleyici sorunlar yüzünden insan lar uzaklaşır. Öğrendiklerimizi uygulamak güçlü bir dönüşüm sağlar."]
# beklenen: BIRLESME 2 (farkedin, Karşılaştıklarıbüyüleyici), AYRILMA 1 (insan lar), epub'ta olmayan son cumle = ref_only 4 (Kendinizi eleştirmek yerine anlamayı seçin = 5 kelime -> 'seçin' dahil 5)
html = '<html><body>' + ''.join(f'<span class="pg" id="pg{i+1}"></span><p>{t}</p>' for i, t in enumerate(epub)) + '</body></html>'
open(d + '/e/OEBPS/c0001.xhtml', 'w', encoding='utf8').write(html)
for i, t in enumerate(ref, 1): open(d + f'/r/p-{i:03d}.txt', 'w', encoding='utf8').write(t)
r = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bosluk_olcum.py'), d + '/e', '--ocr', d + '/r', '--json', d + '/o.json'], capture_output=True, text=True)
o = json.load(open(d + '/o.json')); bad = []
if o['birlesme'] != 2: bad.append('birlesme %d (2 olmali)' % o['birlesme'])
if o['ayrilma'] != 1: bad.append('ayrilma %d (1 olmali)' % o['ayrilma'])
if o['ref_only'] != 5: bad.append('ref_only %d (5 olmali; gercek kayip GIZLENMEMELI)' % o['ref_only'])
print('BOSLUK OLCUM ARACI: ' + ('FARK VAR ' + '; '.join(bad) + ' | ' + r.stdout.strip() if bad else 'TAMAM (2 birlesme, 1 ayrilma ayri sayildi; epub\'ta olmayan 5 kelime kayip adayi olarak gizlenmedi)')); sys.exit(1 if bad else 0)
