// Boot. The film (the WebGL world) and the page are prepared side by side, and the curtain parts on a page that is complete:
// every section initialised and measured, every island built, compiled and drawn once out of sight. So nothing is made
// while the visitor scrolls. All of it runs in short slices, so the opener keeps moving; and there is a limit to the wait
// (EXTRA): on a very slow device the curtain may part anyway and the rest follows in tiny slices while the page is at rest.
// The curtain does not part by itself: once all this is so, it offers "Open the invitation" and waits, without a limit, for
// the guest's tap, which starts the music too (js/ui/hero.js, js/ui/music.js). What is left to prepare goes on behind it.
//   ?skipintro   no curtain        ?autoopen   the curtain parts by itself (automated checks); in both the music waits for a tap
// Everything here is progressive enhancement: the HTML and CSS already show the whole invitation.
import { gsap, ScrollTrigger, SplitText } from './lib/gsap.js';
import Lenis from './lib/lenis.js';
import { detectQuality, openContext } from './engine/quality.js';
import { createJourney } from './engine/journey.js';
import { createEdges } from './engine/edges.js';
import { clamp } from './lib/util.js';

const root = document.documentElement;
const params = new URLSearchParams(location.search);
if (window.__content?.edit) { params.set('reduce', '1'); params.set('skipintro', '1'); }   // the admin's preview frame (docs/ADMIN.md): still, and no opener
else if (location.hash === '#admin') { params.set('nowebgl', '1'); params.set('skipintro', '1'); }   // the admin opens over this page and shows it again in its preview: no second 3D world underneath
const quality = detectQuality(params);
const reduced = quality.reduced;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => performance.now();
const mark = (name) => { try { performance.mark('st-' + name); } catch (e) {} };
const measure = (name, t0) => { try { performance.measure('st-' + name, { start: t0, end: now() }); } catch (e) {} };

const FALLBACK_GROUND = { hero: '#0a0720', sangeet: '#07061c', haldi: '#f7bd2a', wedding: '#1f0710', reception: '#0a1a24', finale: '#2a1b4a' };

// Every dynamic import is written out in full so that a bundler can follow it.
const LOAD = {
  film: () => import('./engine/film.js'),
  three: () => import('./lib/three.js'),
  reveal: () => import('./ui/reveal.js'),
  chapter: {
    hero: () => import('./chapters/hero.js'),
    sangeet: () => import('./chapters/sangeet.js'),
    haldi: () => import('./chapters/haldi.js'),
    wedding: () => import('./chapters/wedding.js'),
    reception: () => import('./chapters/reception.js'),
    finale: () => import('./chapters/finale.js'),
  },
  ui: {
    music: () => import('./ui/music.js'),
    chrome: () => import('./ui/chrome.js'),
    hero: () => import('./ui/hero.js'),
    invitation: () => import('./ui/invitation.js'),
    events: () => import('./ui/events.js'),
    travel: () => import('./ui/travel.js'),
    finale: () => import('./ui/finale.js'),
  },
};
const FIRST_VIEW = ['music', 'chrome', 'hero'];                                    // needed before the curtain parts
const BELOW = ['invitation', 'events', 'travel', 'finale'];       // below the fold, in page order

// Events that happen once (or describe a lasting state). A listener that subscribes afterwards, such as a section
// initialised late, is still told, with the same payload.
const STICKY = new Set(['open', 'opened', 'offer', 'part', 'film-on', 'built', 'nowebgl', 'chapter']);

