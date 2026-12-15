/* Background removal that runs on the owner's own device: free, no key, nothing leaves the browser.
 * Model: U-2-Netp (Apache 2.0), run with ONNX Runtime Web (MIT); both are served from this website (/vendor/).
 * The model sees the photo at 320 × 320, so its mask is soft; a guided filter then fits that mask to the real edges
 * of the full photo (hair, cups, cake edges), which is what makes the cut-out look clean.
 * StudioCutout.cut(image) → Promise<HTMLCanvasElement> with a transparent background. */
(function () {
  'use strict';
  const SIZE = 320;
  const WORK = 1280; // longest side for the edge fitting; the mask is then scaled up to the photo
  let session = null;
  let loading = null;

  function loadScript(src) {
    return new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = () => fail(new Error('The background tool could not load. Check the internet connection and try again.'));
      document.head.appendChild(s);
    });
  }
  async function getSession() {
    if (session) return session;
    if (!loading) loading = (async () => {
      if (!window.ort) await loadScript('/vendor/ort/ort.wasm.min.js');
      const ort = window.ort;
      ort.env.wasm.wasmPaths = '/vendor/ort/';
      ort.env.wasm.numThreads = window.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
      const r = await fetch('/vendor/models/u2netp.onnx');
      if (!r.ok) throw new Error('The background tool could not load.');
      session = await ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
      return session;
    })().catch((e) => { loading = null; throw e; });
    return loading;
  }

  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // Box filter (mean over a (2r+1)² window) with a summed-area table; edges use the part of the window inside.
  function boxMean(src, w, h, r) {
    const W1 = w + 1;
    const sat = new Float64Array(W1 * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) { row += src[y * w + x]; sat[(y + 1) * W1 + x + 1] = sat[y * W1 + x + 1] + row; }
    }
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
        const s = sat[y1 * W1 + x1] - sat[y0 * W1 + x1] - sat[y1 * W1 + x0] + sat[y0 * W1 + x0];
        out[y * w + x] = s / ((x1 - x0) * (y1 - y0));
      }
    }
    return out;
  }
  // Guided filter (He, Sun and Tang): makes the mask p follow the edges of the grey image I.
  function guided(I, p, w, h, r, eps) {
    const n = w * h;
    const Ip = new Float32Array(n), II = new Float32Array(n);
    for (let i = 0; i < n; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i]; }
    const mI = boxMean(I, w, h, r), mp = boxMean(p, w, h, r), mIp = boxMean(Ip, w, h, r), mII = boxMean(II, w, h, r);
    const a = new Float32Array(n), b = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const cov = mIp[i] - mI[i] * mp[i], v = mII[i] - mI[i] * mI[i];
      a[i] = cov / (v + eps); b[i] = mp[i] - a[i] * mI[i];
    }
    const ma = boxMean(a, w, h, r), mb = boxMean(b, w, h, r);
    const q = new Float32Array(n);
    for (let i = 0; i < n; i++) q[i] = ma[i] * I[i] + mb[i];
    return q;
  }
  const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

  async function cut(img) {
    const sess = await getSession();
    const ort = window.ort;
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) throw new Error('The photo could not be read.');

    // 1. The model's view: 320 × 320, ImageNet colours (as rembg does it).
    const small = canvas(SIZE, SIZE);
    const sc = small.getContext('2d', { willReadFrequently: true });
    sc.imageSmoothingQuality = 'high';
    sc.drawImage(img, 0, 0, SIZE, SIZE);
    const px = sc.getImageData(0, 0, SIZE, SIZE).data;
    let mx = 1;
    for (let i = 0; i < px.length; i += 4) mx = Math.max(mx, px[i], px[i + 1], px[i + 2]);
    const N = SIZE * SIZE, inp = new Float32Array(3 * N);
    const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
    for (let i = 0, j = 0; i < px.length; i += 4, j++) for (let c = 0; c < 3; c++) inp[c * N + j] = (px[i + c] / mx - mean[c]) / std[c];
    const feeds = {}; feeds[sess.inputNames[0]] = new ort.Tensor('float32', inp, [1, 3, SIZE, SIZE]);
    const res = await sess.run(feeds);
    const raw = res[sess.outputNames[0]].data;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < N; i++) { lo = Math.min(lo, raw[i]); hi = Math.max(hi, raw[i]); }
    const span = Math.max(hi - lo, 1e-6);

    // 2. Scale the mask up to the working size and fit it to the photo's edges.
    const k = Math.min(1, WORK / Math.max(iw, ih));
    const w = Math.max(1, Math.round(iw * k)), h = Math.max(1, Math.round(ih * k));
    const mc = canvas(SIZE, SIZE), mctx = mc.getContext('2d');
    const md = mctx.createImageData(SIZE, SIZE);
    for (let i = 0; i < N; i++) { const v = Math.round((raw[i] - lo) / span * 255); md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = v; md.data[i * 4 + 3] = 255; }
    mctx.putImageData(md, 0, 0);
    const wc = canvas(w, h), wctx = wc.getContext('2d', { willReadFrequently: true });
    wctx.imageSmoothingQuality = 'high';
    wctx.drawImage(mc, 0, 0, w, h);
    const mup = wctx.getImageData(0, 0, w, h).data;
    wctx.drawImage(img, 0, 0, w, h);
    const ph = wctx.getImageData(0, 0, w, h).data;
    const n = w * h, I = new Float32Array(n), p = new Float32Array(n);
    for (let i = 0; i < n; i++) { I[i] = (0.299 * ph[i * 4] + 0.587 * ph[i * 4 + 1] + 0.114 * ph[i * 4 + 2]) / 255; p[i] = mup[i * 4] / 255; }
    const r = Math.max(2, Math.round(Math.max(w, h) / 160));
    const q = guided(I, p, w, h, r, 1e-3);

    // 3. Firm up the mask (keeps soft hair edges, drops the faint haze) and apply it to the full-size photo.
    const ac = canvas(w, h), actx = ac.getContext('2d');
    const ad = actx.createImageData(w, h);
    for (let i = 0; i < n; i++) { ad.data[i * 4 + 3] = Math.round(smooth(0.12, 0.88, q[i]) * 255); }
    actx.putImageData(ad, 0, 0);
    const out = canvas(iw, ih), octx = out.getContext('2d');
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(ac, 0, 0, iw, ih);
    octx.globalCompositeOperation = 'source-in';
    octx.drawImage(img, 0, 0, iw, ih);
    octx.globalCompositeOperation = 'source-over';
    return out;
  }

  window.StudioCutout = { cut, preload: () => getSession().then(() => true) };
})();
