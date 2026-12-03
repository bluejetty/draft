// WHERE YOU WERE -- the 3D view remembers its spot (jb, 3 Dec 2026: "on the
// 3D walkthrough can you save the location of a user so if they leave and
// come back they will be in the same location, and allow them to RESET the
// walkthrough (maybe a reset button beside DRONE / WALK) also keep location
// of DRONE and RESET on press of RESET").
//
// Two spots a house, kept apart:
//   DRONE -- the camera turning round the outside (target, yaw, pitch,
//            distance). Opening the house again puts it back.
//   WALK  -- where the walker stands and looks (x, z, feet, yaw, pitch).
//            Pressing WALK again puts you back there instead of out front.
// Both live in this browser (localStorage 'draft-viewer-spots'), so closing
// the tab and coming back tomorrow finds them too.
//
// RESET (the chip beside WALK / DRONE) forgets both for this house and puts
// the view back where it starts: walking, out front facing the front door;
// turning round, the whole house in the window as it first opens.
//
// WHICH HOUSE: a spot belongs to the house it was taken in, so another house
// never opens at this one's spot. The house is known by the PROJECT tab's
// name and address when they are typed; else by its file name; else (OPEN
// IN 3D from the drafter, which names every house the same) by its size and
// storeys. A spot that no longer lands on the house (it was redrawn) is
// dropped and you start out front as before. Sheets (the LAYOUT 3D
// viewport) neither keep nor read spots: their camera is the sheet's.
(function () {
  'use strict';
  if (window.DraftViewerSpots) return;

  const KEY = 'draft-viewer-spots';
  const KEEP = 40;          // houses remembered; the longest unvisited goes first
  const SAVE_MS = 400;      // a spot is written this long after it stops changing
  const V = () => window.DraftViewer;
  const $ = id => document.getElementById(id);
  const embed = () => document.body.dataset.embed === '1';
  const walking = () => document.body.dataset.walking === '1';
  const num = n => typeof n === 'number' && Number.isFinite(n);

  function readAll() {
    try {
      const got = JSON.parse(localStorage.getItem(KEY) || '{}');
      return got && typeof got === 'object' && !Array.isArray(got) ? got : {};
    } catch (e) { return {}; }
  }
  function writeAll(all) {
    const names = Object.keys(all);
    if (names.length > KEEP) {
      names.sort((a, b) => (all[a].t || 0) - (all[b].t || 0))
        .slice(0, names.length - KEEP).forEach(n => { delete all[n]; });
    }
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* private window, or full */ }
  }

  // ── WHICH HOUSE ────────────────────────────────────────────────────────
  const GENERIC = /^(drawing|sheet|untitled)?$|model space/i;
  const clean = s => String(s || '').replace(/\.(draft|json|zip)$/i, '').replace(/\s+/g, ' ').trim().toLowerCase();

  function houseKey(state) {
    const s = state || (V() && V().state);
    if (!s || !s.faces || !s.faces.length) return null;
    const info = (s.saved && s.saved.projectInfo) || {};
    const typed = [info.projectName || info.name, info.address].map(clean).filter(Boolean).join(' | ');
    if (typed) return `project:${typed}`;
    const name = clean(s.name);
    if (name && !GENERIC.test(name)) return `file:${name}`;
    // Its size (to the nearest 2 ft) and its storeys: the same house opened
    // again matches, and a small edit inside it does not lose the spot.
    const b = s.bounds;
    if (!b) return null;
    const r = n => Math.round(n / 2) * 2;
    const storeys = s.stack && s.stack.floors ? s.stack.floors.length : 0;
    return `size:${r(b.hi.x - b.lo.x)}x${r(b.hi.z - b.lo.z)}x${r(b.hi.y - b.lo.y)}@${r(b.lo.x)},${r(b.lo.z)}/${storeys}`;
  }

  // ── SAVING, A MOMENT AFTER THE VIEW STOPS MOVING ───────────────────────
  let pending = null, timer = null;
  function flush() {
    clearTimeout(timer); timer = null;
    if (!pending) return;
    const { key, field, spot } = pending;
    pending = null;
    const all = readAll();
    all[key] = { ...(all[key] || {}), [field]: spot, t: Date.now() };
    writeAll(all);
  }
  function later(key, field, spot) {
    if (pending && (pending.key !== key || pending.field !== field)) flush();
    pending = { key, field, spot };
    clearTimeout(timer);
    timer = setTimeout(flush, SAVE_MS);
  }

  const goodCamera = c => c && c.target && num(c.target.x) && num(c.target.y) && num(c.target.z)
    && num(c.yaw) && num(c.pitch) && num(c.dist) && c.dist > 0 && num(c.fov) && c.fov > 0;

  // viewer.js calls this each time it draws.
  function seen(camera) {
    const v = V();
    if (embed() || !v || !goodCamera(camera)) return;
    const key = houseKey(v.state);
    if (!key) return;
    if (walking()) {
      const W = window.DraftViewerWalk;
      if (!W || !W.walker.on) return;
      const w = W.walker;
      if (![w.x, w.z, w.feet, w.yaw, w.pitch].every(num)) return;
      later(key, 'walk', { x: w.x, z: w.z, feet: w.feet, kind: w.kind, group: w.group, yaw: w.yaw, pitch: w.pitch });
    } else {
      const { target, yaw, pitch, dist, fov } = camera;
      later(key, 'drone', { target: { ...target }, yaw, pitch, dist, fov });
    }
  }

  function spotFor(state, field) {
    if (embed()) return null;
    const key = houseKey(state);
    if (!key) return null;
    if (pending && pending.key === key) flush();
    const got = readAll()[key];
    return got && got[field] ? got[field] : null;
  }

  // The DRONE camera this house was left at (viewer.js, opening a house).
  function drone(state) {
    const c = spotFor(state, 'drone');
    return goodCamera(c) ? { target: { ...c.target }, yaw: c.yaw, pitch: c.pitch, dist: c.dist, fov: c.fov } : null;
  }

  // Where the walker was left in this house (walk.js, pressing WALK).
  function walk(state) {
    const w = spotFor(state, 'walk');
    return w && [w.x, w.z, w.feet, w.yaw, w.pitch].every(num) ? { ...w } : null;
  }

  function forget(state) {
    const key = houseKey(state);
    if (!key) return;
    if (pending && pending.key === key) { clearTimeout(timer); timer = null; pending = null; }
    const all = readAll();
    if (all[key]) { delete all[key]; writeAll(all); }
  }

  // ── RESET ──────────────────────────────────────────────────────────────
  function reset() {
    const v = V();
    if (!v || !v.state.faces || !v.state.faces.length) return;
    forget(v.state);
    const W = window.DraftViewerWalk;
    if (walking() && W && W.walker.on) {
      W.startFront();
      v.setStatus('RESET: back out front, facing the front door.');
    } else {
      v.home();
      v.setStatus(`RESET: ${v.state.name} back to where it starts.`);
    }
  }

  // RESET sits just right of WALK / DRONE, level with it; on a picture too
  // narrow for that, just above its right end.
  function place() {
    const btn = $('walk-reset'), walkBtn = $('walk'), stage = $('stage');
    if (!btn || !walkBtn || !stage || btn.hidden) return;
    const s = stage.getBoundingClientRect(), w = walkBtn.getBoundingClientRect();
    const bw = btn.offsetWidth, bh = btn.offsetHeight, gap = 8;
    let left = w.right - s.left + gap, top = w.top - s.top + (w.height - bh) / 2;
    if (left + bw > s.width - 6) { left = w.right - s.left - bw; top = w.top - s.top - bh - 6; }
    btn.style.left = `${Math.round(left)}px`;
    btn.style.top = `${Math.round(top)}px`;
  }

  function boot() {
    const btn = $('walk-reset');
    if (!btn || !V()) return;
    if (embed()) { btn.hidden = true; return; }
    btn.addEventListener('click', reset);
    window.addEventListener('draft-viewer-shown', () => {
      const v = V();
      btn.disabled = !(v.state.shown && v.state.shown.length);
      place();
    });
    new ResizeObserver(place).observe($('stage'));
    new ResizeObserver(place).observe($('walk'));
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
    place();
  }

  window.DraftViewerSpots = Object.freeze({ KEY, houseKey, seen, drone, walk, forget, reset, flush, place });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
