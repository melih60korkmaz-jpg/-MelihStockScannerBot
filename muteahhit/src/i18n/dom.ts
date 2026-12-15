import { getLang, onLang, tr } from './index';

/**
 * Ekran katmanı: sayfadaki metin düğümlerini ve erişilebilirlik/ipucu niteliklerini çevirir.
 * Oyun mantığına dokunmaz; özgün Türkçe metin saklanır, dil Türkçe'ye dönünce geri yüklenir.
 */
const ATTRS = ['aria-label', 'title', 'placeholder', 'alt'] as const;
const textOrig = new WeakMap<Text, { src: string; out: string }>();
const attrOrig = new WeakMap<Element, Map<string, { src: string; out: string }>>();
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CANVAS']);

function doText(n: Text) {
  const p = n.parentElement; if (p && SKIP.has(p.tagName)) return;
  const cur = n.nodeValue ?? ''; const rec = textOrig.get(n);
  if (rec && rec.out === cur) return;           // zaten çevrildi, değişmedi
  if (getLang() !== 'en') { if (rec) textOrig.delete(n); return; }
  const out = tr(cur); if (out === cur) { if (rec) textOrig.delete(n); return; }
  textOrig.set(n, { src: cur, out }); n.nodeValue = out;
}
function doAttrs(el: Element) {
  for (const a of ATTRS) {
    const cur = el.getAttribute(a); if (cur === null) continue;
    let m = attrOrig.get(el); const rec = m?.get(a);
    if (rec && rec.out === cur) continue;
    if (getLang() !== 'en') { if (rec) m!.delete(a); continue; }
    const out = tr(cur); if (out === cur) { if (rec) m!.delete(a); continue; }
    if (!m) attrOrig.set(el, (m = new Map())); m.set(a, { src: cur, out }); el.setAttribute(a, out);
  }
}
function walk(root: Node) {
  if (root.nodeType === 3) { doText(root as Text); return; }
  if (root.nodeType !== 1) return;
  const el = root as Element; doAttrs(el); if (SKIP.has(el.tagName)) return;
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n: Node | null = tw.nextNode();
  while (n) { if (n.nodeType === 3) doText(n as Text); else doAttrs(n as Element); n = tw.nextNode(); }
}
/** Dil Türkçe'ye dönünce özgün metinleri geri yükler. */
function restore(root: Node) {
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n: Node | null = tw.currentNode;
  while (n) {
    if (n.nodeType === 3) { const r = textOrig.get(n as Text); if (r && (n as Text).nodeValue === r.out) (n as Text).nodeValue = r.src; textOrig.delete(n as Text); }
    else { const m = attrOrig.get(n as Element); if (m) { for (const [a, r] of m) if ((n as Element).getAttribute(a) === r.out) (n as Element).setAttribute(a, r.src); attrOrig.delete(n as Element); } }
    n = tw.nextNode();
  }
}

let pending = new Set<Node>(), scheduled = false;
const flush = () => { scheduled = false; const p = pending; pending = new Set(); for (const n of p) if (n.isConnected) walk(n); };
const queue = (n: Node) => { pending.add(n); if (!scheduled) { scheduled = true; queueMicrotask(flush); } };

export function installI18n(): void {
  const obs = new MutationObserver((muts) => {
    if (getLang() !== 'en') return;
    for (const m of muts) {
      if (m.type === 'childList') m.addedNodes.forEach((x) => queue(x));
      else if (m.type === 'characterData') queue(m.target);
      else if (m.type === 'attributes') queue(m.target);
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
  const sync = () => {
    if (getLang() === 'en') { walk(document.body); document.title = tr(document.title); }
    else { restore(document.body); }
  };
  onLang(sync); sync();
}
