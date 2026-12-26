/**
 * Buyuk ve seyrek kullanilan parcalar (OCR cekirdegi, dil dosyalari, genis sozluk) sayfanin icinde degil, ayri dosyadadir.
 * Sayfa gerektiginde dilim dilim ister: {t:'parca', ad, off} -> {p, n}. Dosyalar base64 metindir; disk erisimi disaridan verilir (cihazsiz test edilir).
 */
export type ParcaMsg = { ad?: string; off?: number };
export const PARCA_DILIM = 1024 * 1024;

export class ParcaDeposu {
  private oku: (ad: string) => Promise<string>;
  private acik = new Map<string, Promise<string>>();
  constructor(oku: (ad: string) => Promise<string>) { this.oku = oku; }

  async handle(m: ParcaMsg): Promise<{ p: string; n: number }> {
    const ad = String(m.ad ?? ''), off = m.off ?? 0;
    let s = this.acik.get(ad);
    if (!s) { s = this.oku(ad); this.acik.set(ad, s); }
    try {
      const t = await s, p = t.slice(off, off + PARCA_DILIM);
      if (off + p.length >= t.length) this.acik.delete(ad);   // son dilim verildi: bellekte tutma
      return { p, n: t.length };
    } catch (e) { this.acik.delete(ad); throw e; }            // sonraki istekte yeniden denenir
  }
}
