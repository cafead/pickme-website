/*
 * Design studio, saving and exporting (15 Dec 2026): pictures (PNG, JPG), a PDF whose links can be clicked,
 * the design file (.json), 10-second reels as MP4 (WebCodecs + mp4-muxer, frame by frame, 1080p or 4K,
 * with music), and saving straight to the owner's Google Drive in a "Pick Me Cafe Studio" folder.
 * window.StudioExport = { picture, pdf, reel, download, designFile, drive }
 */
(function () {
  'use strict';
  const R = () => window.StudioRender;

  /* ---------- pictures ---------- */
  // Draws a design at full size (times mult) on a new canvas and gives the canvas back.
  async function render(doc, o) {
    o = o || {};
    await R().preload(doc, o);
    const mult = Math.max(0.05, Number(o.mult) || 1);
    const c = document.createElement('canvas');
    c.width = Math.round(doc.w * mult);
    c.height = Math.round(doc.h * mult);
    if (c.width * c.height > 268e6) throw new Error('That size is too big for the browser. Choose a smaller size.');
    const ctx = c.getContext('2d', { alpha: false });
    ctx.imageSmoothingQuality = 'high';
    if (doc.kind === 'reel') await R().seekReel(doc, o.t || 0, o.resolve);
    R().renderDoc(ctx, doc, { scale: mult, resolve: o.resolve, kit: o.kit, t: doc.kind === 'reel' ? (o.t || 0) : undefined, still: Boolean(o.still) });
    return c;
  }
  const blobOf = (canvas, type, q) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be made.'))), type, q));
  async function picture(doc, o) {
    const c = await render(doc, o);
    const type = o && o.format === 'jpg' ? 'image/jpeg' : 'image/png';
    return blobOf(c, type, type === 'image/jpeg' ? 0.95 : undefined);
  }

  /* ---------- PDF with clickable links (one page, the design as a high-quality JPEG) ---------- */
  function linkBoxes(doc, kit) {
    const out = [];
    for (const l of doc.layers || []) {
      if (!l.link || l.hidden || !/^(https:\/\/|mailto:|tel:)/.test(l.link)) continue;
      const h = l.type === 'text' ? Math.max(l.h, R().textHeight(l, kit)) : l.h;
      const pts = R().corners(l, h);
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      out.push({ url: l.link, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
    }
    return out;
  }
  async function pdf(doc, o) {
    o = o || {};
    const mult = o.mult || (Math.max(doc.w, doc.h) < 1600 ? 2 : 1);
    const c = await render(doc, Object.assign({}, o, { mult }));
    const jpg = new Uint8Array(await (await blobOf(c, 'image/jpeg', 0.95)).arrayBuffer());
    // Page size: print sizes (A5, A4) at 300 dots an inch; social sizes at 150, so a 1080 post is 7.2 inches wide.
    const dpi = Math.max(doc.w, doc.h) >= 2400 ? 300 : 150;
    const pw = doc.w * 72 / dpi, ph = doc.h * 72 / dpi, k = 72 / dpi;
    const links = linkBoxes(doc, o.kit);
    const enc = new TextEncoder();
    const parts = [];
    const offsets = [];
    let len = 0;
    const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const esc = (s) => s.replace(/[\\()]/g, (m) => '\\' + m).replace(/[^\x20-\x7e]/g, '');
    const nAnn = links.length;
    const annIds = links.map((_, i) => 6 + i);
    const obj = (n, body) => { offsets[n] = len; put(`${n} 0 obj\n`); if (typeof body === 'function') body(); else put(body); put('\nendobj\n'); };
    put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R${nAnn ? ` /Annots [${annIds.map((i) => `${i} 0 R`).join(' ')}]` : ''} >>`);
    obj(4, () => { put(`<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); put(jpg); put('\nendstream'); });
    const content = `q ${pw.toFixed(2)} 0 0 ${ph.toFixed(2)} 0 0 cm /Im1 Do Q`;
    obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    links.forEach((a, i) => {
      const r = [a.x0 * k, ph - a.y1 * k, a.x1 * k, ph - a.y0 * k].map((v) => v.toFixed(2)).join(' ');
      obj(annIds[i], `<< /Type /Annot /Subtype /Link /Rect [${r}] /Border [0 0 0] /A << /S /URI /URI (${esc(a.url)}) >> >>`);
    });
    const count = 6 + nAnn;
    const xref = len;
    let x = `xref\n0 ${count}\n0000000000 65535 f \n`;
    for (let i = 1; i < count; i++) x += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    put(x);
    put(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  /* ---------- the design file ---------- */
  function designFile(doc, name) {
    return new Blob([JSON.stringify({ app: 'pickme-studio', v: 1, name: name || 'Design', savedAt: new Date().toISOString(), doc }, null, 1)], { type: 'application/json' });
  }

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }

  /* ---------- reels ---------- */
  const VCODECS = (h) => [
    { mux: 'avc', codec: h > 2200 ? 'avc1.640034' : 'avc1.640028' },
    { mux: 'avc', codec: h > 2200 ? 'avc1.4d0034' : 'avc1.4d0028' },
    { mux: 'hevc', codec: h > 2200 ? 'hvc1.1.6.L153.B0' : 'hvc1.1.6.L123.B0' },
    { mux: 'vp9', codec: 'vp09.00.51.08' },
    { mux: 'av1', codec: 'av01.0.12M.08' },
  ];
  async function pickVideo(w, h, fps, bitrate) {
    if (!window.VideoEncoder) return null;
    for (const c of VCODECS(h)) {
      const cfg = { codec: c.codec, width: w, height: h, bitrate, framerate: fps, latencyMode: 'quality' };
      if (c.mux === 'avc') cfg.avc = { format: 'avc' };
      try { const s = await VideoEncoder.isConfigSupported(cfg); if (s && s.supported) return { mux: c.mux, cfg }; } catch { /* next */ }
    }
    return null;
  }
  async function pickAudio() {
    if (!window.AudioEncoder) return null;
    for (const c of [{ mux: 'aac', codec: 'mp4a.40.2' }, { mux: 'opus', codec: 'opus' }]) {
      const cfg = { codec: c.codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 };
      try { const s = await AudioEncoder.isConfigSupported(cfg); if (s && s.supported) return { mux: c.mux, cfg }; } catch { /* next */ }
    }
    return null;
  }
  // The music, cut to the reel's length, at its volume, fading out over the last 1.2 seconds.
  async function musicBuffer(audio, length) {
    if (!audio || !audio.src) return null;
    const data = await (await fetch(audio.src, { credentials: 'same-origin' })).arrayBuffer();
    const AC = window.AudioContext || window.webkitAudioContext;
    const ac = new AC();
    const buf = await ac.decodeAudioData(data);
    ac.close();
    const sr = 48000, frames = Math.ceil(length * sr);
    const off = new OfflineAudioContext(2, frames, sr);
    const src = off.createBufferSource();
    src.buffer = buf;
    const g = off.createGain();
    const vol = audio.vol == null ? 1 : Math.max(0, Math.min(1.5, Number(audio.vol)));
    g.gain.setValueAtTime(vol, 0);
    g.gain.setValueAtTime(vol, Math.max(0, length - 1.2));
    g.gain.linearRampToValueAtTime(0.0001, length);
    src.connect(g).connect(off.destination);
    src.start(0, Math.max(0, Number(audio.start) || 0));
    return off.startRendering();
  }

  // o: { height: 1920 | 3840, fps, resolve, kit, onProgress(0..1, text), signal }
  async function reel(doc, o) {
    o = o || {};
    const fps = o.fps || 30;
    const H = Math.round((o.height || 1920) / 2) * 2;
    const scale = H / doc.h;
    const W = Math.round(doc.w * scale / 2) * 2;
    const len = R().reelLength(doc);
    const bitrate = H > 2200 ? 45e6 : 16e6;
    const v = await pickVideo(W, H, fps, bitrate);
    const music = doc.audio && doc.audio.src ? await musicBuffer(doc.audio, len).catch(() => null) : null;
    const a = music ? await pickAudio() : null;
    if (!v || !window.Mp4Muxer || (music && !a)) return recordLive(doc, Object.assign({}, o, { W, H, scale, len, music }));

    await R().preload(doc, o);
    const target = new Mp4Muxer.ArrayBufferTarget();
    const muxer = new Mp4Muxer.Muxer({
      target,
      video: { codec: v.mux, width: W, height: H, frameRate: fps },
      audio: a ? { codec: a.mux, numberOfChannels: 2, sampleRate: 48000 } : undefined,
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });
    let failed = null;
    const venc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { failed = e; } });
    venc.configure(v.cfg);
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.imageSmoothingQuality = 'high';
    const N = Math.round(len * fps);
    for (let i = 0; i < N; i++) {
      if (o.signal && o.signal.aborted) { try { venc.close(); } catch { /* closed */ } throw new Error('Stopped.'); }
      if (failed) throw failed;
      const t = i / fps;
      await R().seekReel(doc, t, o.resolve);
      R().renderDoc(ctx, doc, { scale, resolve: o.resolve, kit: o.kit, t });
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      venc.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();
      while (venc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4));
      if (o.onProgress && i % 3 === 0) o.onProgress(i / N * (a ? 0.92 : 0.98), `Making frame ${i + 1} of ${N}`);
    }
    await venc.flush();
    venc.close();
    if (a && music) {
      if (o.onProgress) o.onProgress(0.94, 'Adding the music');
      const aenc = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: (e) => { failed = e; } });
      aenc.configure(a.cfg);
      const L = music.getChannelData(0), Rr = music.getChannelData(1);
      const step = 1024;
      for (let s = 0; s < music.length; s += step) {
        const n = Math.min(step, music.length - s);
        const buf = new Float32Array(n * 2);
        buf.set(L.subarray(s, s + n), 0);
        buf.set(Rr.subarray(s, s + n), n);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(s / 48000 * 1e6), data: buf });
        aenc.encode(ad);
        ad.close();
      }
      await aenc.flush();
      aenc.close();
    }
    if (failed) throw failed;
    muxer.finalize();
    if (o.onProgress) o.onProgress(1, 'Done');
    return { blob: new Blob([target.buffer], { type: 'video/mp4' }), ext: 'mp4', codec: v.mux, width: W, height: H, how: 'frames' };
  }

  // Fallback for browsers without WebCodecs: plays the reel once in real time and records it.
  async function recordLive(doc, o) {
    if (!window.MediaRecorder) throw new Error('This browser cannot make videos. Please use Chrome, Edge or Safari on a computer.');
    await R().preload(doc, o);
    const canvas = document.createElement('canvas');
    canvas.width = o.W; canvas.height = o.H;
    const ctx = canvas.getContext('2d', { alpha: false });
    const stream = canvas.captureStream(o.fps || 30);
    let ac = null;
    if (o.music) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ac = new AC({ sampleRate: 48000 });
      const dst = ac.createMediaStreamDestination();
      const src = ac.createBufferSource();
      src.buffer = o.music;
      src.connect(dst);
      dst.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      o.startMusic = () => src.start();
    }
    const types = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
    const type = types.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: o.H > 2200 ? 40e6 : 14e6 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise((r) => { rec.onstop = r; });
    await R().seekReel(doc, 0, o.resolve);
    rec.start(250);
    if (o.startMusic) o.startMusic();
    const t0 = performance.now();
    await new Promise((resolve) => {
      const tick = () => {
        const t = (performance.now() - t0) / 1000;
        if (t >= o.len || (o.signal && o.signal.aborted)) return resolve();
        R().syncVideos(doc, t, true, o.resolve);
        R().renderDoc(ctx, doc, { scale: o.scale, resolve: o.resolve, kit: o.kit, t });
        if (o.onProgress) o.onProgress(t / o.len, 'Recording the reel in real time');
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    R().syncVideos(doc, 0, false, o.resolve);
    rec.stop();
    await done;
    if (ac) ac.close();
    if (o.signal && o.signal.aborted) throw new Error('Stopped.');
    const mime = (type.split(';')[0]) || 'video/webm';
    return { blob: new Blob(chunks, { type: mime }), ext: mime === 'video/mp4' ? 'mp4' : 'webm', width: o.W, height: o.H, how: 'live' };
  }

  /* ---------- Google Drive: the owner's own "Pick Me Cafe Studio" folder ---------- */
  // Uses the drive.file permission: the studio sees only the folder and files it made, nothing else in Drive.
  const DRIVE = { token: null, exp: 0, gis: null };
  function loadGis() {
    if (DRIVE.gis) return DRIVE.gis;
    DRIVE.gis = new Promise((resolve, reject) => {
      if (window.google && google.accounts && google.accounts.oauth2) return resolve();
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { DRIVE.gis = null; reject(new Error('Google sign-in could not load. Check the internet and try again.')); };
      document.head.appendChild(s);
    });
    return DRIVE.gis;
  }
  async function driveToken(clientId) {
    if (!clientId) throw new Error('Google sign-in is not set up for the website yet.');
    if (DRIVE.token && Date.now() < DRIVE.exp - 60000) return DRIVE.token;
    await loadGis();
    return new Promise((resolve, reject) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/drive.file',
        callback: (r) => {
          if (!r || r.error || !r.access_token) return reject(new Error(r && r.error === 'access_denied' ? 'Google Drive was not allowed.' : 'Google Drive sign-in did not finish.'));
          DRIVE.token = r.access_token;
          DRIVE.exp = Date.now() + (Number(r.expires_in) || 3600) * 1000;
          resolve(DRIVE.token);
        },
        error_callback: (e) => reject(new Error(e && e.type === 'popup_closed' ? 'The Google window was closed.' : 'Google Drive sign-in did not finish.')),
      });
      client.requestAccessToken({ prompt: DRIVE.token ? '' : 'consent' });
    });
  }
  async function gapi(token, url, opt) {
    const r = await fetch(url, Object.assign({}, opt, { headers: Object.assign({ Authorization: `Bearer ${token}` }, (opt && opt.headers) || {}) }));
    if (!r.ok) {
      let msg = '';
      try { const j = await r.json(); msg = (j.error && j.error.message) || ''; } catch { /* none */ }
      if (/has not been used|is disabled/i.test(msg)) msg = 'The Google Drive API is not switched on for the website’s Google project yet.';
      throw new Error(msg || `Google Drive said no (${r.status}).`);
    }
    return r;
  }
  async function folder(token, name, parent) {
    const key = `pm-studio-drive:${parent || 'root'}:${name}`;
    const known = localStorage.getItem(key);
    if (known) {
      try { const r = await gapi(token, `https://www.googleapis.com/drive/v3/files/${known}?fields=id,trashed`); const j = await r.json(); if (!j.trashed) return known; } catch { /* look again */ }
    }
    const q = `name='${name.replace(/'/g, "\\'")}' and mimeType='application/vnd.google-apps.folder' and trashed=false${parent ? ` and '${parent}' in parents` : ''}`;
    const list = await (await gapi(token, `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)&spaces=drive`)).json();
    let id = list.files && list.files[0] && list.files[0].id;
    if (!id) {
      const made = await (await gapi(token, 'https://www.googleapis.com/drive/v3/files?fields=id', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: parent ? [parent] : undefined }),
      })).json();
      id = made.id;
    }
    localStorage.setItem(key, id);
    return id;
  }
  async function upload(token, parent, name, blob) {
    const start = await gapi(token, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': blob.type || 'application/octet-stream', 'X-Upload-Content-Length': String(blob.size) },
      body: JSON.stringify({ name, parents: [parent] }),
    });
    const loc = start.headers.get('Location');
    if (!loc) throw new Error('Google Drive did not start the upload.');
    const r = await fetch(loc, { method: 'PUT', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: blob });
    if (!r.ok) throw new Error(`The upload to Google Drive did not finish (${r.status}).`);
    return r.json();
  }
  // files: [{ name, blob, sub: 'Photos' | 'Reels' | 'Designs' | 'Templates' }] -> [{ name, id, link }]
  async function drive(clientId, files, top) {
    const token = await driveToken(clientId);
    const root = await folder(token, top || 'Pick Me Cafe Studio');
    const subs = {};
    const out = [];
    for (const f of files) {
      if (!subs[f.sub]) subs[f.sub] = await folder(token, f.sub, root);
      const r = await upload(token, subs[f.sub], f.name, f.blob);
      out.push({ name: f.name, id: r.id, link: r.webViewLink || `https://drive.google.com/file/d/${r.id}/view` });
    }
    return { files: out, folder: `https://drive.google.com/drive/folders/${root}` };
  }

  window.StudioExport = { render, picture, pdf, reel, designFile, download, drive, driveAuth: driveToken, blobOf, linkBoxes };
})();
