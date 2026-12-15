/*
 * Design studio, photo sliders on the graphics chip (16 Dec 2026).
 * The same maths as applyAdj() in studio-render.js (tone curve, white balance, saturation, vibrance, blur, clarity,
 * sharpen, vignette, grain), run as WebGL2 shaders so sliders move smoothly on phones and 4K exports are quick.
 * studio-render.js uses it when it works and falls back to the processor when it does not (old phones, too-big pictures,
 * a lost graphics context).
 * window.StudioGL = { ok(w, h), apply(canvas, adj, toneLut) -> true | false }
 */
(function () {
  'use strict';
  let gl = null, cv = null, broken = false, P = null, quad = null, lutTex = null, maxSize = 0;
  const pool = []; // spare render targets { tex, fb, w, h }

  const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
  // Copy (used to halve a picture before a wide blur; the linear filter averages 2 x 2 pixels).
  const FS_COPY = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D t; out vec4 o;
void main() { o = texture(t, uv); }`;
  // One direction of a Gaussian blur. sigma in pixels of this texture.
  const FS_BLUR = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D t; uniform vec2 dir; uniform float sigma; out vec4 o;
void main() {
  vec2 px = dir / vec2(textureSize(t, 0));
  float r = ceil(sigma * 3.0);
  float step = max(1.0, r / 32.0);
  vec4 acc = vec4(0.0); float wsum = 0.0;
  for (float i = -96.0; i <= 96.0; i += 1.0) {
    float x = i * step;
    if (abs(x) > r) continue;
    float w = exp(-0.5 * x * x / (sigma * sigma));
    acc += texture(t, uv + px * x) * w; wsum += w;
  }
  o = acc / wsum;
}`;
  // Unsharp mask: picture + (picture - blurred) * amount (clarity with a wide blur, sharpen with a small one).
  const FS_UNSHARP = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D t; uniform sampler2D b; uniform float amt; out vec4 o;
void main() { vec4 c = texture(t, uv); vec3 bl = texture(b, uv).rgb; o = vec4(clamp(c.rgb + (c.rgb - bl) * amt, 0.0, 1.0), c.a); }`;
  // Tone curve (look-up table made by toneLut in studio-render.js), white balance, saturation and vibrance,
  // vignette and grain: everything applyAdj does after the blurs, in the same order.
  const FS_FINAL = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D t; uniform sampler2D lut;
uniform vec3 mulc; uniform float sat; uniform float vib; uniform vec2 size;
uniform float vig; uniform float grain; out vec4 o;
float L(float v) { return texture(lut, vec2((floor(v * 255.0 + 0.5) + 0.5) / 256.0, 0.5)).r * 255.0; }
float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
void main() {
  vec4 c = texture(t, uv);
  vec3 v = vec3(L(c.r), L(c.g), L(c.b)) * mulc;
  if (sat != 0.0 || vib != 0.0) {
    float l = dot(v, vec3(0.2126, 0.7152, 0.0722));
    float mx = max(v.r, max(v.g, v.b)), mn = min(v.r, min(v.g, v.b));
    float cur = mx > 0.0 ? (mx - mn) / mx : 0.0;
    float k = 1.0 + sat + vib * (1.0 - cur) * 1.2;
    v = l + (v - l) * k;
  }
  v = clamp(v, 0.0, 255.0);
  if (vig != 0.0) {
    vec2 p = vec2(uv.x * size.x, (1.0 - uv.y) * size.y);
    float r0 = min(size.x, size.y) * 0.3, r1 = length(size) * 0.5;
    float d = clamp((length(p - size * 0.5) - r0) / (r1 - r0), 0.0, 1.0);
    float a = min(0.85, abs(vig) / 100.0 * 0.8) * d;
    vec3 col = vig > 0.0 ? vec3(20.0, 12.0, 6.0) : vec3(255.0, 252.0, 245.0);
    v = v * (1.0 - a) + col * a;
  }
  if (grain > 0.0) {
    float n = (hash(floor(uv * size)) - 0.5) * grain * 0.9;
    v = clamp(v + n, 0.0, 255.0);
  }
  o = vec4(floor(v + 0.5) / 255.0, c.a);
}`;

  function compile(fs) {
    const mk = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
      return s;
    };
    const pr = gl.createProgram();
    gl.attachShader(pr, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(pr, 0, 'p');
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) || 'link');
    const u = {};
    const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(pr, i); u[a.name] = gl.getUniformLocation(pr, a.name); }
    return { pr, u };
  }
  function init() {
    if (gl || broken) return Boolean(gl);
    try {
      cv = document.createElement('canvas');
      gl = cv.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('no webgl2');
      cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; pool.length = 0; P = null; }, false);
      maxSize = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
      P = { copy: compile(FS_COPY), blur: compile(FS_BLUR), unsharp: compile(FS_UNSHARP), fin: compile(FS_FINAL) };
      quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      lutTex = newTex(256, 1);
      return true;
    } catch (e) {
      console.warn('Design studio: graphics chip not used, sliders run on the processor.', e && e.message);
      broken = true; gl = null;
      return false;
    }
  }
  function newTex(w, h) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return t;
  }
  function target(w, h) {
    const i = pool.findIndex((x) => x.w === w && x.h === h);
    if (i >= 0) return pool.splice(i, 1)[0];
    const tex = newTex(w, h);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  }
  function release(t) {
    if (!t || !t.fb) return;
    pool.push(t);
    while (pool.length > 10) { const x = pool.shift(); gl.deleteTexture(x.tex); gl.deleteFramebuffer(x.fb); }
  }
  function run(prog, out, w, h, tex, set) {
    gl.useProgram(prog.pr);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null);
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    if (prog.u.t) gl.uniform1i(prog.u.t, 0);
    if (set) set(prog.u);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  // Gaussian blur of `src` (a texture of w x h). Wide blurs are done on a halved copy (or a quarter, ...), which
  // looks the same and is far quicker. Returns a render target (its picture is stretched back up when sampled).
  function gauss(src, w, h, sigma) {
    let cur = { tex: src, w, h }, s = sigma, owned = [];
    while (s > 6 && cur.w > 8 && cur.h > 8) {
      const nw = Math.max(1, Math.round(cur.w / 2)), nh = Math.max(1, Math.round(cur.h / 2));
      const t = target(nw, nh);
      run(P.copy, t, nw, nh, cur.tex);
      owned.push(t); cur = t; s /= 2;
    }
    const a = target(cur.w, cur.h), b = target(cur.w, cur.h);
    run(P.blur, a, cur.w, cur.h, cur.tex, (u) => { gl.uniform2f(u.dir, 1, 0); gl.uniform1f(u.sigma, s); });
    run(P.blur, b, cur.w, cur.h, a.tex, (u) => { gl.uniform2f(u.dir, 0, 1); gl.uniform1f(u.sigma, s); });
    release(a); owned.forEach(release);
    return b;
  }
  // The blur that three box passes of radius r come close to (the processor version uses those).
  const sigmaOf = (r) => { r = Math.max(1, Math.round(r)); return Math.sqrt(r * (r + 1)); };

  function ok(w, h) {
    if (!init()) return false;
    return w > 0 && h > 0 && w <= maxSize && h <= maxSize;
  }
  // Changes `canvas` (a 2D canvas holding the cropped photo) in place. Returns false if the processor should do it.
  function apply(canvas, a, toneLut) {
    const w = canvas.width, h = canvas.height;
    if (!ok(w, h)) return false;
    try {
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      const src = newTex(0, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      let cur = { tex: src, fb: null };
      const keep = [];
      const scale = Math.max(w, h) / 1080;
      const unsharp = (amt, r) => {
        const b = gauss(cur.tex, w, h, sigmaOf(r));
        const out = target(w, h);
        run(P.unsharp, out, w, h, cur.tex, (u) => { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b.tex); gl.uniform1i(u.b, 1); gl.uniform1f(u.amt, amt); });
        gl.activeTexture(gl.TEXTURE0);
        release(b); keep.push(out); cur = out;
      };
      const blur = Number(a.blur) || 0;
      if (blur > 0) {
        const b = gauss(cur.tex, w, h, sigmaOf(blur * scale * 0.6));
        // Stretch the (maybe smaller) blurred copy back to full size so later steps work on w x h.
        const full = target(w, h);
        run(P.copy, full, w, h, b.tex);
        release(b); keep.push(full); cur = full;
      }
      const clar = Number(a.clarity) || 0, shp = Number(a.sharpen) || 0;
      if (clar) unsharp(clar / 100 * 0.6, 18 * scale);
      if (shp > 0) unsharp(shp / 100 * 1.2, 1.2 * scale);
      // Tone curve table.
      const lut = toneLut(a);
      const lutRgba = new Uint8Array(256 * 4);
      for (let i = 0; i < 256; i++) lutRgba[i * 4] = lut[i];
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lutTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, lutRgba);
      gl.activeTexture(gl.TEXTURE0);
      const warm = (Number(a.warmth) || 0) / 100, tint = (Number(a.tint) || 0) / 100;
      run(P.fin, null, w, h, cur.tex, (u) => {
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lutTex); gl.uniform1i(u.lut, 1);
        gl.uniform3f(u.mulc, 1 + warm * 0.12 + tint * 0.04, 1 - tint * 0.08, 1 - warm * 0.14 + tint * 0.04);
        gl.uniform1f(u.sat, (Number(a.saturation) || 0) / 100);
        gl.uniform1f(u.vib, (Number(a.vibrance) || 0) / 100);
        gl.uniform2f(u.size, w, h);
        gl.uniform1f(u.vig, Number(a.vignette) || 0);
        gl.uniform1f(u.grain, Math.max(0, Number(a.grain) || 0));
      });
      gl.activeTexture(gl.TEXTURE0);
      keep.forEach(release);
      gl.deleteTexture(src);
      if (gl.isContextLost()) return false;
      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(cv, 0, 0);
      ctx.restore();
      return true;
    } catch (e) {
      console.warn('Design studio: graphics chip failed, using the processor.', e && e.message);
      broken = true; gl = null;
      return false;
    }
  }
  window.StudioGL = { ok, apply, get on() { return Boolean(gl) && !broken; } };
})();
