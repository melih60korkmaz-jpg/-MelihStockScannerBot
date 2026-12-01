/**
 * WebView -> yerel kaydetme koprusu (saf mantik; dosya sistemi disaridan verilir, bu yuzden cihazsiz test edilebilir).
 * Sayfa EPUB'u parca parca gonderir: save-begin -> save-chunk* -> save-end. Her mesaj `id` ile onaylanir.
 */
export type Msg = { id?: number; t: string; name?: string; b64?: string; size?: number; v?: boolean };

export interface Sink {
  begin(fileName: string): Promise<void>;
  write(bytes: Uint8Array): Promise<void>;
  /** dosyayi kapatir, yolunu (uri) dondurur */
  end(): Promise<string>;
  abort(): Promise<void>;
}

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LUT = (() => { const t = new Int16Array(128).fill(-1); for (let i = 0; i < 64; i++) t[ALPHA.charCodeAt(i)] = i; return t; })();

export function decodeBase64(b64: string): Uint8Array {
  let len = b64.length;
  while (len > 0 && b64.charCodeAt(len - 1) === 61) len--; // '=' doldurmasini at
  const out = new Uint8Array(Math.floor((len * 6) / 8));
  let acc = 0, bits = 0, o = 0;
  for (let i = 0; i < len; i++) {
    const c = b64.charCodeAt(i);
    const v = c < 128 ? LUT[c] : -1;
    if (v < 0) { if (c === 10 || c === 13 || c === 32) continue; throw new Error('Gecersiz base64 verisi'); }
    acc = (acc << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; acc &= (1 << bits) - 1; }
  }
  return o === out.length ? out : out.subarray(0, o);
}

/** Dosya adini guvenli hale getirir (yol ayiricilari, kontrol karakterleri, bos ad); Turkce harfler korunur. */
export function safeFileName(name: string | undefined): string {
  let n = String(name ?? '').replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  n = n.replace(/^[\s.]+/, '').replace(/\.epub$/i, '').trim();
  if (n.length > 120) n = n.slice(0, 120).trim();
  return (n || 'kitap') + '.epub';
}

export class SaveSession {
  private sink: Sink;
  private onDone: (uri: string, name: string) => Promise<void>;
  private active = false;
  private written = 0;
  private name = 'kitap.epub';
  constructor(sink: Sink, onDone: (uri: string, name: string) => Promise<void>) {
    this.sink = sink;
    this.onDone = onDone;
  }

  /** Bir mesaji isler; hata firlatirsa sayfa "Kaydedilemedi" gosterir. Kayit sirasinda hata olursa yarim dosya silinir. */
  async handle(m: Msg): Promise<void> {
    try {
      await this.dispatch(m);
    } catch (e) {
      if (this.active && (m.t === 'save-chunk' || m.t === 'save-end')) {
        this.active = false;
        await this.sink.abort().catch(() => {});
      }
      throw e;
    }
  }

  private async dispatch(m: Msg): Promise<void> {
    switch (m.t) {
      case 'save-begin': {
        if (this.active) await this.sink.abort().catch(() => {});
        const name = safeFileName(m.name);
        await this.sink.begin(name);
        this.active = true; this.written = 0; this.name = name;
        return;
      }
      case 'save-chunk': {
        if (!this.active) throw new Error('Kaydetme baslatilmadi');
        const bytes = decodeBase64(m.b64 ?? '');
        await this.sink.write(bytes);
        this.written += bytes.length;
        return;
      }
      case 'save-end': {
        if (!this.active) throw new Error('Kaydetme baslatilmadi');
        if (typeof m.size === 'number' && m.size !== this.written) {
          throw new Error(`Dosya eksik yazildi (${this.written}/${m.size} bayt)`);
        }
        const uri = await this.sink.end(); this.active = false;
        await this.onDone(uri, this.name);
        return;
      }
      default: throw new Error('Bilinmeyen mesaj: ' + m.t);
    }
  }
}