const app = {
  gsap, ScrollTrigger, SplitText, quality, reduced, root, params,
  lenis: null, film: null, journey: null,
  bare: false,                         // the visitor has been reading the plain page: no opener, and nothing in view is hidden again
  gate: false,                         // the curtain waits for the guest's tap
  curtain: 'open',                     // with the gate: 'shut' → 'waiting' (the button is offered) → 'open' (tapped, or gone some other way)
  hush: 0,                             // until then (performance.now()) nothing heavy is started: the button is arriving (js/ui/hero.js)
  time: 0, started: false, paused: false, filmOn: false,
  listeners: {}, sticky: {},
  on(evt, fn) {
    (this.listeners[evt] ||= []).push(fn);
    if (evt in this.sticky) Promise.resolve().then(() => { try { fn(this.sticky[evt]); } catch (e) { console.error(e); } });
    return this;
  },
  emit(evt, data) {
    if (STICKY.has(evt)) this.sticky[evt] = data;
    const list = this.listeners[evt];
    if (!list) return;
    for (let i = 0, n = list.length; i < n; i++) { try { list[i](data); } catch (e) { console.error(e); } }
  },
  /** Scroll to a y position or element. Smooth unless the visitor prefers reduced motion. */
  scrollTo(target, opts = {}) {
    const immediate = reduced || opts.immediate;
    if (this.lenis) this.lenis.scrollTo(target, { immediate, force: true, duration: opts.duration ?? 1.7, easing: (t) => 1 - Math.pow(1 - t, 4), offset: opts.offset ?? 0, onComplete: opts.onComplete });
    else {
      const y = typeof target === 'number' ? target : target.getBoundingClientRect().top + window.scrollY + (opts.offset ?? 0);
      window.scrollTo({ top: y, behavior: 'auto' });
    }
  },
  /** Where an in-page anchor should land (chapters land a little way into their pinned scene). */
  anchorY(el) {
    if (!el) return 0;
    if (el.id === 'top') return 0;
    if (el.dataset.chapter && this.journey) {
      const c = this.journey.chapters.find((ch) => ch.el === el);
      if (c) return Math.round(c.start + Math.min((c.end - c.start) * 0.16, window.innerHeight * 0.5));
    }
    const room = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;   // css/base.css: clear of the bar
    return Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - room));
  },
};
/** Pause / resume all ambient motion (the "Pause motion" control). Emits 'paused'. */
app.setPaused = (v) => { app.paused = !!v; root.classList.toggle('motion-paused', app.paused); app.emit('paused', app.paused); };
window.__site = app;
// The colours at the screen's edges, which the browser's own bars take on (js/engine/edges.js)
const edges = createEdges({ app, root, curtain: '#1b1140' });
/** A script sets the edge colours itself: edges(top, bottom[, section]); edges(null[, , section]) hands them back. */
app.edges = edges.set;
/** Project a world-space point of the active chapter to CSS pixels: app.project([x,y,z]) → {x, y, visible} */
app.project = (p) => {
  if (!app.film) return null;
  const cam = app.film.stage.camera;
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  const v = { x: p[0], y: p[1], z: p[2] };
  const e = cam.matrixWorldInverse.elements, q = cam.projectionMatrix.elements;
  const vx = e[0] * v.x + e[4] * v.y + e[8] * v.z + e[12], vy = e[1] * v.x + e[5] * v.y + e[9] * v.z + e[13], vz = e[2] * v.x + e[6] * v.y + e[10] * v.z + e[14];
  const cx = q[0] * vx + q[4] * vy + q[8] * vz + q[12], cy = q[1] * vx + q[5] * vy + q[9] * vz + q[13], cw = q[3] * vx + q[7] * vy + q[11] * vz + q[15];
  const s = app.film.stage.size;
  return { x: (cx / cw * 0.5 + 0.5) * s.w, y: (1 - (cy / cw * 0.5 + 0.5)) * s.h, visible: cw > 0 };
};

async function loadChapters(ids) {
  const THREE = await LOAD.three();
  return Promise.all(ids.map(async (id) => {
    try { return (await LOAD.chapter[id]()).default; }
    catch (e) {
      console.error(`[chapter:${id}] failed to load`, e);
      return { id, veil: ['#fff1d6', '#2a0a16'], create() { const scene = new THREE.Scene(); scene.background = new THREE.Color(FALLBACK_GROUND[id] || '#0a0720'); return { scene, update() {}, dispose() {} }; } };
    }
  }));
}

// ---------- every download starts now, side by side ----------
mark('boot');
const canvas = document.getElementById('film');
const chapterEls = Array.from(document.querySelectorAll('[data-chapter]'));
// Opening the context first tells us whether there will be a film at all, and the browser brings up its GPU side
// while the 3D code is still on its way.
const wantFilm = !!(canvas && !params.has('nowebgl') && openContext(canvas));
const quiet = (p) => { p.catch(() => {}); return p; };
const filmCode = wantFilm ? quiet(Promise.all([LOAD.film(), loadChapters(chapterEls.map((el) => el.dataset.chapter))])) : null;
const arrived = {};                    // name → module once it is here (null if it could not be loaded)
let onArrival = () => {};
const fetched = (name, load) => load().then((m) => m, (e) => { console.error(`[ui:${name}]`, e); return null; }).then((m) => { arrived[name] = m; onArrival(name); return m; });
const uiCode = {};
[...FIRST_VIEW, ...BELOW].forEach((name) => { uiCode[name] = fetched(name, LOAD.ui[name]); });
fetched('reveal', LOAD.reveal);
// the three families the hero is set in; nothing ever waits long for them (see FONT_CAP)
const heroFonts = document.fonts && document.fonts.load ? Promise.all([
  document.fonts.load("800 1em 'Bricolage Grotesque'"), document.fonts.load('600 1em Figtree'),
  document.fonts.load("600 1em 'Anek Telugu'", 'శ్రీ'),
]).catch(() => {}) : Promise.resolve();
const FONT_CAP = 1500;                 // ms after the page began to load
// The muggu has been drawing since the first paint, so it only needs a short minimum on screen, counted from the
// moment the page started loading (never added on top of the loading time).
const MINIMUM_AT = params.has('skipintro') ? 0 : 1100;
// How long the curtain waits for the 3D code, from the start of the page load. If it is not here by then the page opens on
// the painted ground instead. This has to come before the stylesheet's own failsafe (10 s, css/sections/hero.css), which
// would otherwise uncover a hero whose copy is still waiting to rise.
const FILM_CAP = params.has('skipintro') ? 30000 : Math.max(9000, performance.now() + 3500);
/** The curtain is gone already: a needed script came in after the failsafe, or its failure dropped the curtain (src/index.html). */
const curtainGone = () => {
  const el = document.getElementById('opener');
  if (!el || root.classList.contains('opened')) return true;
  const cs = getComputedStyle(el);
  return cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 1;
};
// How long the finished first picture may wait behind the curtain for the rest of the page and the world, counting what was
// done for them before that. A phone of the last few years needs about half of it.
const EXTRA = 1100;
/** Gives the thread back: frames and touches first, then the next task. */
const breathe = (() => {
  const c = new MessageChannel(), q = [];
  c.port1.onmessage = () => { const f = q.shift(); if (f) f(); };
  return (f) => { q.push(f); c.port2.postMessage(0); };
})();

