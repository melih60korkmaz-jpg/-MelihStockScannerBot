// Okuyucu: dikey kaydırma veya sayfa sayfa görünüm, yalnızca yakındaki sayfalar bellekte tutulur.
import type { EngineHighlight, OutlineItem, ReaderOptions, SearchMatch } from '../protocol.ts';
import { neighborSpread, spreadPages, spreadStart } from '../spreads.ts';
import { findAll } from '../textMatch.ts';
import { Curl } from './curl.ts';
import { fail, openDocument, post } from './document.ts';
import { PageView, type Marks } from './pageView.ts';
import { STYLES } from './styles.ts';

const MAX_ZOOM = 4;
const KEEP = 7;
const SEARCH_LIMIT = 200;

let pdf: any = null;
let submitPassword: ((value: string) => void) | null = null;
let options: ReaderOptions;
let current = 1;
let aspect = 1.414;
const aspects = new Map<number, number>();
const views = new Map<number, PageView>();
const marks: Marks = { highlights: [], search: '', speaking: null };
const stage = document.createElement('div');
let column: HTMLDivElement | null = null;
let holders: HTMLDivElement[] = [];
let observer: IntersectionObserver | null = null;
const near = new Set<number>();
let queue = Promise.resolve();
let searchRun = 0;
let positionTimer: ReturnType<typeof setTimeout>;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function pageWidth(page: number, paged: boolean): number {
  const ratio = aspects.get(page) ?? aspect;
  const spread = paged && options.spread ? 2 : 1;
  // Kâğıt görünümünde sayfa kenarları görünsün diye yanlarda pay bırakılır.
  const margin = paged ? (options.paper ? 18 : 0) : 12;
  const available = (window.innerWidth - margin) / spread;
  // Yatay açık kitapta iki sayfa da bütünüyle görünür.
  const whole = options.fit === 'page' || (spread === 2 && window.innerWidth > window.innerHeight);
  const fit = whole ? Math.min(available, (window.innerHeight - 16) / ratio) : available;
  return Math.floor(fit * options.zoom);
}

function view(page: number): PageView {
  let existing = views.get(page);
  if (existing) views.delete(page);
  else existing = new PageView(page);
  views.set(page, existing); // Map sırası en son kullanılanı sona taşır.
  return existing;
}

function trim(protect: Set<number>) {
  for (const [page, item] of views) {
    if (views.size <= KEEP) break;
    if (protect.has(page)) continue;
    item.release();
    views.delete(page);
  }
}

/** Sayfaları sırayla işler; aynı anda birden çok büyük tuval oluşmaz. */
function enqueue(page: number, paged: boolean, wanted: () => boolean) {
  const item = view(page);
  queue = queue.then(async () => {
    if (!wanted()) return;
    try {
      const sheet = await pdf.getPage(page);
      const size = sheet.getViewport({ scale: 1 });
      aspects.set(page, size.height / size.width);
      const width = pageWidth(page, paged);
      sizeHolder(item.element.parentElement, page, width);
      // Bellekteki sayfa yeniden takıldıysa işaretler güncel konumla yeniden çizilir.
      if (!(await item.render(pdf, width, marks))) item.drawMarks(marks);
      if (item.hasText !== null) post({ type: 'rendered', page, hasText: item.hasText });
    } catch (error) {
      fail(error);
    }
  });
}

function sizeHolder(holder: HTMLElement | null, page: number, width: number) {
  if (!holder) return;
  holder.style.width = `${width}px`;
  holder.style.height = `${Math.round(width * (aspects.get(page) ?? aspect))}px`;
}

function reportPosition() {
  clearTimeout(positionTimer);
  positionTimer = setTimeout(() => post({ type: 'position', page: current, zoom: options.zoom }), 300);
}

// ---- Dikey kaydırma ----

