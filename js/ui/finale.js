// #finale — the night island, its two beats of copy, the closing actions and the footer's motion switch
// (docs/BRIEF.md §5).
//
// Staged (the 3D world is there): two beats share the top of the frame.
//   star   the Telugu plaque with its pair of sparkles, the romanised name, one line
//   until  "Until February", the names, the date and place, the buttons: it stays to the end of the page
// The first comes up with its pin, complete. Half-way through the stop it makes way for the second in about a quarter
// of a second, whichever way the page moves, and that can be turned round at any point; the arriving pieces give a small pop.
// The footer slides over the foot of the pin in css alone: css/sections/finale.css lengthens the section by the footer's
// height (--foot-d, measured here), so the pin stays where it is and no script has to hold the copy in place.
// The frame handler reads nothing from the document, and does no work at all while another stop is on screen.
// Flow (no WebGL) and reduced motion: both beats stand in normal flow, complete.
import { play, SPRING, OUT } from './reveal.js';

const SWAP = 0.48, SLACK = 0.012;        // where the beats change places, in "hold" units, and how far back it takes to change again
const FADE_OUT = 0.1, FADE_IN = 0.18;   // seconds
const MESSAGE = 'Srinivas and Thapaswini are getting married on Sunday, 14 February 2027, at Samrajya Resorts, Nunna, Vijayawada. Here is the invitation:';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export function init(app) {
  const root = document.getElementById('finale');
  initActions(root);
  initMotionSwitch(app);
  if (!root || app.reduced) return;
  initBeats(app, root);
}

/* ------------------------------------------------------------------ the two beats */

/** The small pops of a beat that has just taken the stage. */
function flourish(name, el) {
  const one = (s) => el.querySelector(s), all = (s) => el.querySelectorAll(s);
  if (name === 'star') {
    play(one('.finale__te'), { scale: '0.9', rotate: '-5deg' }, { duration: 480 });
    play(one('.finale__pair'), { rotate: '-60deg' }, { duration: 600 });
    return;
  }
  play(all('.finale__word'), { translate: '0 0.14em' }, { duration: 520, stagger: 60 });
  play(all('.finale__name'), { translate: '0 0.3em' }, { duration: 480, delay: 60, stagger: 50, ease: OUT });
  play(one('.finale__weds'), { scale: '0.8', rotate: '-14deg' }, { duration: 600, delay: 80 });
  play(one('.finale__pill--date'), { scale: '0.88' }, { duration: 520, delay: 80, ease: SPRING });
  play(all('.finale__act'), { translate: '0 0.6rem' }, { duration: 480, delay: 90, stagger: 50 });
}

function initBeats(app, root) {
  const { gsap } = app;
  const beats = ['star', 'until'].map((name) => {
    const el = root.querySelector(`[data-beat="${name}"]`);
    return el && { name, el, level: name === 'star' ? 1 : 0, dir: 1, y: 0, was: '' };
  });
  if (!beats.every(Boolean)) return;
  let key = 0, near = false, staged = false;

  function paint(b) {
    const l = b.level, y = Math.round((b.y + (1 - l) * (1 - l) * 26 * b.dir) * 10) / 10;
    const now = `${l}|${y}`;
    if (now === b.was) return;
    b.was = now;
    b.el.style.opacity = l === 1 ? '' : l.toFixed(3);
    b.el.style.transform = y ? `translateY(${y}px)` : '';
  }
  const live = () => beats.forEach((b, i) => b.el.classList.toggle('is-live', near && i === key));
  const place = (k) => { key = k; beats.forEach((b, i) => { b.level = i === k ? 1 : 0; paint(b); }); live(); };

  const toFlow = () => {
    staged = false;
    near = false;
    root.classList.remove('is-staged');
    beats.forEach((b) => { b.level = 1; b.y = 0; paint(b); });
    live();
  };
  if (app.root.classList.contains('no-webgl')) return;
  staged = true;
  root.classList.add('is-staged');
  const foot = document.querySelector('.foot');
  if (foot) {
    root.parentElement.style.setProperty('--foot-d', `${foot.offsetHeight}px`);
    if (window.ResizeObserver) new ResizeObserver(() => root.parentElement.style.setProperty('--foot-d', `${foot.offsetHeight}px`)).observe(foot);
  }
  place(0);
  app.on('nowebgl', () => { if (staged) toFlow(); });

  const c = app.journey ? app.journey.chapters.find((ch) => ch.id === 'finale') : null;
  let last = gsap.ticker.time;
  app.on('frame', (sample) => {
    const dt = clamp(gsap.ticker.time - last, 0, 0.1);
    last = gsap.ticker.time;
    if (!staged || !c || !sample) return;
    const vh = Math.max(1, c.top + c.height - c.end);        // the journey's own measure of the screen
    const y = sample.y ?? sample.units * vh;
    const on = y > c.start - vh * 1.02;
    if (!on && !near) return;                                // another stop is on screen
    const h = (y - c.start) / Math.max(1, c.end - c.start);  // the journey's "hold", not clamped
    const k = h > SWAP + SLACK ? 1 : h < SWAP - SLACK ? 0 : key;
    if (on !== near) { near = on; place(k); }
    if (k !== key) {
      const dir = k ? 1 : -1;                                // the way out is upwards when the page moves down
      beats.forEach((b, i) => { if (b.level === 0 || b.level === 1) b.dir = i === k ? dir : -dir; });
      key = k;
      live();
      if (!app.paused) flourish(beats[k].name, beats[k].el);
    }
    beats.forEach((b, i) => {
      if (i !== key) b.level = clamp(b.level - dt / FADE_OUT);
      else if (b.level < 1 && beats[1 - i].level < 0.45) b.level = clamp(b.level + dt / FADE_IN);
      // a slow drift against the scroll while the beat holds
      const range = i ? [SWAP, 1] : [0, SWAP];
      b.y = 9 - 18 * clamp((h - range[0]) / (range[1] - range[0]));
      paint(b);
    });
  });

  // Keyboard: a button that takes focus before its beat has arrived brings the scroll to it.
  beats[1].el.addEventListener('focusin', () => {
    if (!staged || !app.journey || key === 1) return;
    app.scrollTo(app.journey.scrollFor('finale', 0.94));
  });
}

