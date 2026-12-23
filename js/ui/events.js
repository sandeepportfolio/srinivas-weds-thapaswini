// The four event stops (#sangeet, #haldi, #wedding, #reception): the copy beside each island.
//
// Staged (the 3D world is there): the copy belongs to its pin. It is complete whenever any of it can be seen, comes in
// with the pin and leaves with it, in both directions, so there is nothing that could arrive late, flash or be cut short.
//   · while the pin slides in, the date, the title, the mood line and the tile close up on one another (the scroll is
//     the playhead), and they drift a few pixels against each other while the stop holds
//   · the first time a stop lands, its letters, day tiles and date give a little hop
// The wedding has five blocks in one place (the intro and four ritual captions) switched by WEDDING_BEATS: a caption
// gives way to the next in under a quarter of a second, and may be turned round at any point of that. The captions
// share one step chip whose numeral rolls, whose bar is the scroll's own playhead and whose tag flips.
// The frame handler reads nothing from the document (the scroll position comes with the frame's sample) and touches only
// the stops that are on screen.
// Flow (no WebGL): the painted panels of css/sections/events.css, every caption with its own chip.
// Reduced motion: nothing moves; the wedding's blocks simply swap.
import { WEDDING_BEATS } from '../lib/beats.js';
import { play, hop, SPRING, OUT } from './reveal.js';

const BEATS = ['intro', 'jeelakarra', 'mangalya', 'talambralu', 'saptapadi'];
const FADE_OUT = 0.09, FADE_IN = 0.15;   // seconds a block of the wedding takes to go and to come
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

/** One face of a rolling strip. The figure is drawn by CSS from data-v, so it is never part of what a visitor selects or copies. */
const face = (v) => { const n = make('span'); n.dataset.v = v; return n; };

/**
 * Set a Latin word letter by letter so the letters can arrive one at a time. The word itself stays in one
 * piece for assistive technology and for copying. Never used on Telugu.
 */
function prepChars(el) {
  if (el.querySelector('.event__chars') || el.lang === 'te' || el.closest('[lang="te"]')) return;
  const text = el.textContent.trim();
  if (!text) return;
  const row = make('span', 'event__chars');
  row.setAttribute('aria-hidden', 'true');
  text.split(/\s+/).forEach((word, i) => {                    // whole words wrap ("Meet &" / "Greet"), letters never do
    if (i) row.append(' ');
    const w = make('span', 'event__w');
    for (const ch of word) w.appendChild(make('span', 'event__ch', ch));
    row.appendChild(w);
  });
  // the parts that data-short leaves out are marked; CSS drops them where the title has one tight line (phones)
  const short = (el.dataset.short || '').split(/\s+/).filter(Boolean), bare = (t) => t.replace(/,$/, '');
  const parts = Array.from(row.children);
  if (short.length && short.every((t) => parts.some((w) => bare(w.textContent) === t))) {
    parts.forEach((w) => {
      if (!short.includes(bare(w.textContent))) w.classList.add('is-extra');
      else if (w.textContent.endsWith(',')) w.lastChild.classList.add('is-extra');
    });
  }
  el.textContent = '';
  el.append(make('span', 'sr-only', text), row);
  const title = el.closest('.event__title');
  if (title) title.classList.add('is-split');
}

/**
 * Letters set one by one lose the typeface's kerning (in Bricolage: "ee", "ed", "ec" and a few more). Measure
 * each pair in the live face and give it back as a margin in em, so the split title is the designed word
 * at every size. Reads first, writes after.
 */
function kernChars(words) {
  const jobs = [];
  words.flatMap((el) => Array.from(el.querySelectorAll('.event__w'))).forEach((w) => {
    const chars = Array.from(w.querySelectorAll('.event__ch'));
    if (chars.length < 2) return;
    const probe = (t) => { const p = make('span', '', t); p.style.cssText = 'position:absolute;left:0;top:0;white-space:pre;visibility:hidden;pointer-events:none'; w.appendChild(p); return p; };
    const solo = chars.map((c) => probe(c.textContent)), pair = chars.slice(1).map((c, i) => probe(chars[i].textContent + c.textContent));
    jobs.push({ w, chars, solo, pair });
  });
  jobs.forEach((j) => {
    const fs = parseFloat(getComputedStyle(j.w).fontSize) || 1;
    const one = j.solo.map((p) => p.getBoundingClientRect().width), two = j.pair.map((p) => p.getBoundingClientRect().width);
    j.kern = two.map((v, i) => (v - one[i] - one[i + 1]) / fs);
  });
  jobs.forEach((j) => {
    j.solo.concat(j.pair).forEach((p) => p.remove());
    j.kern.forEach((k, i) => { j.chars[i + 1].style.marginLeft = Math.abs(k) > 0.0008 ? `${k.toFixed(4)}em` : ''; });
  });
}

