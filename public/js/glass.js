/* Liquid glass lens over the home page's top photo (16 Dec 2026).
 *
 * A rounded glass pill drifts slowly over the hero photo. Under it the photo is bent like a thick convex lens (strong
 * at the rim, almost flat in the middle), its colours split a little at the edge, lightly frosted, with a bright rim
 * and a soft shadow. The cafe's name sits on the glass as real text (sharp, read by screen readers as part of the
 * page's own title already, so it is aria-hidden). On a computer the lens follows the mouse while it is over the
 * photo; on phones it only drifts.
 *
 * Runs only with WebGL2 (app.js checks that before loading this file). Reduced motion: one still frame, no drifting.
 * The loop stops while the photo is off the screen or the tab is hidden, runs at 30 frames a second on phones and
 * draws only the lens's own square of the canvas each frame.
 *
 * window.PMGlass.mount(heroSection, text, xmas) / .unmount(); xmas = red Christmas lettering.
 */
(function () {
  'use strict';
  let cur = null;

  const VS = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

  // All lengths in canvas pixels; y grows downwards (like the page).
  const FS = `#version 300 es
precision highp float;
uniform sampler2D uImg;
uniform vec2 uRes;      // canvas size
uniform vec4 uImg4;     // where the photo is drawn: x, y, w, h
uniform vec4 uLens;     // centre x, centre y, half width, half height
uniform float uR;       // corner radius
uniform float uDpr;
uniform float uTime;
out vec4 o;

float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec3 photo(vec2 p) {
  vec2 uv = (p - uImg4.xy) / uImg4.zw;
  return texture(uImg, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 c = uLens.xy;
  vec2 b = uLens.zw;
  float d = box(p - c, b, uR);

  // Outside: a soft shadow just under the glass.
  if (d > 0.5) {
    float ds = box(p - c - vec2(0.0, 10.0 * uDpr), b, uR);
    float a = 0.20 * (1.0 - smoothstep(0.0, 26.0 * uDpr, ds));
    o = vec4(0.0, 0.0, 0.0, a * smoothstep(0.0, 3.0 * uDpr, d));
    return;
  }

  // The rim's outward direction (gradient of the distance).
  float e = 1.0;
  vec2 n = normalize(vec2(box(p - c + vec2(e, 0.0), b, uR) - box(p - c - vec2(e, 0.0), b, uR),
                          box(p - c + vec2(0.0, e), b, uR) - box(p - c - vec2(0.0, e), b, uR)) + 1e-5);

  float bezel = min(b.x, b.y) * 0.55;
  float t = clamp(1.0 + d / bezel, 0.0, 1.0);       // 0 deep inside, 1 at the rim
  float bend = pow(t, 2.2) * bezel * 0.32;           // convex lens: bends most at the rim
  vec2 q = c + (p - c) * 0.94 - n * bend;            // a little magnified, pulled inward near the rim

  // Colours split at the rim, light frost everywhere.
  float ca = (0.4 + 2.2 * pow(t, 3.0)) * uDpr;
  float fr = 0.7 * uDpr;
  vec3 col = vec3(0.0);
  vec2 o1 = vec2(fr, 0.0), o2 = vec2(0.0, fr);
  for (int i = 0; i < 5; i++) {
    vec2 k = i == 0 ? vec2(0.0) : i == 1 ? o1 : i == 2 ? -o1 : i == 3 ? o2 : -o2;
    col.r += photo(q + k - n * ca).r;
    col.g += photo(q + k).g;
    col.b += photo(q + k + n * ca).b;
  }
  col /= 5.0;

  // A warm, slightly lighter glass.
  col = mix(col, vec3(1.0, 0.97, 0.92), 0.10) * 1.05;

  // Light from the top left: bright rim there, a darker one at the bottom right.
  vec2 L = normalize(vec2(-0.55, -0.85));
  float rim = smoothstep(-3.0 * uDpr, 0.0, d);
  float lit = dot(n, L);
  col += rim * max(lit, 0.0) * 0.85;
  col += smoothstep(-14.0 * uDpr, 0.0, d) * max(lit, 0.0) * 0.18;
  col -= rim * max(-lit, 0.0) * 0.18;
  // A faint moving sheen across the glass.
  float s = (p.x - c.x) / b.x + (p.y - c.y) / b.y * 0.6;
  col += 0.05 * smoothstep(0.35, 0.0, abs(s - 1.4 * sin(uTime * 0.25)));

  float a = 1.0 - smoothstep(-1.0, 0.5, d);
  o = vec4(clamp(col, 0.0, 1.0) * a, a);
}`;

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  function mount(hero, name, xmas) {
    const media = hero && hero.querySelector('.hero-media');
    const img = media && media.querySelector('img');
    if (!img) return unmount();
    if (cur && cur.hero === hero && cur.src === img.currentSrc) { cur.label.textContent = name; cur.label.classList.toggle('is-xmas', Boolean(xmas)); return; }
    unmount();

    const canvas = document.createElement('canvas');
    canvas.className = 'glass-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) return;
    let prog;
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS));
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    } catch (err) { console.warn('[glass]', err); return; }

    const label = document.createElement('div');
    label.className = 'glass-label';
    label.setAttribute('aria-hidden', 'true');
    label.textContent = name;
    label.classList.toggle('is-xmas', Boolean(xmas));

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const phone = matchMedia('(pointer: coarse)').matches;
    const st = {
      hero, media, img, canvas, label, gl, prog, src: img.currentSrc || img.src, tex: null, raf: 0, on: true, seen: true,
      x: 0.5, y: 0.4, tx: null, ty: null, mouse: false, last: 0, t0: performance.now(), reduce, phone, off: [],
    };
    cur = st;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(prog);
    const U = {};
    ['uImg', 'uRes', 'uImg4', 'uLens', 'uR', 'uDpr', 'uTime'].forEach((k) => { U[k] = gl.getUniformLocation(prog, k); });

    // A copy of the photo that WebGL may read (photos on other sites need CORS; without it the lens stays away).
    const pic = new Image();
    pic.crossOrigin = 'anonymous';
    pic.decoding = 'async';
    pic.onload = () => {
      if (cur !== st) return;
      try {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        st.tex = tex;
        st.nw = pic.naturalWidth; st.nh = pic.naturalHeight;
      } catch (err) { console.warn('[glass] photo', err); unmount(); return; }
      media.appendChild(canvas);
      media.after(label);
      hero.classList.add('has-glass');
      requestAnimationFrame(() => { canvas.classList.add('is-on'); label.classList.add('is-on'); });
      loop();
    };
    pic.onerror = () => { if (cur === st) unmount(); };
    pic.src = st.src;

    const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); st.off.push(() => el.removeEventListener(ev, fn, opt)); };
    if (!phone && !reduce) {
      on(hero, 'pointermove', (e) => {
        const r = media.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        st.mouse = x >= 0 && x <= 1 && y >= 0 && y <= 1;
        if (st.mouse) { st.tx = x; st.ty = y; }
      }, { passive: true });
      on(hero, 'pointerleave', () => { st.mouse = false; }, { passive: true });
    }
    on(document, 'visibilitychange', () => { if (!document.hidden) wake(); });
    on(window, 'resize', () => wake(), { passive: true });
    on(window, 'scroll', () => { if (st.reduce) wake(); }, { passive: true });
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => { st.seen = es[0].isIntersecting; if (st.seen) wake(); });
      io.observe(media);
      st.off.push(() => io.disconnect());
    }
    function wake() { if (cur === st && st.tex && !st.raf) st.raf = requestAnimationFrame(frame); }
    function loop() { wake(); }

    function frame(now) {
      st.raf = 0;
      if (cur !== st || !st.on) return;
      if (document.hidden || !st.seen) return;
      // 30 frames a second on phones.
      if (st.phone && now - st.last < 31) { st.raf = requestAnimationFrame(frame); return; }
      st.last = now;
      draw(now);
      if (!st.reduce) st.raf = requestAnimationFrame(frame);
    }

    function draw(now) {
      const mr = media.getBoundingClientRect();
      if (!mr.width || !mr.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, st.phone ? 1.5 : 2);
      const W = Math.round(mr.width * dpr), H = Math.round(mr.height * dpr);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      gl.viewport(0, 0, W, H);

      // Where the page shows the photo (object-fit: cover, its object-position, zoom and the scroll parallax).
      const ir = img.getBoundingClientRect();
      const cs = getComputedStyle(img);
      const pos = (cs.objectPosition || '50% 50%').split(' ').map((v) => (/%$/.test(v) ? parseFloat(v) / 100 : 0.5));
      const sc = Math.max(ir.width / st.nw, ir.height / st.nh);
      const dw = st.nw * sc, dh = st.nh * sc;
      const ix = ir.left - mr.left + (ir.width - dw) * pos[0];
      const iy = ir.top - mr.top + (ir.height - dh) * (pos[1] == null ? 0.5 : pos[1]);

      // The lens: size from the photo, path a slow figure of eight in the upper part of the photo.
      const wide = mr.width > 700;
      const lw = Math.min(mr.width * (wide ? 0.46 : 0.66), wide ? 460 : 300);
      const lh = lw * (wide ? 0.36 : 0.40);
      const t = (now - st.t0) / 1000;
      const mx = lw / 2 + 12, my = lh / 2 + 12;
      const lowest = mr.height * (wide ? 0.70 : 0.60);
      let gx = 0.5 + 0.30 * Math.sin(t * 0.21), gy = 0.42 + 0.22 * Math.sin(t * 0.33 + 1.1);
      if (st.reduce) { gx = 0.5; gy = 0.40; }
      if (st.mouse && st.tx != null) { gx = st.tx; gy = st.ty; }
      const k = st.reduce ? 1 : st.mouse ? 0.10 : 0.035;
      st.x += (gx - st.x) * k; st.y += (gy - st.y) * k;
      const cx = Math.max(mx, Math.min(mr.width - mx, st.x * mr.width));
      const cy = Math.max(my, Math.min(Math.max(my, lowest - lh / 2), st.y * mr.height));

      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const pad = 40;
      const sx = Math.max(0, Math.floor((cx - lw / 2 - pad) * dpr)), sy = Math.max(0, Math.floor((mr.height - cy - lh / 2 - pad) * dpr));
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(sx, sy, Math.ceil((lw + pad * 2) * dpr), Math.ceil((lh + pad * 2) * dpr));

      gl.useProgram(prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, st.tex);
      gl.uniform1i(U.uImg, 0);
      gl.uniform2f(U.uRes, W, H);
      gl.uniform4f(U.uImg4, ix * dpr, iy * dpr, dw * dpr, dh * dpr);
      gl.uniform4f(U.uLens, cx * dpr, cy * dpr, (lw / 2) * dpr, (lh / 2) * dpr);
      gl.uniform1f(U.uR, (lh / 2) * dpr * 0.98);
      gl.uniform1f(U.uDpr, dpr);
      gl.uniform1f(U.uTime, t);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // The name on the glass, placed in the hero's own coordinates.
      const hr = hero.getBoundingClientRect();
      label.style.transform = `translate3d(${(mr.left - hr.left + cx).toFixed(1)}px, ${(mr.top - hr.top + cy).toFixed(1)}px, 0) translate(-50%, -50%)`;
      label.style.fontSize = Math.min(lh * 0.28, lw * 0.105).toFixed(1) + 'px';
    }
    st.draw = draw;
  }

  function unmount() {
    if (!cur) return;
    const st = cur;
    cur = null;
    if (st.raf) cancelAnimationFrame(st.raf);
    st.off.forEach((f) => f());
    st.canvas.remove();
    st.label.remove();
    st.hero.classList.remove('has-glass');
    const lose = st.gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
  }

  window.PMGlass = { mount, unmount };
  if (window.PMGlassWaiting) { const w = window.PMGlassWaiting; window.PMGlassWaiting = null; mount(w[0], w[1], w[2]); }
}());