/**
 * While the curtain waits for the guest the page behind it is out of reach: inert, and it does not scroll. It is handed
 * over the moment the curtain is opened, or goes any other way (the stylesheet's failsafe, a failed boot).
 */
let held = [], unguard = () => {};
function shut(landing) {
  app.curtain = 'shut';
  held = Array.from(document.body.children).filter((el) => el.id !== 'opener' && el.tagName !== 'SCRIPT' && el.getAttribute('aria-hidden') !== 'true' && !el.inert);
  held.forEach((el) => { el.inert = true; });
  const opener = document.getElementById('opener');
  opener.classList.add('is-shut');       // (css: touch-action)
  // Kept from Lenis and from the browser. (Not with lenis.stop() or overflow: hidden, which would take the scrollbar away
  // and change the width the page is measured at.)
  const still = (e) => { if (!e.ctrlKey) { e.preventDefault(); e.stopPropagation(); } };
  opener.addEventListener('wheel', still, { passive: false });
  const SCROLL_KEYS = new Set([' ', 'PageDown', 'PageUp', 'End', 'Home', 'ArrowDown', 'ArrowUp']);
  const keys = (e) => { if (SCROLL_KEYS.has(e.key) && !(e.target.closest && e.target.closest('button'))) e.preventDefault(); };
  window.addEventListener('keydown', keys);
  // the scrollbar itself can still be dragged (a link to a section keeps its own place, see boot)
  const back = () => { if (!landing && window.scrollY) window.scrollTo(0, 0); };
  window.addEventListener('scroll', back, { passive: true });
  opener.addEventListener('animationend', (e) => { if (e.target === opener) lift(); });   // the failsafe has dropped it
  unguard = () => { opener.classList.remove('is-shut'); opener.removeEventListener('wheel', still); window.removeEventListener('keydown', keys); window.removeEventListener('scroll', back); };
}
function lift() {
  app.curtain = 'open';
  held.forEach((el) => { el.inert = false; });
  held = [];
  unguard();
}
app.on('part', lift).on('opened', lift);