/**
 * One chip row for all four captions: "n of 4" with a numeral that rolls, a four-part bar and the tag.
 * It is a picture of what each caption's own row already says, so it is hidden from assistive technology.
 */
function buildChip(stop) {
  const box = stop.el.querySelector('.rituals');
  const items = stop.blocks.slice(1);
  if (!box || !items.length) return null;
  const n = items.length;
  const el = make('p', 'ritual__meta rituals__meta');
  el.setAttribute('aria-hidden', 'true');
  const step = make('span', 'ritual__step nums'), count = make('span'), roll = make('b', 'event__roll'), strip = make('span', 'event__roll-strip'), bar = make('i', 'ritual__bar');
  items.forEach((b, i) => strip.appendChild(face(String(i + 1))));
  roll.appendChild(strip);
  count.append(roll, ` of ${n}`);
  const fills = items.map(() => { const seg = make('i'), fill = make('b'); fill.style.transform = 'translateX(-104%)'; seg.appendChild(fill); bar.appendChild(seg); return fill; });
  step.append(count, bar);
  const tags = make('span', 'rituals__tags');
  const tagEls = items.map((b) => { const src = b.el.querySelector('.ritual__tag'); const t = make('span', 'ritual__tag', src ? src.textContent : ''); tags.appendChild(t); return t; });
  el.append(step, tags);
  box.prepend(el);
  box.classList.add('has-chip');
  return { el, box, strip, tagEls, fills, n, at: 0, fill: fills.map(() => 0), level: 0, dir: 1 };
}

/** Which of the wedding's five blocks owns hold h (0..1 across the pinned scene). */
function keyForHold(h) {
  for (let i = 0; i < BEATS.length - 1; i++) {
    if (h < (WEDDING_BEATS[BEATS[i]][1] + WEDDING_BEATS[BEATS[i + 1]][0]) / 2) return i;
  }
  return BEATS.length - 1;
}

/** Did this focus come from the keyboard? (Older engines: assume so.) */
function byKeyboard(el) {
  try { return el.matches(':focus-visible'); } catch (e) { return true; }
}

