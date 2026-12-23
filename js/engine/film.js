// The film ties stage + overlay + chapters together. Used by the real page (main.js) and the dev harness.
import * as THREE from '../lib/three.js';
import { makeEnvironment } from '../lib/kit.js';
import { createStage } from './stage.js';
import { createOverlay } from './overlay.js';

const GPU = 'gpu';   // what a building step yields when only the shader compiler can carry on (js/world/world.js)

// how long each step of the first build took: performance.getEntriesByType('measure'), names 'st-…'
const timed = (name, fn) => {
  const t0 = performance.now();
  try { return fn(); } finally { try { performance.measure('st-' + name, { start: t0, end: performance.now() }); } catch (e) {} }
};

/**
 * modules: chapter modules in running order (see js/chapters/README.md for the contract).
 * sliced: the caller builds the world in slices, with prepare() and complete(); without it, it is built where it stands.
 */
export function createFilm({ canvas, quality, modules, sliced = false }) {
  const stage = timed('stage', () => createStage({ canvas, quality }));
  const env = timed('env', () => makeEnvironment(stage.renderer));
  const overlay = createOverlay({ quality });
  stage.setOverlay(overlay);
  stage.warmPasses(); // the GPU compiles the bloom chain while the first chapter is being built below
  const ctx = { THREE, renderer: stage.renderer, quality, env, size: stage.size, sliced };

  const instances = new Array(modules.length).fill(null);
  const warmed = new WeakSet(); // scenes whose programs have been requested (the six stops share one world)
  let active = -1;
  let overlayOn = true;

  function ensure(i) {
    if (i < 0 || i >= modules.length) return null;
    if (!instances[i]) {
      let inst;
      try {
        inst = timed('create-' + modules[i].id, () => modules[i].create(ctx));
        if (inst.scene.environment === null) inst.scene.environment = env;
      } catch (e) {
        console.error('[film] chapter failed to build:', modules[i].id, e);
        inst = brokenChapter();
      }
      instances[i] = inst;
      if (!warmed.has(inst.scene)) { warmed.add(inst.scene); timed('warm-' + modules[i].id, () => stage.warm(inst)); }
    }
    return instances[i];
  }

  /* ---- work in slices: the page stays alive while the world is put together ---- */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const channel = new MessageChannel(), waiting = [];
  channel.port1.onmessage = () => { const f = waiting.shift(); if (f) f(); };
  /** Gives the thread back, and carries on as soon as the browser has seen to frames and touches. */
  const breathe = () => new Promise((r) => { waiting.push(r); channel.port2.postMessage(0); });
  /** Works through a generator, at most about pace().budget ms at a time; pace().hold: ms to stay away altogether;
   *  gentle: leave a gap between slices, unless brisk. */
  async function run(steps, pace) {
    for (;;) {
      const { budget, hold, gentle, brisk } = pace();
      if (gone) return false;
      if (hold) { await sleep(hold); continue; }
      const t0 = performance.now();
      let step;
      do step = steps.next(); while (!step.done && step.value !== GPU && performance.now() - t0 < budget);
      spent += performance.now() - t0;
      if (step.done) return true;
      await (step.value === GPU ? sleep(8) : gentle && !brisk ? sleep(8) : breathe());
    }
  }
  let gone = false, spent = 0;
  const BRISK = { budget: 14, hold: 0 };

  /**
   * Build the opening view of chapter i and ask the GPU for its shaders. Resolves when a frame can be drawn without
   * waiting for the compiler (at once in browsers that cannot say: the first frame then waits, as before).
   * onBuilt: called when the building is done and only the compiler is still busy, so other work can use the wait.
   */
  async function prepare(i = 0, onBuilt = null) {
    const inst = ensure(i);
    if (sliced && inst.world) await run(inst.world.opening(), () => BRISK);
    spent = 0;
    const ready = stage.ready();
    if (onBuilt) onBuilt();
    return ready;
  }
  /**
   * Everything else: every island built, compiled and drawn once out of sight. Resolves true when nothing is left that a
   * scroll could trip over. pace() is asked before every slice.
   */
  async function complete(pace = () => BRISK) {
    modules.forEach((m, i) => ensure(i));
    const world = instances.map((x) => x.world).find(Boolean);
    return world ? run(world.rest(), () => { const p = pace(); world.gentle = !!p.gentle; return p; }) : true;
  }
  /** An island is missing that should be on screen (a very slow device). */
  const wanted = () => { const x = instances.find((y) => y && y.world); return !!(x && x.world.wanted); };

  const frame = {
    time: 0, dt: 0.016, progress: 0, hold: 0,
    pointer: stage.pointer, rig: stage.rig, camera: stage.camera, stage,
    aspect: 1, portrait: false, width: 1, height: 1, heightPx: 1,
    scrollVelocity: 0, scrollUnits: 0, reduced: quality.reduced, quality,
  };

  /** sample: a journey sample { index, progress, hold, veil, veilDir, units } */
  function render(sample, time, dt, ms = 16, scrollVelocity = 0) {
    if (sample.index !== active) {
      active = sample.index;
      const inst = ensure(active);
      stage.setChapter(inst);
      overlay.configure(modules[active].overlay || {});
      if (frame.time === 0) overlay.snap();
    }
    // light of the chapter we are travelling toward floods the frame
    const veilOwner = sample.veilDir === 1 ? modules[active] : modules[Math.min(modules.length - 1, active + 1)];
    const vc = (veilOwner && veilOwner.veil) || ['#fff3d6', '#3a0a16'];
    // a chapter that borders a page section dissolves into that section's exact ground colour
    const ground = sample.veilDir === 1 ? sample.groundBefore : sample.groundAfter;
    if (ground) stage.setVeil(sample.veil, sample.veilDir, ground, vc[0], 1);
    else if (modules[active].continuous && !quality.reduced) stage.setVeil(0, 0);   // (reduced motion keeps a soft colour cut instead of travelling)
    else stage.setVeil(sample.veil, sample.veilDir, vc[0], vc[1], 0);

    frame.time = time;
    frame.dt = dt;
    frame.index = sample.index;
    frame.s = sample.s ?? sample.index + sample.progress;   // continuous journey coordinate (chapter index + progress)
    frame.progress = sample.progress;
    frame.hold = sample.hold;
    frame.aspect = stage.size.aspect;
    frame.portrait = stage.size.aspect < 0.85;
    frame.width = stage.size.w;
    frame.height = stage.size.h;
    frame.heightPx = stage.size.h * stage.size.dpr;
    frame.scrollVelocity = scrollVelocity;
    frame.scrollUnits = sample.units || 0;
    stage.render(frame, ms);
  }

  function brokenChapter() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#14060c');
    return { scene, update() {}, dispose() {} };
  }

  /** Where should the subject sit in frame? x/y in NDC (-1..1). */
  function setSubject(x, y, immediate = false) {
    stage.shift.tx = x; stage.shift.ty = y;
    if (immediate) { stage.shift.x = x; stage.shift.y = y; }
  }

  return {
    stage, overlay, ctx, modules, render, ensure, prepare, complete, wanted, setSubject,
    setOverlayEnabled(on) { overlayOn = on; stage.setOverlay(on ? overlay : null); },
    get overlayEnabled() { return overlayOn; },
    resize(w, h) { stage.resize(w, h); },
    /** ms of work done by complete() so far */
    get spent() { return spent; },
    stop() { gone = true; },                 // the context is lost: no more building
    dispose() { gone = true; instances.forEach((i) => i && i.dispose && i.dispose()); stage.dispose(); },
  };
}
