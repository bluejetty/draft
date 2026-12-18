// site-footprint.js -- THE BUILDING ON THE SITE PLAN, AND THE SITE PLAN ON
// THE BUILDING (jb, 18 Dec 2026, North Point).
//
// "i drew the site plan in its own file... i'd like the site plan to show the
// outline of where the building is so when i draw the parking lot trees etc
// they will be positioned properly", and "i'd like to bring the SITE PLAN
// into the Compiled Plan as a Hologram". Two files, each a hologram in the
// other, each refreshed from the other:
//
//   * A drawing with floors brought into a standalone SITE PLAN comes in as
//     its FOOTPRINT ONLY -- "for when the site plan loads the compiled plan we
//     only need the outline ... very simplified and easy to manipulate". The
//     ground floor's outer outline of every building in it (its own walls and
//     the walls of the phases and suites inside it), each named, and its lot
//     so the green registration mark and ALIGN still work.
//
//   * The SITE PLAN brought back into that drawing finds the footprint of
//     that drawing inside it and places itself by it -- "can the compiled plan
//     get rid of showing the outline but use the outline to position itself
//     properly". The footprint is switched off inside it (hiddenInside), so
//     the building is not drawn twice.
//
// jb, same day: "i'd probably use it for houses too then if builder want to
// build the same plan on a different site plan it will be easy to change the
// site plan and leave the building alone". Nothing here is North Point's:
// a house file is a drawing with floors like any other.
(function () {
  'use strict';
  if (typeof window !== 'undefined' && window.DraftSiteFootprint) return;

  const SITE_LEVEL_ID = 8;
  const ROOF_LEVEL_ID = 7;
  const FOUNDATION_LEVEL_ID = 1;
  const NEST_DEPTH = 4;
  // The grid the walls are laid on to find their outside. Fine enough that
  // the outline lands within a cell of the real face, and every corner is
  // then put back exactly on the wall corner it came from.
  const CELL_FT = 0.25;
  const MAX_CELLS = 4000;
  const SIMPLIFY_FT = 0.3;
  const SNAP_FT = 0.6;
  const MIN_AREA_SQFT = 20;

  const num = v => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const list = (o, key) => (Array.isArray(o?.[key]) ? o[key] : []);
  const isPlanWall = w => Boolean(w && w.start && w.end && Number.isFinite(w.start.x) && Number.isFinite(w.end.x)
    && (w.view == null || w.view === 'plan'));
  const F = () => window.DraftDrawingFormat;
  const H = () => window.DraftHologram;

  // A storey: not the foundation, the roof, the site or a shelf.
  const isStorey = id => id !== null && id > FOUNDATION_LEVEL_ID && id !== ROOF_LEVEL_ID && id !== SITE_LEVEL_ID
    && id < 100;

  // ── A WALL'S BODY ───────────────────────────────────────────────────────
  // The band between its faces (geometry-2d wallFaceOffsets, the rule every
  // painter uses), and at each joint the patch the outside of the corner is
  // missing -- the same bodies suites/suite-plan.js wallBodies builds.
  const thicknessFt = wall => {
    try { return H()?.wallThicknessFt ? H().wallThicknessFt(wall) : window.DraftWallTypes.wallThicknessFt(wall); }
    catch (_) { return 0.5; }
  };
  const frameOf = wall => {
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
    const len = Math.hypot(dx, dz);
    if (!(len > 1e-6)) return null;
    const u = { x: dx / len, z: dz / len }, n = { x: -u.z, z: u.x };
    let offs;
    try {
      const { startOff, endOff } = window.DraftGeometry2D.wallFaceOffsets(wall, thicknessFt(wall));
      offs = [startOff, endOff];
    } catch (_) {
      const t = thicknessFt(wall) / 2;
      offs = [-t, t];
    }
    return { wall, u, n, len, offs };
  };
  const at = (p, f, along, across) => ({ x: p.x + f.u.x * along + f.n.x * across, z: p.z + f.u.z * along + f.n.z * across });
  const cross = (p, d, q, e) => {
    const k = d.x * e.z - d.z * e.x;
    if (Math.abs(k) < 1e-9) return null;
    const t = ((q.x - p.x) * e.z - (q.z - p.z) * e.x) / k;
    return { x: p.x + d.x * t, z: p.z + d.z * t };
  };
  const hull = pts => {
    const P = pts.slice().sort((a, b) => a.x - b.x || a.z - b.z);
    if (P.length < 3) return P;
    const turn = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
    const lo = [], hi = [];
    P.forEach(p => { while (lo.length > 1 && turn(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); });
    P.slice().reverse().forEach(p => { while (hi.length > 1 && turn(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); });
    return lo.slice(0, -1).concat(hi.slice(0, -1));
  };
  const near = (a, b) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.z - b.z) < 0.01;
  const wallBodies = walls => {
    const frames = walls.filter(isPlanWall).map(frameOf).filter(Boolean);
    const out = frames.map(f => [
      at(f.wall.start, f, 0, f.offs[0]), at(f.wall.start, f, f.len, f.offs[0]),
      at(f.wall.start, f, f.len, f.offs[1]), at(f.wall.start, f, 0, f.offs[1]),
    ]);
    for (let i = 0; i < frames.length; i++) {
      for (let j = i + 1; j < frames.length; j++) {
        const A = frames[i], B = frames[j];
        if (Math.abs(A.u.x * B.u.z - A.u.z * B.u.x) < 1e-3) continue;
        const P = [A.wall.start, A.wall.end].find(p => near(p, B.wall.start) || near(p, B.wall.end));
        if (!P) continue;
        const pts = [];
        A.offs.forEach(oa => B.offs.forEach(ob => {
          const c = cross(at(A.wall.start, A, 0, oa), A.u, at(B.wall.start, B, 0, ob), B.u);
          if (c && Math.hypot(c.x - P.x, c.z - P.z) < 4) pts.push(c);
        }));
        if (pts.length === 4) out.push(hull(pts));
      }
    }
    return out;
  };

  // ── EVERY WALL IN THE FILE, WHERE IT STANDS IN THE FILE ─────────────────
  // Its own, and each shown hologram's (a phase, the suites in a phase),
  // carried through every hologram above it and onto the levels it stands
  // on here. `owner` is the top hologram it came in under, null for the
  // file's own: that is what names a building.
  const wallsOf = saved => {
    const out = [];
    list(saved, 'walls').filter(isPlanWall).forEach(w => out.push({ wall: w, levelId: num(w.levelId), owner: null }));
    const go = (holos, chain, depth, hidden) => holos.forEach(holo => {
      if (!holo || holo.hidden === true || hidden.has(String(holo.id)) || !holo.source) return;
      const here = [...chain, holo];
      const moved = H()?.levelsMoved ? H().levelsMoved(holo) : holo.source;
      const place = p => here.reduceRight((q, h) => F().hologramPoint(h, q), p);
      // A level inside a nested hologram is mapped by each one above it.
      const levelOf = id => here.slice(0, -1).reduceRight((lv, h) => {
        const map = h?.levelMap;
        if (lv === null || !map || typeof map !== 'object') return lv;
        return Object.prototype.hasOwnProperty.call(map, String(lv)) ? num(map[String(lv)]) : lv;
      }, num(id));
      const demo = new Set(list(holo.demo, 'walls').map(String));
      list(moved, 'walls').filter(isPlanWall).filter(w => !demo.has(String(w.id))).forEach(w => {
        const s = place(w.start), e = place(w.end);
        // Mirrored, the wall's left is its right: its faces swap.
        const flips = here.filter(h => h.flip === true).length % 2 === 1;
        const wall = { ...w, start: s, end: e };
        if (flips && (w.refLine === 'left' || w.refLine === 'right')) wall.refLine = w.refLine === 'left' ? 'right' : 'left';
        else if (flips && Number(w.offsetFt)) wall.offsetFt = -Number(w.offsetFt);
        out.push({ wall, levelId: levelOf(w.levelId), owner: here[0] });
      });
      if (depth < NEST_DEPTH) {
        const inside = new Set(list(holo, 'hiddenInside').map(String));
        go(list(holo.source, 'holograms'), here, depth + 1, inside);
      }
    });
    go(list(saved, 'holograms'), [], 0, new Set());
    return out;
  };

  // THE GROUND FLOOR: the lowest storey anything stands on -- MAIN FL on a
  // bungalow and a block of suites alike, the same rule the site sheet's own
  // footprint follows (layout-plan.js sitePlanParts).
  const groundOf = (walls, saved) => {
    const ids = [...new Set(walls.map(w => w.levelId).filter(isStorey))];
    const outlined = list(saved, 'outlines').filter(o => o && o.site !== true && isStorey(num(o.levelId)))
      .map(o => num(o.levelId));
    const all = [...new Set([...ids, ...outlined])];
    if (!all.length) return null;
    const elev = new Map(list(saved, 'levels').map(l => [num(l.id), num(l.elev)]));
    return all.sort((a, b) => ((elev.get(a) ?? a) - (elev.get(b) ?? b)) || a - b)[0];
  };

  // ── THE OUTSIDE OF A HEAP OF POLYGONS ───────────────────────────────────
  // Laid on a grid, the outside flooded in from the edge, and what the flood
  // never reached traced round. A room inside the walls is not outside, so
  // each building comes out as one solid outline.
  const outsideLoops = polys => {
    const pts = polys.flat();
    if (!pts.length) return [];
    const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x));
    const minZ = Math.min(...pts.map(p => p.z)), maxZ = Math.max(...pts.map(p => p.z));
    const cell = Math.max(CELL_FT, (maxX - minX) / MAX_CELLS, (maxZ - minZ) / MAX_CELLS);
    const x0 = minX - 2 * cell, z0 = minZ - 2 * cell;
    const W = Math.ceil((maxX - minX) / cell) + 4, D = Math.ceil((maxZ - minZ) / cell) + 4;
    const solid = new Uint8Array(W * D);
    polys.forEach(poly => {
      if (poly.length < 3) return;
      const zs = poly.map(p => p.z);
      const j0 = Math.max(0, Math.floor((Math.min(...zs) - z0) / cell));
      const j1 = Math.min(D - 1, Math.ceil((Math.max(...zs) - z0) / cell));
      for (let j = j0; j <= j1; j++) {
        const z = z0 + (j + 0.5) * cell;
        const xs = [];
        for (let k = 0; k < poly.length; k++) {
          const a = poly[k], b = poly[(k + 1) % poly.length];
          if ((a.z <= z) !== (b.z <= z)) xs.push(a.x + (z - a.z) / (b.z - a.z) * (b.x - a.x));
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          // Grown by half a cell either way so a body thinner than a cell
          // still closes the wall it belongs to.
          const i0 = Math.max(0, Math.floor((xs[k] - x0) / cell - 0.5));
          const i1 = Math.min(W - 1, Math.ceil((xs[k + 1] - x0) / cell - 0.5));
          for (let i = i0; i <= i1; i++) solid[j * W + i] = 1;
        }
      }
    });
    // The flood, from the frame of the grid.
    const outside = new Uint8Array(W * D);
    const stack = [];
    const push = (i, j) => {
      if (i < 0 || j < 0 || i >= W || j >= D) return;
      const k = j * W + i;
      if (outside[k] || solid[k]) return;
      outside[k] = 1; stack.push(k);
    };
    for (let i = 0; i < W; i++) { push(i, 0); push(i, D - 1); }
    for (let j = 0; j < D; j++) { push(0, j); push(W - 1, j); }
    while (stack.length) {
      const k = stack.pop(), i = k % W, j = (k - i) / W;
      push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1);
    }
    const inside = (i, j) => i >= 0 && j >= 0 && i < W && j < D && !outside[j * W + i];
    // Every edge between a cell inside and one outside, walked with the
    // inside on the left, chained into loops.
    const next = new Map();
    const key = (i, j) => `${i},${j}`;
    const edge = (a, b) => {
      const k = key(...a);
      if (!next.has(k)) next.set(k, []);
      next.get(k).push(b);
    };
    for (let j = 0; j < D; j++) {
      for (let i = 0; i < W; i++) {
        if (!inside(i, j)) continue;
        if (!inside(i, j - 1)) edge([i + 1, j], [i, j]);
        if (!inside(i, j + 1)) edge([i, j + 1], [i + 1, j + 1]);
        if (!inside(i - 1, j)) edge([i, j], [i, j + 1]);
        if (!inside(i + 1, j)) edge([i + 1, j + 1], [i + 1, j]);
      }
    }
    const loops = [];
    const used = new Set();
    next.forEach((outs, k0) => outs.forEach((first, n0) => {
      if (used.has(`${k0}>${n0}`)) return;
      const loop = [];
      let from = k0.split(',').map(Number), to = first, idx = n0;
      for (let guard = 0; guard < W * D * 4; guard++) {
        used.add(`${key(...from)}>${idx}`);
        loop.push(from);
        const k = key(...to);
        if (k === k0 && loop.length > 2) break;
        const options = next.get(k) || [];
        // Two ways on where two cells touch only at a corner: turn the
        // same way each time, so the loops do not cross.
        let pick = 0;
        if (options.length > 1) {
          const dir = [to[0] - from[0], to[1] - from[1]];
          pick = options.findIndex(o => (dir[0] * (o[1] - to[1]) - dir[1] * (o[0] - to[0])) > 0);
          if (pick < 0) pick = options.findIndex((o, n) => !used.has(`${k}>${n}`));
          if (pick < 0) pick = 0;
        }
        from = to; to = options[pick]; idx = pick;
        if (!to) break;
      }
      if (loop.length > 3) loops.push(loop.map(([i, j]) => ({ x: x0 + i * cell, z: z0 + j * cell })));
    }));
    return loops;
  };

  const areaOf = pts => Math.abs(pts.reduce((s, p, i) => {
    const q = pts[(i + 1) % pts.length];
    return s + p.x * q.z - q.x * p.z;
  }, 0) / 2);
  const segDist = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz;
    const t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L)) : 0;
    return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
  };
  const simplifyOpen = (pts, tol) => {
    if (pts.length < 3) return pts.slice();
    let best = 0, at = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = segDist(pts[i], pts[0], pts[pts.length - 1]);
      if (d > best) { best = d; at = i; }
    }
    if (best <= tol) return [pts[0], pts[pts.length - 1]];
    return [...simplifyOpen(pts.slice(0, at + 1), tol).slice(0, -1), ...simplifyOpen(pts.slice(at), tol)];
  };
  // Closed: split at the two points farthest apart, each half simplified.
  const simplifyLoop = (pts, tol) => {
    if (pts.length < 4) return pts;
    let a = 0, b = 0, best = -1;
    pts.forEach((p, i) => {
      const d = Math.hypot(p.x - pts[0].x, p.z - pts[0].z);
      if (d > best) { best = d; b = i; }
    });
    best = -1;
    pts.forEach((p, i) => {
      const d = Math.hypot(p.x - pts[b].x, p.z - pts[b].z);
      if (d > best) { best = d; a = i; }
    });
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const one = simplifyOpen(pts.slice(lo, hi + 1), tol);
    const two = simplifyOpen([...pts.slice(hi), ...pts.slice(0, lo + 1)], tol);
    return [...one.slice(0, -1), ...two.slice(0, -1)];
  };
  // EACH CORNER BACK ON THE WALL CORNER IT CAME FROM, so the outline is the
  // walls' own faces and not the grid's nearest guess at them.
  const snapped = (loop, corners) => loop.map(p => {
    let best = null, bestD = SNAP_FT;
    corners.forEach(c => {
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < bestD) { bestD = d; best = c; }
    });
    return best ? { x: best.x, z: best.z } : { x: p.x, z: p.z };
  }).filter((p, i, all) => !i || Math.hypot(p.x - all[i - 1].x, p.z - all[i - 1].z) > 1e-6);
  const insidePoly = (p, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };

  // ── A DRAWING'S FOOTPRINT ───────────────────────────────────────────────
  // [{ points, label }] in the drawing's own feet, ground floor, outside
  // faces; each named for the buildings standing in it (the top holograms),
  // or for the file when it is the file's own walls.
  const footprintOf = (saved, fileLabel = '') => {
    const walls = wallsOf(saved);
    const ground = groundOf(walls, saved);
    if (ground === null) return { ground: null, loops: [] };
    const here = walls.filter(w => w.levelId === ground);
    const polys = wallBodies(here.map(w => w.wall));
    // Outlines drawn on the ground floor are the building too.
    list(saved, 'outlines').filter(o => o && o.site !== true && num(o.levelId) === ground && list(o, 'points').length > 2)
      .forEach(o => polys.push(o.points.map(p => ({ x: p.x, z: p.z }))));
    const corners = polys.flat();
    const loops = outsideLoops(polys)
      .map(loop => snapped(simplifyLoop(loop, SIMPLIFY_FT), corners))
      .filter(loop => loop.length > 2 && areaOf(loop) >= MIN_AREA_SQFT);
    const byOwner = new Map();
    here.forEach(({ wall, owner }) => {
      const k = owner ? String(owner.id) : '';
      if (!byOwner.has(k)) byOwner.set(k, { name: owner ? String(owner.name || '').trim() : '', pts: [] });
      byOwner.get(k).pts.push(wall.start, wall.end);
    });
    return {
      ground,
      loops: loops.map(points => {
        const names = [...byOwner.values()].filter(o => o.pts.some(p => insidePoly(p, points)
          || points.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 1)))
          .map(o => o.name || fileLabel).filter(Boolean);
        return { points, label: [...new Set(names)].join(' + ') || fileLabel };
      }),
    };
  };

  // ── THE HOLOGRAM'S SOURCE A SITE PLAN KEEPS ─────────────────────────────
  // The footprints on the SITE level (so they draw, snap and pick there),
  // the drawing's lot (registration and ALIGN), and what it is the footprint
  // OF, so the drawing knows itself in the site plan later.
  const SITE_ONLY = 'site';
  const hasFloors = saved => Boolean(saved) && saved.standalone !== SITE_ONLY
    && groundOf(wallsOf(saved), saved) !== null;
  const footprintSource = (saved, { name = '', fileName = '' } = {}) => {
    const label = String(name || '').trim().toUpperCase();
    const { ground, loops } = footprintOf(saved, label);
    if (!loops.length) return null;
    const lot = window.DraftLotSizes?.siteOutlineOf?.(saved.outlines)
      || list(saved, 'outlines').find(o => o && o.site === true && list(o, 'points').length > 2) || null;
    const outlines = loops.map((loop, i) => ({
      id: `footprint-${i + 1}`, levelId: SITE_LEVEL_ID, site: false, footprint: true,
      label: loop.label, points: loop.points.map(p => ({ x: p.x, y: 0, z: p.z })),
    }));
    if (lot) outlines.unshift({ ...lot, levelId: SITE_LEVEL_ID, site: true });
    const pts = loops.flatMap(l => l.points);
    const pivot = {
      x: (Math.min(...pts.map(p => p.x)) + Math.max(...pts.map(p => p.x))) / 2,
      z: (Math.min(...pts.map(p => p.z)) + Math.max(...pts.map(p => p.z))) / 2,
    };
    return {
      source: {
        version: saved.version,
        levels: list(saved, 'levels').filter(l => num(l.id) === SITE_LEVEL_ID).length
          ? list(saved, 'levels').filter(l => num(l.id) === SITE_LEVEL_ID)
          : [{ id: SITE_LEVEL_ID, name: 'SITE', elev: 0, visible: true }],
        planTurn: saved.planTurn || 0,
        ...(saved.lot ? { lot: saved.lot } : {}),
        outlines,
        footprintOf: {
          name: label, fileName: String(fileName || ''), ground,
          ...(saved.drawingId ? { drawingId: saved.drawingId } : {}),
        },
      },
      pivot,
    };
  };
  const isFootprint = holo => Boolean(holo?.source?.footprintOf);

  // ── THE SITE PLAN PLACED BY THE BUILDING IN IT ──────────────────────────
  // In the site plan the footprint stands at T (a hologram's move, turn and
  // mirror). Brought back into the building's own file the site plan wants
  // the opposite of T, so that the footprint lands on the walls it came from.
  const inverseOf = (holo, sitePivot = { x: 0, z: 0 }) => {
    const a = (Number(holo?.angleDeg) || 0) * Math.PI / 180;
    const flip = holo?.flip === true;
    const P = { x: Number(holo?.pivotX) || 0, z: Number(holo?.pivotZ) || 0 };
    const X = { x: Number(holo?.x) || 0, z: Number(holo?.z) || 0 };
    // The opposite turn; mirrored, the same turn mirrored (M R(-a) = R(a) M).
    const b = flip ? a : -a;
    const m = flip ? -1 : 1;
    const L = p => {
      const c = Math.cos(b), s = Math.sin(b);
      return { x: (p.x * m) * c - p.z * s, z: (p.x * m) * s + p.z * c };
    };
    const PX = L({ x: P.x + X.x, z: P.z + X.z });
    const t = { x: P.x - PX.x, z: P.z - PX.z };
    const Q = sitePivot;
    const LQ = L(Q);
    const deg = ((b * 180 / Math.PI) % 360 + 360) % 360;
    return {
      angleDeg: Math.abs(deg - 360) < 1e-9 ? 0 : deg,
      flip,
      pivotX: Q.x, pivotZ: Q.z,
      x: t.x - Q.x + LQ.x, z: t.z - Q.z + LQ.z,
    };
  };
  // Which footprint in a site plan is this drawing's: the one carrying its
  // drawingId, else the one from a file of its name, else the only one.
  const ownFootprintIn = (siteSaved, host = {}, hostFileName = '') => {
    const all = list(siteSaved, 'holograms').filter(isFootprint);
    if (!all.length) return null;
    if (host?.drawingId) {
      const byId = all.find(h => h.source.footprintOf.drawingId === host.drawingId);
      if (byId) return byId;
    }
    const base = s => String(s || '').replace(/\.[^.]+$/, '').trim().toUpperCase();
    if (hostFileName) {
      const byName = all.find(h => base(h.source.footprintOf.fileName || h.fileName) === base(hostFileName));
      if (byName) return byName;
    }
    if (all.length === 1) return all[0];
    // SEVERAL (a house and its detached garage, each its own file): the one
    // shaped like this drawing's own footprint as it stands now.
    const shape = loops => {
      const pts = loops.flatMap(l => l.points);
      if (!pts.length) return null;
      const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
      return { area: loops.reduce((s, l) => s + areaOf(l.points), 0),
        w: Math.max(...xs) - Math.min(...xs), d: Math.max(...zs) - Math.min(...zs) };
    };
    const mine = shape(footprintOf(host).loops);
    if (!mine) return null;
    const scored = all.map(h => {
      const theirs = shape(list(h.source, 'outlines').filter(o => o.footprint === true));
      if (!theirs) return { h, score: Infinity };
      return { h, score: Math.abs(theirs.area - mine.area) / Math.max(1, mine.area)
        + Math.abs(Math.max(theirs.w, theirs.d) - Math.max(mine.w, mine.d)) / Math.max(1, mine.w, mine.d)
        + Math.abs(Math.min(theirs.w, theirs.d) - Math.min(mine.w, mine.d)) / Math.max(1, Math.min(mine.w, mine.d)) };
    }).sort((a, b) => a.score - b.score);
    return scored[0].score < 0.15 ? scored[0].h : null;
  };

  window.DraftSiteFootprint = Object.freeze({
    SITE_LEVEL_ID, CELL_FT, wallsOf, groundOf, outsideLoops, footprintOf, footprintSource, hasFloors,
    isFootprint, inverseOf, ownFootprintIn,
  });
})();
