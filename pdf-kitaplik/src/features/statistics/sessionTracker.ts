/**
 * Okuma süresi yalnızca etkileşimler arasında birikir: kitabın açık kalması tek başına sayılmaz.
 * İki etkileşim arası `MAX_GAP`'ten uzunsa kullanıcı okumuyordu kabul edilir.
 */
export const MAX_GAP = 5 * 60_000;
/** Son etkileşimden sonra eklenebilecek en fazla süre. */
export const TAIL = 60_000;
/** Bir sayfanın "okundu" sayılması için üzerinde kalınması gereken süre. */
export const PAGE_DWELL = 4_000;
/** Bundan kısa oturumlar kaydedilmez. */
export const MIN_SESSION = 10_000;

export class SessionTracker {
  private startedAt: number;
  private last: number;
  private total = 0;
  private page: number;
  private pageSince: number;
  private readonly read = new Set<number>();

  constructor(page: number, now: number) {
    this.startedAt = this.last = this.pageSince = now;
    this.page = page;
  }

  /** Dokunma, sayfa çevirme, kaydırma veya sesli okumada yeni cümle. */
  activity(now: number, page = this.page): void {
    const gap = now - this.last;
    if (gap > 0 && gap <= MAX_GAP) this.total += gap;
    if (page !== this.page) {
      this.countPage(now);
      this.page = page;
      this.pageSince = now;
    } else if (gap > MAX_GAP) this.pageSince = now;
    this.last = now;
  }

  private countPage(now: number) {
    if (now - this.pageSince >= PAGE_DWELL && now - this.last <= MAX_GAP) this.read.add(this.page);
  }

  /** Oturumu bitirir; kaydetmeye değmeyecek kadar kısaysa null. */
  finish(now: number): { startedAt: number; endedAt: number; duration: number; pagesRead: number } | null {
    const tail = now - this.last;
    const end = this.last + Math.min(Math.max(tail, 0), TAIL);
    this.countPage(end);
    const duration = this.total + (end - this.last);
    if (duration < MIN_SESSION) return null;
    return { startedAt: this.startedAt, endedAt: end, duration: Math.round(duration / 1000), pagesRead: this.read.size };
  }
}
