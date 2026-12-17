// SUITE PLANNER: WHERE EVERY SUITE STANDS, WORKED OUT FROM THE FILE.
//
// jb, 17 Dec 2026, on North Point: "create another small 'side program' ...
// would only show very basic black and white PLAN view for each floor level
// ... and i can place and move around the SUITES", with a side menu that
// "shows each hologram, how many, and when they pick one, all of that TYPE of
// hologram would light up (maybe make the 'light up' different colors for
// each type and allow them to LIGHT up multiple types at a time". Then: "show
// main and 2nd story on a splitscreen ... main on bottom and 2nd floor on
// top", and "allow him to click something so he can bring up only one ...
// to full screen so he can zoom in further".
//
// THIS FILE IS THE ARITHMETIC, NO PAGE. It reads a drawing and answers: which
// floors to show, where each suite stands on them, how many of each type,
// which are stacked on top of each other, and what to fill black. The page
// (index.html) draws the answers. Nothing here changes the drawing.
//
// A SUITE IS A HOLOGRAM WITH mode 'suite' (drawing-format.js holograms):
// a copy of the suite's own .draft, turned `angleDeg` about its pivot,
// mirrored when `flip`, slid by x/z, and put on this drawing's floors by
// `levelMap`. All of that is hologram.js's (levelsMoved, and the placement in
// drawing-format.js hologramPoint), read here, never copied -- so a suite
// stands in this program exactly where MODEL and LAYOUT draw it.
//
// It reads its neighbours off `window` when called, like every shared module:
// DraftHologram, DraftDrawingFormat, DraftGeometry2D, DraftWallTypes.
(() => {
  if (typeof window !== 'undefined' && window.DraftSuitePlan) return;

  // The two levels that are never a floor of suites: MODEL's SITE and ROOF.
  const SITE_LEVEL_ID = 8;
  const ROOF_LEVEL_ID = 7;
  // A suite this close to another of its type on the same floor -- every
  // corner within a quarter inch -- is the same suite twice. Found in jb's own
  // PHASE 2 file: three 1BDs at one spot on the 2nd floor, two 1BDENs at
  // another, invisible on the plan and counted in every total.
  const STACK_TOL_FT = 0.02;
  // Two suites overlapping by less than this (square feet) are touching, not
  // overlapping: a shared wall face is a line, and rounding makes it a sliver.
  const OVERLAP_SQFT = 0.5;

  const num = v => (Number.isFinite(Number(v)) ? Number(v) : null);
  const isPlanWall = w => Boolean(w && w.start && w.end && (w.view == null || w.view === 'plan'));
  const thicknessFt = w => window.DraftWallTypes.wallThicknessFt(w);

  // ── A WALL'S BODY, FILLED ────────────────────────────────────────────────
  //
  // Each wall is the band between its two faces (geometry-2d wallFaceOffsets,
  // the rule every painter uses). Two walls meeting end to end leave a notch
  // at the outside of the corner, so each joint also gets the patch between
  // the two walls' four face lines -- the square the corner is missing on the
  // outside, or one already inside both bodies on the inside. A wall bulged
  // into an arc is drawn as its chord: this is a block plan.
  const frameOf = wall => {
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
    const len = Math.hypot(dx, dz);
    if (!(len > 1e-6)) return null;
    const u = { x: dx / len, z: dz / len }, n = { x: -u.z, z: u.x };
    const { startOff, endOff } = window.DraftGeometry2D.wallFaceOffsets(wall, thicknessFt(wall));
    return { wall, u, n, len, offs: [startOff, endOff] };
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
    const frames = (walls || []).filter(isPlanWall).map(frameOf).filter(Boolean);
    const out = frames.map(f => [
      at(f.wall.start, f, 0, f.offs[0]), at(f.wall.start, f, f.len, f.offs[0]),
      at(f.wall.start, f, f.len, f.offs[1]), at(f.wall.start, f, 0, f.offs[1]),
    ]);
    for (let i = 0; i < frames.length; i++) {
      for (let j = i + 1; j < frames.length; j++) {
        const A = frames[i], B = frames[j];
        if (Math.abs(A.u.x * B.u.z - A.u.z * B.u.x) < 1e-3) continue;   // running straight on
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

  // ── THE SUITES ON THE FLOORS ─────────────────────────────────────────────
  //
  // One PIECE per suite per floor it stands on (a two-storey suite is two).
  // `rect` is the rectangle holding every wall of that floor out to the
  // walls' outside faces, in the suite's own frame, then placed -- the same
  // rectangle hologram.js stands a suite's corner rings and end lines on.
  // Only this drawing's own suites: a suite inside another hologram (a PHASE
  // 1 shell brought in whole) is that hologram's, and moves with it.
  const typeOf = holo => String(holo?.name || holo?.source?.suiteKind || 'SUITE').trim().toUpperCase() || 'SUITE';
  const suitesOf = saved => (Array.isArray(saved?.holograms) ? saved.holograms : [])
    .map((holo, index) => ({ holo, index }))
    .filter(({ holo }) => holo && holo.mode === 'suite' && holo.hidden !== true
      && holo.source && typeof holo.source === 'object');

  const piecesOf = saved => {
    const H = window.DraftHologram, F = window.DraftDrawingFormat;
    return suitesOf(saved).flatMap(({ holo, index }) => {
      const moved = H.levelsMoved(holo);
      const byLevel = new Map();
      (Array.isArray(moved.walls) ? moved.walls : []).filter(isPlanWall).forEach(w => {
        const id = num(w.levelId);
        if (id === null || id <= 0 || id === SITE_LEVEL_ID || id === ROOF_LEVEL_ID) return;
        if (!byLevel.has(id)) byLevel.set(id, []);
        byLevel.get(id).push(w);
      });
      return [...byLevel].map(([levelId, walls]) => {
        // The rectangle and the wall bodies are worked in the suite's own
        // feet, where its walls' left and right faces are its own, then every
        // point goes through the placement.
        const local = wallBodies(walls);
        const pts = local.flat();
        if (pts.length < 3) return null;
        const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
        const put = p => F.hologramPoint(holo, p);
        const rect = [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }].map(put);
        const rxs = rect.map(p => p.x), rzs = rect.map(p => p.z);
        return {
          id: String(holo.id), index, type: typeOf(holo), levelId,
          rect,
          box: { x0: Math.min(...rxs), x1: Math.max(...rxs), z0: Math.min(...rzs), z1: Math.max(...rzs) },
          bodies: local.map(poly => poly.map(put)),
          widthFt: x1 - x0, depthFt: z1 - z0,
        };
      }).filter(Boolean);
    });
  };

  // ── THE FLOORS TO SHOW ───────────────────────────────────────────────────
  //
  // Every storey that holds a suite or the shell's walls, top floor first --
  // "main on bottom and 2nd floor on top". Never SITE or ROOF, the boneyard's
  // shelves (below zero), or a FOUNDATION with no suite on it: the shell's
  // foundation walls are under the main floor, not a floor to plan.
  const isFoundationName = name => /FOUND|FDN|FTG|FOOTING/i.test(String(name || ''));
  const storeysOf = (saved, pieces = piecesOf(saved)) => {
    const levels = Array.isArray(saved?.levels) ? saved.levels : [];
    const withSuites = new Set(pieces.map(p => p.levelId));
    const withWalls = new Set((Array.isArray(saved?.walls) ? saved.walls : []).filter(isPlanWall)
      .map(w => num(w.levelId)).filter(id => id !== null));
    return levels
      .filter(l => {
        const id = num(l?.id);
        if (id === null || id <= 0 || id === SITE_LEVEL_ID || id === ROOF_LEVEL_ID) return false;
        if (withSuites.has(id)) return true;
        return withWalls.has(id) && !isFoundationName(l.name) && id !== 1;
      })
      .map(l => ({ id: num(l.id), name: String(l.name || `LEVEL ${l.id}`).toUpperCase(), elev: num(l.elev) ?? 0 }))
      .sort((a, b) => b.elev - a.elev || b.id - a.id);
  };

  // The shell's own walls on a floor, as filled bodies.
  const shellBodies = (saved, levelId) => wallBodies((Array.isArray(saved?.walls) ? saved.walls : [])
    .filter(w => isPlanWall(w) && num(w.levelId) === levelId));

  // ── THE MENU'S NUMBERS ───────────────────────────────────────────────────
  //
  // Each type once, by name, with its count on every floor. A stacked copy is
  // counted where it stands -- it IS in the file -- and named separately, so
  // the menu can say "9 (2 stacked)" rather than a number that silently
  // disagrees with what is on the plan.
  const typesOf = pieces => {
    const by = new Map();
    pieces.forEach(p => {
      if (!by.has(p.type)) by.set(p.type, { type: p.type, count: 0, perLevel: {}, suites: new Set() });
      const t = by.get(p.type);
      t.suites.add(p.id);
      t.perLevel[p.levelId] = (t.perLevel[p.levelId] || 0) + 1;
    });
    return [...by.values()]
      .map(t => ({ type: t.type, count: t.suites.size, perLevel: t.perLevel }))
      .sort((a, b) => a.type.localeCompare(b.type, undefined, { numeric: true }));
  };

  // SUITES STANDING ON SUITES. Same floor, same type, every corner of one on
  // a corner of the other: the same suite twice. Each group lists its ids,
  // the first being the one to keep.
  const stackedOf = pieces => {
    const groups = [];
    const used = new Set();
    pieces.forEach((p, i) => {
      if (used.has(i)) return;
      const same = [p];
      pieces.forEach((q, j) => {
        if (j <= i || used.has(j) || q.levelId !== p.levelId || q.type !== p.type) return;
        const on = p.rect.every(a => q.rect.some(b => Math.abs(a.x - b.x) < STACK_TOL_FT && Math.abs(a.z - b.z) < STACK_TOL_FT));
        if (on) { same.push(q); used.add(j); }
      });
      if (same.length > 1) groups.push({ levelId: p.levelId, type: p.type, ids: same.map(s => s.id), count: same.length });
    });
    return groups;
  };

  // SUITES OVERLAPPING SUITES, other than stacked copies: two different
  // suites on one floor whose rectangles share more than a sliver. The
  // planner's rule is that this never happens (jb: "NEVER overlap suite");
  // a file that already has it is told, not silently fixed.
  const overlapsOf = (pieces, stacked = stackedOf(pieces)) => {
    const twin = new Set(stacked.flatMap(g => g.ids.slice(1)));
    const out = [];
    for (let i = 0; i < pieces.length; i++) {
      for (let j = i + 1; j < pieces.length; j++) {
        const a = pieces[i], b = pieces[j];
        if (a.levelId !== b.levelId || twin.has(a.id) || twin.has(b.id)) continue;
        if (stacked.some(g => g.ids.includes(a.id) && g.ids.includes(b.id))) continue;
        const w = Math.min(a.box.x1, b.box.x1) - Math.max(a.box.x0, b.box.x0);
        const d = Math.min(a.box.z1, b.box.z1) - Math.max(a.box.z0, b.box.z0);
        if (w > 0 && d > 0 && w * d > OVERLAP_SQFT) out.push({ levelId: a.levelId, a: a.id, b: b.id, sqft: w * d });
      }
    }
    return out;
  };

  // What a view frames: the shell and the suites on every floor shown, so
  // the floors stacked in the split line up one over the other.
  const extentsOf = (saved, storeys, pieces) => {
    const ids = new Set(storeys.map(s => s.id));
    const pts = [
      ...(Array.isArray(saved?.walls) ? saved.walls : []).filter(w => isPlanWall(w) && ids.has(num(w.levelId)))
        .flatMap(w => [w.start, w.end]),
      ...pieces.filter(p => ids.has(p.levelId)).flatMap(p => p.rect),
    ].filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.z));
    if (!pts.length) return null;
    const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  };

  // Everything the page needs from one drawing, worked out once.
  const read = saved => {
    const pieces = piecesOf(saved);
    const storeys = storeysOf(saved, pieces);
    const stacked = stackedOf(pieces);
    return {
      pieces, storeys, stacked,
      types: typesOf(pieces),
      overlaps: overlapsOf(pieces, stacked),
      extents: extentsOf(saved, storeys, pieces),
    };
  };

  // A LOCKED COPY (locked-copy.js) is a .draft too, but a sealed one: its
  // drawing is encrypted, and only the drafter's pad code opens it.
  const isLockedCopy = saved => Boolean(saved && typeof saved === 'object'
    && saved.format === 'rough-3d' && saved.pack);

  window.DraftSuitePlan = Object.freeze({
    SITE_LEVEL_ID, ROOF_LEVEL_ID, STACK_TOL_FT, OVERLAP_SQFT,
    wallBodies, piecesOf, storeysOf, shellBodies, typesOf, stackedOf, overlapsOf, extentsOf, read,
    isLockedCopy, typeOf,
  });
})();
