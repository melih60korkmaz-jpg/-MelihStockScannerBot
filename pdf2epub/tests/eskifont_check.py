#!/usr/bin/env python3
"""Eski bicim font (gomulu olmayan Type1 + /Differences, ToUnicode yok): Turkce harfler birebir. Kullanim: eskifont_check.py cikti_klasoru"""
import sys, glob, re
x = ' '.join(open(f, encoding='utf8').read() for f in sorted(glob.glob(sys.argv[1] + '/OEBPS/c*.xhtml'))); x = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', x))
need = ['Çocukluk yaşantıları bugünkü ilişkilerimizi derinden etkiler.', 'ÖĞRENİLMİŞ DAVRANIŞLARI ÇÜRÜTMEK İÇİN ŞİMDİ ÇALIŞIN.', 'Güçlü bağlanma, ışık gibi sağlıklı ilişkilerin temelidir.', 'Şüphe, öfke, çaresizlik ve ığdır gibi özel adlar korunur.']
miss = [n for n in need if n not in x]
print('ESKI FONT: ' + ('FARK VAR ' + repr(miss) if miss else 'TAMAM (gomulu olmayan Type1 + ozel kodlama: 12 Turkce harf, buyuk/kucuk, birebir)')); sys.exit(1 if miss else 0)
