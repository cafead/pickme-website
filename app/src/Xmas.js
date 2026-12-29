// Christmas look for the customers' app (13 Dec 2026): the same switch, look and dates as the website
// (content.christmas, Admin > Christmas look, and the one-tap switch on the admin dashboard). JavaScript only (no new
// native module), so it goes over the air.
// The tab bar turns into a velvet band, a pine garland with lights hangs under the status bar, and snow falls
// (not for phones that ask for less motion).
// 14 Dec 2026: the Noel look (owner: "add same thing in the apps"). A dressed garland like the website's (frosted
// needles, a red ribbon, pearls, gold and red baubles, warm lights, no plain green), heavier snow, and Santa's sleigh
// team flying over the app and dropping gifts, with the robin on the garland: the website's own drawing
// (/m/noel, /js/xmas-noel.js) in a see-through WebView that ignores touches, so the app and website match.
// 14 Dec 2026, later (owner: the app's version "is very basic", match the website): the whole website Noel now runs in
// that WebView: its lifelike fir garland (baubles, velvet bows, fairy lights), its heavy layered snow, Santa, the robin,
// and the reindeer and snowmen that peek out and run from behind the app's photos (the app tells the page where its
// photos are, see useNoelPhoto). The app's own garland and snow show until the page is ready, and stay if it fails.
// Each customer can switch the Christmas look off for their own app: Me > App settings > Christmas look (kept on the
// phone as pm.xmas). The cafe's switch still decides whether there is a Christmas look at all.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE } from './api';
import { NOEL_HTML } from './noelPage';

let WebView = null;
if (Platform.OS !== 'web') { try { WebView = require('react-native-webview').WebView; } catch (e) { WebView = null; } } // eslint-disable-line global-require

export const LOOKS = {
  velvetroyal: { band: '#0F3D2B', band2: '#0A2E20', ink: '#F3E3B5', on: '#FFFFFF', mark: '#C9A24A' },
  velvet: { band: '#14492F', band2: '#0E3824', ink: '#F3E3B5', on: '#FFFFFF', mark: '#C9A24A' },
  royal: { band: '#7E1219', band2: '#5E0D13', ink: '#F7E2B8', on: '#FFFFFF', mark: '#E2BF6A' },
  frost: { band: '#E9EEF5', band2: '#DCE4EE', ink: '#24324A', on: '#A3121B', mark: '#A3121B' },
  noel: { band: '#3B2A1A', band2: '#2A1D12', ink: '#F3E3B5', on: '#FFFFFF', mark: '#C4A265' },
};

function nepalDay() {
  const d = new Date(Date.now() + (5 * 60 + 45) * 60000);
  return d.toISOString().slice(0, 10);
}

// The look the cafe shows now, or null (the customer's own switch is not counted here).
// The wheel's name: Santa's only while the cafe's Christmas look is on (29 Dec 2026).
export const wheelName = (content) => (xmasLook(content) ? "Santa's magical wheel" : 'Pick Me wheel');
export function xmasLook(content) {
  // the web preview (/app-preview, for trying the app in a browser) takes ?xmas=<look> or ?xmas=off, like the website
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
    const want = new URLSearchParams(window.location.search).get('xmas');
    if (want === 'off') return null;
    if (want && LOOKS[want]) return { id: want, ...LOOKS[want], snow: true, garland: true, sleigh: true };
  }
  const x = content && content.christmas;
  if (!x || !x.on) return null;
  const day = nepalDay();
  if (x.from && day < x.from) return null;
  if (x.to && day > x.to) return null;
  const id = LOOKS[x.look] ? x.look : 'velvetroyal';
  return { id, ...LOOKS[id], snow: x.snow !== false, garland: x.garland !== false, sleigh: x.sleigh !== false };
}

