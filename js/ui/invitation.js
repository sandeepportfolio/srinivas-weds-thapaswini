// #invitation — the cream page after the hero island (docs/BRIEF.md §5).
//
// 1. The countdown to the muhurtham (2:01 am IST in the night of Sunday 14 February 2027, which is
//    02:01 on the 15th by the calendar), with states for the hours of the wedding itself and after. Each digit sits in its own window and rolls when it changes.
// 2. The movement (js/ui/reveal.js explains its one rule: the page is complete from the start, and nothing readable is
//    ever hidden): blocks rise a little as they come on screen, the names land on their chips, the couple's two halves
//    slide together as you scroll and stay joined, the marquee bands drift with the scroll, the countdown tiles settle,
//    and each little island drops onto its shadow. The endless loops rest while their block is away from the screen.
import { stage, play, watch, restOffscreen, OUT } from './reveal.js';

export function init(app) {
  const root = document.getElementById('invitation');
  if (!root) return;
  initCountdown(app, root);
  if (app.reduced) return; // everything is simply visible and still
  initMotion(app, root);
}

/* ------------------------------------------------------------------ countdown */

function initCountdown(app, root) {
  const el = root.querySelector('#countdown');
  if (!el) return;
  const { gsap } = app;
  const moved = Date.parse(window.__content?.data?.settings?.countdown);   // admin override (docs/ADMIN.md)
  const target = Number.isFinite(moved) ? moved : Date.parse(el.dataset.target);
  const end = Number.isFinite(moved) ? moved + 2 * 86400000 : Date.parse(el.dataset.end);
  const label = el.querySelector('[data-countdown-label]');
  const grid = el.querySelector('[data-countdown-grid]');
  const note = el.querySelector('.countdown__note');
  const pad = (n) => String(n).padStart(2, '0');

  // digits roll only while the tiles are on screen and motion is welcome
  let onScreen = false;
  const lively = () => onScreen && !app.reduced && !app.paused && !document.hidden;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => { onScreen = entries[entries.length - 1].isIntersecting; }).observe(el);
  }

  const digit = (ch) => { const d = document.createElement('span'); d.className = 'roll__d'; d.textContent = ch; return d; };

  /** Turn a <dd> into a row of one-digit windows. Returns set(string). */
  function roller(dd) {
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    const view = document.createElement('span');
    view.className = 'roll';
    view.setAttribute('aria-hidden', 'true');
    dd.textContent = '';
    dd.append(sr, view);
    const cols = [];
    let shown = '';
    return (str) => {
      if (str === shown) return;
      const roll = shown !== '' && lively();
      shown = str;
      sr.textContent = str;
      dd.dataset.len = String(str.length);
      while (cols.length > str.length) cols.shift().remove();
      while (cols.length < str.length) {
        const c = document.createElement('span');
        c.className = 'roll__col';
        c.append(digit(''));
        view.prepend(c);
        cols.unshift(c);
      }
      cols.forEach((c, i) => {
        const cur = c.lastElementChild;
        const ch = str[i];
        if (cur.textContent === ch) return;
        if (!roll) {
          // swap the numeral in place; anything still rolling out is dropped
          Array.from(c.children).slice(0, -1).forEach((old) => { gsap.killTweensOf(old); old.remove(); });
          cur.textContent = ch;
          return;
        }
        const next = digit(ch);
        cur.classList.add('is-out');
        c.append(next);
        // old and new travel together, like one strip of numerals behind a window
        gsap.to(cur, { yPercent: -100, duration: 0.55, ease: 'back.out(1.7)', overwrite: true, onComplete: () => cur.remove() });
        gsap.fromTo(next, { yPercent: 100 }, { yPercent: 0, duration: 0.55, ease: 'back.out(1.7)', overwrite: true, clearProps: 'transform' });
      });
    };
  }

  const set = {};
  el.querySelectorAll('[data-unit]').forEach((dd) => { set[dd.dataset.unit] = roller(dd); });
  const put = (k, v) => { if (set[k]) set[k](v); };

  function tick() {
    const now = Date.now();
    const left = target - now;
    if (left > 0) {
      const s = Math.floor(left / 1000);
      put('days', String(Math.floor(s / 86400)));
      put('hours', pad(Math.floor((s % 86400) / 3600)));
      put('minutes', pad(Math.floor((s % 3600) / 60)));
      put('seconds', pad(s % 60));
      return true;
    }
    const after = now >= end;
    const message = now < target + 3 * 3600000 ? 'It is the muhurtham' : after ? 'Married on the night of 14 February 2027' : 'Just married';
    if (label) label.textContent = message;
    el.setAttribute('aria-label', message);   // the group no longer counts anything
    if (grid) grid.hidden = true;
    if (note) note.hidden = true;
    el.classList.add('is-done');
    el.classList.toggle('is-after', after);
    return false;
  }

  if (tick()) {
    const id = setInterval(() => { if (!tick()) clearInterval(id); }, 250);
  }
}

/* ------------------------------------------------------------------ motion */

