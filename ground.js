// THE GROUND (jb, 29 Nov 2026): "for the house i have a grass and dirt, but
// i never actually drew it... i should make an actual GROUND / GRASS object
// maybe like floor? i'd like it to fill in the site area and leave a hole
// for the house location" -- and "then i can move it up and down as a block
// or pick points at corners or on the surface to add elevation points".
//
// ONE PER DRAWING, kept on the file as `drawing.ground`. A drawing with no
// `ground` at all HAS one: it is made for every house, on SITE, filling the
// PROPERTY LINE. The record is written only once the drafter changes it:
//
//   ground: {
//     off:      true            -- DELETED. The 3D has no grass at all.
//     points:   [{x, z}, ...]   -- ITS OWN SHAPE (OBJ/PROP OWN SHAPE). Left
//                                  out, it follows the property line.
//     heightIn: 0               -- the whole ground up (+) or down (-) from
//                                  the house's grade, in inches.
//     dirtFt:   3               -- the dirt under the grass, in feet.
//   }
//
// HOLES the drafter cuts by hand are surfaceOpenings with hostType 'ground'
// (a pond, a patio), as a floor's are. The house's own hole is never stored:
// it is wherever the foundation stands, so it follows the walls.
//
// ELEVATION POINTS (jb, 29 Nov 2026: "pick points at corners or on the
// surface to add elevation points"), part 2:
//
//   ground.elevationPoints: [{ id, x, z, heightIn }, ...]
//
// Each is a spot on the plan with its own height, in inches from the
// house's grade (jb: "house grade"), the same 0 the block HEIGHT counts
// from. The grass is then flat triangles between them (a TIN, surface()
// below): every corner of the ground's edge and every corner of the house
// is a point too, at the block HEIGHT unless a point of the drafter's
// stands on it -- so the ground at the house stays flat "until user
// adjusts" (jb), and the slope starts from there. No points: flat, as part 1.
// The elevations' and sections' grade line does not follow them yet (jb:
// "later").
//
// Loaded by MODEL.html (paint, pick, OBJ/PROP) and by the ROUGH 3D viewer
// (the grass and dirt), so both read the same ground.
(function () {
  'use strict';

  const SITE_LEVEL_ID = 8;
  const DIRT_FT = 3;
  const DIRT_MIN_FT = 0.5;
  const DIRT_MAX_FT = 20;
  const HEIGHT_MAX_IN = 20 * 12;
  // With no property line drawn: the ground reaches this far past the house.
  const MARGIN_FT = 15;

  const num = v => (Number.isFinite(Number(v)) ? Number(v) : null);
  const isPoint = p => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.z));
  const flat = pts => {
    const G = window.DraftGeometry2D;
    const ring = (G && G.flattenLoop ? G.flattenLoop(pts) : pts) || [];
    return ring.filter(isPoint).map(p => ({ x: Number(p.x), z: Number(p.z) }));
  };

  // THE PROPERTY LINE: the one outline that says it is the lot (`site:
  // true`), the reader lot-sizes.js siteOutlineOf uses -- or, when this file
  // shows a SITE PLAN hologram's lot instead (REGISTRATION's boxes,
  // hologram.js siteLots: a hologram's lot shows while this file has none of
  // its own), that lot where the hologram stands (jb, 29 Nov 2026: a site
  // drawn on its own and brought in as a hologram). Then it is
  // { points, hologram: its id }, not an outline of this file.
  function ownLot(saved) {
    return (Array.isArray(saved && saved.outlines) ? saved.outlines : [])
      .find(o => o && o.site === true && Array.isArray(o.points) && o.points.length >= 3) || null;
  }
  function propertyLine(saved) {
    const own = ownLot(saved);
    const H = window.DraftHologram;
    if (H && H.siteLots && Array.isArray(saved && saved.holograms) && saved.holograms.length) {
      try {
        const lots = H.siteLots(saved);
        const pick = lots.find(l => l.shown && (l.key === 'own' || (Array.isArray(l.points) && l.points.length >= 3)));
        if (pick) return pick.key === 'own' ? own : { points: pick.points, hologram: pick.key, name: pick.name };
        if (lots.length) return null;
      } catch (e) { /* a hologram that will not read leaves this file's own lot */ }
    }
    return own;
  }

  function record(saved) {
    const g = saved && saved.ground;
    return g && typeof g === 'object' ? g : null;
  }
  const isOff = saved => record(saved)?.off === true;
  const hasOwnShape = saved => {
    const g = record(saved);
    return !!g && Array.isArray(g.points) && g.points.filter(isPoint).length >= 3;
  };
  const heightIn = saved => {
    const v = num(record(saved)?.heightIn);
    return v === null ? 0 : Math.max(-HEIGHT_MAX_IN, Math.min(HEIGHT_MAX_IN, v));
  };
  const dirtFt = saved => {
    const v = num(record(saved)?.dirtFt);
    return v === null || v <= 0 ? DIRT_FT : Math.max(DIRT_MIN_FT, Math.min(DIRT_MAX_FT, v));
  };

  // THE GROUND'S EDGE as a plan ring: its own shape, else the property line,
  // else null (the 3D falls back to MARGIN_FT round the house). Deleted, null.
  function ring(saved) {
    if (isOff(saved)) return null;
    if (hasOwnShape(saved)) return flat(record(saved).points);
    const lot = propertyLine(saved);
    return lot ? flat(lot.points) : null;
  }
  // Where the edge comes from, in the words OBJ/PROP shows.
  function source(saved) {
    if (hasOwnShape(saved)) return 'own';
    const lot = propertyLine(saved);
    return lot ? (lot.hologram ? 'hologram' : 'lot') : 'house';
  }

  // THE HOLES CUT BY HAND (hostType 'ground'), as plan rings.
  function handHoles(saved) {
    return (Array.isArray(saved && saved.surfaceOpenings) ? saved.surfaceOpenings : [])
      .filter(h => h && h.hostType === 'ground' && Array.isArray(h.points) && h.points.length >= 3)
      .map(h => flat(h.points)).filter(r => r.length >= 3);
  }

  // A box MARGIN_FT round a plan box, as a ring: the ground with no lot.
  function marginRing(box) {
    return [{ x: box.minX - MARGIN_FT, z: box.minZ - MARGIN_FT }, { x: box.maxX + MARGIN_FT, z: box.minZ - MARGIN_FT },
      { x: box.maxX + MARGIN_FT, z: box.maxZ + MARGIN_FT }, { x: box.minX - MARGIN_FT, z: box.maxZ + MARGIN_FT }];
  }

  // A press at a plan point: inside the ring and in none of the holes.
  function inside(r, pt) {
    if (!r || r.length < 3) return false;
    let isIn = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i, i += 1) {
      const a = r[i], b = r[j];
      if ((a.z > pt.z) !== (b.z > pt.z) && pt.x < ((b.x - a.x) * (pt.z - a.z)) / (b.z - a.z) + a.x) isIn = !isIn;
    }
    return isIn;
  }

  // ── ELEVATION POINTS ────────────────────────────────────────────────────
  // The drafter's points that read: a plan spot and a height in inches.
  function elevationPoints(saved) {
    const g = record(saved);
    return (Array.isArray(g && g.elevationPoints) ? g.elevationPoints : [])
      .filter(p => isPoint(p) && num(p.heightIn) !== null)
      .map(p => ({ id: p.id, x: Number(p.x), z: Number(p.z),
        heightIn: Math.max(-HEIGHT_MAX_IN, Math.min(HEIGHT_MAX_IN, Number(p.heightIn))) }));
  }
  // Within this of a corner, a point of the drafter's IS that corner (feet).
  const SAME_SPOT_FT = 0.25;
  // The house's edge is held flat by points this far apart along it (feet),
  // so no triangle reaching across the hole can tilt the grass at the wall.
  const HOUSE_STEP_FT = 2;

  // DELAUNAY, Bowyer-Watson: the triangles between plan points [{x, z}],
  // as index triples. Fine for the few hundred points a lot carries.
  function delaunay(pts) {
    const n = pts.length;
    if (n < 3) return [];
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    pts.forEach(p => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); });
    const d = Math.max(x1 - x0, z1 - z0, 1) * 20, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const all = pts.concat([{ x: cx - d, z: cz - d }, { x: cx + d, z: cz - d }, { x: cx, z: cz + d }]);
    const circ = (a, b, c) => {
      const A = all[a], B = all[b], C = all[c];
      const D = 2 * (A.x * (B.z - C.z) + B.x * (C.z - A.z) + C.x * (A.z - B.z));
      if (Math.abs(D) < 1e-12) return { x: 0, z: 0, r2: Infinity };
      const a2 = A.x * A.x + A.z * A.z, b2 = B.x * B.x + B.z * B.z, c2 = C.x * C.x + C.z * C.z;
      const x = (a2 * (B.z - C.z) + b2 * (C.z - A.z) + c2 * (A.z - B.z)) / D;
      const z = (a2 * (C.x - B.x) + b2 * (A.x - C.x) + c2 * (B.x - A.x)) / D;
      return { x, z, r2: (A.x - x) ** 2 + (A.z - z) ** 2 };
    };
    let tris = [{ v: [n, n + 1, n + 2], c: circ(n, n + 1, n + 2) }];
    for (let i = 0; i < n; i += 1) {
      const p = all[i];
      const bad = [], keep = [];
      tris.forEach(t => ((p.x - t.c.x) ** 2 + (p.z - t.c.z) ** 2 < t.c.r2 * (1 + 1e-12) ? bad : keep).push(t));
      const edges = new Map();
      bad.forEach(t => [[t.v[0], t.v[1]], [t.v[1], t.v[2]], [t.v[2], t.v[0]]].forEach(([a, b]) => {
        const k = a < b ? `${a},${b}` : `${b},${a}`;
        edges.set(k, edges.has(k) ? null : [a, b]);
      }));
      edges.forEach(e => { if (e) keep.push({ v: [e[0], e[1], i], c: circ(e[0], e[1], i) }); });
      tris = keep;
    }
    return tris.filter(t => t.v.every(k => k < n)).map(t => t.v);
  }

  // THE SURFACE: null with no points of the drafter's (the ground is flat at
  // its block HEIGHT). Otherwise { tris: [[{x, z, h}, ...3]], heightAt(x, z) }
  // with h in inches from the house's grade. `edge` is the ground's edge and
  // `houses` the house rings (each as plan rings).
  function surface(saved, edge, houses) {
    const own = elevationPoints(saved);
    if (!own.length) return null;
    const block = heightIn(saved);
    const verts = own.map(p => ({ x: p.x, z: p.z, h: p.heightIn }));
    const add = (x, z) => {
      if (verts.some(v => Math.hypot(v.x - x, v.z - z) < SAME_SPOT_FT)) return;
      verts.push({ x, z, h: block });
    };
    (edge || []).forEach(p => add(p.x, p.z));
    (houses || []).forEach(r => r.forEach((p, i) => {
      const q = r[(i + 1) % r.length];
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      const steps = Math.max(1, Math.ceil(len / HOUSE_STEP_FT));
      for (let k = 0; k < steps; k += 1) add(p.x + (q.x - p.x) * k / steps, p.z + (q.z - p.z) * k / steps);
    }));
    const tris = delaunay(verts).map(t => t.map(k => verts[k]))
      .filter(([a, b, c]) => Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) > 1e-9);
    const heightAt = (x, z) => {
      for (const [a, b, c] of tris) {
        const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
        const l1 = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / det;
        const l2 = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / det;
        const l3 = 1 - l1 - l2;
        if (l1 >= -1e-9 && l2 >= -1e-9 && l3 >= -1e-9) return l1 * a.h + l2 * b.h + l3 * c.h;
      }
      return block;
    };
    return { tris, heightAt, block };
  }

  window.DraftGround = Object.freeze({
    SITE_LEVEL_ID, DIRT_FT, DIRT_MIN_FT, DIRT_MAX_FT, HEIGHT_MAX_IN, MARGIN_FT, SAME_SPOT_FT,
    propertyLine, record, isOff, hasOwnShape, heightIn, dirtFt, ring, source, handHoles, marginRing, inside,
    elevationPoints, delaunay, surface,
  });
})();