/* ---------- the website's Noel page is up: it draws the garland and snow, so the app's own step aside ---------- */
let skyUp = false;
const skySubs = new Set();
function setSkyUp(v) { if (skyUp === v) return; skyUp = v; skySubs.forEach((f) => f(v)); }
function useSkyUp() {
  const [v, setV] = useState(skyUp);
  useEffect(() => { skySubs.add(setV); setV(skyUp); return () => { skySubs.delete(setV); }; }, []);
  return v;
}

/* ---------- a finger in the app ruffles the website's living garland (15 Dec 2026, owner: "interacting with elements").
 * The sky ignores touches (so every button works), so App.js only watches touches on its root (onTouchStart and
 * onTouchMove never take a touch from a button) and XmasSky passes them to the page's noelTouch / noelScroll, about
 * 30 times a second at most. The page ignores them until its living garland is live, and while the look is off. ---------- */
let feel = null;
export function noelFeel(e, move) { if (feel) feel(e, move); }

/* ---------- photos the reindeer and snowmen can peek out from behind (Home's events, the menu, the cake) ---------- */
const pics = new Set();
// top: only peek over the photo's top edge (the menu: anything running out sideways would cover the prices)
export function useNoelPhoto(on, round, top) {
  const ref = useRef(null);
  useEffect(() => {
    if (!on) return undefined;
    const p = { ref, round: Boolean(round), top: Boolean(top) };
    pics.add(p);
    return () => { pics.delete(p); };
  }, [on, round, top]);
  return ref;
}
// where those photos are now, relative to the sky view: [[x, y, w, h, round, top], ...], sorted so the order stays put
function measurePics(me, done) {
  if (!me || !me.measureInWindow) { done(null); return; }
  me.measureInWindow((bx, by) => {
    const list = [...pics]; const out = []; let n = list.length;
    if (!n) { done(out); return; }
    const one = () => { n -= 1; if (n === 0) { out.sort((a, b) => a[1] - b[1] || a[0] - b[0]); done(out); } };
    list.forEach((p) => {
      const v = p.ref.current;
      if (!v || !v.measureInWindow) { one(); return; }
      v.measureInWindow((x, y, w, h) => {
        if (w > 0 && h > 0 && [x, y, w, h].every(Number.isFinite)) out.push([Math.round(x - bx), Math.round(y - by), Math.round(w), Math.round(h), p.round ? 1 : 0, p.top ? 1 : 0]);
        one();
      });
    });
  });
}

/* ---------- the customer's own switch (on unless they turn it off) ---------- */
let mine = true;
const subs = new Set();
AsyncStorage.getItem('pm.xmas').then((v) => { if (v === 'off') { mine = false; subs.forEach((f) => f(mine)); } }).catch(() => {});
export function useXmasMine() {
  const [v, setV] = useState(mine);
  useEffect(() => { subs.add(setV); setV(mine); return () => { subs.delete(setV); }; }, []);
  return v;
}
export function setXmasMine(v) {
  mine = Boolean(v);
  AsyncStorage.setItem('pm.xmas', mine ? 'on' : 'off').catch(() => {});
  subs.forEach((f) => f(mine));
}

function useReduceMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (live) setR(Boolean(v)); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener && AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => setR(Boolean(v)));
    return () => { live = false; if (sub && sub.remove) sub.remove(); };
  }, []);
  return r;
}

function useGlow(reduce, ms) {
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) { glow.setValue(0.5); return undefined; }
    const a = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [reduce, glow, ms]);
  return glow;
}

const BULBS = ['#B3121E', '#D4A93A', '#1F6B45', '#E8E2D0', '#B3121E', '#D4A93A'];

// A pine garland with bulbs and a few red bows, drawn with plain views. The Noel look gets the dressed one.
export function XmasGarland({ look }) {
  const up = useSkyUp();
  // the website's garland (in the sky view) hangs over this band once it is ready
  // 14 Dec iPhone test: in a 40 px band its baubles hung over the screen titles, so the band is 56 px for Noel
  if (look && look.id === 'noel') return <View style={{ height: Platform.OS === 'android' && !SKY_ANDROID ? NOEL_H : SKY_H }}>{up ? null : <NoelGarland />}</View>;
  return <PlainGarland />;
}

