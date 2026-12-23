// How things arrive on the page.
//
// One rule: nothing a guest can read is ever hidden by a script. A block is complete from the start; its entrance only
// moves it a short way (a rise, a tilt, a small pop), begins just before it comes on screen and lasts about half a
// second. A slow phone or a hard flick can therefore cut an entrance short, but never leave a hole in the page.
//
// The motion runs in the browser's own animation engine (element.animate on translate, rotate, scale and transform), so
// it stays smooth while the main thread is busy, costs no style reads, and gives its layer back when it is done.
// The end of every entrance is simply how the stylesheet draws the element.
//
//   stage(app, trigger, parts)   parts: [[elements, from, { duration, delay, stagger, ease }], ...]
//     `from` holds individual transform properties. Two rules: for an element whose stylesheet sets `rotate`, `scale` or
//     `translate`, use `transform` instead (they add up); for one that sets `transform`, use the individual properties.
//   restOffscreen(root, selector, className)   parks the endless loops of blocks that are not on or near the screen
export const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
export const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';

const plays = new WeakMap();
let watcher = null;
/** Call `play` once, a moment before `el` comes on screen from either side. */
export function watch(el, fn) {
  if (!el || !('IntersectionObserver' in window)) return;
  watcher ||= new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      watcher.unobserve(e.target);
      const go = plays.get(e.target);
      plays.delete(e.target);
      if (go) go();
    }
  }, { rootMargin: '8% 0px 8% 0px' });
  plays.set(el, fn);
  watcher.observe(el);
}

const list = (t) => (t == null ? [] : t.nodeType ? [t] : Array.from(t).filter(Boolean));

/** Move elements from `from` to where the stylesheet has them, now. */
export function play(targets, from, { duration = 520, delay = 0, stagger = 0, ease = SPRING } = {}) {
  list(targets).forEach((el, i) => {
    if (!el.animate) return;
    const end = {};
    for (const k in from) end[k] = 'none';
    try { el.animate([from, end], { duration, delay: delay + i * stagger, easing: ease, fill: 'backwards' }); } catch (e) { /* it simply stands there */ }
  });
}

/** A little hop on the spot (nothing is displaced before or after it). */
export function hop(targets, height, { duration = 460, delay = 0, stagger = 0, turn = 0 } = {}) {
  list(targets).forEach((el, i) => {
    if (!el.animate) return;
    const up = `translateY(${height}) rotate(${i % 2 ? turn : -turn}deg)`;
    try { el.animate([{ transform: 'none', easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' }, { transform: up, offset: 0.4, easing: 'cubic-bezier(0.6, 0, 0.7, 0.4)' }, { transform: 'translateY(0)', offset: 0.78 }, { transform: 'none' }], { duration, delay: delay + i * stagger }); } catch (e) { /* no hop */ }
  });
}

export function stage(app, trigger, parts) {
  if (!trigger || app.reduced || !('IntersectionObserver' in window)) return;
  // the start of the way, as inline styles: written in one go, and nothing is read
  parts.forEach(([targets, from]) => list(targets).forEach((el) => { for (const k in from) el.style[k] = from[k]; }));
  watch(trigger, () => parts.forEach(([targets, from, opts]) => {
    if (!app.paused) play(targets, from, opts);
    list(targets).forEach((el) => { for (const k in from) el.style[k] = ''; });
  }));
}

export function restOffscreen(root, selector, className) {
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => entries.forEach((e) => e.target.classList.toggle(className, !e.isIntersecting)), { rootMargin: '12% 0px 12% 0px' });
  root.querySelectorAll(selector).forEach((el) => { el.classList.add(className); io.observe(el); });
}

/** Any [data-reveal] element that no module looks after (css/base.css hides those once scripting runs): show it. */
export function initReveals() {
  document.querySelectorAll('[data-reveal]').forEach((el) => { el.style.opacity = '1'; el.style.visibility = 'visible'; });
}