function buildScroll() {
  column = document.createElement('div');
  column.className = 'column';
  holders = [];
  near.clear();
  for (let page = 1; page <= pdf.numPages; page++) {
    const holder = document.createElement('div');
    holder.className = 'holder';
    holder.dataset.page = String(page);
    sizeHolder(holder, page, pageWidth(page, false));
    holders.push(holder);
    column.appendChild(holder);
  }
  stage.replaceChildren(column);
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const page = Number((entry.target as HTMLElement).dataset.page);
        if (entry.isIntersecting) {
          near.add(page);
          mount(page);
        } else near.delete(page);
      }
      trim(near);
    },
    { root: stage, rootMargin: '80% 0px' },
  );
  scrollToPage(current);
  holders.forEach((holder) => observer!.observe(holder));
}

function mount(page: number) {
  const item = view(page);
  holders[page - 1].replaceChildren(item.element);
  enqueue(page, false, () => near.has(page));
}

function scrollToPage(page: number) {
  const holder = holders[page - 1];
  if (holder) stage.scrollTop = holder.offsetTop - 8;
}

function onScroll() {
  if (!column) return;
  const middle = stage.scrollTop + stage.clientHeight / 2;
  let low = 0;
  let high = holders.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (holders[mid].offsetTop <= middle) low = mid;
    else high = mid - 1;
  }
  // Belge sonunda kısa son sayfa ortaya ulaşamaz.
  const atEnd = stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 2;
  const page = atEnd ? holders.length : low + 1;
  current = page;
  // Aynı sayfada kaydırma da okuma etkinliğidir.
  reportPosition();
}

// ---- Sayfa sayfa ----

const track = document.createElement('div');
track.className = 'track';

const startOf = (page: number) => spreadStart(page, options.spread);
const neighbor = (delta: 1 | -1) => neighborSpread(current, delta, options.spread, pdf.numPages);
const offsetSign = () => (options.direction === 'rtl' ? -1 : 1);

function buildSlide(start: number, offset: number) {
  const slide = document.createElement('div');
  slide.className = 'slide';
  slide.dataset.offset = String(offset);
  slide.style.transform = `translateX(${offset * offsetSign() * 100}%)`;
  const spread = document.createElement('div');
  spread.className = 'spread';
  const rtl = options.direction === 'rtl';
  if (rtl) spread.style.flexDirection = 'row-reverse';
  const pages = spreadPages(start, options.spread, pdf.numPages);
  // Okuma sırasına göre iki yarım: kapak ikinci, son tek sayfa birinci yarımda durur.
  const halves: (number | null)[] = !options.spread
    ? pages
    : start === 1
      ? [null, 1]
      : [pages[0], pages[1] ?? null];
  halves.forEach((page, half) => {
    const holder = document.createElement('div');
    holder.dataset.half = String(half);
    if (page === null) {
      holder.className = 'blank';
      const width = pageWidth(start, true);
      holder.style.width = `${width}px`;
      holder.style.height = `${Math.round(width * (aspects.get(start) ?? aspect))}px`;
    } else {
      // Cilt tarafı: soldaki sayfada sağda, sağdaki sayfada solda.
      const onLeft = options.spread ? (half === 0) !== rtl : rtl;
      holder.className = `holder paged-page ${onLeft ? 'spine-right' : 'spine-left'}`;
      const item = view(page);
      sizeHolder(holder, page, pageWidth(page, true));
      holder.appendChild(item.element);
      enqueue(page, true, () => Math.abs(page - current) <= (options.spread ? 5 : 2));
    }
    spread.appendChild(holder);
  });
  slide.appendChild(spread);
  return slide;
}