function PlainGarland() {
  const { width } = useWindowDimensions();
  const reduce = useReduceMotion();
  const glow = useGlow(reduce, 1400);
  const n = Math.max(8, Math.round(width / 34));
  const needles = useMemo(() => Array.from({ length: Math.round(width / 4) }, (_, i) => ({ x: i * 4 - 6, r: (i * 37) % 70 - 35, y: (i * 13) % 8 })), [width]);
  const a = glow.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  const b = glow.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] });
  return (
    <View pointerEvents="none" style={gs.wrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={gs.rope} />
      {needles.map((p, i) => (
        <View key={i} style={[gs.needle, { left: p.x, top: 2 + p.y, transform: [{ rotate: `${p.r}deg` }], backgroundColor: i % 3 ? '#1E5C3A' : '#2E7A4C' }]} />
      ))}
      {Array.from({ length: n }, (_, i) => {
        const left = (i + 0.5) * (width / n) - 5;
        if (i % 4 === 2) return <Bow key={i} left={left - 4} top={4} />;
        return (
          <Animated.View key={i} style={[gs.bulbWrap, { left, opacity: i % 2 ? a : b }]}>
            <View style={gs.cap} />
            <View style={[gs.bulb, { backgroundColor: BULBS[i % BULBS.length] }]} />
          </Animated.View>
        );
      })}
    </View>
  );
}

// A small velvet bow drawn with views (was an emoji, which looked different on every phone).
function Bow({ left, top, red = '#A3121B' }) {
  return (
    <View style={[gs.bow, { left, top }]}>
      <View style={[gs.loop, { left: 0, backgroundColor: red, transform: [{ rotate: '-28deg' }] }]} />
      <View style={[gs.loop, { right: 0, backgroundColor: red, transform: [{ rotate: '28deg' }] }]} />
      <View style={[gs.tail, { left: 4, backgroundColor: red, transform: [{ rotate: '18deg' }] }]} />
      <View style={[gs.tail, { right: 4, backgroundColor: red, transform: [{ rotate: '-18deg' }] }]} />
      <View style={gs.knot} />
    </View>
  );
}

