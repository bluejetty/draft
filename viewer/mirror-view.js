// mirror-view.js -- FLIP AND REVERSE THE PLAN IN 3D (jb, 3 Dec 2026: "allow
// user to flip and reverse the plan, i guess this can be done for the houses
// too").
//
// FLIP mirrors the house left for right (east-west, across x); REVERSE
// mirrors it front for back (north-south, across z). Both at once is the
// house turned half round. Only what is on the screen is mirrored, about the
// middle of the house's own box (so the box, the cut slider and the camera's
// framing stay where they were): the .draft is never touched, and a fresh
// file opens unmirrored.
//
// The viewer now offers REVERSE only: its FLIP button was taken off (jb,
// 6 Dec 2026: "the FLIP (plan) one beside it isn't needed"), so it always
// passes sx = 1. The SECTION panel's own FLIP (cut side) is unrelated.
//
// Every face is copied, not changed, so the house as built stays to go back
// to. A mirror turns a face's corners round the other way, so their order is
// turned back (the painters light and cull by that order) with each edge's
// seam flag kept on its own edge. What else a face carries in plan feet goes
// through the same mirror: a finish's texture frame (tex), a window's
// reflection frame (refl), and a door leaf's swing (walk-doors.js), whose
// hinge, frame and opening line all mirror; each door is copied once, so its
// leaves still share it.
(function () {
  'use strict';
  if (window.DraftMirrorView) return;

  function mirrorFaces(faces, c, sx, sz) {
    if (sx === 1 && sz === 1) return faces;
    const turn = sx * sz < 0;
    const X = x => c.x + (x - c.x) * sx;
    const Z = z => c.z + (z - c.z) * sz;
    const P = p => ({ ...p, x: X(p.x), z: Z(p.z) });
    const D = d => (d && typeof d === 'object' ? { ...d, x: d.x * sx, z: d.z * sz } : d);
    const doors = new Map(), swings = new Map();
    const door = d => {
      if (!doors.has(d)) doors.set(d, { ...d, ax: X(d.ax), bx: X(d.bx), az: Z(d.az), bz: Z(d.bz) });
      return doors.get(d);
    };
    const swing = s => {
      if (!swings.has(s)) {
        const o = { ...s };
        delete o.base;            // walk-doors.js reads the shut leaf afresh
        if (Number.isFinite(s.hx)) o.hx = X(s.hx);
        if (Number.isFinite(s.hz)) o.hz = Z(s.hz);
        if (Number.isFinite(s.ux)) o.ux = s.ux * sx;
        if (Number.isFinite(s.uz)) o.uz = s.uz * sz;
        if (Number.isFinite(s.nx)) o.nx = s.nx * sx;
        if (Number.isFinite(s.nz)) o.nz = s.nz * sz;
        if (s.door && typeof s.door === 'object') o.door = door(s.door);
        swings.set(s, o);
      }
      return swings.get(s);
    };
    return faces.map(f => {
      // A door leaf walked open is mirrored shut (its own shut corners).
      const from = f.swing && Array.isArray(f.swing.base) ? f.swing.base : f.pts;
      const g = { ...f, pts: from.map(P) };
      if (turn) {
        g.pts.reverse();
        if (Array.isArray(f.seams)) {
          const n = f.seams.length;
          g.seams = f.seams.map((_, j) => f.seams[(2 * n - 2 - j) % n]);
        }
      }
      if (f.tex && typeof f.tex === 'object') {
        g.tex = { ...f.tex, ax: D(f.tex.ax) };
        if (f.tex.ay) g.tex.ay = D(f.tex.ay);
        if (Number.isFinite(f.tex.ox)) g.tex.ox = X(f.tex.ox);
        if (Number.isFinite(f.tex.oz)) g.tex.oz = Z(f.tex.oz);
      }
      if (f.refl && typeof f.refl === 'object') g.refl = { ...f.refl, ax: D(f.refl.ax) };
      if (f.swing && typeof f.swing === 'object') g.swing = swing(f.swing);
      return g;
    });
  }

  // The SECTION cut as the unmirrored house sees it: the same plane, from
  // the other side when its axis is mirrored.
  function unmirrorPlane(plane, c, sx, sz) {
    if (!plane) return plane;
    const s = plane.axis === 'x' ? sx : plane.axis === 'z' ? sz : 1;
    if (s === 1) return plane;
    return { ...plane, value: 2 * c[plane.axis] - plane.value, keepBelow: !plane.keepBelow };
  }

  window.DraftMirrorView = Object.freeze({ mirrorFaces, unmirrorPlane });
})();
