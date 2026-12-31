// Tek bir sayfanın tuvali, seçilebilir metin katmanı ve üzerindeki işaretler.
import type { EngineHighlight, Rect } from '../protocol.ts';
import { findAll } from '../textMatch.ts';
import { pdfjs } from './document.ts';

/** iOS'ta büyük tuvaller belleği taşırır; yakınlaştırmada çözünürlük burada sınırlanır. */
const MAX_PIXELS = 5_000_000;

export interface Marks {
  highlights: EngineHighlight[];
  search: string;
  speaking: { page: number; text: string } | null;
}

export class PageView {
  readonly element = document.createElement('div');
  private canvas: HTMLCanvasElement | null = null;
  private textLayer: HTMLDivElement | null = null;
  private readonly markLayer = document.createElement('div');
  private task: { cancel(): void } | null = null;
  private width = 0;
  private generation = 0;
  /** İşlenene kadar bilinmez. */
  hasText: boolean | null = null;

  constructor(readonly number: number) {
    this.element.className = 'page';
    this.element.dataset.page = String(number);
    this.markLayer.className = 'marks';
  }

  /** `width` sayfanın ekrandaki CSS genişliği; değişmediyse yeniden işlenmez. */
  async render(pdf: any, width: number, marks: Marks): Promise<boolean> {
    if (this.width === width) return false;
    this.width = width;
    const generation = ++this.generation;
    this.task?.cancel();
    const page = await pdf.getPage(this.number);
    if (generation !== this.generation) return false;

    const scale = width / page.getViewport({ scale: 1 }).width;
    const viewport = page.getViewport({ scale });
    const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (viewport.width * viewport.height)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width * ratio);
    canvas.height = Math.floor(viewport.height * ratio);
    const task = page.render({
      canvas,
      canvasContext: canvas.getContext('2d'),
      viewport,
      transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
      background: '#ffffff',
    });
    this.task = task;
    try {
      await task.promise;
    } catch (error) {
      if ((error as Error).name === 'RenderingCancelledException') return false;
      this.width = 0;
      throw error;
    }
    if (generation !== this.generation) return false;

    const textDiv = document.createElement('div');
    textDiv.className = 'textLayer';
    this.element.style.setProperty('--total-scale-factor', String(scale));
    this.element.style.setProperty('--scale-round-x', '1px');
    this.element.style.setProperty('--scale-round-y', '1px');
    this.releaseCanvas();
    this.canvas = canvas;
    this.textLayer = textDiv;
    this.element.replaceChildren(canvas, this.markLayer, textDiv);
    const layer = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: textDiv, viewport });
    await layer.render();
    if (generation !== this.generation) return false;
    this.hasText = layer.textContentItemsStr.some((s: string) => s.trim() !== '');
    this.drawMarks(marks);
    page.cleanup();
    return true;
  }

  /** Kıvırma efekti için sayfanın işaretleriyle birlikte düz bir görüntüsü. */
  snapshot(): { image: HTMLCanvasElement; box: DOMRect; area: DOMRect } | null {
    if (!this.canvas?.width || !this.element.isConnected) return null;
    const box = this.element.getBoundingClientRect();
    // Yakınlaştırılmış sayfanın yalnızca ekranda görünen kısmı alınır; bellek sınırlı kalır.
    const left = Math.max(box.left, 0);
    const top = Math.max(box.top, 0);
    const area = new DOMRect(left, top, Math.min(box.right, window.innerWidth) - left, Math.min(box.bottom, window.innerHeight) - top);
    if (area.width < 1 || area.height < 1) return null;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const image = document.createElement('canvas');
    image.width = Math.round(area.width * ratio);
    image.height = Math.round(area.height * ratio);
    const context = image.getContext('2d')!;
    const scale = this.canvas.width / box.width;
    context.drawImage(
      this.canvas,
      (area.x - box.left) * scale, (area.y - box.top) * scale, area.width * scale, area.height * scale,
      0, 0, image.width, image.height,
    );
    context.globalCompositeOperation = 'multiply';
    for (const mark of this.markLayer.children) {
      const rect = mark.getBoundingClientRect();
      context.fillStyle = getComputedStyle(mark).backgroundColor;
      context.fillRect((rect.left - area.x) * ratio, (rect.top - area.y) * ratio, rect.width * ratio, rect.height * ratio);
    }
    return { image, box, area };
  }

  drawMarks(marks: Marks) {
    this.markLayer.replaceChildren();
    for (const highlight of marks.highlights) {
      if (highlight.page === this.number) highlight.rects.forEach((r) => this.box(r, `mark ${highlight.color}`));
    }
    if (marks.search) this.textRects(marks.search).forEach((r) => this.box(r, 'mark found'));
    if (marks.speaking?.page === this.number) {
      this.textRects(marks.speaking.text, 1).forEach((r) => this.box(r, 'mark speaking'));
    }
  }

  private box(rect: Rect, className: string) {
    const div = document.createElement('div');
    div.className = className;
    div.style.cssText = `left:${rect.x * 100}%;top:${rect.y * 100}%;width:${rect.w * 100}%;height:${rect.h * 100}%`;
    this.markLayer.appendChild(div);
  }

  /** Metin katmanında aranan ifadenin ekrandaki dikdörtgenleri. */
  private textRects(query: string, limit = 200): Rect[] {
    if (!this.textLayer?.isConnected) return [];
    const walker = document.createTreeWalker(this.textLayer, NodeFilter.SHOW_TEXT);
    const nodes: { node: Text; start: number }[] = [];
    let text = '';
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      nodes.push({ node, start: text.length });
      text += node.data;
    }
    const locate = (offset: number) => {
      let i = nodes.length - 1;
      while (i > 0 && nodes[i].start > offset) i--;
      return nodes[i];
    };
    return findAll(text, query, limit).flatMap(([from, to]) => {
      const start = locate(from);
      const end = locate(to - 1);
      const range = document.createRange();
      range.setStart(start.node, from - start.start);
      range.setEnd(end.node, to - end.start);
      return this.normalize(range.getClientRects());
    });
  }

  normalize(rects: DOMRectList): Rect[] {
    const page = this.element.getBoundingClientRect();
    return [...rects]
      .filter((r) => r.width > 1 && r.height > 1)
      .map((r) => ({
        x: (r.left - page.left) / page.width,
        y: (r.top - page.top) / page.height,
        w: r.width / page.width,
        h: r.height / page.height,
      }));
  }

  private releaseCanvas() {
    // Boyutu sıfırlamak iOS'ta tuval belleğini hemen bırakır.
    if (this.canvas) this.canvas.width = this.canvas.height = 0;
    this.canvas = null;
  }

  release() {
    this.generation++;
    this.task?.cancel();
    this.releaseCanvas();
    this.textLayer = null;
    this.width = 0;
    this.hasText = null;
    this.element.replaceChildren();
    this.element.remove();
  }
}