function buildPaged() {
  stopCurl();
  flush = null;
  setTurning(false);
  const start = startOf(current);
  const nextStart = neighbor(1);
  const previousStart = neighbor(-1);
  track.style.transition = 'none';
  track.style.transform = 'none';
  // Önce görünen sayfa işlenir, sonra komşular.
  const middle = buildSlide(start, 0);
  const next = nextStart ? buildSlide(nextStart, 1) : null;
  const previous = previousStart ? buildSlide(previousStart, -1) : null;
  track.replaceChildren(...[previous, middle, next].filter((s): s is HTMLDivElement => !!s));
  stage.replaceChildren(track);
  // Az yakınlaştırılmışsa yalnızca kenar boşlukları taşar: sayfa ortalanır. Çok yakınsa satır başından açılır.
  for (const slide of track.children) {
    const overflow = slide.scrollWidth - slide.clientWidth;
    if (overflow <= window.innerWidth * 0.25) slide.scrollLeft = overflow / 2;
    else if (options.direction === 'rtl') slide.scrollLeft = overflow;
  }
  trim(
    new Set(
      [start, nextStart, previousStart].flatMap((s) => (s ? spreadPages(s, options.spread, pdf.numPages) : [])),
    ),
  );
}

let turning = false;
/** Süren çevirmeyi hemen bitirir; art arda hızlı çevirmeler yutulmasın diye. */
let flush: (() => void) | null = null;

/**
 * Çevirme sürerken dokunuşlar silinmeyecek olan ana kaba düşer; aksi halde yeniden kurulan
 * katmanda başlayan hareket kaybolur.
 */
function setTurning(value: boolean) {
  turning = value;
  track.style.pointerEvents = value ? 'none' : '';
}
let curl: Curl | null = null;

/** Sürmekte olan kıvırma: `delta` sayfa yönü, `reverse` animasyon geriye doğru mu oynuyor. */
let curling: {
  delta: 1 | -1;
  target: number;
  reverse: boolean;
  amount: number;
  lift: number;
  frame: number;
  hidden: HTMLElement[];
} | null = null;

const slideAt = (offset: number) =>
  ([...track.children].find((s) => (s as HTMLElement).dataset.offset === String(offset)) as HTMLElement) ?? null;

const halfOf = (slide: HTMLElement, half: number) =>
  slide.querySelector<HTMLElement>(`[data-half="${half}"]`);

/**
 * Tek sayfada: ileri giderken görünen sayfa kıvrılıp sonrakini açar, geri giderken önceki sayfa açılarak gelir.
 * Açık kitapta: yaprak her iki yönde ciltten döner; arkasında gerçek sayfa vardır.
 */
function startCurl(delta: 1 | -1, lift: number): boolean {
  // Yakınlaştırılmış açık kitapta yaprak ekrana sığmadığı için kaydırma kullanılır.
  if (options.transition !== 'curl' || (options.spread && options.zoom > 1.01) || turning) return false;
  const target = neighbor(delta);
  if (target === null) return false;
  curl ??= new Curl();
  if (!curl.available) return false;

  const book = options.spread;
  const reverse = !book && delta === -1;
  const rtl = options.direction === 'rtl';
  const currentSlideElement = slideAt(0);
  const targetSlide = slideAt(delta);
  if (!currentSlideElement || !targetSlide) return false;

  // Yaprağın durduğu yarım: ileri giderken ikinci, geri giderken birinci.
  const half = book ? (delta === 1 ? 1 : 0) : 0;
  const sheetSlide = reverse ? targetSlide : currentSlideElement;
  const pageIn = (slide: HTMLElement, at: number) => {
    const number = Number(halfOf(slide, at)?.querySelector<HTMLElement>('.page')?.dataset.page);
    return views.get(number) ?? null;
  };
  const front = pageIn(sheetSlide, half);
  const behind = book ? pageIn(targetSlide, 1 - half) : null;
  if (!front || (book && !behind)) return false;

  // Ekran dışındaki açılım, ölçülebilmek için geçici olarak yerine getirilir.
  const transform = sheetSlide.style.transform;
  sheetSlide.style.transform = 'translateX(0%)';
  const shot = front.snapshot();
  sheetSlide.style.transform = transform;
  const backImage = behind?.snapshot()?.image ?? null;
  if (!shot || (book && !backImage)) return false;

  // Duran sayfanın CSS rengiyle aynı ton; aksi halde çevirme başlarken renk sıçrar.
  const sepia = options.theme === 'sepia';
  const tint: [number, number, number] = options.paper
    ? sepia ? [0.951, 0.906, 0.827] : [0.968, 0.945, 0.898]
    : sepia ? [0.965, 0.925, 0.839] : [1, 1, 1];
  // Açık kitapta soldaki yaprak sağdakinin aynası gibi döner.
  const mirror = book ? (half === 0) !== rtl : rtl;
  curl.start(
    {
      image: shot.image,
      left: shot.area.x,
      top: shot.area.y,
      width: shot.area.width,
      height: shot.area.height,
      fromSpine: mirror ? shot.box.right - shot.area.right : shot.area.x - shot.box.left,
      pageWidth: shot.box.width,
    },
    mirror,
    tint,
    options.paper,
    backImage,
  );
  curling = { delta, target, reverse, amount: reverse ? 1 : 0, lift, frame: 0, hidden: [] };
  curl.draw(curling.amount, lift);
  stage.appendChild(curl.canvas);

  if (!reverse) {
    // Altta yeni açılım durur; eskisinden yalnızca yerinde kalan yarım üstte görünür.
    targetSlide.style.transform = 'translateX(0%)';
    currentSlideElement.style.zIndex = '2';
    const moving = halfOf(currentSlideElement, half);
    const covered = book ? halfOf(targetSlide, 1 - half) : null;
    for (const element of [moving, covered]) {
      if (!element) continue;
      element.style.visibility = 'hidden';
      curling.hidden.push(element);
    }
  }
  return true;
}

