/**
 * Yarida kalan donusumlerin kaydi (saf mantik; veritabani ve dosyalar disaridan verilir, cihazsiz test edilebilir).
 * Pahali olan is sayfa goruntusunu okumaktir: her sayfa okunur okunmaz tek komutla yazilir. (islem, sayfa, dil) birincil anahtardir; ayni sayfa iki kez kaydedilemez.
 */
export interface Db {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...p: (string | number | null)[]): Promise<unknown>;
  getFirstAsync<T>(sql: string, ...p: (string | number | null)[]): Promise<T | null>;
  getAllAsync<T>(sql: string, ...p: (string | number | null)[]): Promise<T[]>;
}
/** Kaynak PDF kopyalari (kalici belgeler klasoru). */
export interface Kaynak {
  basla(id: string): Promise<void>;
  yaz(bytes: Uint8Array): Promise<void>;
  /** gecici dosyayi kapatir, kalici adina tasir ve yolunu dondurur */
  bitir(id: string): Promise<string>;
  /** dosya yoksa -1 */
  boyut(id: string): Promise<number>;
  oku(id: string, off: number, len: number): Promise<Uint8Array>;
  sil(id: string): Promise<void>;
}
export type IslemMsg = { t: string; id?: number; is?: string; ad?: string; boyut?: number; ayar?: string; b64?: string; n?: number; dil?: string; metin?: string; guven?: number | null; ms?: number | null; durum?: string; hata?: string; toplam?: number; off?: number; len?: number };

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function encodeBase64(b: Uint8Array): string {
  const out: string[] = []; let s = '';
  for (let i = 0; i < b.length; i += 3) {
    const x = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s += ALPHA[x >> 18] + ALPHA[(x >> 12) & 63] + (i + 1 < b.length ? ALPHA[(x >> 6) & 63] : '=') + (i + 2 < b.length ? ALPHA[x & 63] : '=');
    if (s.length > 8192) { out.push(s); s = ''; }
  }
  out.push(s); return out.join('');
}

export const SEMA = `PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS islem (id TEXT PRIMARY KEY NOT NULL, ad TEXT NOT NULL, yol TEXT, boyut INTEGER NOT NULL, ayar TEXT, toplam INTEGER NOT NULL DEFAULT 0, son_sayfa INTEGER NOT NULL DEFAULT 0, durum TEXT NOT NULL, hata TEXT, cokme INTEGER NOT NULL DEFAULT 0, basladi INTEGER NOT NULL, guncel INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sayfa (islem TEXT NOT NULL, n INTEGER NOT NULL, dil TEXT NOT NULL, metin TEXT NOT NULL, guven REAL, ms INTEGER, durum TEXT NOT NULL, zaman INTEGER NOT NULL, PRIMARY KEY (islem, n, dil)) WITHOUT ROWID;`;
const ID = /^[a-z0-9-]{4,80}$/;   // dosya adi olarak da kullanilir
const SAKLA = 20;                 // biten islerden en yeni bu kadarinin okumalari durur (yeniden cevirmede ayni sayfa okunmaz)

export class IslemDeposu {
  private db: Db; private kaynak: Kaynak; private coz: (b64: string) => Uint8Array; private simdi: () => number;
  private yazilan: { id: string; boyut: number; n: number } | null = null;
  constructor(db: Db, kaynak: Kaynak, coz: (b64: string) => Uint8Array, simdi: () => number = Date.now) { this.db = db; this.kaynak = kaynak; this.coz = coz; this.simdi = simdi; }
  kur(): Promise<void> { return this.db.execAsync(SEMA); }

