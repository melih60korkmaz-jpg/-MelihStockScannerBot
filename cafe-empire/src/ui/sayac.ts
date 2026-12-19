/** Animasyonlu sayaçlar için ortak durum (kayda yazılmaz): ekranda en son gösterilen kasa ve XP değerleri.
 *  Merkez ve üst çubuk her tazelendiğinde sıfırdan çizilir; eski değerden yenisine yumuşakça geçiş bu bilgiyle yapılır. */
export const sayac = { kasa: Number.NaN, xp: {} as Record<string, number> };
/** XP halkası/çubuğu için CSS değişkenleri: önceki değerden yeni değere kayar (seviye atlayınca geriye doğru taramaz). */
export function xpStil(anahtar: string, p: number): string {
  const once = sayac.xp[anahtar] ?? p; sayac.xp[anahtar] = p;
  return `--p0:${p < once ? p : once}%;--p:${p}%`;
}