function moveCurl(amount: number) {
  if (!curling) return;
  curling.amount = clamp(amount, 0, 1);
  curl!.draw(curling.amount, curling.lift);
}

/** Parmak bırakıldığında veya düğmeye basıldığında kalan yolu tamamlar (ya da geri alır). */
function finishCurl(complete: boolean) {
  if (!curling) return;
  setTurning(true);
  const state = curling;
  const from = state.amount;
  const to = complete !== state.reverse ? 1 : 0;
  const duration = 120 + (options.spread ? 480 : 340) * Math.abs(to - from);
  if (complete) post({ type: 'turn' });
  const begin = performance.now();
  const done = () => {
    if (flush !== done) return;
    if (complete) {
      current = state.target;
      buildPaged();
      reportPosition();
    } else buildPaged();
  };
  flush = done;
  const frame = (now: number) => {
    if (curling !== state) return;
    const t = clamp((now - begin) / duration, 0, 1);
    moveCurl(from + (to - from) * (1 - (1 - t) ** 2));
    if (t < 1) {
      state.frame = requestAnimationFrame(frame);
      return;
    }
    done();
  };
  state.frame = requestAnimationFrame(frame);
}

function stopCurl() {
  if (!curling) return;
  cancelAnimationFrame(curling.frame);
  for (const element of curling.hidden) element.style.visibility = '';
  curling = null;
  setTurning(false);
  curl!.end();
}

function turn(delta: 1 | -1) {
  flush?.();
  const target = neighbor(delta);
  if (turning || target === null) return settle();
  if (startCurl(delta, 0.55)) return finishCurl(true);
  post({ type: 'turn' });
  const finish = () => {
    if (flush !== finish) return;
    flush = null;
    setTurning(false);
    current = target;
    buildPaged();
    reportPosition();
  };
  flush = finish;
  if (options.transition === 'none') return finish();
  setTurning(true);
  track.style.transition = 'transform .24s ease-out';
  track.style.transform = `translateX(${-delta * offsetSign() * 100}%)`;
  setTimeout(finish, 250);
}

function settle() {
  track.style.transition = 'transform .18s ease-out';
  track.style.transform = 'none';
}

// ---- Ortak ----

let layoutWidth = 0;
let layoutHeight = 0;