  async handle(m: IslemMsg): Promise<unknown> {
    if (m.t === 'is-liste') return this.liste();
    const id = m.is ?? ''; if (!ID.test(id)) throw new Error('Gecersiz islem');
    const t = this.simdi();
    switch (m.t) {
      case 'is-basla': {
        await this.db.runAsync(`INSERT INTO islem (id, ad, boyut, ayar, durum, basladi, guncel) VALUES (?, ?, ?, ?, 'suruyor', ?, ?)
          ON CONFLICT(id) DO UPDATE SET ad = excluded.ad, ayar = excluded.ayar, durum = 'suruyor', hata = NULL, guncel = excluded.guncel`, id, m.ad ?? 'kitap.pdf', m.boyut ?? 0, m.ayar ?? null, t, t);
        const r = await this.db.getFirstAsync<{ cokme: number }>('SELECT cokme FROM islem WHERE id = ?', id);
        return { pdf: (await this.kaynak.boyut(id)) === (m.boyut ?? 0), cokme: r?.cokme ?? 0 };
      }
      case 'is-pdf-basla': await this.kaynak.basla(id); this.yazilan = { id, boyut: m.boyut ?? 0, n: 0 }; return null;
      case 'is-pdf-parca': {
        if (this.yazilan?.id !== id) throw new Error('PDF kaydi baslatilmadi');
        const b = this.coz(m.b64 ?? '');
        await this.kaynak.yaz(b); this.yazilan.n += b.length; return null;
      }
      case 'is-pdf-bitir': {
        const y = this.yazilan; this.yazilan = null;
        if (!y || y.id !== id || y.n !== y.boyut) { await this.kaynak.sil(id); throw new Error('PDF eksik kaydedildi'); }
        await this.db.runAsync('UPDATE islem SET yol = ? WHERE id = ?', await this.kaynak.bitir(id), id); return null;
      }
      case 'is-pdf-oku': return encodeBase64(await this.kaynak.oku(id, m.off ?? 0, m.len ?? 0));
      case 'is-sayfa': {
        if (!m.n || !m.metin) throw new Error('Bos sayfa kaydi');
        await this.db.runAsync(`INSERT INTO sayfa (islem, n, dil, metin, guven, ms, durum, zaman) VALUES (?, ?, ?, ?, ?, ?, 'tamam', ?)
          ON CONFLICT(islem, n, dil) DO NOTHING`, id, m.n, m.dil ?? 'tur', m.metin, m.guven ?? null, m.ms ?? null, t);
        await this.db.runAsync('UPDATE islem SET son_sayfa = ?, guncel = ? WHERE id = ?', m.n, t, id); return null;
      }
      case 'is-sayfalar': return this.db.getAllAsync('SELECT n, dil FROM sayfa WHERE islem = ? ORDER BY n', id);
      case 'is-sayfa-al': return (await this.db.getFirstAsync<{ metin: string }>('SELECT metin FROM sayfa WHERE islem = ? AND n = ? AND dil = ?', id, m.n ?? 0, m.dil ?? 'tur'))?.metin ?? null;
      case 'is-durum': {
        await this.db.runAsync('UPDATE islem SET durum = ?, hata = ?, toplam = CASE WHEN ? > 0 THEN ? ELSE toplam END, guncel = ? WHERE id = ?', m.durum ?? 'suruyor', m.hata ?? null, m.toplam ?? 0, m.toplam ?? 0, t, id);
        if (m.durum === 'bitti') { await this.db.runAsync('UPDATE islem SET cokme = 0, yol = NULL WHERE id = ?', id); await this.kaynak.sil(id); await this.buda(); }
        return null;
      }
      case 'is-sil': await this.sil(id); return null;
      default: throw new Error('Bilinmeyen mesaj: ' + m.t);
    }
  }
  /** Bitmemis isler: kaynak PDF duruyorsa devam edilebilir. */
  async liste(): Promise<unknown> {
    const L = await this.db.getAllAsync<{ id: string; boyut: number }>(`SELECT i.id, i.ad, i.boyut, i.ayar, i.toplam, i.son_sayfa AS son, i.durum, i.hata, i.cokme, i.basladi, i.guncel,
      (SELECT COUNT(*) FROM sayfa s WHERE s.islem = i.id AND s.dil = 'tur') AS okunan FROM islem i WHERE i.durum <> 'bitti' ORDER BY i.guncel DESC`);
    const out = []; for (const x of L) out.push({ ...x, pdf: (await this.kaynak.boyut(x.id)) === x.boyut }); return out;
  }
  /** WebView sureci oldu: suren isler isaretlenir (devamda tek isci kullanilir). */
  async coktu(): Promise<void> { this.yazilan = null; await this.db.runAsync(`UPDATE islem SET cokme = cokme + 1, durum = 'yarim', hata = 'WebView kapandi', guncel = ? WHERE durum IN ('suruyor', 'bekliyor')`, this.simdi()); }
  /** Uygulama arka plana gecti / geri geldi. */
  async arkaplan(v: boolean): Promise<void> { await this.db.runAsync('UPDATE islem SET durum = ? WHERE durum = ?', v ? 'bekliyor' : 'suruyor', v ? 'suruyor' : 'bekliyor'); }
  private async sil(id: string): Promise<void> { await this.db.runAsync('DELETE FROM sayfa WHERE islem = ?', id); await this.db.runAsync('DELETE FROM islem WHERE id = ?', id); await this.kaynak.sil(id); }
  private async buda(): Promise<void> { for (const x of await this.db.getAllAsync<{ id: string }>(`SELECT id FROM islem WHERE durum = 'bitti' ORDER BY guncel DESC LIMIT -1 OFFSET ${SAKLA}`)) await this.sil(x.id); }
}
