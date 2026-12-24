// The opening: the tera (curtain) waits for the guest's tap, falls away, the names rise, the lotus opens behind them.
const WAITING = { flame: 1.5 };        // the size of the flame over the button
export function init(app) {
  const { gsap, reduced, root } = app;
  const one = (k) => document.querySelector(`[data-hero="${k}"]`);
  const names = Array.from(document.querySelectorAll('[data-hero="name"]'));
  const many = (k) => Array.from(document.querySelectorAll(`[data-hero="${k}"]`));
  const weds = one('weds'), blessing = one('blessing'), num = one('num'), spanTitle = one('span-title'), track = one('track'), cta = one('cta'), copy = one('copy');
  const whenLines = many('when-line'), marks = many('mark');
  const opener = document.getElementById('opener');
  const soft = [blessing, spanTitle].filter(Boolean);
  const lines = [...names, weds, ...soft, num, ...whenLines, ...marks, track, cta].filter(Boolean);       // all that rises when the panels part

  if (!reduced && !app.bare) {           // (bare: the curtain is gone already and the visitor is reading this copy)
    gsap.set(names, { yPercent: 118 });
    gsap.set(weds, { autoAlpha: 0, scale: 0.2, rotate: -45, transformOrigin: '50% 60%' });
    gsap.set(soft, { autoAlpha: 0, y: 18 });
    gsap.set(num, { autoAlpha: 0, scale: 0.3, rotate: -14, transformOrigin: '30% 80%' });
    gsap.set(whenLines, { autoAlpha: 0, x: -22 });
    gsap.set(track, { autoAlpha: 0 });
    gsap.set(marks, { autoAlpha: 0, y: 14 });
    gsap.set(cta, { autoAlpha: 0, scale: 0.6, y: 10 });
  }

  // The end of the opening, however it came about. The keyboard and the screen reader go on in the page.
  let over = false;
  const finish = () => {
    if (over) return;
    over = true;
    const at = document.activeElement;
    const lost = app.gate && opener && (!at || at === document.body || opener.contains(at));
    root.classList.add('opened');
    if (opener) opener.remove();
    if (lost) enterPage();
    app.emit('opened');
    try { sessionStorage.setItem('st-opened', '1'); } catch (e) {}
  };
  /** The opening has been asked for: whatever happens to its animation, the curtain goes. This runs on a clock of its own. */
  const insist = () => {
    if (over) return;
    if (document.hidden) { document.addEventListener('visibilitychange', () => setTimeout(insist, 1500), { once: true }); return; }   // (no frames there: it goes on when the guest is back)
    gsap.killTweensOf(lines);
    gsap.set(lines, { clearProps: 'all' });
    app.started = true;
    app.emit('part');
    finish();
  };
  // The stylesheet's failsafe has dropped the curtain in front of a copy that is still waiting to rise: it is shown at once.
  if (opener && !app.bare) opener.addEventListener('animationend', (e) => { if (e.target === opener) insist(); });
  const part = (k) => opener && opener.querySelector(`[data-opener="${k}"]`);
  const HURRY = ['pointerdown', 'keydown', 'wheel', 'touchmove'];

  app.on('open', ({ deep }) => {
    const gated = app.curtain !== 'open' && !!opener;       // it waits for the guest's tap (js/main.js: app.gate)
    const plain = reduced || deep || !opener;               // no sweep: the curtain simply goes
    const leave = () => {
      if (gated) { app.started = true; app.emit('part'); }
      if (!opener) { finish(); return; }
      const clear = gated && !reduced ? 0.18 : 0;           // the button, the flame and the letters first, so that only plain colour dissolves over the section
      if (clear) {
        const letters = part('letters');
        letters.style.animation = 'none';                   // (it holds them where it left them)
        gsap.fromTo([part('mark'), letters], { opacity: 1 }, { opacity: 0, duration: clear, ease: 'none' });
      }
      gsap.to(opener, { autoAlpha: 0, duration: reduced ? 0.01 : 0.6, delay: clear, ease: 'power2.out', onComplete: finish });
    };
    if (plain) {
      gsap.set(lines, { clearProps: 'all' });
      if (!gated) { leave(); return; }
    }
    const mark = part('mark'), muggu = part('muggu'), line = part('line'), flame = part('flame'), glow = part('glow'), letters = part('letters');

    // hold the film at its first frame until the silk starts to part
    app.started = false;
    // The stylesheet's failsafe stays on until the button is there, with time enough for the wait below (none if it parts by itself).
    // It is counted on its own clock, which stands still while the page is out of sight (src/index.html).
    if (gated) opener.style.animationDelay = `${Math.round((opener.getAnimations?.()[0]?.currentTime ?? performance.now()) + 15000)}ms`; else opener.style.animation = 'none';

    if (reduced) {                        // the same picture, without the movement
      gsap.set([muggu, line], { autoAlpha: 0 });
      gsap.set(flame, { scale: WAITING.flame });
      gsap.set(glow, { opacity: 1 });
      offer(leave);
      return;
    }

    const drawn = getComputedStyle(line).strokeDashoffset;
    line.style.animation = 'none';
    gsap.set(line, { strokeDashoffset: drawn });

    // line the opener's flame up with the flame in the lotus, pixel for pixel
    const aim = () => {
      const to = { x: 0, y: 0, scale: 1 };
      const target = app.film && app.film.modules[0] && app.film.modules[0].flame;
      if (target && app.project && !deep) {
        const base = app.project(target.base), tip = app.project(target.tip);
        const r = mark.getBoundingClientRect();
        if (base && tip && base.visible) {
          to.x = base.x - (r.left + r.width / 2);
          to.y = base.y - (r.top + r.height / 2);
          to.scale = Math.max(0.35, Math.min(2.2, Math.abs(base.y - tip.y) / (r.height * 0.44 * 0.86)));
        }
      }
      return to;
    };

    // Two timelines. `intro` gathers the muggu into the flame; `rest` parts the panels on the world and brings the copy in.
    // The panels may part 0.88 s after the intro began, and not before the page is complete (app.filmOn, event 'film-on':
    // js/main.js): until then the flame stays lit and breathes. At that moment the curtain offers its button, and parts on
    // the guest's tap: the flame has gathered in the middle, over the button, and goes out as the panels leave.
    // With ?autoopen it parts by itself there: the flame gathers in the lotus at once, and the two timelines run as one.
    const PART = 0.88;
    const intro = gsap.timeline({ defaults: { ease: 'expo.out' } });
    const rest = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
    const first = gated ? { x: 0, y: 0, scale: WAITING.flame } : aim();
    let due = false, ready = false, overdue = false;
    const sweep = () => {
      app.emit('part');
      if (gated) {
        letters.style.animation = 'none';                   // (it holds them where it left them)
        gsap.set(letters, { autoAlpha: 1 });
        rest.to(letters, { autoAlpha: 0, y: 8, duration: 0.25, ease: 'power2.in' }, 0);
        rest.play();
        setTimeout(() => HURRY.forEach((evt) => window.addEventListener(evt, hurry, { once: true, passive: true, capture: true })), 0);   // (not the tap that opened it)
        return;
      }
      rest.timeScale(intro.timeScale()).play();
      if (intro.isActive()) rest.time(Math.max(0, intro.time() - PART));   // on time: stay in step with the intro to the frame
    };
    const partNow = () => {
      if (ready || !due) return;
      if (!(app.filmOn || overdue || deep)) { opener.classList.add('is-waiting'); return; }
      ready = true;
      if (!gated) { sweep(); return; }
      unhurry();
      opener.classList.add('is-waiting');
      offer(deep ? leave : sweep);
    };
    app.on('film-on', partNow);
    intro.to(line, { strokeDashoffset: 0, duration: 0.26, ease: 'power2.out' }, 0)
      .to(muggu, { scale: 0, rotate: 135, duration: 0.56, ease: 'expo.in', transformOrigin: '50% 50%' }, 0.16)
      .to(mark, { x: first.x, y: first.y, duration: 0.56, ease: 'power2.inOut' }, 0.16)
      .to(glow, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.6)
      .fromTo(flame, { scale: 0 }, { scale: first.scale, duration: 0.45, ease: 'back.out(2.2)' }, 0.62)
      .call(() => { due = true; partNow(); gsap.delayedCall(10, () => { overdue = true; partNow(); }); }, null, PART);   // (never stuck behind the curtain)
    if (!gated) intro.to(letters, { autoAlpha: 0, y: 8, duration: 0.3, ease: 'power2.in' }, 0.08);
    if (!deep) {
      const panelsL = ['c1', 'c2', 'c3'].map((c) => opener.querySelector(`.opener__panel--l.opener__panel--${c}`));
      const panelsR = ['c1', 'c2', 'c3'].map((c) => opener.querySelector(`.opener__panel--r.opener__panel--${c}`));
      rest.call(() => { app.started = true; }, null, 0.02)
        .to(panelsL, { xPercent: -102, duration: 0.95, ease: 'expo.inOut', stagger: 0.08 }, 0)
        .to(panelsR, { xPercent: 102, duration: 0.95, ease: 'expo.inOut', stagger: 0.08 }, 0)
        .to([flame, glow], { opacity: 0, scale: 0.6, duration: 0.36, ease: 'power2.in' }, 0.1)
        .to(blessing, { autoAlpha: 1, y: 0, duration: 0.55 }, 0.3)
        .to(names, { yPercent: 0, duration: 0.8, stagger: 0.07, ease: 'expo.out' }, 0.32)
        .to(weds, { autoAlpha: 1, scale: 1, rotate: -5, duration: 0.6, ease: 'back.out(2.4)' }, 0.5)   // the tag snaps in between the two names, to its resting tilt
        .to(num, { autoAlpha: 1, scale: 1, rotate: 0, duration: 0.65, ease: 'back.out(1.7)' }, 0.56)                                     // the date lands: the big 14, then its words
        .to(whenLines, { autoAlpha: 1, x: 0, duration: 0.55, stagger: 0.05 }, 0.62)
        .call(finish, null, 1.1)
        .to(spanTitle, { autoAlpha: 1, y: 0, duration: 0.5 }, 0.74)
        .to(track, { autoAlpha: 1, duration: 0.4, ease: 'power1.out' }, 0.76)
        .to(marks, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.05 }, 0.76)
        .to(cta, { autoAlpha: 1, scale: 1, y: 0, duration: 0.5, ease: 'back.out(2)', clearProps: 'transform' }, 0.86);   // all of it has landed 1.4 s after the panels began to move
    }

    // a tap, a key or a scroll skips ahead; return visits in the same session are brisk
    const pace = (v) => { intro.timeScale(v); rest.timeScale(v); };
    let seen = false;
    try { seen = sessionStorage.getItem('st-opened') === '1'; } catch (e) {}
    const usual = seen ? 1.5 : 1;
    pace(usual);
    const hurry = () => pace(4);
    const unhurry = () => { HURRY.forEach((evt) => window.removeEventListener(evt, hurry, { capture: true })); pace(usual); };
    HURRY.forEach((evt) => window.addEventListener(evt, hurry, { once: true, passive: true, capture: true }));
  });

  /**
   * The closed curtain asks for its tap: the button "Open the invitation" with the small music switch under it. A tap or a
   * click anywhere but on the switch, or Enter or Space, opens. Everything that follows happens inside that gesture:
   * event 'enter' starts the music (js/ui/music.js), because browsers allow sound only there. There is no limit to the wait.
   */
  async function offer(go) {
    app.hush = performance.now() + 2300;                    // (a limit; see js/main.js)
    await calm();
    app.hush = performance.now() + 700;
    if (app.curtain === 'open') { go(); return; }           // (the failsafe has been quicker: nothing is brought back)
    const gate = part('gate'), button = document.getElementById('opener-open');
    let done = false;
    const open = () => {
      if (done) return;
      done = true;
      window.removeEventListener('keydown', key);
      app.emit('enter');
      opener.classList.add('is-open');
      setTimeout(insist, 5000);
      try { go(); } catch (e) { console.error(e); insist(); }
    };
    const key = (e) => {
      opener.classList.add('is-keyed');                     // (from here on the focus ring shows on a phone too)
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.closest && e.target.closest('button')) return;      // the buttons answer by themselves, with a click
      e.preventDefault();
      open();
    };
    opener.addEventListener('click', (e) => { if (!e.target.closest('[data-music]')) open(); });
    window.addEventListener('keydown', key);

    // a wheel or a swipe is not a gesture that may start sound: the button hops, to show what to tap
    let hopAt = 0, y0 = null, x0 = 0;
    const hop = () => {
      const t = performance.now();
      if (done || t - hopAt < 700 || !button.animate) return;
      hopAt = t;
      button.animate(reduced
        ? [{ filter: 'none' }, { filter: 'brightness(1.25)' }, { filter: 'none' }]
        : [{ translate: '0 0', easing: 'ease-out' }, { translate: '0 -0.9rem', easing: 'ease-in' }, { translate: '0 0', easing: 'ease-out' }, { translate: '0 -0.3rem', easing: 'ease-in' }, { translate: '0 0' }], { duration: 520 });
    };
    opener.addEventListener('wheel', (e) => { if (!e.ctrlKey) hop(); }, { passive: true });
    opener.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    opener.addEventListener('touchmove', (e) => { const t = e.touches[0]; if (y0 !== null && Math.hypot(t.clientX - x0, t.clientY - y0) > 24) { y0 = null; hop(); } }, { passive: true });

    opener.removeAttribute('aria-hidden');
    gate.hidden = false;
    app.curtain = 'waiting';
    opener.style.animation = 'none';                        // the failsafe is for a page that has failed: this one is only waiting
    app.emit('offer');
    button.focus({ preventScroll: true });
  }

  /** Resolves when the screen moves again: the finished world has just been revealed under the curtain, which can hold a slow
   *  device up for a second or more, and the button would stand there unseen. Three quick frames, or 1.5 s at the most. */
  function calm() {
    return new Promise((done) => {
      let last = performance.now(), quick = 0, id = 0;
      const end = () => { clearTimeout(limit); cancelAnimationFrame(id); done(); };
      const limit = setTimeout(end, 1500);
      const frame = () => {
        const t = performance.now();
        quick = t - last < 50 ? quick + 1 : 0;
        last = t;
        if (quick === 3) end(); else id = requestAnimationFrame(frame);
      };
      id = requestAnimationFrame(frame);
    });
  }

  /** Focus goes to the page: to the section a link has asked for, or to its beginning. */
  function enterPage() {
    const asked = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
    const el = (asked && asked.id !== 'top' && (asked.querySelector('h1, h2') || asked)) || document.getElementById('top');
    if (!el) return;
    if (!el.hasAttribute('tabindex')) { el.setAttribute('tabindex', '-1'); el.addEventListener('blur', () => el.removeAttribute('tabindex'), { once: true }); }
    el.style.outline = 'none';                              // (a place to read on from, not a control)
    el.addEventListener('blur', () => { el.style.outline = ''; }, { once: true });
    el.focus({ preventScroll: true });
  }

  // The colours at the screen's edges (js/engine/edges.js), read off the finished picture. The attributes on #hero hold the resting
  // screen of a phone; the ground without the film, and a wide screen, differ; and as the scene plays the wash at the top clears
  // and the one under the place line comes up.
  const hero = document.getElementById('hero');
  const bare = root.classList.contains('no-webgl');
  const wide = window.matchMedia('(min-width: 900px) and (min-aspect-ratio: 1/1)');
  const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
  const part01 = (p, a, b) => Math.round(Math.min(1, Math.max(0, (p - a) / (b - a))) * 8) / 8;      // in eight steps: the browser's bars need no more
  let painted = '';
  const edges = (p) => {
    if (!hero) return;
    const c = bare ? ['#20124f', '#7b35b9']
      : wide.matches ? [mix('#4c0e64', '#520c68', part01(p, 0.04, 0.4)), mix('#6c22a0', '#2b1359', part01(p, 0.38, 0.58))]
      : [mix('#271151', '#5b1067', part01(p, 0.04, 0.4)), mix('#8d29b3', '#2c155b', part01(p, 0.38, 0.58))];
    if (c.join() === painted) return;
    painted = c.join();
    window.__site?.edges?.(c[0], c[1], hero);
  };
  edges(0);
  wide.addEventListener?.('change', () => edges(0));

  if (reduced || !copy) return;
  // scroll: the copy lifts away while the camera pushes in on the island (js/world/world.js), then the place line arrives.
  // Every distance is a share of the pinned scroll, so no part of the hero is ever left without something on screen.
  const pin = hero && hero.querySelector('.hero__pin'), place = one('place');
  const range = () => Math.max(1, hero.offsetHeight - window.innerHeight);
  const at = (a, b) => ({ trigger: hero, start: () => `top+=${Math.round(range() * a)} top`, end: () => `+=${Math.round(range() * (b - a))}`, scrub: true, invalidateOnRefresh: true });
  gsap.to(copy, { yPercent: -16, autoAlpha: 0, ease: 'none', immediateRender: false, scrollTrigger: at(0, 0.36) });
  if (pin) gsap.fromTo(pin, { '--copy-scrim': 1 }, { '--copy-scrim': 0, ease: 'none', immediateRender: false, scrollTrigger: at(0.04, 0.4) });
  if (place) {
    gsap.fromTo(place, { autoAlpha: 0, y: 34 }, { autoAlpha: 1, y: 0, ease: 'none', immediateRender: false, scrollTrigger: at(0.4, 0.58) });
    if (pin) gsap.fromTo(pin, { '--place-scrim': 0 }, { '--place-scrim': 1, ease: 'none', immediateRender: false, scrollTrigger: at(0.38, 0.58) });
  }
  if (!bare) app.ScrollTrigger?.create({ ...at(0, 1), onUpdate: (self) => edges(self.progress), onRefresh: (self) => edges(self.progress) });
}