/** Araç çubukları açılıp kapanınca yalnızca yükseklik değişir; sayfa boyutu aynıysa yeniden kurulmaz. */
function onResize() {
  const heightMatters = options.fit === 'page' && window.innerHeight !== layoutHeight;
  if (window.innerWidth === layoutWidth && !heightMatters) return;
  // Sayfa içindeki konum oran olarak korunur.
  const holder = column ? holders[current - 1] : null;
  const within = holder ? (stage.scrollTop - holder.offsetTop) / holder.offsetHeight : 0;
  build();
  const after = column ? holders[current - 1] : null;
  if (after) stage.scrollTop = after.offsetTop + within * after.offsetHeight;
}

function build() {
  layoutWidth = window.innerWidth;
  layoutHeight = window.innerHeight;
  stopCurl();
  observer?.disconnect();
  observer = null;
  column = null;
  for (const item of views.values()) item.element.remove();
  stage.className = options.mode;
  stage.scrollLeft = 0;
  if (options.mode === 'paged') buildPaged();
  else buildScroll();
}

function applyLook() {
  document.body.className = [options.theme, options.paper ? 'paper' : '', options.direction === 'rtl' ? 'rtl' : ''].join(' ').trim();
  stage.style.filter = options.brightness < 1 ? `brightness(${options.brightness})` : '';
}

/** Yakınlaştırır ve parmakların altındaki noktayı yerinde tutar. */
function setZoom(zoom: number, x = window.innerWidth / 2, y = window.innerHeight / 2) {
  const next = clamp(zoom, 1, MAX_ZOOM);
  const factor = next / options.zoom;
  if (Math.abs(factor - 1) < 0.01) return;
  const scroller = () => (options.mode === 'paged' ? currentSlide() : stage);
  const before = scroller();
  const left = (before.scrollLeft + x) * factor - x;
  const top = (before.scrollTop + y) * factor - y;
  options.zoom = next;
  if (options.mode === 'paged') buildPaged();
  else {
    holders.forEach((holder, i) => sizeHolder(holder, i + 1, pageWidth(i + 1, false)));
    near.forEach(mount);
  }
  scroller().scrollLeft = left;
  scroller().scrollTop = top;
  reportPosition();
}

const currentSlide = () =>
  slideAt(0) ?? stage;

// ---- Dokunma ----

/** `roomPrev`/`roomNext`: o yönde çevirmeden önce gezilebilecek piksel (yakınlaştırılmamışsa 0). */
let touch: { x: number; y: number; time: number; swiping: boolean; roomPrev: number; roomNext: number; room: number } | null =
  null;
let pinch: { distance: number; scale: number; x: number; y: number } | null = null;

const distance = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

