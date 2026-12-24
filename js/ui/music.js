// The wedding music: one track, played softly on a loop. It is ON BY DEFAULT (docs/CONTENT.md, "The couple": Music).
// Browsers allow sound only inside a tap, a click or a key press, so the curtain waits for one ("Open the invitation",
// js/ui/hero.js): that gesture parts it and starts the music (event 'enter').
//   off    the guest has switched it off: it never starts by itself again (remembered in localStorage)
//   wait   the music is wanted and waits for the gesture that opens the curtain; where there is no such gesture
//          (?skipintro, ?autoopen, a curtain that was dropped) the first tap or key press anywhere starts it
//   on     playing (or about to, while the file is still on its way)
// Four switches: a small one on the curtain (it only says whether the invitation opens with music), and the bar, the menu
// and the footer. The file is not requested before the curtain shows its button (event 'offer'), and never while the
// music is off. If it cannot be loaded or played, all the switches disappear; the curtain opens all the same.
// The switches ship hidden in the page, so without scripting there is neither music nor control.
// iPhones and iPads: the plain audio element and nothing else. The ring/silent switch mutes Web Audio but not a media
// element, so there is no gain node; and audio.volume is ignored there, so there are no fades either.
const LEVEL = 0.6;              // a gentle background (the file itself is mastered quietly)
const FADE = { start: 1.5, toggle: 0.4, loop: 1.2 };   // seconds
const KEY = 'wedding-music';
const HINT_MS = 6000;
// keys that only move through the page (like a scroll) or do nothing by themselves: they never start the music
const SILENT_KEYS = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Escape', 'Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock']);

