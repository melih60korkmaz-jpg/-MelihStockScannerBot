export const STYLES = `
* { margin: 0; padding: 0; box-sizing: border-box; -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; }
html, body { width: 100%; height: 100%; overflow: hidden; }
body { background: #ecebe6; }
body.dark { background: #151614; }
body.sepia { background: #e6dcc4; }
#stage, .slide { position: absolute; inset: 0; overflow: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; }
#stage.paged { overflow: hidden; }
.column { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 8px 0; width: max-content; min-width: 100%; }
.holder { position: relative; background: #fff; }
.track { position: absolute; inset: 0; }
.curl { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 5; }
.spread { display: flex; width: max-content; min-width: 100%; min-height: 100%; align-items: center; justify-content: center; margin: auto; gap: 2px; }
.page { position: relative; width: 100%; height: 100%; overflow: hidden; background: #fff; }
.page canvas { display: block; width: 100%; height: 100%; }
body.sepia .holder, body.sepia .page { background: #f6ecd6; }
body.sepia .page canvas { mix-blend-mode: multiply; }
/* Doğal kâğıt: krem zemin, lif dokusu, cilt gölgesi ve kenardaki sayfa yığını. */
body.paper .holder, body.paper .page { background: #fbf7ee; }
body.sepia .holder, body.sepia .page { background: #f6ecd6; }
body.paper .page canvas { mix-blend-mode: multiply; }
body.paper .holder::after { content: ''; position: absolute; inset: 0; z-index: 3; pointer-events: none;
  mix-blend-mode: multiply; background-image: var(--grain); }
body.paper .paged-page::after { background-image: linear-gradient(to right, rgba(70,48,20,.17), rgba(70,48,20,.05) 4%, transparent 11%), var(--grain); }
body.paper.rtl .paged-page::after, body.paper .spread .paged-page:first-child:nth-last-child(2)::after {
  background-image: linear-gradient(to left, rgba(70,48,20,.17), rgba(70,48,20,.05) 4%, transparent 11%), var(--grain); }
body.paper.rtl .spread .paged-page:first-child:nth-last-child(2)::after {
  background-image: linear-gradient(to right, rgba(70,48,20,.17), rgba(70,48,20,.05) 4%, transparent 11%), var(--grain); }
body.paper .paged-page { border-radius: 1px 3px 3px 1px;
  box-shadow: 1px 0 0 #d9cfba, 3px 0 0 #f4eddd, 4px 0 0 #d2c6ac, 6px 0 0 #efe7d5, 7px 0 0 #c9bc9f, 4px 6px 16px rgba(50,32,10,.28); }
body.paper.rtl .paged-page { border-radius: 3px 1px 1px 3px;
  box-shadow: -1px 0 0 #d9cfba, -3px 0 0 #f4eddd, -4px 0 0 #d2c6ac, -6px 0 0 #efe7d5, -7px 0 0 #c9bc9f, -4px 6px 16px rgba(50,32,10,.28); }
.marks { position: absolute; inset: 0; pointer-events: none; }
.mark { position: absolute; mix-blend-mode: multiply; border-radius: 2px; }
.mark.yellow { background: rgba(255, 221, 51, .55); }
.mark.green { background: rgba(116, 214, 128, .5); }
.mark.blue { background: rgba(110, 180, 255, .45); }
.mark.pink { background: rgba(255, 128, 180, .45); }
.mark.found { background: rgba(255, 150, 0, .45); }
.mark.speaking { background: rgba(185, 154, 101, .45); }
.textLayer { position: absolute; inset: 0; overflow: clip; line-height: 1; text-align: initial; transform-origin: 0 0;
  -webkit-text-size-adjust: none; text-size-adjust: none; forced-color-adjust: none; z-index: 2;
  --min-font-size: 1; --text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size)); --min-font-size-inv: calc(1 / var(--min-font-size)); }
.textLayer span, .textLayer br { color: transparent; position: absolute; white-space: pre; transform-origin: 0% 0%; -webkit-user-select: text; user-select: text; }
.textLayer > :not(.markedContent), .textLayer .markedContent span:not(.markedContent) { z-index: 1;
  --font-height: 0; font-size: calc(var(--text-scale-factor) * var(--font-height));
  --scale-x: 1; --rotate: 0deg; transform: rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv)); }
.textLayer .markedContent { display: contents; }
.textLayer ::selection { background: rgba(0, 110, 255, .3); color: transparent; }
`;