export function init(app) {
  const { gsap, reduced, root } = app;
  const els = Array.from(document.querySelectorAll('.event'));
  if (!els.length) return;

  const mqPortrait = window.matchMedia('(max-aspect-ratio: 85/100)');
  let staged = !root.classList.contains('no-webgl');

  // ---------- describe every stop ----------
  const stops = els.map((el) => {
    const dir = el.dataset.subject === 'left' ? -1 : 1;      // +1: copy on the left, island on the right
    const blocks = [];
    const copy = el.querySelector('.event__copy');
    if (copy) blocks.push({ el: copy, level: 1, dir: 1 });
    el.querySelectorAll('.ritual').forEach((li) => blocks.push({ el: li, beat: li.dataset.beat, level: 0, dir: 1 }));
    return { el, id: el.dataset.chapter, dir, blocks, key: 0, wedding: blocks.length > 1, chip: null, near: false, greeted: false };
  });

  // ---------- reduced motion: everything is simply there; only the wedding has to swap its five blocks ----------
  if (reduced) {
    const tight = Array.from(document.querySelectorAll('.event .event__word[data-short]'));   // (set in parts only so phones can use its short form)
    tight.forEach(prepChars);
    kernChars(tight);
    const wedding = stops.find((s) => s.wedding);
    if (!wedding || !staged) return;
    wedding.el.classList.add('is-staged', 'is-on');
    let shown = -1;
    const swap = (key) => {
      if (key === shown) return;
      shown = key;
      wedding.blocks.forEach((b, i) => { b.el.classList.toggle('is-live', i === key); b.el.style.opacity = i === key ? '1' : '0'; });
    };
    swap(0);
    const order = stops.map((s) => s.id);
    app.on('frame', (s) => {                                  // the film is held still, the page still scrolls
      if (!staged) return;
      if (s.id === wedding.id) swap(keyForHold(s.hold));
      else if (order.includes(s.id)) swap(order.indexOf(s.id) < order.indexOf(wedding.id) ? 0 : BEATS.length - 1);
    });
    // keyboard: the calendar and map links live in the intro; focusing one while a caption is showing brings the intro back
    wedding.el.querySelectorAll('.event__copy a').forEach((link) => link.addEventListener('focus', () => {
      if (!staged || shown === 0 || !byKeyboard(link)) return;
      swap(0);
      app.scrollTo(app.anchorY(wedding.el));
    }));
    app.on('nowebgl', () => {
      staged = false;
      wedding.el.classList.remove('is-staged', 'is-on');
      wedding.blocks.forEach((b) => { b.el.classList.remove('is-live'); b.el.style.opacity = ''; });
    });
    return;
  }

  // ---------- prepare the markup ----------
  const words = Array.from(document.querySelectorAll('.event .event__the, .event .event__word'));
  words.forEach(prepChars);
  kernChars(words);
  // if the display face is still on its way, the pairs were measured in the fallback: measure again when it lands
  if (document.fonts && document.fonts.status !== 'loaded' && document.fonts.ready) document.fonts.ready.then(() => kernChars(words));

  // ---------- the pieces that move ----------
  const dpr = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)));
  const snap = (v) => Math.round(v * dpr) / dpr;             // whole device pixels keep the type crisp
  /** A setter that writes only what has changed. */
  const mover = (el) => {
    let was = 'none';
    return (x, y) => { const t = x || y ? `translate(${snap(x)}px, ${snap(y)}px)` : 'none'; if (t !== was) { was = t; el.style.transform = t; } };
  };
  stops.forEach((stop) => stop.blocks.forEach((b, i) => {
    // [move, drift while the stop holds, how far it still has to come while the pin arrives, how far it runs ahead as the pin leaves]
    const parts = i ? [['.ritual__names', 5, 0, 0]] : [['.event__meta', 16, 0, 46], ['.event__title', 11, 26, 26], ['.event__mood', 6, 58, 12], ['.event__cards', 2, 84, 0]];
    b.parts = parts.map(([sel, ...f]) => { const el = b.el.querySelector(sel); return el && { move: mover(el), f, slides: sel === '.event__title' || i > 0 }; }).filter(Boolean);
  }));

  function drift(stop, hold, off, vh) {
    const b = stop.blocks[stop.key];
    const amp = mqPortrait.matches ? 0.35 : clamp(vh / 900, 0.4, 1);   // short screens have tighter gaps: less travel
    let k;
    if (stop.key === 0) k = stop.wedding ? clamp(hold / WEDDING_BEATS.intro[1]) * 2 - 1 : hold * 2 - 1;
    else {
      const [a, z] = WEDDING_BEATS[b.beat];
      k = clamp((hold - a) / (z - a)) * 2 - 1;
    }
    const come = off < 0 ? off * off * vh / 844 : 0, go = off > 0 ? off * off * vh / 844 : 0;
    b.parts.forEach(({ move, f, slides }) => move(slides ? k * 8 * amp * stop.dir : 0, -k * f[0] * amp + come * f[1] - go * f[2]));
  }

  // ---------- the wedding's five blocks ----------
  /** The chip shows caption k (1..4): the numeral rolls and the tag flips (css transitions; at once while the chip is out of sight). */
  function chipTo(c, k) {
    if (k === c.at) return;
    c.at = k;
    c.el.classList.toggle('is-still', c.level === 0);
    c.strip.style.transform = `translateY(${(-100 * (k - 1)) / c.n}%)`;
    c.tagEls.forEach((t, i) => t.classList.toggle('is-now', i === k - 1));
    c.fills.forEach((f, i) => f.parentNode.classList.toggle('is-now', i === k - 1));
  }
  /** The bar is the scroll's playhead: finished captions are full, the current one fills from a fifth, the rest wait. Eased a little so jumps read as motion. */
  function scrub(stop, hold, instant) {
    const c = stop.chip, cur = stop.key - 1;
    for (let i = 0; i < c.n; i++) {
      let to = 0;
      if (i < cur) to = 1;
      else if (i === cur) { const [a, z] = WEDDING_BEATS[BEATS[i + 1]]; to = 0.2 + 0.8 * clamp((hold - a) / (z - a)); }
      let v = c.fill[i];
      if (v === to) continue;
      v = instant || Math.abs(to - v) < 0.004 ? to : v + (to - v) * 0.2;
      c.fill[i] = v;
      c.fills[i].style.transform = `translateX(${(-104 * (1 - v)).toFixed(2)}%)`;   // (a hair past empty: no sliver at the rounded end)
    }
  }
  /** One step of a block towards being there (1) or not (0). The way out is upwards when the page moves down. */
  function fade(b, on, dir, dt, room) {
    const to = on ? 1 : 0;
    if (b.level === to) return;
    if (b.level === 0 || b.level === 1) b.dir = on ? dir : -dir;
    if (on && !room) return;                                  // the block before it is still in the way
    b.level = clamp(b.level + (on ? dt / FADE_IN : -dt / FADE_OUT));
    paint(b);
  }
  function paint(b) {
    const l = b.level, s = b.el.style;
    s.opacity = l === 1 ? '' : l.toFixed(3);
    s.transform = l === 1 || l === 0 ? '' : `translateY(${((1 - l) * (1 - l) * 26 * b.dir).toFixed(1)}px)`;
  }
  const setKey = (stop, key) => {
    stop.key = key;
    stop.blocks.forEach((b, i) => b.el.classList.toggle('is-live', i === key));
  };
  /** Put the wedding straight into the state that belongs to `key`. */
  const place = (stop, key) => {
    setKey(stop, key);
    stop.blocks.forEach((b, i) => { b.level = i === key ? 1 : 0; paint(b); });
    const c = stop.chip;
    if (c) { c.level = 0; if (key) chipTo(c, key); c.level = key ? 1 : 0; paint(c); }
  };
  function wedding(stop, hold, dt) {
    const key = keyForHold(hold), c = stop.chip;
    if (key !== stop.key) {
      const dir = key > stop.key ? 1 : -1, b = stop.blocks[key];
      if (key) {
        play(b.el.querySelector('.ritual__te'), { scale: '0.92' }, { duration: 420, ease: SPRING });
        play(b.el.querySelector('.ritual__text'), { translate: `0 ${10 * dir}px` }, { duration: 420, ease: OUT });
      }
      setKey(stop, key);
      stop.way = dir;
    }
    const others = stop.blocks.reduce((m, b, i) => (i === key ? m : Math.max(m, b.level)), 0);
    stop.blocks.forEach((b, i) => fade(b, i === key, stop.way || 1, dt, others < 0.45));
    if (!c) return;
    if (key) chipTo(c, key);
    fade(c, key > 0, stop.way || 1, dt, key === 0 || stop.blocks[0].level < 0.45);
    if (c.level > 0) c.el.classList.remove('is-still');
    scrub(stop, hold, c.level === 0);
  }

  /** The first time a stop lands: its letters, today's tile and the date give a little hop. Nothing is hidden before it. */
  function greet(stop) {
    stop.greeted = true;
    if (app.paused) return;
    const copy = stop.blocks[0].el;
    hop(copy.querySelectorAll('.event__ch'), '-0.12em', { duration: 520, stagger: 26, turn: 3 });
    hop(copy.querySelectorAll('.event__tiles > i'), '-0.45rem', { delay: 80, stagger: 80 });
    play(copy.querySelector('.event__date'), { scale: '0.9' }, { duration: 520 });
    play(copy.querySelector('.event__cta'), { scale: '0.92' }, { duration: 520, delay: 60 });
  }

  // ---------- the screen's edges (js/engine/edges.js) ----------
  // data-edge-top / data-edge-bottom are a stop on a phone: the island's ground above, the wash behind the copy below.
  // While the pin arrives the ground is still at the foot of the screen, and on wide screens the wash stands at the side:
  // then both edges are the ground, which is brighter at the foot of the picture than at its head (sampled from the finished frames).
  const FOOT = { sangeet: '#bb1483', haldi: '#e2a146', wedding: '#e1602c', reception: '#039388' };
  const edges = (stop, washed) => {
    washed = washed && mqPortrait.matches;
    if (washed === stop.washed) return;
    stop.washed = washed;
    if (washed) window.__site?.edges?.(null, null, stop.el);
    else window.__site?.edges?.(stop.el.dataset.edgeTop, FOOT[stop.id], stop.el);
  };
  const FLOW_TOP = { sangeet: '#c0288a', haldi: '#ffa82b', wedding: '#ff5a36', reception: '#12948a' };   // the painted panels' first colour on phones (events.css, flow mode)

  // ---------- flow mode (no WebGL): the painted panels, everything in place ----------
  const toFlow = () => {
    stops.forEach((stop) => {
      stop.el.classList.remove('is-staged', 'is-on');
      stop.el.dataset.edgeTop = FLOW_TOP[stop.id];
      stop.el.dataset.edgeBottom = getComputedStyle(stop.el).getPropertyValue('--bg').trim();
      window.__site?.edges?.(null, null, stop.el);
      const c = stop.chip;
      if (c) {                                                // every caption gets its own chip back
        c.el.remove();
        c.box.classList.remove('has-chip');
        stop.chip = null;
      }
      stop.blocks.forEach((b) => {
        b.level = 1;
        paint(b);
        b.el.classList.remove('is-live');
        b.parts.forEach(({ move }) => move(0, 0));
      });
    });
  };

  // ---------- staged mode ----------
  const chapters = (app.journey && app.journey.chapters) || [];
  stops.forEach((stop) => { stop.ch = chapters.find((c) => c.id === stop.id) || null; });
  if (staged) {
    stops.forEach((stop) => {
      if (stop.wedding) stop.chip = buildChip(stop);
      stop.el.classList.add('is-staged');
      place(stop, 0);
      edges(stop, false);
    });
  } else toFlow();

  let last = gsap.ticker.time;
  app.on('frame', (s) => {
    const dt = clamp(gsap.ticker.time - last, 0, 0.1);
    last = gsap.ticker.time;
    if (!staged) return;
    const y = s.y ?? window.scrollY;
    for (const stop of stops) {
      const c = stop.ch;
      if (!c) continue;
      const vh = Math.max(1, c.top + c.height - c.end);       // the pin's height, as the journey measured it
      const off = y < c.start ? (y - c.start) / vh : y > c.end ? (y - c.end) / vh : 0;   // -1..0 the pin slides in · 0 it holds · 0..1 it slides out
      const near = off > -1.02 && off < 1.02;
      if (!near && !stop.near) continue;
      const hold = clamp((y - c.start) / Math.max(1, c.end - c.start));
      if (near !== stop.near) {
        stop.near = near;
        stop.el.classList.toggle('is-on', near);              // its idle loops and its layers exist only while it can be seen
        if (stop.wedding) { place(stop, keyForHold(hold)); if (stop.chip) scrub(stop, hold, true); }
      } else if (stop.wedding) wedding(stop, hold, dt);
      drift(stop, hold, off, vh);
      edges(stop, off > -0.5);
      if (!stop.greeted && off > -0.24 && off < 0.5 && stop.key === 0) greet(stop);
    }
  });

  // the world can go away mid-visit (context lost): fall back to the painted panels
  app.on('nowebgl', () => { if (staged) { staged = false; toFlow(); } });
  if (mqPortrait.addEventListener) mqPortrait.addEventListener('change', () => { if (staged) stops.forEach((stop) => { const w = stop.washed; stop.washed = null; edges(stop, w); }); });

  // keyboard: a calendar or map link that is focused while its stop is off stage brings the stop on
  stops.forEach((stop) => {
    stop.el.querySelectorAll('.event__copy a').forEach((link) => link.addEventListener('focus', () => {
      if (!staged || !byKeyboard(link)) return;
      const c = stop.ch, y = window.scrollY;
      if (stop.key === 0 && c && y > c.start - 4 && y < c.end) return;
      app.scrollTo(app.anchorY(stop.el));
    }));
  });
}