function initMotion(app, root) {
  const { gsap, ScrollTrigger } = app;
  const q = (k) => root.querySelector(`[data-inv="${k}"]`);
  const qa = (sel, el = root) => Array.from(el.querySelectorAll(sel));
  restOffscreen(root, '.inv-marquee, .inv-note, .inv-couple__amp, .day', 'inv-rest');

  /* ---- 1 · heading: the tag is slapped on, the Telugu settles a whole line at a time ---- */
  stage(app, q('head'), [
    [q('tag'), { rotate: '-14deg', scale: '0.86' }],
    [qa('span', q('te')), { translate: '0 0.2em' }, { duration: 700, stagger: 70 }],
    [q('gloss'), { translate: '0 18px' }, { duration: 600, delay: 120, ease: OUT }],
  ]);

  /* ---- 1 · the invitation: the sentence rises, the names land on their chips, the highlighter swipes under the date ---- */
  const text = q('text');
  stage(app, q('kicker'), [[q('kicker'), { translate: '0 22px' }, { ease: OUT, duration: 600 }]]);
  if (text) {
    stage(app, text, [
      [text, { translate: '0 26px' }, { ease: OUT, duration: 650 }],
      [qa('.inv-chip', text), { scale: '0.86', rotate: '7deg' }, { duration: 620, stagger: 90 }],
    ]);
    qa('.inv-say__mark', text).forEach((m) => watch(m, () => {
      if (app.paused || !m.animate) return;
      try { m.animate([{ transform: 'scaleX(0.12)' }, { transform: 'scaleX(1)' }], { duration: 550, easing: OUT, pseudoElement: '::before' }); } catch (e) { /* it simply stands there */ }
    }));
  }
  stage(app, q('more'), [[q('more'), { translate: '0 22px' }, { ease: OUT, duration: 600 }]]);

  /* ---- 2 · the couple: two halves on rails. Scroll is the playhead until they meet; from then on they stay joined, and
     the ampersand gives a turn on the seam ---- */
  const couple = q('couple'), groom = q('groom'), bride = q('bride'), amp = q('amp');
  if (couple && groom && bride) {
    // the way they come is short enough on every screen for the names to stay whole
    const slide = gsap.timeline({ paused: true, defaults: { ease: 'power1.out', duration: 1 } })
      .fromTo(groom, { xPercent: -9, rotation: -2.6 }, { xPercent: 0, rotation: 0 }, 0)
      .fromTo(bride, { xPercent: 9, rotation: 2.6 }, { xPercent: 0, rotation: 0 }, 0);
    let joined = false;
    let st = null;
    const join = () => {
      if (joined) return;
      joined = true;
      if (st) st.kill();
      gsap.to(slide, { progress: 1, duration: 0.2, ease: 'power2.out', overwrite: true, onComplete: () => { slide.kill(); gsap.set([groom, bride], { clearProps: 'transform,translate,rotate,scale' }); } });
      if (!app.paused) play(amp, { rotate: '-180deg', scale: '0.8' }, { duration: 700 });
    };
    const follow = (p) => {
      if (joined) return;
      if (p >= 0.999) join();
      else slide.progress(p);
    };
    st = ScrollTrigger.create({
      trigger: couple, start: 'top 100%', end: 'top 68%',
      onUpdate: (self) => follow(self.progress),
      onRefresh: (self) => follow(self.progress),
      onLeave: join,
    });
    if (joined) st.kill(); else follow(st.progress);
    stage(app, q('note'), [[q('note'), { rotate: '9deg', scale: '0.88' }, { duration: 650 }]]);
  }

  /* ---- 3 · marquee: the lines rush in from opposite sides, then drift with the scroll ---- */
  const marquee = q('marquee'), rails = qa('[data-inv="rail"]');
  if (marquee && rails.length) {
    stage(app, marquee, rails.map((rail) => [rail, { translate: '-22vw 0' }, { duration: 1100, ease: OUT }]));   // (longer than the screen at every point)
    rails.forEach((rail, i) => {
      const far = () => -0.2 * window.innerWidth;
      gsap.fromTo(rail, { x: i % 2 ? far : 0 }, {
        x: i % 2 ? 0 : far, ease: 'none',
        scrollTrigger: { trigger: marquee, start: 'top bottom', end: 'bottom top', scrub: 0.4, invalidateOnRefresh: true },
      });
    });
  }

  /* ---- 4 · countdown: the tiles settle one after the other; their numerals are right from the first moment ---- */
  const countdown = root.querySelector('#countdown');
  if (countdown) {
    stage(app, countdown, [[countdown.querySelector('[data-inv="count-intro"]'), { translate: '0 24px' }, { ease: OUT, duration: 600 }]]);
    qa('.countdown__tile', countdown).forEach((tile, i) => stage(app, tile, [[tile, { transform: `translateY(32px) rotate(${[-5, 4, -4, 5][i % 4]}deg)` }, { duration: 600, delay: (i % 2) * 60 }]]));
  }

  /* ---- 5 · the days: each island drops the last bit of its way, and its date hops as it lands ---- */
  stage(app, q('days-title'), [[[q('days-title'), q('days-meta')], { translate: '0 24px' }, { ease: OUT, duration: 600, stagger: 60 }]]);
  qa('.day').forEach((el, i) => stage(app, el, [
    [el.querySelector('.day__drop'), { transform: 'translateY(-22px) scale(0.93)' }, { duration: 640, delay: (i % 2) * 80 }],
    [el.querySelector('.day__numwrap'), { transform: 'translateY(-10px) scale(0.95)' }, { duration: 560, delay: 140 + (i % 2) * 80 }],
    [el.querySelector('.day__text'), { translate: '0 16px' }, { duration: 600, ease: OUT, delay: (i % 2) * 80 }],
  ]));
  stage(app, root.querySelector('.inv-venue'), [[root.querySelector('.inv-venue'), { transform: 'translateY(30px) rotate(-1deg)' }, { duration: 600 }]]);
}