function bindGestures() {
  stage.addEventListener(
    'touchstart',
    (event) => {
      if (event.touches.length === 2) {
        if (curling && !turning) buildPaged();
        const x = (event.touches[0].clientX + event.touches[1].clientX) / 2;
        const y = (event.touches[0].clientY + event.touches[1].clientY) / 2;
        pinch = { distance: distance(event.touches), scale: 1, x, y };
        touch = null;
        return;
      }
      flush?.();
      const slide = options.mode === 'paged' ? currentSlide() : null;
      const left = slide ? slide.scrollLeft : 0;
      const right = slide ? Math.max(0, slide.scrollWidth - slide.clientWidth - slide.scrollLeft) : 0;
      const rtl = options.direction === 'rtl';
      touch = {
        x: event.touches[0].clientX,
        y: event.touches[0].clientY,
        time: Date.now(),
        swiping: false,
        roomPrev: rtl ? right : left,
        roomNext: rtl ? left : right,
        room: 0,
      };
    },
    { passive: true },
  );
  stage.addEventListener(
    'touchmove',
    (event) => {
      if (pinch && event.touches.length === 2) {
        event.preventDefault();
        pinch.scale = clamp(distance(event.touches) / pinch.distance, 1 / options.zoom, MAX_ZOOM / options.zoom);
        const target = (column ?? currentSlide().firstElementChild) as HTMLElement;
        const box = target.getBoundingClientRect();
        target.style.transformOrigin = `${pinch.x - box.left}px ${pinch.y - box.top}px`;
        target.style.transform = `scale(${pinch.scale})`;
        return;
      }
      if (!touch || options.mode !== 'paged' || turning || getSelection()?.toString()) return;
      const dx = event.touches[0].clientX - touch.x;
      const dy = event.touches[0].clientY - touch.y;
      const forward = dx * offsetSign() < 0;
      // Yakınlaştırılmışken parmak önce sayfayı gezdirir; kenarı geçince aynı hareket sayfayı çevirir.
      const room = forward ? touch.roomNext : touch.roomPrev;
      if (!touch.swiping && Math.abs(dx) > room + (room > 1 ? 24 : 12) && Math.abs(dx) > Math.abs(dy) * 1.3) {
        touch.swiping = true;
        touch.room = room;
      }
      if (touch.swiping) {
        event.preventDefault();
        track.style.transition = 'none';
        // Alt yarıdan tutulursa alt köşe, üst yarıdan tutulursa üst köşe kalkar.
        const lift = clamp((touch.y / window.innerHeight - 0.5) * 2, -1, 1);
        if (!curling) startCurl(forward ? 1 : -1, lift);
        if (curling) {
          const moved = Math.max(0, -dx * offsetSign() * curling.delta - touch.room) / (window.innerWidth * 0.85);
          curling.lift = clamp(lift - (dy / window.innerHeight) * 2, -1, 1);
          moveCurl(curling.reverse ? 1 - moved : moved);
        } else if (options.transition !== 'none') {
          track.style.transform = `translateX(${Math.sign(dx) * Math.max(0, Math.abs(dx) - touch.room)}px)`;
        }
      }
    },
    { passive: false },
  );
  const end = (event: TouchEvent) => {
    if (pinch) {
      if (event.touches.length > 0) return;
      const target = (column ?? currentSlide().firstElementChild) as HTMLElement;
      target.style.transform = '';
      const { scale, x, y } = pinch;
      pinch = null;
      setZoom(options.zoom * scale, x, y);
      return;
    }
    if (touch?.swiping) {
      const dx = event.changedTouches[0].clientX - touch.x;
      const fast = Math.abs(dx) / (Date.now() - touch.time) > 0.4;
      const delta = dx * offsetSign() < 0 ? 1 : -1;
      const travel = Math.abs(dx) - touch.room;
      const enough = travel > window.innerWidth * (touch.room > 1 ? 0.14 : 0.22) || (fast && travel > 30);
      if (curling) finishCurl(enough && delta === curling.delta);
      else if (enough) turn(delta);
      else settle();
    }
    touch = null;
  };
  stage.addEventListener('touchend', end);
  stage.addEventListener('touchcancel', end);
  document.addEventListener('gesturestart', (event) => event.preventDefault());

  let lastTap = 0;
  let tapTimer: ReturnType<typeof setTimeout>;
  stage.addEventListener('click', (event) => {
    if (getSelection()?.toString()) return;
    const { clientX: x, clientY: y } = event;
    clearTimeout(tapTimer);
    // Kitaptaki gibi: sayfanın dış kenarlarına dokunmak çevirir, ortası araç çubuklarını açar.
    const edge = x > window.innerWidth * 0.78 ? 1 : x < window.innerWidth * 0.22 ? -1 : 0;
    if (edge && options.mode === 'paged' && !highlightAt(x, y)) {
      lastTap = 0;
      turn((edge * offsetSign()) as 1 | -1);
      return;
    }
    if (Date.now() - lastTap < 300) {
      lastTap = 0;
      setZoom(options.zoom > 1.05 ? 1 : 2.2, x, y);
      return;
    }
    lastTap = Date.now();
    tapTimer = setTimeout(() => {
      const hit = highlightAt(x, y);
      post(hit ? { type: 'highlight-tap', id: hit } : { type: 'tap' });
    }, 300);
  });

  let selectionTimer: ReturnType<typeof setTimeout>;
  let hadSelection = false;
  document.addEventListener('selectionchange', () => {
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(() => {
      const selection = getSelection();
      const text = selection?.toString().replace(/\s+/g, ' ').trim();
      const node = selection?.rangeCount ? selection.getRangeAt(0).startContainer : null;
      const element = node instanceof Element ? node : node?.parentElement;
      const page = Number(element?.closest<HTMLElement>('.page')?.dataset.page);
      const item = views.get(page);
      if (text && item) {
        hadSelection = true;
        // Seçim sayfayı aşıyorsa başladığı sayfadaki kısım işaretlenir.
        const rects = item.normalize(selection!.getRangeAt(0).getClientRects()).filter((r) => r.y >= 0 && r.y < 1 && r.w < 0.99);
        post({ type: 'selection', page, text, rects });
      } else if (hadSelection) {
        hadSelection = false;
        post({ type: 'selection-clear' });
      }
    }, 350);
  });
}

