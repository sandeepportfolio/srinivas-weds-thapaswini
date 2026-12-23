// #travel — Getting there (docs/BRIEF.md §5).
//
// The markup and stylesheet show the finished guide, and it stays readable at every moment: this module only adds
// movement to it (js/ui/reveal.js explains the rule).
//   · the heading's words and the river under "Krishna" settle as the page slides in; the two lines glide together
//   · the venue's ticket, the weather tiles, the tickets and the place cards rise a little and right themselves,
//     their toys and stickers with a small pop
//   · the pins on the toy map hop one after the other, and the scroll carries a lamp-boat down the river
//   · the marquee of the three codes is pushed along by the scroll
// The ambient loops (css/sections/travel.css) run block by block, only while their block is on or near the screen.
// With reduced motion everything stands still.
import { stage, hop, restOffscreen, OUT } from './reveal.js';

export function init(app) {
  const root = document.getElementById('travel');
  if (!root || app.reduced) return;
  const { gsap } = app;
  const all = (sel, el = root) => Array.from(el.querySelectorAll(sel));
  const one = (sel, el = root) => el.querySelector(sel);

  // the smallest loops repaint a drawing on every frame: phones and slower machines go without them
  const q = app.quality;
  if (q && (q.tier === 0 || q.coarse)) root.classList.add('tv-lite');
  restOffscreen(root, '.tv-wave, .tv-temps, .tvm, .tv-band, .venue__toy, .way__toy, .place__stage', 'tv-rest');

  /* ---------- the heading ---------- */
  const head = one('.tv-head');
  if (head) {
    stage(app, head, [
      [one('.tv-head__tag', head), { transform: 'rotate(-14deg) scale(0.86)' }],
      [all('.tv-w', head), { translate: '0 0.14em' }, { duration: 700, stagger: 60, ease: OUT }],
      [one('.tv-wave', head), { scale: '0.5 1' }, { duration: 800, ease: OUT }],
    ]);
    // scroll is the playhead: the two giant lines glide in from opposite sides and meet on the margin (never past the screen's edge)
    const lines = all('.tv-title__l', head);
    if (lines.length === 2) {
      const room = () => parseFloat(getComputedStyle(head.parentElement).paddingLeft) || 20;
      const glide = () => ({ trigger: head, start: 'top bottom', end: 'top 32%', scrub: 0.4, invalidateOnRefresh: true });
      gsap.fromTo(lines[0], { x: () => -0.6 * room() }, { x: 0, ease: 'none', scrollTrigger: glide() });
      gsap.fromTo(lines[1], { x: () => 0.4 * room() }, { x: 0, ease: 'none', scrollTrigger: glide() });
    }
  }

  /* ---------- the venue's ticket ---------- */
  const venue = one('.venue');
  if (venue) {
    stage(app, venue, [
      [venue, { transform: 'translateY(34px) rotate(-1.6deg)' }],
      [one('.venue__toy', venue), { transform: 'translateY(10px) scale(0.86)' }, { duration: 620, delay: 60 }],
    ]);
  }

  /* ---------- opening lines and weather ---------- */
  const lead = one('.tv-lead');
  if (lead) stage(app, lead, [[lead, { transform: 'translateY(26px)' }, { ease: OUT, duration: 600 }]]);
  const weather = one('.tv-weather');
  if (weather) {
    const tiles = all('.tv-temp', weather);
    stage(app, weather, [
      [one('.tv-weather__say', weather), { transform: 'translateY(22px)' }, { ease: OUT, duration: 600 }],
      [one('.tv-chip', weather), { transform: 'rotate(7deg) scale(0.9)' }],
      [tiles[0], { transform: 'translateY(34px) rotate(-5deg)' }, { duration: 600 }],
      [tiles[1], { transform: 'translateY(34px) rotate(5deg)' }, { duration: 600, delay: 70 }],
      [all('.tv-temp__art', weather), { transform: 'rotate(-50deg) scale(0.8)' }, { duration: 700, delay: 60, stagger: 70 }],
    ]);
  }

  /* ---------- the toy map ---------- */
  const map = one('.tvm');
  if (map) {
    const figure = map.closest('.tv-map') || map;
    stage(app, figure, [[map, { transform: 'translateY(34px) rotate(1.2deg)' }, { duration: 600 }]]);
    // once the map is well in view its pins hop in the order of their numbers, then the three tags
    if ('IntersectionObserver' in window) {
      const pins = all('[data-tv-pin]', map).sort((a, b) => a.textContent.localeCompare(b.textContent));
      const io = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        if (app.paused) return;
        hop(pins, '-0.7rem', { stagger: 70 });
        hop(all('[data-tv-tag]', map), '-0.7rem', { delay: 70 * pins.length, stagger: 70 });
      }, { threshold: 0.45 });
      io.observe(map);
    }
    // scroll is the playhead: the lamp-boat drifts down the Krishna while the map crosses the screen
    const boat = one('[data-m="boat"]', map);
    const [x, y] = (map.dataset.boat || '0,0').split(',').map(Number);
    if (boat) gsap.to(boat, { x, y, ease: 'none', scrollTrigger: { trigger: figure, start: 'top 62%', end: 'bottom 12%', scrub: 0.6 } });
  }

  /* ---------- the marquee ---------- */
  const band = one('.tv-band');
  if (band) {
    const rail = one('.tv-band__rail', band);
    stage(app, band, [
      [band, { transform: 'translateY(16px) rotate(1.2deg)' }, { duration: 700 }],
      [rail, { translate: '-24vw 0' }, { duration: 1100, ease: OUT }],     // it rushes in; it is longer than the screen at every point
    ]);
    // on top of its own drift, the scroll pushes it along
    gsap.fromTo(rail, { xPercent: 0 }, { xPercent: -7, ease: 'none', scrollTrigger: { trigger: band, start: 'top bottom', end: 'bottom top', scrub: 0.4 } });
  }

  /* ---------- sub-headings, the three tickets, the six places ---------- */
  all('[data-tv="h"]').forEach((h) => stage(app, h, [
    [h, { transform: 'translateY(26px)' }, { ease: OUT, duration: 600 }],
    [one('.tv-chip', h), { transform: 'rotate(-9deg) scale(0.88)' }, { delay: 80 }],
  ]));
  all('.way').forEach((card, i) => stage(app, card, [
    [card, { transform: `translateY(36px) rotate(${[-2.2, 2, -1.8][i % 3]}deg)` }, { duration: 600 }],
    [one('.way__toy', card), { transform: 'rotate(-9deg) scale(0.84)' }, { duration: 660, delay: 90 }],
  ]));
  all('.place').forEach((card, i) => stage(app, card, [
    [card, { transform: `translateY(32px) rotate(${i % 2 ? 1.5 : -1.5}deg)` }, { duration: 560 }],
    [one('.place__stage .toy', card), { transform: 'translateY(8px) scale(0.88)' }, { duration: 620, delay: 70 }],
    [one('.place__no', card), { transform: 'rotate(-34deg) scale(0.88)' }, { duration: 620, delay: 110 }],
  ]));
}
