// The A4 page as HTML: the same page is shown in the preview, printed, and turned into a picture.
// Inside it a small script shrinks the content to one page, and (in the preview) reports taps and moves.
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// A sheet is a hair under 297 mm on paper: with the full height, rounding would add an empty second page.
const BASE_CSS = `
@page { size: A4 portrait; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; -webkit-text-size-adjust: 100%; }
.sheet { position: relative; width: 210mm; height: var(--h); overflow: hidden; background: #fff; }
.is-print { --h: 296.6mm; }
.is-print .sheet { break-inside: avoid; break-after: page; }
.is-print .sheet:last-child { break-after: auto; }
.is-live { --h: 297mm; overflow-x: hidden; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
.is-live #z { transform-origin: top left; width: 210mm; }
.is-live .sheet + .sheet { margin-top: 6mm; }
.is-tap [data-k] { cursor: pointer; }
.is-live .is-pick { outline: 2px solid #C08A1E; outline-offset: 2px; background: rgba(240, 200, 110, .28); }
.is-tap [data-drag] { cursor: move; touch-action: none; }
.is-tap [data-drag].is-moving { outline: 1.5px dashed #C08A1E; outline-offset: 2px; }
`;

const SCRIPT = `(function () {
  var MM = 96 / 25.4, k = 1, live = document.documentElement.classList.contains('is-live');
  function say(o) { var s = JSON.stringify(o); if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s); else if (window.parent !== window) window.parent.postMessage(s, '*'); }
  function all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  // The paper menu: everything on it is shrunk evenly until it fits.
  function fitMenu(sheet) {
    var inner = sheet.querySelector('.pm-inner'), fit = sheet.querySelector('.pm-fit');
    fit.style.transform = ''; fit.style.width = '';
    var room = inner.clientHeight, need = fit.scrollHeight, f = need > room && need > 0 ? Math.max(0.3, (room - 1) / need) : 1;
    if (f < 1) { fit.style.transform = 'scale(' + f + ')'; fit.style.width = (100 / f) + '%'; }
    return { fit: f, over: need > room ? (need - room) / MM : 0, spare: need < room ? (room - need) / MM : 0 };
  }
  // A letter: only its text gets smaller, the letterhead keeps its size.
  function fitLetter(sheet) {
    var page = sheet.querySelector('.lt-page'), room = sheet.clientHeight + 1, pt = 12;
    page.style.setProperty('--fs', pt + 'pt');
    while (page.scrollHeight > room && pt > 7.5) { pt -= 0.25; page.style.setProperty('--fs', pt + 'pt'); }
    return { size: pt, over: page.scrollHeight > room };
  }
  function fit() {
    var out = null;
    all('.sheet').forEach(function (s) { var r = s.querySelector('.pm-fit') ? fitMenu(s) : s.querySelector('.lt-page') ? fitLetter(s) : null; out = out || r; });
    if (live) { scale(); if (out) say({ fit: out }); }
  }
  function scale() {
    var z = document.getElementById('z'), w = document.documentElement.clientWidth;
    if (!z || !w) return;
    k = w / (210 * MM);
    z.style.transform = 'scale(' + k + ')';
    document.body.style.height = Math.floor(z.scrollHeight * k) + 'px';
  }
  var picked = '';
  function pick(key, show) {
    all('.is-pick').forEach(function (e) { e.classList.remove('is-pick'); });
    picked = key || '';
    if (!picked) return;
    all('[data-k]').forEach(function (e) { if (e.getAttribute('data-k') === picked) { e.classList.add('is-pick'); if (show) { var r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > window.innerHeight) window.scrollBy(0, r.top - window.innerHeight / 3); } } });
  }
  function moving() {
    all('[data-drag]').forEach(function (e) {
      var from = null;
      e.addEventListener('pointerdown', function (ev) { from = { x: ev.clientX, y: ev.clientY, dx: 0, dy: 0 }; e.setPointerCapture(ev.pointerId); e.classList.add('is-moving'); ev.preventDefault(); });
      e.addEventListener('pointermove', function (ev) { if (!from) return; from.dx = (ev.clientX - from.x) / k; from.dy = (ev.clientY - from.y) / k; e.style.translate = from.dx + 'px ' + from.dy + 'px'; });
      function end() { if (!from) return; var f = from; from = null; e.classList.remove('is-moving'); if (Math.abs(f.dx) + Math.abs(f.dy) > 3) say({ moved: e.getAttribute('data-drag'), x: f.dx / MM, y: f.dy / MM }); else e.style.translate = ''; }
      e.addEventListener('pointerup', end); e.addEventListener('pointercancel', end);
    });
  }
  function put(html) { document.getElementById('z').innerHTML = html.replace(/@@(\\w+)/g, function (m, f) { return (window.pmFiles || {})[f] || m; }); moving(); pick(picked); fit(); }
  function read(blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(blob); }); }
  // A picture of the sheet for Saved menus: the full one and a small one.
  async function picture(q) {
    try {
      if (!window.modernScreenshot) { var s = document.createElement('script'); s.text = q.lib; document.head.appendChild(s); }
      await document.fonts.ready; pick(''); fit();
      var el = document.querySelector('.sheet'), w = el.offsetWidth, h = el.offsetHeight;
      var blob = await window.modernScreenshot.domToBlob(el, { width: w, height: h, scale: q.width / w, type: 'image/png', backgroundColor: q.paper, style: { transform: 'none', margin: '0' } });
      if (!blob || blob.size < 1000) throw new Error('empty');
      var img = new Image(); img.src = await read(blob); await img.decode();
      var cv = document.createElement('canvas'); cv.width = 420; cv.height = Math.round(420 * img.naturalHeight / img.naturalWidth);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      say({ picture: img.src, small: cv.toDataURL('image/jpeg', 0.82) });
    } catch (e) { say({ failed: String(e && e.message || e) }); }
  }
  window.pmPaper = function (m) { if (m.body !== undefined) put(m.body); if (m.pick !== undefined) pick(m.pick, true); if (m.picture) picture(m.picture); };
  moving(); fit();
  if (document.fonts) document.fonts.ready.then(fit);
  window.addEventListener('load', fit);
  if (!live) return;
  window.addEventListener('resize', scale);
  document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('[data-k]'); if (t) say({ tap: t.getAttribute('data-k') }); });
  say({ ready: true });
})();`;

// parts: { css, fonts, files, paper (its colour), title }.  live: for the preview;  tap: its words can be touched.
// Pictures stand in the body as @@name and come from files, so they are not sent again with every letter she types.
export function pageHtml({ css = '', fonts = '', files = {}, paper = '#fff', title = 'Pick Me Cafe' }, body, { live = false, tap = false } = {}) {
  const full = body.replace(/@@(\w+)/g, (m, f) => files[f] || m);
  return `<!DOCTYPE html><html lang="en" class="${live ? 'is-live' : 'is-print'}${tap ? ' is-tap' : ''}"><head><meta charset="utf-8"><title>${esc(title)}</title>`
    + `<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=4">`
    + `<style>${fonts}</style><style>${BASE_CSS}${css}</style>${live ? '' : `<style>html{background:${paper}}</style>`}</head>`
    + `<body><div id="z">${full}</div>${live ? `<script>window.pmFiles=${JSON.stringify(files).replace(/</g, '\\u003c')}</script>` : ''}<script>${SCRIPT}</script></body></html>`;
}