function highlightAt(x: number, y: number): string | null {
  for (const [page, item] of views) {
    if (!item.element.isConnected) continue;
    const box = item.element.getBoundingClientRect();
    const px = (x - box.left) / box.width;
    const py = (y - box.top) / box.height;
    const found = marks.highlights.find(
      (h) => h.page === page && h.rects.some((r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h),
    );
    if (found) return found.id;
  }
  return null;
}

const redraw = () => views.forEach((item) => item.drawMarks(marks));

async function textLines(page: number): Promise<string[]> {
  const sheet = await pdf.getPage(page);
  const content = await sheet.getTextContent();
  const lines: string[] = [];
  let line = '';
  let lastY: number | null = null;
  const flush = () => {
    if (line.trim()) lines.push(line.replace(/\s+/g, ' ').trim());
    line = '';
  };
  for (const item of content.items) {
    if (!('str' in item)) continue;
    const y = item.transform[5];
    if (lastY !== null && Math.abs(y - lastY) > Math.max(2, item.height * 0.6)) flush();
    line += item.str;
    if (item.str) lastY = y;
    if (item.hasEOL) flush();
  }
  flush();
  return lines;
}

/** Kâğıt lifi için küçük, yinelenen bir gürültü karosu. */
function grainTile(): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 160;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(160, 160);
  let seed = 7;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const value = 255 - (seed % 16);
    image.data.set([value, value - 2, value - 5, 255], i);
  }
  context.putImageData(image, 0, 0);
  return `url(${canvas.toDataURL()})`;
}

// ---- React Native'den çağrılanlar ----

