// Oyun sayfasının başına konan köprü: titreşim, kayıt yedeği, yenileme ve arka plan bildirimi.
const KEY = 'WoodEmpireSave_pc_v1';

export function nativeHead(seed: string): string {
  const s = JSON.stringify(seed).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `<script>(function () {
  var KEY = '${KEY}', seed = ${s}, hidden = false, S = Storage.prototype, set = S.setItem, rem = S.removeItem;
  function post(m) { try { window.ReactNativeWebView.postMessage(JSON.stringify(m)); } catch (e) {} }
  function num(t) { try { return JSON.parse(t).lastSaveUnix || 0; } catch (e) { return -1; } }
  try { if (seed && num(seed) > num(localStorage.getItem(KEY) || '')) localStorage.setItem(KEY, seed); } catch (e) {}
  S.setItem = function (k, v) { if (k === KEY) post({ t: 'save', v: String(v) }); return set.call(this, k, v); };
  S.removeItem = function (k) { if (k === KEY) post({ t: 'wipe' }); return rem.call(this, k); };
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: function (p) { post({ t: 'haptic', p: p }); return true; } });
  Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return hidden; } });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: function () { return hidden ? 'hidden' : 'visible'; } });
  document.addEventListener('visibilitychange', function (e) { if (e.isTrusted) e.stopImmediatePropagation(); }, true);
  window.__weActive = function (on) { if (hidden === !on) return; hidden = !on; document.dispatchEvent(new Event('visibilitychange')); };
  window.__weReload = function () { post({ t: 'reload' }); };
  window.__weBack = function () { var m = document.getElementById('we-modal'), x = m && m.classList.contains('on') && m.querySelector('#we-sheet .x'); if (x) x.click(); else post({ t: 'exit' }); };
})();</script>`;
}
