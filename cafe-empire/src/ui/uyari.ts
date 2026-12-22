/** Şube uyarıları (stok, vardiya, hijyen, şikâyet, kuyruk). */
import { INGREDIENTS, PRODUCTS } from '../data/catalog';
import { dayOf } from '../core/sim';
import { minLevel } from '../core/supply';
import { gaps } from '../core/hr';
import { dateOf } from '../core/calendar';
import type { Branch, GameState } from '../core/types';
export interface Uyari { ik: string; m: string }
/** Menüdeki açık ürünlerin tarifine yetmeyen malzemeler (satışı durdurur). Sipariş yolda olsa da listelenir. */
export function bitenler(b: Branch): typeof INGREDIENTS {
  return INGREDIENTS.filter((i) => PRODUCTS.some((p) => b.menu[p.id]?.aktif && (p.recete[i.id] ?? 0) > Math.max(0, b.stok[i.id] ?? 0)));
}
/** "Stok bitti: Bardak (sipariş 2 güne gelir)" */
export function bittiMetni(s: GameState, b: Branch, l = bitenler(b)): string {
  return `Stok bitti: ${l.slice(0, 2).map((i) => { const y = b.siparisler.filter((o) => o.ing === i.id).map((o) => o.teslim - dayOf(s)); return i.ad.split(' (')[0] + (y.length ? ` (sipariş ${Math.max(1, Math.min(...y))} güne gelir)` : ''); }).join(', ')}${l.length > 2 ? ` +${l.length - 2}` : ''}`;
}
export function uyarilar(s: GameState, b: Branch): Uyari[] {
  const u: Uyari[] = []; const az = INGREDIENTS.filter((i) => i.id !== 'clean' && !b.siparisler.some((o) => o.ing === i.id) && (b.stok[i.id] ?? 0) < Math.max(minLevel(b, i.id), 1));
  if (!b.acik) u.push({ ik: '⏸', m: 'Kapalı' }); const biten = b.acik ? bitenler(b) : []; if (biten.length) u.push({ ik: '📦', m: bittiMetni(s, b, biten) }); else if (az.length) u.push({ ik: '📦', m: `Stok azalıyor: ${az.slice(0, 2).map((i) => i.ad.split(' (')[0]).join(', ')}` }); const g = gaps(b, dateOf(dayOf(s)).haftaGun, dayOf(s)).length; if (g) u.push({ ik: '🗓️', m: `${g} saat vardiya boş` });
  if (b.hijyen < 45) u.push({ ik: '🧽', m: 'Hijyen düşük' }); if (b.sikayetler.length) u.push({ ik: '😠', m: `${b.sikayetler.length} şikâyet` }); if (b.backlog > 400) u.push({ ik: '⏱️', m: 'Kuyruk uzun' }); if (!b.staff.length) u.push({ ik: '🚪', m: 'Personel yok' });
  return u;
}