export const readerCommands = {
  async read(length: number, initial: ReaderOptions) {
    try {
      options = initial;
      const style = document.createElement('style');
      style.textContent = STYLES;
      document.head.appendChild(style);
      document.documentElement.style.setProperty('--grain', grainTile());
      stage.id = 'stage';
      document.body.appendChild(stage);
      applyLook();
      pdf = await openDocument(length, (submit, wrong) => {
        submitPassword = submit;
        post({ type: 'password', wrong });
      });
      const first = (await pdf.getPage(1)).getViewport({ scale: 1 });
      aspect = first.height / first.width;
      current = clamp(options.page, 1, pdf.numPages);
      stage.addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true });
      bindGestures();
      window.addEventListener('resize', onResize);
      build();
      post({ type: 'opened', pageCount: pdf.numPages });
    } catch (error) {
      fail(error);
    }
  },
  goTo(page: number) {
    const target = clamp(Math.round(page), 1, pdf.numPages);
    if (target === current) return;
    if (options.mode === 'paged') {
      flush?.();
      if (startOf(target) !== startOf(current)) {
        if (startOf(target) === neighbor(1)) {
          turn(1);
        } else if (startOf(target) === neighbor(-1)) {
          turn(-1);
        } else {
          current = target;
          buildPaged();
        }
      }
      // Açılımın hangi sayfasına gidildiyse o geçerli sayfa sayılır.
      flush?.();
      current = target;
    } else {
      current = target;
      scrollToPage(target);
    }
    reportPosition();
  },
  next: () => (options.mode === 'paged' ? turn(1) : readerCommands.goTo(current + 1)),
  previous: () => (options.mode === 'paged' ? turn(-1) : readerCommands.goTo(current - 1)),
  update(changes: Partial<ReaderOptions>) {
    if (!options) return;
    const layout = (['mode', 'fit', 'spread', 'direction', 'paper'] as const).some(
      (key) => changes[key] !== undefined && changes[key] !== options[key],
    );
    // Sayfa sığdırma biçimi değişince yakınlaştırma sıfırlanır.
    if (changes.fit !== undefined && changes.fit !== options.fit) options.zoom = 1;
    Object.assign(options, changes);
    applyLook();
    if (layout && pdf) build();
    reportPosition();
  },
  setHighlights(highlights: EngineHighlight[]) {
    marks.highlights = highlights;
    redraw();
  },
  clearSelection: () => getSelection()?.removeAllRanges(),
  markSearch(query: string) {
    marks.search = query;
    redraw();
  },
  speak(page: number | null, text: string) {
    marks.speaking = page === null ? null : { page, text };
    redraw();
    if (page !== null && (options.mode !== 'paged' || startOf(page) !== startOf(current))) readerCommands.goTo(page);
  },
  async search(query: string) {
    const run = ++searchRun;
    const matches: SearchMatch[] = [];
    try {
      for (let page = 1; page <= pdf.numPages && matches.length < SEARCH_LIMIT; page++) {
        const sheet = await pdf.getPage(page);
        const content = await sheet.getTextContent();
        if (run !== searchRun) return;
        const text = content.items.map((i: any) => ('str' in i ? i.str + (i.hasEOL ? ' ' : '') : '')).join('');
        for (const [from, to] of findAll(text, query, SEARCH_LIMIT - matches.length)) {
          matches.push({
            page,
            before: text.slice(Math.max(0, from - 40), from),
            match: text.slice(from, to),
            after: text.slice(to, to + 40),
          });
        }
        if (page % 20 === 0) post({ type: 'search', query, matches, done: false });
        if (!views.has(page)) sheet.cleanup();
      }
      post({ type: 'search', query, matches, done: true });
    } catch (error) {
      fail(error);
    }
  },
  cancelSearch: () => void searchRun++,
  password: (value: string) => submitPassword?.(value),
  async outline() {
    const items: OutlineItem[] = [];
    const walk = async (nodes: any[], depth: number) => {
      for (const node of nodes) {
        if (items.length >= 600) return;
        try {
          const target = typeof node.dest === 'string' ? await pdf.getDestination(node.dest) : node.dest;
          const ref = target?.[0];
          if (ref !== undefined && ref !== null) {
            const index = typeof ref === 'object' ? await pdf.getPageIndex(ref) : ref;
            items.push({ title: String(node.title).replace(/\s+/g, ' ').trim(), page: index + 1, depth });
          }
        } catch {
          // Bozuk bir bağlantı listenin kalanını engellemez.
        }
        if (depth < 2 && node.items?.length) await walk(node.items, depth + 1);
      }
    };
    try {
      await walk((await pdf.getOutline()) ?? [], 0);
    } catch (error) {
      return fail(error);
    }
    post({ type: 'outline', items: items.filter((item) => item.title) });
  },
  async pageText(page: number) {
    try {
      const edges = async (p: number) => {
        if (p < 1 || p > pdf.numPages) return [];
        const lines = await textLines(p);
        return [...lines.slice(0, 2), ...lines.slice(-2)];
      };
      post({
        type: 'page-text',
        page,
        lines: await textLines(page),
        neighbors: [await edges(page - 1), await edges(page + 1)],
      });
    } catch (error) {
      fail(error);
    }
  },
};
