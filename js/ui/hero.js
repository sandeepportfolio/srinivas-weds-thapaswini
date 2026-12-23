// The opening: the tera (curtain) falls away, the names rise, the lotus opens behind them.
export function init(app) {
  const { gsap, reduced, root } = app;
  const one = (k) => document.querySelector(`[data-hero="${k}"]`);
  const names = Array.from(document.querySelectorAll('[data-hero="name"]'));
  const many = (k) => Array.from(document.querySelectorAll(`[data-hero="${k}"]`));
  const weds = one('weds'), blessing = one('blessing'), num = one('num'), spanTitle = one('span-title'), track = one('track'), cta = one('cta'), copy = one('copy');
  const whenLines = many('when-line'), marks = many('mark');
  const opener = document.getElementById('opener');
  const soft = [blessing, spanTitle].filter(Boolean);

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

  const finish = () => { root.classList.add('opened'); if (opener) opener.remove(); app.emit('opened'); try { sessionStorage.setItem('st-opened', '1'); } catch (e) {} };
  const part = (k) => opener && opener.querySelector(`[data-opener="${k}"]`);

  app.on('open', ({ deep }) => {
    if (reduced || deep || !opener) {
      gsap.set([...names, weds, ...soft, num, ...whenLines, ...marks, track, cta].filter(Boolean), { clearProps: 'all' });
      if (opener) gsap.to(opener, { autoAlpha: 0, duration: reduced ? 0.01 : 0.6, ease: 'power2.out', onComplete: finish }); else finish();
      return;
    }
    const mark = part('mark'), muggu = part('muggu'), line = part('line'), flame = part('flame'), glow = part('glow'), letters = part('letters');
    const panelsL = ['c1', 'c2', 'c3'].map((c) => opener.querySelector(`.opener__panel--l.opener__panel--${c}`));
    const panelsR = ['c1', 'c2', 'c3'].map((c) => opener.querySelector(`.opener__panel--r.opener__panel--${c}`));

    // hold the film at its first frame until the silk starts to part
    app.started = false;
    opener.style.animation = 'none';
    const drawn = getComputedStyle(line).strokeDashoffset;
    line.style.animation = 'none';
    gsap.set(line, { strokeDashoffset: drawn });

    // line the opener's flame up with the flame in the lotus, pixel for pixel
    let dx = 0, dy = 0, fs = 1;
    const target = app.film && app.film.modules[0] && app.film.modules[0].flame;
    if (target && app.project) {
      const base = app.project(target.base), tip = app.project(target.tip);
      const r = mark.getBoundingClientRect();
      if (base && tip && base.visible) {
        dx = base.x - (r.left + r.width / 2);
        dy = base.y - (r.top + r.height / 2);
        fs = Math.max(0.35, Math.min(2.2, Math.abs(base.y - tip.y) / (r.height * 0.44 * 0.86)));
      }
    }

    // Two timelines that normally run as one. `intro` gathers the muggu into the flame; `rest` parts the panels on the
    // world and brings the copy in, 0.88 s after the intro began. If the page is not complete by then (app.filmOn, event
    // 'film-on': js/main.js), the flame stays lit and breathes until it is: the panels part once, on a finished page.
    const PART = 0.88;
    const intro = gsap.timeline({ defaults: { ease: 'expo.out' } });
    const rest = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
    let due = false, parted = false, overdue = false;
    const partNow = () => {
      if (parted || !due) return;
      if (!(app.filmOn || overdue)) { opener.classList.add('is-waiting'); return; }
      parted = true;
      app.emit('part');
      rest.timeScale(intro.timeScale()).play();
      if (intro.isActive()) rest.time(Math.max(0, intro.time() - PART));   // on time: stay in step with the intro to the frame
    };
    app.on('film-on', partNow);
    intro.to(line, { strokeDashoffset: 0, duration: 0.26, ease: 'power2.out' }, 0)
      .to(letters, { autoAlpha: 0, y: 8, duration: 0.3, ease: 'power2.in' }, 0.08)
      .to(muggu, { scale: 0, rotate: 135, duration: 0.56, ease: 'expo.in', transformOrigin: '50% 50%' }, 0.16)
      .to(mark, { x: dx, y: dy, duration: 0.56, ease: 'power2.inOut' }, 0.16)
      .to(glow, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.6)
      .fromTo(flame, { scale: 0 }, { scale: fs, duration: 0.45, ease: 'back.out(2.2)' }, 0.62)
      .call(() => { due = true; partNow(); gsap.delayedCall(10, () => { overdue = true; partNow(); }); }, null, PART);   // (never stuck behind the curtain)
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

    // a tap, a key or a scroll skips ahead; return visits in the same session are brisk
    const pace = (v) => { intro.timeScale(v); rest.timeScale(v); };
    let seen = false;
    try { seen = sessionStorage.getItem('st-opened') === '1'; } catch (e) {}
    if (seen) pace(1.5);
    const hurry = () => pace(4);
    ['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach((evt) => window.addEventListener(evt, hurry, { once: true, passive: true }));
  });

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
