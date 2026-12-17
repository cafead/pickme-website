/* Scroll motion (owner, 17 Dec 2026: "Build one for the cafe", after scrolltide.co).
   Sections move with the page as it scrolls: the top photo zooms and the words lift away, headings rise out of a mask,
   photos open like curtains and drift inside their frames, the story's words light up one by one, the moving strip of
   words speeds up and leans with the scroll, and a thin gold line at the top shows how far down you are.
   GSAP 3 with ScrollTrigger and SplitText (GSAP "no charge" standard licence, free for commercial sites) and Lenis
   (MIT) for smooth wheel scrolling on computers, all self-hosted in /vendor and loaded only when this runs.
   app.js calls PMMotion.mount() after every render (the page is rebuilt each time, so every trigger is rebuilt too)
   and PMMotion.unmount() when it should be off: reduced motion, the admin preview, "Animations on" or "Scroll motion"
   switched off in Edit website > Theme (off by default; ?motion=1 shows it anyway), Data saver, phones with under 2 GB of memory, or ?motion=0.
   Only transform, opacity and clip-path move, so mid-range Android phones keep up. Nothing is pinned on phones. */
(() => {
  const H = document.documentElement;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const V = () => window.PM_V || '';
  let loading = null;
  let ctx = null;
  let cur = null; // the context being built (gsap.context runs its function before it returns)
  let lenis = null;
  let lockWatch = null;
  let token = 0;
  let wideAt = null;

  const WIDE = () => matchMedia('(min-width: 821px)').matches;
  const smoothOk = () => matchMedia('(pointer: fine) and (min-width: 1024px)').matches && !/[?&]smooth=0/.test(location.search);
  function wanted() {
    if (/[?&]motion=0/.test(location.search)) return false;
    if (!H.classList.contains('anim')) return false;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    const net = navigator.connection;
    if (net && net.saveData) return false;
    const mem = navigator.deviceMemory;
    return !(mem && mem < 2);
  }
  const load = (src) => new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = `${src}?v=${V()}`; s.async = false; s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
  function libs() {
    // app.js normally loads them just before this file.
    if (!loading && window.gsap && window.ScrollTrigger && window.SplitText && (window.Lenis || !smoothOk())) loading = Promise.resolve();
    if (!loading) {
      loading = load('/vendor/gsap/gsap.min.js')
        .then(() => Promise.all([load('/vendor/gsap/ScrollTrigger.min.js'), load('/vendor/gsap/SplitText.min.js'), smoothOk() ? load('/vendor/lenis/lenis.min.js') : null]))
        .catch((e) => { loading = null; throw e; });
    }
    return loading;
  }
  // Web fonts change where lines break, so split headings only once they have loaded (or after 1.5 s at most).
  const fonts = () => Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise((r) => setTimeout(r, 1500))]);

  /* A section still waiting for the plain fade-in (.rv without .in) is taken over here: the class goes and GSAP hides
     it again in the same frame, so nothing flashes. A section already showing keeps still and only gets the
     scroll-linked drift. Returns true when the element should get its entrance. */
  function take(el) {
    if (!el) return false;
    const waiting = el.classList.contains('rv') && !el.classList.contains('in');
    // Off with the CSS fade first: a GSAP "from" tween reads the end state from the page, and .rv still says opacity 0.
    el.classList.remove('rv'); el.classList.add('in');
    return waiting;
  }
  // Hover transitions on cards would smooth every frame of a tween into mush; switch them off while it plays.
  function enter(targets, from, vars, trigger) {
    const els = [].concat(targets).filter(Boolean);
    if (!els.length) return null;
    els.forEach((el) => el.classList.add('mo-busy'));
    const tw = window.gsap.from(els, Object.assign({
      duration: 1.1, ease: 'power3.out', immediateRender: true,
      onComplete() { els.forEach((el) => el.classList.remove('mo-busy')); },
    }, from, vars, trigger ? { scrollTrigger: Object.assign({ start: 'clamp(top 86%)', once: true }, trigger) } : {}));
    return tw;
  }
  // Heading lines rise out of a mask; the split is undone once they land, so later resizes wrap the words normally.
  function riseLines(el, tl, at) {
    if (!el || !el.textContent.trim()) return;
    const sp = window.SplitText.create(el, { type: 'lines', mask: 'lines', linesClass: 'mo-line' });
    tl.from(sp.lines, { yPercent: 110, duration: 1.1, ease: 'power4.out', stagger: 0.1, onComplete: () => sp.revert() }, at);
  }

  function bar() {
    let b = $('.mo-bar');
    if (!b) { b = document.createElement('div'); b.className = 'mo-bar'; b.setAttribute('aria-hidden', 'true'); b.innerHTML = '<i></i>'; document.body.appendChild(b); }
    window.gsap.fromTo($('i', b), { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
  }

  // The cafe's name comes in letter by letter, once, on the first look at the top of the home page.
  function heroIntro() {
    const h1 = $('#hero h1');
    if (!H.classList.contains('mo-wait') || !h1 || !h1.textContent.trim()) { H.classList.remove('mo-wait'); return; }
    h1.style.animation = 'none';
    const sp = window.SplitText.create(h1, { type: 'words,chars', mask: 'words', charsClass: 'mo-char' });
    H.classList.remove('mo-wait');
    window.gsap.from(sp.chars, {
      yPercent: 115, rotate: 8, opacity: 0, duration: 1.2, ease: 'power4.out', stagger: 0.035,
      onComplete() { sp.revert(); }, // the plain rise stays off on this h1, or it would play again
    });
  }

  function hero() {
    const h = $('#hero');
    if (!h) return;
    const media = $('.hero-media', h);
    const text = $('.hero-text', h);
    const card = $('.hero-card', h);
    const tl = window.gsap.timeline({ scrollTrigger: { trigger: h, start: 'top top', end: 'bottom top', scrub: 0.6 } });
    if (media) tl.fromTo(media, { '--mo-s': 1, '--mo-y': '0%' }, { '--mo-s': 1.14, '--mo-y': '5%', ease: 'none' }, 0);
    if (text && WIDE()) tl.to(text, { yPercent: -14, opacity: 0.25, ease: 'none' }, 0);
    if (card) tl.to(card, { yPercent: WIDE() ? -60 : -25, ease: 'none' }, 0);
  }

  function marquee() {
    const strip = $('.marquee');
    const track = strip && $('div', strip);
    const anim = track && track.getAnimations ? track.getAnimations()[0] : null;
    if (!anim) return;
    // The strip runs faster while the page moves and turns round when you scroll back up, then settles to its pace.
    let dir = 1;
    let want = 1;
    let rate = 1;
    window.ScrollTrigger.create({
      start: 0, end: 'max',
      onUpdate(self) { dir = self.direction; want = dir * (1 + Math.min(Math.abs(self.getVelocity()) / 350, 6)); },
    });
    const tick = () => {
      want += (dir - want) * 0.04;
      rate += (want - rate) * 0.12;
      if (Math.abs(rate - anim.playbackRate) > 0.01) anim.playbackRate = rate;
      const lean = Math.max(-6, Math.min(6, (rate - dir) * -1.4));
      strip.style.setProperty('--mo-lean', `${lean.toFixed(2)}deg`);
    };
    window.gsap.ticker.add(tick);
    cur.add(() => () => { window.gsap.ticker.remove(tick); anim.playbackRate = 1; strip.style.removeProperty('--mo-lean'); });
  }

  function heads() {
    $$('.head').forEach((hd) => {
      if (hd.closest('#story')) return;
      if (!take(hd)) return;
      const sc = $('.script', hd);
      const h2 = $('h2', hd);
      const rest = $$(':scope > :not(.script):not(h2)', hd);
      const tl = window.gsap.timeline({ scrollTrigger: { trigger: hd, start: 'clamp(top 88%)', once: true } });
      if (sc) tl.from(sc, { opacity: 0, y: 26, rotate: -4, duration: 1, ease: 'power3.out' }, 0);
      riseLines(h2, tl, 0.08);
      if (h2) tl.fromTo(h2, { '--mo-line': 0 }, { '--mo-line': 1, duration: 1.2, ease: 'power2.inOut' }, 0.35);
      if (rest.length) tl.from(rest, { opacity: 0, y: 16, duration: 0.8, stagger: 0.08 }, 0.4);
    });
  }

  function highlights() {
    const trio = $('#highlights .trio');
    if (!trio) return;
    const cards = $$('.arch', trio);
    const waiting = cards.filter(take);
    if (waiting.length) {
      enter(waiting, WIDE()
        ? { y: 140, opacity: 0, rotate: (i) => [-7, 0, 7][i % 3], transformOrigin: '50% 100%' }
        : { x: 70, opacity: 0 }, { duration: 1.3, ease: 'power4.out', stagger: 0.12 }, { trigger: trio });
    }
    // The photos inside the arches settle as the row passes.
    $$('.arch-pic', trio).forEach((p) => window.gsap.fromTo(p, { '--mo-s': 1.22 }, { '--mo-s': 1, ease: 'none', scrollTrigger: { trigger: trio, start: 'top bottom', end: 'bottom 30%', scrub: 0.6 } }));
  }

  function events() {
    const box = $('#events .slides');
    if (!box) return;
    if (take(box)) {
      box.classList.add('mo-busy');
      window.gsap.fromTo(box, { clipPath: 'inset(12% 9% 12% 9% round 32px)', opacity: 0.4 }, {
        clipPath: 'inset(0% 0% 0% 0% round 0px)', opacity: 1, duration: 1.5, ease: 'power3.inOut', immediateRender: true,
        scrollTrigger: { trigger: box, start: 'clamp(top 85%)', once: true },
        onComplete() { window.gsap.set(box, { clearProps: 'clipPath' }); box.classList.remove('mo-busy'); },
      });
      const words = $$('.slide.is-on .slide-text > *', box);
      if (words.length) enter(words, { opacity: 0, y: 30 }, { stagger: 0.08, delay: 0.5 }, { trigger: box });
    }
    window.gsap.fromTo($('.ev-stage', box), { '--mo-s': 1.12, '--mo-y': '-4%' }, { '--mo-s': 1.12, '--mo-y': '4%', ease: 'none', scrollTrigger: { trigger: box, start: 'top bottom', end: 'bottom top', scrub: 0.6 } });
  }

  // Cake and table booking: the photo opens upward like a curtain, then drifts inside its frame; the form follows.
  function splits() {
    $$('.split').forEach((sp) => {
      const pic = $('.split-pic', sp);
      const body = $('.split-body', sp);
      if (pic && take(pic)) {
        pic.classList.add('mo-busy');
        const tl = window.gsap.timeline({ scrollTrigger: { trigger: pic, start: 'clamp(top 85%)', once: true }, onComplete() { window.gsap.set(pic, { clearProps: 'clipPath' }); pic.classList.remove('mo-busy'); } });
        tl.fromTo(pic, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(-12% -12% -12% -12%)', duration: 1.5, ease: 'power4.inOut', immediateRender: true }, 0)
          .fromTo($('.pic', pic), { '--mo-z': 1.35 }, { '--mo-z': 1, duration: 1.9, ease: 'power3.out', immediateRender: true }, 0);
      }
      if (pic) window.gsap.fromTo($('.pic', pic), { '--mo-y': '-5%', '--mo-s': 1.1 }, { '--mo-y': '5%', '--mo-s': 1.1, ease: 'none', scrollTrigger: { trigger: sp, start: 'top bottom', end: 'bottom top', scrub: 0.6 } });
      if (body && take(body)) {
        const bits = $$(':scope > :not(.head):not(form), .form > *', body).slice(0, 24);
        window.gsap.set(bits, { opacity: 0, y: 28 });
        window.ScrollTrigger.batch(bits, {
          start: 'clamp(top 92%)', once: true,
          onEnter: (b) => window.gsap.to(b, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.05, overwrite: true }),
        });
      }
    });
  }

  function story() {
    const st = $('#story');
    if (!st) return;
    const pic = $('.story-pic', st);
    if (pic) window.gsap.fromTo(pic, { '--mo-s': 1.22, '--mo-y': '-6%' }, { '--mo-s': 1, '--mo-y': '4%', ease: 'none', scrollTrigger: { trigger: st, start: 'top bottom', end: 'bottom top', scrub: 0.6 } });
    const body = $('.story-body', st);
    if (!take(body)) return;
    const sc = $(':scope > .script:not(.story-side)', body);
    const h2 = $('h2', body);
    const p = $(':scope > p:not(.script)', body);
    const side = $('.story-side', body);
    const tl = window.gsap.timeline({ scrollTrigger: { trigger: body, start: 'clamp(top 85%)', once: true } });
    if (sc) tl.from(sc, { opacity: 0, y: 24, rotate: -4, duration: 1 }, 0);
    riseLines(h2, tl, 0.1);
    // The words of the story light up one after another as it scrolls past.
    if (p && p.textContent.trim()) {
      const sp = window.SplitText.create(p, { type: 'words', wordsClass: 'mo-word' });
      window.gsap.fromTo(sp.words, { opacity: 0.14 }, { opacity: 1, ease: 'none', stagger: 0.1, scrollTrigger: { trigger: p, start: 'top 82%', end: 'bottom 48%', scrub: 0.5 } });
    }
    if (side) window.gsap.from(side, { opacity: 0, x: -30, rotate: -12, duration: 1.2, ease: 'back.out(1.6)', scrollTrigger: { trigger: side, start: 'clamp(top 92%)', once: true } });
  }

  function reviews() {
    const list = $('#review-list');
    if (!list) return;
    if (take(list)) {
      const cards = $$('.rev', list);
      enter(cards.length ? cards : list, WIDE()
        ? { opacity: 0, y: (i) => 90 + (i % 2) * 50, rotate: (i) => (i % 2 ? 2.5 : -2.5) }
        : { opacity: 0, x: 60 }, { duration: 1.2, ease: 'power4.out', stagger: 0.1 }, { trigger: list });
    }
    const rows = $$('#reviews > .wrap > .rv:not(#review-list)');
    rows.filter(take).forEach((r) => enter(r, { opacity: 0, y: 24 }, {}, { trigger: r }));
  }

  function visit() {
    const map = $('#visit .map');
    if (map && take(map)) {
      map.classList.add('mo-busy');
      window.gsap.fromTo(map, { clipPath: 'inset(0% 100% 0% 0% round 24px)' }, {
        clipPath: 'inset(0% 0% 0% 0% round 0px)', duration: 1.4, ease: 'power4.inOut', immediateRender: true,
        scrollTrigger: { trigger: map, start: 'clamp(top 85%)', once: true },
        onComplete() { window.gsap.set(map, { clearProps: 'clipPath' }); map.classList.remove('mo-busy'); },
      });
    }
    const info = $('#visit .visit-info');
    if (info && take(info)) {
      const bits = $$('.facts li, :scope > .row, :scope > .form > *', info).slice(0, 14);
      window.gsap.set(bits, { opacity: 0, y: 24 });
      window.ScrollTrigger.batch(bits, { start: 'clamp(top 92%)', once: true, onEnter: (b) => window.gsap.to(b, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.06, overwrite: true }) });
    }
    const app = $('#visit .get-app-card');
    if (app && app.getBoundingClientRect().top > innerHeight) enter(app, { opacity: 0, y: 40, scale: 0.94 }, { ease: 'back.out(1.4)' }, { trigger: app });
  }

  function menu() {
    const items = $$('.mi, .mc').filter((el) => el.getBoundingClientRect().top > innerHeight * 0.95).slice(0, 160);
    if (!items.length) return;
    window.gsap.set(items, { opacity: 0, y: 34 });
    items.forEach((el) => el.classList.add('mo-busy'));
    window.ScrollTrigger.batch(items, {
      start: 'clamp(top 94%)', once: true,
      onEnter: (b) => window.gsap.to(b, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.05, overwrite: true, onComplete() { b.forEach((el) => el.classList.remove('mo-busy')); } }),
    });
  }

  function foot() {
    const parts = $$('.foot-in > *, .foot-line, .foot-links');
    if (!parts.length || parts[0].getBoundingClientRect().top < innerHeight) return;
    enter(parts, { opacity: 0, y: 22 }, { duration: 0.9, stagger: 0.07 }, { trigger: '.foot', start: 'clamp(top 96%)' });
  }

  function startLenis() {
    if (lenis || !window.Lenis) return;
    lenis = new window.Lenis({
      // Links to a section stop just under the top bar: Lenis keeps the page's own scroll-padding-top.
      lerp: 0.1, wheelMultiplier: 1, allowNestedScroll: true, autoRaf: false, anchors: true,
      prevent: (n) => Boolean(n && n.closest && n.closest('.modal, .drawer, .drawer-scroll, .cchat, .cchat-list, .sl-track, .revs, [data-lenis-prevent]')),
    });
    lenis.on('scroll', window.ScrollTrigger.update);
    const raf = (t) => { if (lenis) lenis.raf(t * 1000); };
    window.gsap.ticker.add(raf);
    window.gsap.ticker.lagSmoothing(0);
    lenis.rafFn = raf;
    // A sheet or the cart open (body.lock): the page under it stays put, and the sheet scrolls on its own.
    const sync = () => { if (!lenis) return; if (document.body.classList.contains('lock')) lenis.stop(); else lenis.start(); };
    lockWatch = new MutationObserver(sync);
    lockWatch.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    sync();
  }
  function stopLenis() {
    if (!lenis) return;
    if (lockWatch) lockWatch.disconnect();
    lockWatch = null;
    window.gsap.ticker.remove(lenis.rafFn);
    lenis.destroy();
    lenis = null;
  }

  function kill() {
    if (ctx) { ctx.revert(); ctx = null; }
  }
  function build(my) {
    if (my !== token || !wanted() || !window.gsap || !window.ScrollTrigger || !window.SplitText) return;
    const { gsap, ScrollTrigger: ST } = window;
    gsap.registerPlugin(ST, window.SplitText);
    ST.config({ ignoreMobileResize: true });
    kill();
    H.classList.add('mo');
    const media = $('.hero-media img');
    if (media) media.style.transform = '';
    if (smoothOk()) startLenis(); else stopLenis();
    wideAt = WIDE();
    ctx = gsap.context((self) => {
      cur = self;
      const safe = (f) => { try { f(); } catch (e) { if (window.console) console.warn('motion', f.name, e); } };
      [bar, hero, heads, highlights, events, splits, story, reviews, visit, menu, foot, marquee].forEach(safe);
      // Reviews, photos and the closed notice arrive after the first paint and change the page's height; trigger
      // points worked out before that could sit past the bottom and never fire, so they are worked out again.
      if ('ResizeObserver' in window) {
        let lastH = document.body.scrollHeight;
        let t = 0;
        const ro = new ResizeObserver(() => {
          const nh = document.body.scrollHeight;
          if (Math.abs(nh - lastH) < 40) return;
          lastH = nh; clearTimeout(t); t = setTimeout(() => ST.refresh(), 200);
        });
        ro.observe(document.body);
        cur.add(() => () => { ro.disconnect(); clearTimeout(t); });
      }
    });
    ST.refresh();
  }
  function mount() {
    const my = ++token;
    if (!wanted()) { unmount(); return; }
    libs().then(() => { if (my === token && wanted()) { window.gsap.registerPlugin(window.SplitText); heroIntro(); } return fonts(); })
      .then(() => build(my)).catch(() => { H.classList.remove('mo', 'mo-wait'); });
  }
  function unmount() {
    token++;
    kill();
    stopLenis();
    const b = $('.mo-bar');
    if (b) b.remove();
    H.classList.remove('mo');
  }
  // Photos that load late change heights; crossing between phone and computer layouts rebuilds the motion.
  window.addEventListener('load', () => { if (ctx && window.ScrollTrigger) window.ScrollTrigger.refresh(); });
  window.addEventListener('resize', () => {
    clearTimeout(mount.t);
    mount.t = setTimeout(() => { if (ctx && wideAt !== null && WIDE() !== wideAt) mount(); }, 250);
  });
  window.PMMotion = { mount, unmount };
  if (window.PMMotionWaiting) { window.PMMotionWaiting = false; mount(); }
})();
