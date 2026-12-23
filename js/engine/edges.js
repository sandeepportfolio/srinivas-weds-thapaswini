// The colours at the two edges of the screen, handed to the browser so its own bars match the page.
//
//   <section data-edge-top="#rrggbb" data-edge-bottom="#rrggbb">   what touches the top / bottom while it is in view
//   app.edges(top, bottom)        a script takes over (an open menu); app.edges(null) hands back to the attributes
//   app.edges(top, bottom, el)    the same for one section only: used at an edge only while that section is under it
//
// Where Safari on iPhone looks:
//   iOS 15 to 18   <meta name="theme-color">, else the page background
//   iOS 26 on      theme-color is ignored. The topmost fixed element 4px inside each edge decides, if it spans the width
//                  and is more than 10px tall; its background-color is read from the style. Otherwise the body background.
//                  (WebKit: LocalFrameView::fixedContainerEdges.) A full-screen fixed layer, like the 3D canvas, is
//                  sampled once and never again, and the bar's own header is found first: so the two strips below lie
//                  over everything, and each is replaced by a copy, which has it read afresh, once the page has come to rest
//                  (never during a scroll). The colours change at once, in the frame in which the edge between two sections
//                  passes: a fade would leave the old section's colour standing for a while beside the new one's edge.
// The strips fade to nothing over a few pixels (a mask), so they show as a soft edge at most, never as a band, and
// where no Safari reads them (html:not(.ios)) they are not painted at all.
const SETTLED = 450;   // ms without scrolling before the strips are replaced

export function createEdges({ app, root, curtain }) {
  const meta = document.querySelector('meta[name="theme-color"]');
  const iOS = !!(window.CSS && CSS.supports && CSS.supports('-webkit-touch-callout', 'none'));
  root.classList.toggle('ios', iOS);
  const strips = ['top', 'bottom'].map((side) => {
    const el = document.createElement('div');
    el.className = `edge edge--${side}`;
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    return el;
  });
  let zones = [], global = null, stale = false, lastY = NaN, restedAt = 0;
  const own = new Map();               // section → [top, bottom] set by its script
  const now = ['', '', ''];            // top, bottom, page background as last applied

  function measure() {
    const y0 = window.scrollY;
    const found = new Set([...document.querySelectorAll('main > section, main > footer, body > footer, [data-edge-top], [data-edge-bottom]')]);
    zones = Array.from(found, (el) => {
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      return { el, top: r.top + y0, bottom: r.bottom + y0, z: Number(cs.zIndex) || 0, ground: cs.getPropertyValue('--bg').trim() || '#20124f' };
    }).filter((z) => z.bottom > z.top);
  }
  /** The section showing at page position p. Where two overlap: the upper one, else the later one. */
  function under(p) {
    let hit = null;
    for (const z of zones) if (z.top <= p && z.bottom > p && (!hit || z.z >= hit.z)) hit = z;
    return hit || (zones.length ? (p < zones[0].top ? zones[0] : zones[zones.length - 1]) : null);
  }
  /** Between two stops of the world nothing but the world is on screen: there the stop the film is showing decides. */
  function showing(p, sample) {
    const z = under(p);
    if (!z || !app.film || !z.el.dataset.chapter || z.el.dataset.chapter === sample.id) return z;
    return zones.find((q) => q.el.dataset.chapter === sample.id) || z;
  }
  function colourOf(zone, i, sample) {
    if (!zone) return curtain;
    const el = zone.el;
    // while a stop dissolves into the page next to it, the whole screen is already that page's colour
    if (sample && app.film && el.dataset.chapter === sample.id && sample.veil > 0.5) {
      const g = sample.veilDir === 1 ? sample.groundBefore : sample.groundAfter;
      if (g) return g;
    }
    const set = own.get(el);
    return (set && set[i]) || (i ? el.dataset.edgeBottom : el.dataset.edgeTop) || zone.ground;
  }
  function apply(top, bottom, page) {
    if (top === now[0] && bottom === now[1] && page === now[2]) return;
    if (top !== now[0] && meta) meta.setAttribute('content', top);
    if (page !== now[2]) { root.style.backgroundColor = page; document.body.style.backgroundColor = page; }
    if (iOS) { if (top !== now[0]) strips[0].style.backgroundColor = top; if (bottom !== now[1]) strips[1].style.backgroundColor = bottom; }
    now[0] = top; now[1] = bottom; now[2] = page;
    stale = iOS;
    restedAt = performance.now();
  }
  /** Called by the frame loop with the scroll position and window height it has just read. */
  function tick(y, vh, sample, atEnd) {
    if (stale || y !== lastY) {
      const t = performance.now();
      if (y !== lastY) { lastY = y; restedAt = t; }
      else if (t - restedAt > SETTLED && !sample.touching) {
        stale = false;
        strips.forEach((el, i) => { const copy = el.cloneNode(false); el.replaceWith(copy); strips[i] = copy; });
      }
    }
    if (!app.started && !root.classList.contains('opened')) return apply(curtain, curtain, curtain);
    const top = (global && global[0]) || colourOf(showing(y + 1, sample), 0, sample);
    const bottom = (global && global[1]) || colourOf(showing(y + vh - 1, sample), 1, sample);
    apply(top, bottom, atEnd ? bottom : top);     // (the page background is what shows when the page is pulled past its end)
  }
  function set(top, bottom, el) {
    const pair = top ? [top, bottom || top] : null;
    if (!el) global = pair; else if (pair) own.set(el, pair); else own.delete(el);
  }
  apply(curtain, curtain, curtain);
  measure();
  return { set, tick, measure };
}
