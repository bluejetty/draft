// DOORS OPEN AS YOU WALK UP TO THEM -- in THE WALKTHROUGH (walk.js).
//
// jb, 29 Nov 2026: "can we make the doors open to 90 degrees when the user
// walks near it".
//
// Come within OPEN_FT of a door (measured to the door itself, so a wide
// garage door opens along its whole width) and it opens; walk on past
// CLOSE_FT and it shuts again. Each door opens the way it is drawn
// (house-mesh.js doorOpener tags its leaves):
//   a single, a GARDEN or SIDELIGHT leaf   swings 90 degrees on its hinge, to
//                                          the side the plan swings it
//                                          (FLIP HINGE, FLIP SWING)
//   FRENCH                                 both leaves swing (OPPOSITE
//                                          SWING: one each way)
//   POCKET                                 slides back into the wall
//   BARN                                   slides along the wall's face
//   SLIDE, BYPASS                          one panel slides over the other
//   a garage door                          tips up under the garage ceiling
// Doors never stopped the walker (walk.js BLOCK_KINDS has no 'door'), so
// this is what you see, not where you can go: the opening was always open.
//
// Only the leaves' corners move, in the viewer's own face list, and the
// painters are handed the faces again (viewer.js applyView), so PLAIN and
// WEBGL, TAKE PHOTO and EXPORT all see the same open door. WALK off: every
// door shuts, and the house is as it was built.
(function () {
  'use strict';
  if (window.DraftWalkDoors) return;

  const V = () => window.DraftViewer;
  const W = () => window.DraftViewerWalk;

  const OPEN_FT = 4.5;    // nearer than this to a door, it opens
  const CLOSE_FT = 6;     // further than this, it shuts
  const SWING_S = 0.7;    // seconds from shut to open
  const BELOW_FT = 3.5;   // your feet may be this far under its sill (grade outside)
  const rad = d => d * Math.PI / 180;

  // ── THE DOORS IN THE HOUSE ─────────────────────────────────────────────
  let known = null;       // the face list `doors` was read from
  let doors = [];         // [{ door, leaves:[face], k, want }]

  function doorsOf(faces) {
    if (known === faces) return doors;
    const byDoor = new Map();
    (faces || []).forEach(f => {
      const sv = f && f.swing;
      if (!sv || !sv.door) return;
      if (!sv.base) sv.base = f.pts.map(p => ({ x: p.x, y: p.y, z: p.z }));
      if (!byDoor.has(sv.door)) byDoor.set(sv.door, { door: sv.door, leaves: [], k: 0, want: 0 });
      byDoor.get(sv.door).leaves.push(f);
    });
    known = faces;
    doors = [...byDoor.values()];
    return doors;
  }

  // ── WHERE A LEAF IS, k of the way open (0 shut, 1 open) ────────────────
  function moved(sv, k) {
    const base = sv.base;
    if (!(k > 0)) return base.map(p => ({ ...p }));
    if (sv.mode === 'swing') {
      const a = rad(90 * k), c = Math.cos(a), s = Math.sin(a);
      return base.map(p => {
        const dx = p.x - sv.hx, dz = p.z - sv.hz;
        const along = dx * sv.ux + dz * sv.uz, across = dx * sv.nx + dz * sv.nz;
        const a2 = along * c - across * s, c2 = along * s + across * c;
        return { x: sv.hx + sv.ux * a2 + sv.nx * c2, y: p.y, z: sv.hz + sv.uz * a2 + sv.nz * c2 };
      });
    }
    if (sv.mode === 'lift') {
      // About the head: what hung below it comes up level into the garage.
      const a = rad(90 * k), c = Math.cos(a), s = Math.sin(a);
      return base.map(p => {
        const down = sv.hy - p.y;
        const out = (p.x - sv.hx) * sv.nx + (p.z - sv.hz) * sv.nz;
        const d2 = down * c - out * s, o2 = down * s + out * c;
        const ox = p.x - sv.nx * out, oz = p.z - sv.nz * out;   // on the head's plane
        return { x: ox + sv.nx * o2, y: sv.hy - d2, z: oz + sv.nz * o2 };
      });
    }
    // Sliders: first out off the wall's middle (if they ride a face), then along.
    const outK = Math.min(1, k * 3);
    const off = (sv.off || 0) * outK;
    const along = sv.mode === 'slideOver' ? sv.len * k : -sv.len * k;
    return base.map(p => ({
      x: p.x + sv.ux * along + sv.nx * off,
      y: p.y,
      z: p.z + sv.uz * along + sv.nz * off,
    }));
  }

  function place(d) {
    d.leaves.forEach(f => { f.pts = moved(f.swing, d.k); });
  }

  // Feet from (x, z) to the door's line across its opening.
  function distTo(door, x, z) {
    const dx = door.bx - door.ax, dz = door.bz - door.az;
    const L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - door.ax) * dx + (z - door.az) * dz) / L2));
    return Math.hypot(x - (door.ax + dx * t), z - (door.az + dz * t));
  }

  // ── EACH FRAME ─────────────────────────────────────────────────────────
  // Which doors want open, and each a step of dt seconds toward it.
  // Returns true when a leaf moved (the painters are handed the faces again).
  function update(dt) {
    const v = V(), w = W();
    if (!v || !w) return false;
    const list = doorsOf(v.state.faces);
    if (!list.length) return false;
    const walker = w.walker;
    const step = dt / SWING_S;
    let changed = false;
    list.forEach(d => {
      if (walker.on) {
        const near = walker.feet > d.door.y0 - BELOW_FT && walker.feet < d.door.y1 - 1;
        const dist = near ? distTo(d.door, walker.x, walker.z) : Infinity;
        if (dist < OPEN_FT) d.want = 1;
        else if (dist > CLOSE_FT) d.want = 0;
      } else {
        d.want = 0;
      }
      const k = d.want > d.k ? Math.min(d.want, d.k + step) : Math.max(d.want, d.k - step);
      if (k !== d.k) { d.k = k; place(d); changed = true; }
    });
    if (changed) v.applyView();
    return changed;
  }

  // Every door shut at once (WALK off), the house as it was built.
  function shutAll() {
    let changed = false;
    doors.forEach(d => {
      d.want = 0;
      if (d.k !== 0) { d.k = 0; place(d); changed = true; }
    });
    if (changed && V()) V().applyView();
  }

  // ── THE CLOCK: runs only while you walk ────────────────────────────────
  let running = false, last = 0, sharpen = null;
  function frame(now) {
    if (document.body.dataset.walking !== '1') { running = false; shutAll(); return; }
    const dt = Math.min(0.06, Math.max(0, (now - last) / 1000));
    last = now;
    if (update(dt)) {
      // While a door moves the plain painter draws its quick half-size
      // picture (viewer.js state.lowRes), sharp again when it stops.
      const v = V();
      if (v.state.painter && v.state.painter.kind === 'plain') {
        v.state.lowRes = true;
        clearTimeout(sharpen);
        sharpen = setTimeout(() => { v.state.lowRes = false; v.redraw(); }, 180);
      }
    }
    requestAnimationFrame(frame);
  }
  function watch() {
    if (running || document.body.dataset.walking !== '1') {
      if (document.body.dataset.walking !== '1') shutAll();
      return;
    }
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  function boot() {
    if (!document.body) return;
    new MutationObserver(watch).observe(document.body, { attributes: true, attributeFilter: ['data-walking'] });
    watch();
  }

  window.DraftWalkDoors = Object.freeze({
    OPEN_FT, CLOSE_FT, SWING_S,
    update, shutAll, moved,
    doors: () => doorsOf(V() && V().state.faces),
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
