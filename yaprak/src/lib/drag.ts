/** Sürükle-bırak: kartı dy kadar kaydırınca kaç sıra yer değiştireceği (+ aşağı, − yukarı). heights: kartların yükseklikleri (aralık dahil), index: sürüklenen kart. */
export function dragSteps(dy: number, heights: number[], index: number): number {
  let steps = 0;
  if (dy > 0) {
    let acc = 0;
    for (let i = index + 1; i < heights.length; i++) { const h = heights[i]; if (dy > acc + h / 2) { steps++; acc += h; } else break; }
  } else if (dy < 0) {
    let acc = 0;
    for (let i = index - 1; i >= 0; i--) { const h = heights[i]; if (-dy > acc + h / 2) { steps--; acc += h; } else break; }
  }
  return steps;
}