/* ------------------------------------------------------------------ the closing actions */

function legacyCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return !!ok;
  } catch (e) { return false; }
}

function initActions(root) {
  const copy = document.getElementById('share-link');
  const wa = document.getElementById('share-whatsapp');
  const actions = root ? root.querySelector('.finale__actions') : null;
  const status = root ? root.querySelector('.finale__status') : null;
  const pageUrl = () => location.href.split('#')[0];

  // Inside a frame the address belongs to the frame: it is not a link anyone could open, so nothing is shared from there.
  let framed = false;
  try { framed = window.self !== window.top; } catch (e) { framed = true; }
  if (framed) {
    [copy, wa].forEach((el) => { if (el) (el.closest('.finale__act') || el).hidden = true; });
    if (actions) actions.classList.add('is-solo');
    // "Back to the top" is then the only action: it stays in the frame on every screen (on phones it is otherwise in the footer)
    if (root) root.classList.add('is-framed');
    const foot = document.querySelector('.foot');
    if (foot) foot.classList.add('is-framed');
    return;
  }

  if (copy) {
    const label = copy.querySelector('[data-label]');
    if (label && label.children.length === 1) {
      const done = document.createElement('span');
      done.textContent = 'Link copied';
      done.setAttribute('aria-hidden', 'true');
      label.appendChild(done);
    }
    let timer = 0;
    copy.addEventListener('click', async () => {
      const url = pageUrl();
      let ok = false;
      try { await navigator.clipboard.writeText(url); ok = true; } catch (e) { ok = legacyCopy(url); if (ok) copy.focus({ preventScroll: true }); }
      clearTimeout(timer);
      copy.classList.toggle('is-done', ok);
      if (status) {
        status.classList.toggle('sr-only', ok);            // the button itself says "Link copied"; a hint appears only if copying failed
        status.textContent = ok ? 'Link copied' : 'Copy from the address bar';
      }
      timer = setTimeout(() => { copy.classList.remove('is-done'); if (status) status.textContent = ''; }, 2600);
    });
  }

  if (wa) {
    // the link is built when it is about to be used, from the address without its hash
    const build = () => { wa.href = 'https://wa.me/?text=' + encodeURIComponent(MESSAGE + ' ' + pageUrl()); };
    ['click', 'auxclick', 'contextmenu', 'focus', 'pointerenter', 'touchstart'].forEach((type) => wa.addEventListener(type, build, { passive: true }));
  }
}

/* ------------------------------------------------------------------ the footer's "Pause motion" switch */

function initMotionSwitch(app) {
  const btn = document.querySelector('.foot .foot__motion');
  if (!btn) return;
  if (app.reduced) { btn.hidden = true; return; }      // nothing is moving
  let changed = -1;
  const sync = (paused) => { changed = performance.now(); btn.setAttribute('aria-pressed', String(!!paused)); };
  btn.setAttribute('aria-pressed', String(!!app.paused));
  app.on('paused', sync);
  btn.addEventListener('click', () => {
    if (performance.now() - changed < 40) return;       // someone else has just handled this very click
    app.setPaused(!app.paused);
  });
}