// The Noel garland: needles in three depths with frosted tips, a red ribbon winding through, a strand of pearls,
// gold and red baubles, snowberries and warm lights that breathe. Calm colours that sit on ivory.
const NEEDLES = ['#173D2B', '#21503A', '#2C6148'];
const WARM = ['255,226,160', '255,190,110', '255,226,160', '255,140,120'];
const NOEL_H = 40;
// Sent to customers over the air on 15 Dec 2026 (owner: "No changes, send it").
// see XmasSky. On: the owner tried the full sky on his own Android phone in the "Pick Me Test" APK on 15 Dec 2026 and
// said "It is smooth" (the CI emulator still shuts down with it). A build made with EXPO_PUBLIC_XMAS_SKY_ANDROID=0 keeps
// the app's own simpler garland and snow instead.
const SKY_ANDROID = process.env.EXPO_PUBLIC_XMAS_SKY_ANDROID !== '0';
const SKY_H = 56; // the band the website's garland hangs in (its lowest bauble ends about 50 px down)
function NoelGarland() {
  const { width } = useWindowDimensions();
  const reduce = useReduceMotion();
  const glow = useGlow(reduce, 1700);
  const waves = Math.max(2, Math.round(width / 180));
  const sag = (x) => 9 + Math.sin((x / width) * Math.PI * 2 * waves) * 2.5;
  const needles = useMemo(() => {
    const out = [];
    for (let i = 0; i < Math.round(width / 3) + 4; i += 1) {
      const x = i * 3 - 6;
      out.push({ x, y: sag(x) - 6 + ((i * 13) % 11), r: ((i * 47) % 110) - 55, c: NEEDLES[i % 3], w: 13 + (i % 4) * 2, frost: i % 5 === 0 });
    }
    return out;
  }, [width]); // eslint-disable-line react-hooks/exhaustive-deps
  const ribbon = useMemo(() => {
    const out = []; const span = Math.max(70, width / 6);
    for (let x = -10; x < width + 10; x += 5) {
      const u = (((x % span) + span) % span) / span;
      if (u < 0.55) out.push({ x, y: sag(x) - 4 + u * 9 });
    }
    return out;
  }, [width]); // eslint-disable-line react-hooks/exhaustive-deps
  const pearls = useMemo(() => Array.from({ length: Math.round(width / 9) + 1 }, (_, i) => {
    const x = i * 9 + 3; const u = (x % 120) / 120;
    return { x, y: sag(x) + 6 + Math.sin(u * Math.PI) * 6 };
  }), [width]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = Math.max(8, Math.round(width / 40));
  const items = useMemo(() => Array.from({ length: n }, (_, i) => {
    const x = (i + 0.5) * (width / n);
    return { x, y: sag(x), kind: i % 6 === 3 ? 'bow' : i % 3 === 1 ? 'ball' : 'light', ball: i % 2 ? '#C9A04E' : '#8E1620', warm: WARM[i % WARM.length] };
  }), [width, n]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = glow.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });
  const b = glow.interpolate({ inputRange: [0, 1], outputRange: [1, 0.5] });
  return (
    <View pointerEvents="none" style={[gs.wrap, { height: NOEL_H }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {needles.map((p, i) => (
        <View key={`n${i}`} style={[gs.needle, { left: p.x, top: p.y, width: p.w, height: 3, transform: [{ rotate: `${p.r}deg` }], backgroundColor: p.c }]}>
          {p.frost ? <View style={gs.frost} /> : null}
        </View>
      ))}
      {ribbon.map((p, i) => <View key={`r${i}`} style={[gs.ribbon, { left: p.x, top: p.y }]} />)}
      {pearls.map((p, i) => <View key={`p${i}`} style={[gs.pearl, { left: p.x, top: p.y }]} />)}
      {items.map((it, i) => {
        if (it.kind === 'bow') return <Bow key={`i${i}`} left={it.x - 9} top={it.y - 6} red="#9E1420" />;
        if (it.kind === 'ball') {
          return (
            <View key={`i${i}`} style={[gs.ballWrap, { left: it.x - 5, top: it.y + 4 }]}>
              <View style={gs.ballCap} />
              <View style={[gs.ball, { backgroundColor: it.ball }]}><View style={gs.shine} /></View>
            </View>
          );
        }
        return (
          <Animated.View key={`i${i}`} style={[gs.lightWrap, { left: it.x - 7, top: it.y - 1, opacity: i % 2 ? a : b }]}>
            <View style={[gs.halo, { backgroundColor: `rgba(${it.warm},0.28)` }]} />
            <View style={[gs.light, { backgroundColor: `rgb(${it.warm})` }]} />
          </Animated.View>
        );
      })}
      {items.filter((_, i) => i % 4 === 0).map((it, i) => (
        <View key={`b${i}`} style={[gs.berries, { left: it.x + 12, top: it.y - 2 }]}>
          <View style={gs.berry} /><View style={[gs.berry, { left: 5, top: 2 }]} /><View style={[gs.berry, { left: 2, top: 5 }]} />
        </View>
      ))}
    </View>
  );
}

// Falling snow over the whole screen (touches pass through). Noel: heavier, with some bigger, softer flakes.
export function XmasSnow({ look }) {
  const up = useSkyUp();
  if (look && look.id === 'noel' && up) return null; // the website's heavier snow falls in the sky view instead
  return <SnowFall look={look} />;
}
function SnowFall({ look }) {
  const heavy = Boolean(look && look.id === 'noel');
  const count = heavy ? 46 : 26;
  const { width, height } = useWindowDimensions();
  const reduce = useReduceMotion();
  const flakes = useMemo(() => Array.from({ length: count }, (_, i) => ({
    x: ((i * 97) % 100) / 100 * width + (heavy ? ((i * 31) % 17) - 8 : 0),
    size: heavy ? 2.5 + (i % 5) * 1.1 : 3 + (i % 4),
    dur: (heavy ? 8000 : 9000) + ((i * 731) % 7000),
    delay: (i * 613) % 9000,
    drift: ((i % 5) - 2) * 14,
    soft: heavy && i % 5 === 4,
    v: new Animated.Value(0),
  })), [count, width, heavy]);
  useEffect(() => {
    if (reduce) return undefined;
    const loops = flakes.map((f) => {
      f.v.setValue(0);
      const l = Animated.loop(Animated.timing(f.v, { toValue: 1, duration: f.dur, easing: Easing.linear, useNativeDriver: true }));
      const t = setTimeout(() => l.start(), f.delay);
      return { l, t };
    });
    return () => loops.forEach(({ l, t }) => { clearTimeout(t); l.stop(); });
  }, [reduce, flakes]);
  if (reduce) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {flakes.map((f, i) => (
        <Animated.View key={i} style={[gs.flake, f.soft && gs.soft, {
          left: f.x, width: f.size, height: f.size, borderRadius: f.size,
          transform: [
            { translateY: f.v.interpolate({ inputRange: [0, 1], outputRange: [-20, height + 20] }) },
            { translateX: f.v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, f.drift, 0] }) },
          ],
        }]} />
      ))}
    </View>
  );
}