export function init(app) {
  const btn = document.getElementById('music-toggle');
  if (!btn || !window.Audio || window.__content?.edit || location.hash === '#admin') return;
  const src = btn.dataset.src;
  const buttons = [btn, document.getElementById('menu-music'), footSwitch()].filter(Boolean);
  const early = document.getElementById('opener-music');      // the one on the curtain

  const el = document.createElement('audio');
  el.id = 'music';
  el.preload = 'none';
  el.loop = true;               // the loop point itself lies inside a fade (see timeupdate), except on iPhones
  document.body.appendChild(el);

  let stored = null;
  try { stored = localStorage.getItem(KEY); } catch (e) { /* private mode: the choice lasts for this visit */ }
  let state = stored === 'off' ? 'off' : 'wait';
  let open = false, tapped = false, dead = false, resting = false, tries = 0;

  // ---------------------------------------------------------------- the switches
  function render() {
    const on = state === 'on';
    for (const b of buttons) {
      b.dataset.music = state;
      b.setAttribute('aria-pressed', String(on));
    }
    if (early) { early.dataset.music = state; early.setAttribute('aria-pressed', String(state !== 'off')); }
    if (state !== 'wait') btn.classList.remove('is-hinting');
  }
  function to(next) { state = next; render(); }
  function remember(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* see above */ } }
  function giveUp() {           // no file, or one this browser cannot play
    if (dead) return;
    dead = true;
    clearInterval(timer);
    unlisten();
    if (early && document.activeElement === early) document.getElementById('opener-open')?.focus({ preventScroll: true });
    [...buttons, early].forEach((b) => { if (b) b.hidden = true; });
    document.getElementById('nav')?.classList.remove('has-music');
    el.remove();
  }

  // ---------------------------------------------------------------- loudness
  // iPhones ignore audio.volume (it reads back as 1, on some versions only a moment later): there the music starts and
  // stops as it is, everywhere else it fades.
  let fixed = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let level = 0, timer = 0;
  el.volume = fixed ? LEVEL : 0;
  function loud(v) { level = v; if (!fixed) el.volume = v; }
  /** Tells the phone that this is playback, like a music player's: heard with the ring switch on silent. */
  function speaker() { try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { /* not there, or not to be set */ } }
  let target = 0;
  function fade(v, seconds, then) {
    clearInterval(timer);
    target = v;
    if (fixed) { loud(v); if (then) then(); return; }
    const from = level, t0 = performance.now();
    timer = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / (seconds * 1000));
      loud(from + (v - from) * k);
      if (k === 1) { clearInterval(timer); if (then) then(); }
    }, 40);
  }

  // ---------------------------------------------------------------- playing
  function load() { if (!el.src && !dead) { el.preload = 'auto'; el.src = src; } }
  function play(seconds) {
    if (dead) return;
    const n = ++tries;
    resting = false;
    load();
    if (!fixed && !level && el.volume !== 0) fixed = true;
    speaker();
    to('on');
    Promise.resolve(el.play()).then(() => {
      if (n !== tries || state !== 'on') return;
      unlisten();
      fade(LEVEL, seconds);
    }, (e) => {
      if (n !== tries || dead) return;
      if (e.name === 'NotSupportedError') giveUp();
      else if (state === 'on') { to('wait'); listen(); }      // the browser wants another gesture
    });
  }
  function rest() { resting = true; tries++; clearInterval(timer); loud(0); el.pause(); }

  el.addEventListener('error', () => { if (el.src) giveUp(); });
  // Paused by something other than this script (headphones unplugged, a call, the lock screen): respect it, and wait for
  // the switch. A phone that is being put away may say so before the page knows it is hidden, hence the short wait.
  el.addEventListener('pause', () => setTimeout(() => {
    if (state !== 'on' || resting || dead || !el.paused || document.hidden) return;
    tries++; clearInterval(timer); loud(0); to('off');
  }, 400));
  // the two ends of the file meet in silence: down before the end, up again after the start
  el.addEventListener('timeupdate', () => {
    if (fixed) return;
    if (state !== 'on' || resting || !(el.duration > 10)) return;
    const left = el.duration - el.currentTime;
    if (left < FADE.loop + 0.3) { if (target) fade(0, Math.max(0.1, Math.min(FADE.loop, left - 0.1))); }
    else if (!target) fade(LEVEL, FADE.loop);
  });

  // quiet while nobody is looking
  const away = () => { if (state === 'on' && !resting) rest(); };
  const back = () => { if (state === 'on' && resting && !document.hidden) play(FADE.start); };
  document.addEventListener('visibilitychange', () => (document.hidden ? away() : back()));
  window.addEventListener('pagehide', away);
  window.addEventListener('pageshow', back);
  document.addEventListener('freeze', away);
  document.addEventListener('resume', back);

  // ---------------------------------------------------------------- the first gesture anywhere (never a scroll)
  let sx = 0, sy = 0;
  function gesture(e) {
    if (state !== 'wait' && !(state === 'on' && el.paused)) return;
    if (e.target.closest && e.target.closest('[data-music]')) return;             // the switches speak for themselves
    if (e.type === 'touchstart') { sx = e.touches[0].clientX; sy = e.touches[0].clientY; return; }
    if (e.type === 'touchend') { const t = e.changedTouches[0]; if (Math.hypot(t.clientX - sx, t.clientY - sy) > 10) return; }
    if (e.type === 'pointerup' && e.button > 0) return;
    if (e.type === 'keydown' && (e.ctrlKey || e.metaKey || e.altKey || SILENT_KEYS.has(e.key))) return;
    if (!open) { tapped = true; return; }
    play(FADE.start);
  }
  const EVENTS = ['pointerup', 'touchstart', 'touchend', 'keydown'];   // touchend: what Safari counts as a gesture for certain
  function listen() { EVENTS.forEach((t) => window.addEventListener(t, gesture, { capture: true, passive: true })); }
  function unlisten() { EVENTS.forEach((t) => window.removeEventListener(t, gesture, { capture: true })); }

  buttons.forEach((b) => b.addEventListener('click', () => {
    if (state === 'on') {
      to('off'); remember('off');
      tries++;
      fade(0, FADE.toggle, () => el.pause());
    } else { remember('on'); play(state === 'wait' ? FADE.start : FADE.toggle); }
  }));

  // On the curtain: with music or without? Nothing plays yet; the tap that opens it starts the sound.
  if (early) early.addEventListener('click', () => {
    if (open || dead) return;
    if (state === 'off') { to('wait'); remember('on'); listen(); load(); }
    else { to('off'); remember('off'); unlisten(); el.removeAttribute('src'); el.load(); }      // (and the download stops)
  });

  // ---------------------------------------------------------------- start
  [...buttons, early].forEach((b) => { if (b) b.hidden = false; });
  document.getElementById('nav')?.classList.add('has-music');
  render();
  if (state === 'wait') listen();
  app.on('offer', () => { if (state === 'wait') load(); });       // the button is there: have the track ready for the tap
  app.on('enter', () => { open = true; tapped = false; if (state === 'wait') play(FADE.start); });     // the tap itself
  app.on('opened', () => {
    open = true;
    if (state !== 'wait') return;                 // switched off: the file is fetched only if the guest asks for it
    const fetchIt = () => { if (state === 'wait' && !dead) load(); };
    if (window.requestIdleCallback) requestIdleCallback(fetchIt, { timeout: 3000 }); else setTimeout(fetchIt, 1200);
    if (tapped) play(FADE.start);                 // tapped while the curtain was still closed (?autoopen)
    setTimeout(() => { if (state === 'wait') { btn.classList.add('is-hinting'); setTimeout(() => btn.classList.remove('is-hinting'), HINT_MS); } }, 1200);
  });
}

/** The footer's switch stands beside "Pause motion" and looks like it. */
function footSwitch() {
  const motion = document.getElementById('motion-toggle');
  if (!motion) return null;
  const wrap = document.createElement('div');
  wrap.className = 'foot__switches';
  motion.replaceWith(wrap);
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'foot-music';
  b.className = 'foot__motion foot__music';
  b.hidden = true;
  b.innerHTML = '<span>Music</span><i class="foot__switch" aria-hidden="true"></i>';
  wrap.append(motion, b);
  return b;
}