async function boot() {
  root.classList.toggle('reduced', reduced);
  if (!wantFilm) root.classList.add('no-webgl');
  root.classList.add('anim');
  gsap.config({ nullTargetWarn: false });
  // The page is measured when this script says so (once before the curtain parts, and when its width changes): ScrollTrigger's
  // own refresh on load, on coming back to the tab or on a resize could fall into the middle of a scroll.
  ScrollTrigger.config({ ignoreMobileResize: true, autoRefreshEvents: 'none' });

  // 'boot' → 'opening' (the opener plays) → 'open' (the page is the visitor's)
  let phase = 'boot';
  let openAt = Infinity;
  const deepEl = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
  const hashEl = deepEl && deepEl.id !== 'top' ? deepEl : null;
  const jumpParam = params.get('y');
  const bare = app.bare = curtainGone();
  const deep = !!hashEl || !!jumpParam || params.has('skipintro') || bare;
  app.gate = !bare && !params.has('skipintro') && !params.has('autoopen');
  if (app.gate) shut(!!hashEl || !!jumpParam);
  // From here on this script opens the page in good time by itself: the stylesheet's failsafe only has to cover for it
  // failing altogether, and must not go off while the first island is being built. (Once the curtain offers its button and
  // waits for the guest, js/ui/hero.js takes the failsafe off.)
  if (!bare) document.getElementById('opener').style.animationDelay = `${Math.round(FILM_CAP + 8000)}ms`;

  // ---------- smooth scroll ----------
  if (!reduced && Lenis && !params.has('nolenis')) {
    app.lenis = new Lenis({ lerp: 0.11, smoothWheel: true, wheelMultiplier: 0.95, syncTouch: false });
    app.lenis.on('scroll', ScrollTrigger.update);
  }
  gsap.ticker.lagSmoothing(0);

  // ---------- journey ----------
  const journey = createJourney({ chapters: chapterEls.map((el) => ({ id: el.dataset.chapter, el })) });
  app.journey = journey;
  ScrollTrigger.addEventListener('refresh', () => { journey.measure(); edges.measure(); });

  let lastW = 0, lastH = 0;
  function applySubject(immediate) {
    if (!app.film) return;
    if (app.film.modules.every((m) => m.continuous)) return;   // the continuous world places its own subject
    const el = chapterEls[app.film.activeIndex ?? 0] || chapterEls[0];
    const portrait = lastW / lastH < 0.85;
    const x = portrait ? 0 : ({ left: -0.4, center: 0, right: 0.4 })[el.dataset.subject || 'center'] ?? 0;
    const y = portrait ? ({ top: 0.3, center: 0, bottom: -0.34 })[el.dataset.subjectMobile || 'center'] ?? 0 : -0.04;
    app.film.setSubject(x, y, immediate);
  }
  let needsStill = true; // reduced-motion: draw only when something changed
  let behind = true;     // ...and the same behind the closed curtain (see the frame loop)
  let viewH = window.innerHeight;
  let place = null, placedY = -1;       // where the guest is (journey.placeAt), and the position it was last put back to
  function sizeFilm() {
    lastW = window.innerWidth;
    lastH = (canvas && canvas.clientHeight) || window.innerHeight;
    if (app.film) app.film.resize(lastW, lastH);
    needsStill = true; behind = true;   // the canvas has just been emptied
  }
  function measureAll() {
    const t0 = now();
    ScrollTrigger.refresh();            // (its 'refresh' event measures the journey, the edges and the bar)
    measure('refresh', t0);
  }
  sizeFilm();
  journey.measure(); edges.measure(); applySubject(true);
  // A phone's bars coming and going change only the height, and the stages do not depend on that (css/tokens.css: --screen):
  // nothing at all happens then. A new width (the phone was turned) is answered at once, in the same frame, so the picture
  // is never shown stretched; and the guest is put back to the same moment of the same section.
  function reshape() {
    const kept = place;
    sizeFilm();
    applySubject(true);
    if (phase === 'boot') return;       // the page is measured before it opens
    measureAll();
    if (app.lenis) app.lenis.resize();   // (it would hold the page to the old length for a moment)
    if (kept) { placedY = Math.min(journey.yOf(kept), Math.max(0, journey.pageHeight - viewH)); app.scrollTo(placedY, { immediate: true }); ScrollTrigger.update(); }
    drawNow();
  }
  /** The canvas was emptied by its new size: the picture is back in it before the browser paints. */
  function drawNow() {
    if (!app.film || !filmLive || !app.started || reduced) return;
    const s = journey.sample(window.scrollY);
    if (s.covered) return;
    app.film.activeIndex = s.index;
    // twice: an island places itself for the new shape in its first frame, and the camera follows in the second
    for (let i = 0; i < 2; i++) app.film.render(s, app.time, 0.0001, 16, 0);
  }
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    viewH = window.innerHeight;
    needsStill = true;
    const w = window.innerWidth;
    if (quality.coarse) { if (w !== lastW) reshape(); return; }
    // a window being dragged wider: once, when it has stopped
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (window.innerWidth !== lastW || Math.abs(((canvas && canvas.clientHeight) || viewH) - lastH) > 1) reshape(); }, 120);
  });

  // pointer parallax (fine pointers only; touch devices get a slow automatic sway instead)
  if (!quality.coarse && !reduced) {
    window.addEventListener('pointermove', (e) => {
      if (!app.film) return;
      app.film.stage.pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      app.film.stage.pointer.ty = -((e.clientY / window.innerHeight) * 2 - 1);
    }, { passive: true });
  }

  // a tap or click on the world (not on a link or a control) pops petals out of the floor there
  window.addEventListener('pointerdown', (e) => {
    if (!app.film || reduced || !app.started) return;
    if (e.target.closest && e.target.closest('a, button, summary, input, [role="dialog"], .editorial, nav, header, footer')) return;
    const inst = app.film.stage.current;
    if (!inst || !inst.world || !inst.world.tap) return;
    const r = canvas.getBoundingClientRect();
    inst.world.tap(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
  }, { passive: true });

  // ---------- the film: fetched, built and compiled while the page gets ready below ----------
  let filmOnAt = 0, partedAt = 0;
  app.on('part', () => { partedAt = now(); });
  /** Nobody can see the film yet: it is not on, or the curtain in front of it is still waiting for the guest. */
  const unseen = () => !app.filmOn || app.curtain !== 'open';
  let filmLive = false;                // its shaders are compiled: frames can be drawn without stalling
  let firstFrame;                      // the first frames have been handed to the GPU...
  const firstFramePromise = new Promise((r) => { firstFrame = () => { if (!firstFrame.done) { firstFrame.done = true; mark('first-frame'); r(); } }; });
  let gpuDone;                         // ...and the GPU has finished them
  const gpuDonePromise = new Promise((r) => { gpuDone = () => { if (!gpuDone.done) { gpuDone.done = now(); if (app.film) ahead += app.film.spent; mark('gpu'); r(); limit(); showFilm(); } }; });
  let whole;                           // ...and everything else is ready too, or has had its time (EXTRA)
  const wholePromise = new Promise((r) => { whole = () => { if (!whole.done) { whole.done = true; mark('whole'); r(); showFilm(); } }; });
  let ahead = 0;                       // ms spent on the rest of the page and the world before the first picture was ready
  /** The curtain could part now if only the first picture mattered: the rest has EXTRA ms from here. */
  function limit() {
    if (limit.on || !gpuDone.done || phase === 'boot') return;
    limit.on = true;
    setTimeout(whole, Math.max(0, Math.max(openAt + 880, gpuDone.done) + Math.max(500, EXTRA - ahead) - now()));
  }
  // The canvas is revealed (under the still closed curtain) only once its first frames are really there. While it is
  // invisible the page never has to wait for the GPU; a visible canvas with unfinished frames holds every paint back.
  // Event 'film-on', app.filmOn: the opener waits for it before it parts the panels.
  function showFilm() {
    if (app.filmOn || phase === 'boot' || !gpuDone.done || !whole.done) return;
    app.filmOn = true;
    filmOnAt = now();
    root.classList.add('film-on');
    app.emit('film-on');
  }
  function dropFilm() {
    const lost = app.film;
    app.film = null;
    if (lost) lost.stop();
    firstFrame();
    gpuDone();
    whole();
    if (root.classList.contains('no-webgl')) return;
    root.classList.add('no-webgl');
    app.emit('nowebgl');
    if (phase !== 'boot') measureAll();
  }
  let gaveUp = false;                  // the 3D code did not arrive in time: the painted ground stays
  function giveUp() {
    if (app.film || gaveUp || !wantFilm) return;
    gaveUp = true;
    mark('film-late');
    dropFilm();
    try { canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); } catch (err) { /* nothing to free */ }
  }
  /** Draws one frame. A film that cannot draw is dropped for the painted ground: an error here, in every frame, would stop
   *  everything that runs on GSAP's clock after it, the parting of the curtain included. */
  function draw(...frame) {
    try { app.film.render(...frame); return true; }
    catch (e) { console.error('[film] cannot draw, using the painted fallback', e); dropFilm(); return false; }
  }
  let filmSince = 0;
  // How long to wait for the GPU's word before showing the canvas regardless: three times what this device needed to
  // build and compile the film, within 1 to 8 s. (Showing it too early costs a stall, as it always did, nothing else.)
  const gpuPatience = () => clamp(3 * (now() - filmSince), 1000, 8000);
  const filmBuilt = !wantFilm ? Promise.resolve(dropFilm()) : filmCode.then(([{ createFilm }, modules]) => {
    if (gaveUp) return;
    mark('modules');
    filmSince = now();
    const film = createFilm({ canvas, quality, modules, sliced: true });
    mark('film');
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dropFilm(); });
    film.activeIndex = journey.sample().index;
    app.film = film;
    sizeFilm(); applySubject(true);
    // the island the page opens on, first; resolves when its shaders are ready
    film.prepare(film.activeIndex, () => furnish(film)).then(() => { if (app.film === film) { mark('programs'); filmLive = true; } });
  }).catch((e) => {
    console.error('[film] unavailable, using the painted fallback', e);
    dropFilm();
    try { canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); } catch (err) { /* nothing to free */ }
  });

  /**
   * The rest of the world, once the first view has been asked for. Behind the curtain it is done as fast as it goes, for as
   * long as the guest leaves it closed. If the curtain has parted already (EXTRA), what is left waits until the page is at rest, or a page section hides the film, and
   * goes on in slices too short to be felt; only an island that is missing on screen is worked on at any time.
   */
  let lastMove = -1e9, touching = false, hidden = false;
  async function furnish(film) {
    await Promise.race([lazy.settled, wait(bare ? 0 : 1500)]);      // (the page's own sections first: they are needed first)
    const t0 = now();
    const pace = () => {
      if (now() < app.hush) return { budget: 4, hold: 60 };           // the button is springing up: its half second is left alone
      if (unseen()) return { budget: 14, hold: 0 };
      if (film.wanted()) return { budget: 14, hold: 0, gentle: true, brisk: true };      // a bare floor on screen is worse than a slow frame
      const rest = !touching && now() - lastMove > 300 && now() - Math.max(filmOnAt, partedAt) > 1500;
      return { budget: 4, hold: rest || hidden ? 0 : 120, gentle: true };
    };
    const all = await film.complete(pace);
    if (!all || app.film !== film) return whole();
    measure('furnish', t0);
    while (now() < app.hush) await wait(60);
    if (unseen() && !reduced) {
      // How heavy is a frame here? Two whole ones, finished by the GPU, say so; the picture's quality is settled on that,
      // before anyone has seen it (engine/stage.js).
      await film.stage.drawn(1500);
      if (unseen() && app.film === film) {
        const t = now(), s = journey.sample();
        for (let i = 0; i < 2; i++) if (!draw(s, app.time, 1 / 60, 16, 0)) return;
        await film.stage.drawn(1000);
        if (unseen()) film.stage.judge((now() - t) / 2);
      }
    }
    needsStill = true; behind = true;
    // two frames of the first view again, and then the curtain may part
    if (unseen()) {
      await new Promise((r) => { let k = 0; const f = () => { behind = true; if (++k > 2) { gsap.ticker.remove(f); r(); } }; gsap.ticker.add(f); });
      await film.stage.drawn(1000);
    }
    whole();
    app.emit('built');
  }

  // ---------- the frame loop ----------
  let activeId = null;
  let framesDrawn = 0;
  let lastY = -1;
  let relieved = false;
  let turn = 0, owed = 0;              // frames left out while the canvas is covered, and the time they stood for
  app.on('redraw', () => { needsStill = true; behind = true; });

  // Everything that has to be read from the page is read here, once, before anything has been written in this frame (the
  // loop runs ahead of GSAP's own): one scroll position per frame, and no reading of sizes at all.
  const loop = (t, deltaMs) => {
    if (app.lenis) app.lenis.raf(t * 1000);
    if (document.hidden) return;
    const dt = Math.min(0.05, deltaMs / 1000);
    const y = window.scrollY;
    const sample = journey.sample(y);
    sample.viewH = viewH; sample.touching = touching;
    const max = Math.max(1, journey.pageHeight - viewH);
    const moved = y !== lastY;
    if (moved) {
      lastY = y; behind = true; lastMove = now();
      if (Math.abs(y - placedY) > 2) { place = journey.placeAt(y); placedY = -1; }
    }
    app.progress = clamp(y / max);
    app.emit('frame', sample);
    edges.tick(y, viewH, sample, y > max / 2 && y >= max - viewH);

    hidden = sample.covered;
    const arrived = sample.id !== activeId;
    if (arrived) {
      activeId = sample.id;
      root.dataset.chapter = activeId;
      if (app.film) { app.film.activeIndex = sample.index; applySubject(framesDrawn < 2); }
      app.emit('chapter', sample);
      needsStill = true; behind = true;
    }
    if (!app.film || !filmLive) return;
    // Deep under a page section nothing of the canvas can come into view for a while: it is not drawn (but for the moment
    // the stop changes), and a device that is behind may have its picture made lighter here, where the change cannot be seen.
    if (!sample.deep) relieved = false;
    else if (framesDrawn > 2) {
      if (!relieved && app.started) { relieved = true; app.film.stage.relieve(); }
      if (!arrived) return;
    }
    // (closer to its edge the picture is kept up to date, but only while the page is moving)
    if (sample.covered && framesDrawn > 2 && !arrived && now() - lastMove > 400) return;
    // (and until that edge is close, every third frame will do)
    if (sample.covered && !sample.near && framesDrawn > 2 && !arrived && !reduced && ++turn % 3) { owed = Math.min(0.1, owed + dt); return; }

    if (reduced) {
      // no camera travel, no ambient motion: one composed still per chapter, plus the colour veil
      if (!needsStill && sample.veil === app._lastVeil) return;
      needsStill = false; app._lastVeil = sample.veil;
      if (!draw({ ...sample, progress: 0.4, hold: 0.36, units: 0 }, 9, 1 / 60, 16, 0)) return;
      if (!firstFrame.done && !framesDrawn++) { firstFrame(); app.film.stage.drawn(gpuPatience()).then(gpuDone); }
      return;
    }
    // The film is held at its first frame while the curtain is closed (before 'open', and until the opener lets it run).
    // Nothing of it can be seen then, so after the two frames that put the first island on the GPU it is not drawn again
    // until something changes, and the opener has the main thread to itself.
    if (!app.started && framesDrawn >= 2 && !behind) return;
    behind = false;
    const step = dt + owed; owed = 0;
    if (app.started && !app.paused) app.time += step;
    const vel = app.lenis ? app.lenis.velocity / Math.max(1, viewH) * 60 : 0;
    if (!draw(sample, app.time, app.paused ? 0.0001 : step, deltaMs, vel)) return;
    // two frames put the whole first island on the GPU (phones refresh the shadow map on the second)
    if (++framesDrawn === 2) { firstFrame(); app.film.stage.drawn(gpuPatience()).then(gpuDone); }
  };
  gsap.ticker.add(loop, false, true);

  // ---------- the page ----------
  const initSection = (name, m) => {
    if (!m || !m.init) return;
    // A link to a section (#travel) makes the browser scroll there by itself, at a moment of its own choosing. Sections are
    // always initialised with the page at the top, as on every other visit; the jump to the link follows below.
    if (phase === 'boot' && hashEl && window.scrollY) window.scrollTo(0, 0);
    const t0 = now();
    try { const r = m.init(app); if (r && r.catch) r.catch((e) => console.error(`[ui:${name}]`, e)); }
    catch (e) { console.error(`[ui:${name}]`, e); }
    measure('init-' + name, t0);
  };

  // A full ScrollTrigger refresh visits the top of the page and comes back, which can cut a touch fling short: after the
  // page has opened there is none, unless something that came late (a font, a script) has changed the height of the page,
  // and then it waits for a quiet moment.
  let refreshTimer = 0;
  function refreshWhenQuiet() {
    clearTimeout(refreshTimer);
    if (phase === 'boot') return;
    if ((phase === 'opening' && app.curtain !== 'waiting') || touching || now() - lastMove < 400) { refreshTimer = setTimeout(refreshWhenQuiet, 220); return; }
    if (Math.abs(document.documentElement.scrollHeight - journey.pageHeight) > 1) measureAll();
  }
  window.addEventListener('touchstart', () => { touching = true; }, { passive: true });
  ['touchend', 'touchcancel'].forEach((evt) => window.addEventListener(evt, (e) => { touching = e.touches && e.touches.length > 0; }, { passive: true }));

  // The sections below the fold: one per task, back to back, each as soon as its script is here, all of them before the
  // curtain parts. Anything that jumps (a link, the keyboard, a deep link) finishes them at once.
  const lazy = (() => {
    const tasks = [...BELOW.map((name) => ({ name, run: (m) => initSection(name, m) })), { name: 'reveal', run: (m) => { if (m && m.initReveals) m.initReveals(app); } }];
    let next = 0, finished = false, wanted = false, urgent = false, queued = false;
    let settle; const settled = new Promise((r) => { settle = r; });
    function one() {                     // false: the next module has not arrived yet
      const t = tasks[next];
      if (!(t.name in arrived)) return false;
      next++;
      const t0 = now();
      try { t.run(arrived[t.name]); } catch (e) { console.error(`[ui:${t.name}]`, e); }
      if (!gpuDone.done) ahead += now() - t0;
      if (next === tasks.length) {
        finished = true;
        mark('sections');
        refreshWhenQuiet();              // (before the curtain parts, boot() measures the page itself)
        settle();
      }
      return true;
    }
    function slice() {
      queued = false;
      if (finished || !wanted) return;
      if (one()) schedule();                                         // (else the module's arrival does)
    }
    function schedule() {
      if (finished || !wanted || queued) return;
      queued = true;
      breathe(slice);
    }
    /** Initialise everything that is left, now (a module still on its way is initialised the moment it arrives). */
    function all() {
      wanted = urgent = true;
      while (!finished && one());
      return settled;
    }
    onArrival = () => { if (urgent) all(); else schedule(); };
    return {
      settled, all,
      get finished() { return finished; },
      start() { wanted = true; schedule(); },
    };
  })();

  // the first view
  // content overlay (docs/ADMIN.md): published edits are in place before any section reads or splits its text
  if (window.__content) { await Promise.race([window.__content.ready, wait(1200)]); window.__content.sealed = true; }
  const readingAt = bare ? window.scrollY : 0;
  for (const name of FIRST_VIEW) initSection(name, await uiCode[name]);
  mark('hero');
  if (readingAt > 0) {                 // someone is reading further down: prepare with the page at the top, as always, and put it back
    window.scrollTo(0, 0);
    lazy.all();
    window.scrollTo(0, readingAt);
  } else if (deep || reduced) lazy.all(); // deep links and still pages are prepared in full before the curtain moves
  else lazy.start();

  // anything that can jump finishes them first (it only matters if a script is late)
  const JUMP_KEYS = new Set(['Tab', ' ', 'Spacebar', 'PageDown', 'PageUp', 'End', 'Home', 'ArrowDown', 'ArrowUp']);
  window.addEventListener('scroll', () => { if (!lazy.finished && phase !== 'boot') lazy.all(); }, { passive: true });
  window.addEventListener('keydown', (e) => { if (!lazy.finished && JUMP_KEYS.has(e.key)) lazy.all(); }, true);

  // in-page anchors
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href').slice(1);
    const el = id ? document.getElementById(id) : null;
    if (!el) return;
    e.preventDefault();
    lazy.all();
    app.emit('navigate', el);
    // The last sections may still be settling into their heights on the way there: if the target has moved, follow it.
    const y = app.anchorY(el);
    app.scrollTo(y, { onComplete: () => { const at = Math.min(app.anchorY(el), document.documentElement.scrollHeight - window.innerHeight); if (Math.abs(at - y) > 4 && Math.abs(window.scrollY - y) < 4) app.scrollTo(at, { duration: 0.5 }); } });
    if (el.id !== 'top') { try { history.replaceState(null, '', '#' + id); } catch (err) {} }
    const focusable = el.querySelector('h1, h2, [tabindex]') || el;
    if (focusable && !focusable.hasAttribute('tabindex')) focusable.setAttribute('tabindex', '-1');
    setTimeout(() => focusable && focusable.focus({ preventScroll: true }), reduced ? 0 : 900);
  });

  // The hero is set in three families. They are nearly always here long before the film is; if one is slow, the curtain
  // does not wait for it beyond FONT_CAP, and the page is measured again when it lands.
  await Promise.race([heroFonts, wait(Math.max(0, FONT_CAP - now()))]);
  if (document.fonts && document.fonts.status !== 'loaded' && document.fonts.addEventListener) {
    document.fonts.addEventListener('loadingdone', () => refreshWhenQuiet(), { once: true });
  }
  if ((deep || reduced) && !bare) await lazy.settled;
  // the film (not its shaders: the curtain's own wait below covers those), or the painted ground if it takes too long
  const inTime = Promise.race([filmBuilt, wait(Math.max(0, FILM_CAP - now())).then(giveUp)]);
  if (!bare) {                         // (a page that is being read already does not wait: the world appears in it when it is ready)
    await inTime;
    await Promise.race([lazy.settled, wait(EXTRA)]);
  }
  measureAll();

  // deep link: land on the section before the curtain drops
  if (hashEl && !readingAt) {
    const land = () => {
      const y = Math.min(app.anchorY(hashEl), document.documentElement.scrollHeight - window.innerHeight);
      if (Math.abs(window.scrollY - y) <= 1) return;
      app.scrollTo(y, { immediate: true });
      // (Lenis does nothing if it believes it is there already, which it does when the browser's own jump came right after ours)
      if (Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y, behavior: 'instant' });
    };
    land();
    // The browser may still nudge the page while the sections above settle (its scroll anchoring): stay on the heading
    // until the page has been open for a moment, or until the visitor moves.
    let until = Infinity;
    const stay = () => { if (now() < until) land(); else leave(); };
    const leave = () => { if (app.curtain !== 'open') return; gsap.ticker.remove(stay); MOVES.forEach((evt) => window.removeEventListener(evt, leave, true)); };
    const MOVES = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    MOVES.forEach((evt) => window.addEventListener(evt, leave, { capture: true, passive: true }));
    gsap.ticker.add(stay);
    app.on('navigate', leave).on('opened', () => { until = now() + 1500; });
  }
  if (jumpParam) app.scrollTo(Number(jumpParam), { immediate: true });

  // ---------- open ----------
  // If the film has not drawn in good time, stop waiting for the GPU's word and draw: the first frame then takes as
  // long as the compiler needs, as it always did. If even that does not come, the page opens without it.
  const overdue = wait(Math.max(1500, 7000 - now())).then(() => { if (app.film && !filmLive) { mark('programs-overdue'); filmLive = true; } return wait(1500); });
  if (!bare) await Promise.race([firstFramePromise, overdue]);
  // The opener has 0.9 s of its own before it needs the picture, so it starts as soon as the frames are submitted.
  // Without an opener (deep links, reduced motion) the page waits for the finished picture instead.
  if ((deep || reduced) && !bare && firstFrame.done) {
    await gpuDonePromise;
    if (app.film) await Promise.race([wholePromise, wait(params.has('skipintro') ? 30000 : EXTRA)]);
  }
  await wait(Math.max(0, MINIMUM_AT - now()));
  phase = 'opening';
  openAt = now();
  limit();
  app.started = true;
  if (params.has('t')) app.time = Number(params.get('t')) || 0;
  if (!app.film && !bare) { gpuDone(); whole(); }   // (bare: the film may still be on its way)
  if (deep || reduced || bare) whole();
  showFilm();
  mark('open');
  app.on('opened', () => { mark('opened'); phase = 'open'; });
  if (app.gate && curtainGone()) lift();
  app.emit('open', { deep: deep || curtainGone() });   // (never bring a curtain back that the visitor has seen go)
  // test hooks (ready: the opening has played, every section is initialised and measured, the world is complete and on screen)
  app.jump = (yy) => { lazy.all(); app.scrollTo(yy, { immediate: true }); ScrollTrigger.update(); };
  const ready = (ms) => setTimeout(() => Promise.all([lazy.settled, app.film ? new Promise((r) => app.on('built', r).on('nowebgl', r)) : null]).then(() => { window.__ready = true; }), ms);
  if (params.has('skipintro')) ready(300); else app.on('opened', () => ready(1600));
}

boot().catch((e) => {
  console.error(e);
  // never leave the visitor behind the curtain
  lift();
  root.classList.remove('anim');
  root.classList.add('opened', 'no-webgl', 'film-on');
  window.__ready = true;
  window.__error = String(e);
});