// Noel only: the website's whole Noel over the app (its garland, snow, Santa, the robin, the reindeer and snowmen),
// drawn by the website's own scripts in a see-through WebView that ignores touches. `top` is where the view starts
// (under the status bar), `bottom` the room kept for the tab bar. It shows only once the page says it is ready
// (offline or an error: the app's own garland and snow stay), never with "reduce motion", and it stops while the app
// is in the background or `active` is false (keyboard up); the app's own garland comes back while it is stopped.
export function XmasSky({ look, top = 0, bottom = 0, active = true }) {
  const reduce = useReduceMotion();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  // 15 Dec 2026 (owner: the website's garland "in app build too"): the page runs from the app's own copy
  // (noelPage.js, made by scripts/noel-bundle.js), and from the website only if that copy fails
  const [fromSite, setFromSite] = useState(false);
  const [fg, setFg] = useState(AppState.currentState !== 'background');
  const web = useRef(null);
  const frame = useRef(null);
  const me = useRef(null);
  const sent = useRef('');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setFg(st === 'active'));
    return () => sub.remove();
  }, []);
  const run = active && fg;
  const runNow = useRef(run); runNow.current = run;
  const first = useRef(run).current; // the page starts paused or not; later changes go by noelOn() without a reload
  const parts = look ? ['garland', 'snow', 'sleigh', 'elf'].filter((k) => look[k] === false).join(',') : '';
  const url = useMemo(() => {
    // top 6: the website's garland (drawn 24 px above --nav-h) then hangs inside the app's 56 px garland band
    const q = new URLSearchParams({ top: '6', bottom: '0' });
    // 14 Dec Android emulator: the full sky was too heavy for it, so Android phones get the lighter sky
    if (Platform.OS === 'android') q.set('lite', '1');
    q.set('runner', '0'); // 14 Dec iPhone test: the reindeer running along the bottom crossed "View your order"
    parts.split(',').filter(Boolean).forEach((k) => q.set(k, '0'));
    if (!first) q.set('paused', '1');
    return `${BASE}/m/noel?${q.toString()}`;
  }, [parts, first]);
  const own = useMemo(() => ({ html: NOEL_HTML.replace('__NOEL_Q__', url.split('?')[1] || ''), baseUrl: url }), [url]);
  const fail = () => { if (!fromSite && Platform.OS !== 'web') { setReady(false); setFromSite(true); } else setFailed(true); };
  const js = (code) => {
    if (web.current && web.current.injectJavaScript) web.current.injectJavaScript(`try { ${code} } catch (e) {} true;`);
    if (frame.current && frame.current.contentWindow) { try { frame.current.contentWindow.eval(code); } catch (e) { /* not loaded yet */ } }
  };
  useEffect(() => {
    if (!ready) return;
    js(`window.noelOn && window.noelOn(${run ? 'true' : 'false'});`);
    if (!run) setSkyUp(false); // stopped: the page clears its canvas, the app's own garland shows again
  }, [run, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => setSkyUp(false), []);
  useEffect(() => { if (failed) setSkyUp(false); }, [failed]);
  // tell the page where the app's photos are, a few times a second while it runs (only when something moved)
  useEffect(() => {
    if (!ready || !run || (look && look.elf === false)) return undefined;
    sent.current = '';
    const t = setInterval(() => measurePics(me.current, (list) => {
      if (!list) return;
      const str = JSON.stringify(list);
      if (str === sent.current) return;
      sent.current = str;
      js(`window.noelPics && window.noelPics(${str});`);
    }), 140);
    return () => clearInterval(t);
  }, [ready, run, look && look.elf]); // eslint-disable-line react-hooks/exhaustive-deps
  // touches on the app, passed through to the garland (see noelFeel)
  useEffect(() => {
    if (!ready || !run) { feel = null; return undefined; }
    let last = null; let acc = null; let timer = 0;
    const f = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : 0);
    const flush = () => {
      timer = 0; const a = acc; acc = null; if (!a) return;
      let code = `window.noelTouch && window.noelTouch(${f(a.x)}, ${f(a.y)}, ${a.move ? 'true' : 'false'}, ${f(a.dx)}, ${f(a.dy)});`;
      if (a.move && Math.abs(a.dy) > 6 && Math.abs(a.dy) > Math.abs(a.dx)) code += `window.noelScroll && window.noelScroll(${f(-a.dy)});`;
      js(code);
    };
    feel = (e, move) => {
      const t = e && e.nativeEvent; if (!t) return;
      const x = Number(t.pageX); const y = Number(t.pageY) - top;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const dx = move && last ? x - last[0] : 0; const dy = move && last ? y - last[1] : 0;
      last = [x, y];
      acc = acc ? { x, y, move: acc.move || move, dx: acc.dx + dx, dy: acc.dy + dy } : { x, y, move, dx, dy };
      if (!timer) timer = setTimeout(flush, move ? 33 : 0);
    };
    return () => { feel = null; if (timer) clearTimeout(timer); };
  }, [ready, run, top]); // eslint-disable-line react-hooks/exhaustive-deps
  const onMsg = (raw) => {
    let m = null; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m && m.type === 'noel-ready') { setReady(true); if (runNow.current) setSkyUp(true); }
    if (m && m.type === 'noel-error') fail();
  };
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const on = (e) => { if (frame.current && e.source === frame.current.contentWindow && typeof e.data === 'string') onMsg(e.data); };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);
  // 14 Dec 2026: Android keeps the app's own garland and snow for now. The Android test emulator shut down four times
  // in a row as soon as this sky started (lite mode and no hardware layer made no difference), so it waits for a check
  // on a real Android phone. SKY_ANDROID turns it on there.
  if (Platform.OS === 'android' && !SKY_ANDROID) return null;
  if (!look || look.id !== 'noel' || reduce || failed) return null;
  const box = [StyleSheet.absoluteFill, { top, bottom, opacity: ready ? 1 : 0 }];
  if (Platform.OS === 'web') {
    return (
      <View ref={me} collapsable={false} pointerEvents="none" style={box} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {React.createElement('iframe', { ref: frame, src: url, title: 'Christmas decorations', 'aria-hidden': 'true', tabIndex: -1, allowtransparency: 'true', style: { border: 0, width: '100%', height: '100%', background: 'transparent', pointerEvents: 'none', colorScheme: 'normal' } })}
      </View>
    );
  }
  if (!WebView) return null;
  return (
    <View ref={me} collapsable={false} pointerEvents="none" style={box} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <WebView
        ref={web}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        key={fromSite ? 'site' : 'own'}
        source={fromSite ? { uri: url } : own}
        style={{ flex: 1, backgroundColor: 'transparent' }}
        containerStyle={{ backgroundColor: 'transparent' }}
        // no hardware layer: the sky changes every frame, so a layer only adds a full-screen copy (14 Dec: the
        // Android test emulator died three times right after the sky started)
        androidLayerType="none"
        onMessage={(e) => onMsg(e.nativeEvent.data)}
        onError={() => fail()}
        onHttpError={() => fail()}
        onContentProcessDidTerminate={() => fail()}
        onRenderProcessGone={() => fail()}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        setSupportMultipleWindows={false}
        javaScriptCanOpenWindowsAutomatically={false}
        allowsLinkPreview={false}
        mediaPlaybackRequiresUserAction
        // only the cafe's own server: anything else is refused here (a page outside this list would open in the browser)
        originWhitelist={[BASE]}
        onShouldStartLoadWithRequest={(r) => r.url.startsWith(`${BASE}/m/noel`) || r.url === 'about:blank' || r.url.startsWith('blob:')}
        importantForAccessibility="no-hide-descendants"
        accessible={false}
      />
    </View>
  );
}

