#!/usr/bin/env python3
"""Çıkan EPUB'daki kelimeleri bilinen doğru metinle karşılaştırır: python spacing_check.py kitap.pdf kitap.epub  (kitap.pdf.txt gerekir)"""
import difflib, sys
sys.path.insert(0, __import__('os').path.join(__import__('os').path.dirname(__file__), '..'))
import verify_reflow as v
pdf, epub = sys.argv[1], sys.argv[2]
truth = open(pdf + '.txt').read().split(); got, _ = v.epub_tokens(epub)
sm = difflib.SequenceMatcher(None, truth, got, autojunk=False)
print(f"{pdf}: dogru kelime %{sm.ratio()*100:.2f} (gercek {len(truth)}, cikan {len(got)})")
for t, i1, i2, j1, j2 in [o for o in sm.get_opcodes() if o[0] != 'equal'][:5]: print('  fark:', truth[i1:i2][:6], '->', got[j1:j2][:6])
sys.exit(0 if sm.ratio() == 1.0 else 1)