const gs = StyleSheet.create({
  wrap: { height: 32, overflow: 'hidden' },
  rope: { position: 'absolute', left: 0, right: 0, top: 4, height: 9, backgroundColor: '#123F28', borderRadius: 4 },
  needle: { position: 'absolute', width: 15, height: 3.5, borderRadius: 2 },
  frost: { position: 'absolute', right: 0, top: 0, width: 5, height: 3, borderRadius: 2, backgroundColor: 'rgba(240,246,250,0.85)' },
  bulbWrap: { position: 'absolute', top: 12, alignItems: 'center' },
  cap: { width: 4, height: 3, backgroundColor: '#C9A24A', borderRadius: 1 },
  bulb: { width: 9, height: 11, borderRadius: 5, borderWidth: 0.5, borderColor: 'rgba(0,0,0,0.25)' },
  bow: { position: 'absolute', width: 18, height: 16 },
  loop: { position: 'absolute', top: 1, width: 8, height: 6, borderRadius: 4 },
  tail: { position: 'absolute', top: 6, width: 3, height: 9, borderRadius: 1.5 },
  knot: { position: 'absolute', left: 7, top: 2, width: 4, height: 5, borderRadius: 2, backgroundColor: '#6E0D15' },
  ribbon: { position: 'absolute', width: 7, height: 3.5, borderRadius: 1, backgroundColor: '#9E1420', borderBottomWidth: 0.6, borderBottomColor: '#5E0A11', transform: [{ rotate: '28deg' }] },
  pearl: { position: 'absolute', width: 3.2, height: 3.2, borderRadius: 2, backgroundColor: '#F7F1E4', borderWidth: 0.4, borderColor: 'rgba(150,130,100,0.5)' },
  ballWrap: { position: 'absolute', alignItems: 'center' },
  ballCap: { width: 4, height: 2.5, backgroundColor: '#C9A24A', borderRadius: 1 },
  ball: { width: 10, height: 10, borderRadius: 5, overflow: 'hidden' },
  shine: { position: 'absolute', left: 2, top: 1.5, width: 3, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.55)' },
  lightWrap: { position: 'absolute', width: 14, height: 18, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 14, height: 14, borderRadius: 7 },
  light: { width: 5, height: 7, borderRadius: 3 },
  berries: { position: 'absolute', width: 10, height: 10 },
  berry: { position: 'absolute', left: 0, top: 0, width: 3.6, height: 3.6, borderRadius: 2, backgroundColor: '#FBFAF6', borderWidth: 0.4, borderColor: 'rgba(120,120,120,0.4)' },
  flake: { position: 'absolute', top: 0, backgroundColor: '#FFFFFF', borderWidth: 0.5, borderColor: 'rgba(120,120,140,0.35)', opacity: 0.9 },
  soft: { opacity: 0.55, borderColor: 'rgba(150,160,180,0.25)' },
});
