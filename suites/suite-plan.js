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
  // A suite inside a BUILDING (a PHASE brought in whole) is a piece too --
  // see BUILDINGS below.
  const typeOf = holo => String(holo?.name || holo?.source?.suiteKind || 'SUITE').trim().toUpperCase() || 'SUITE';

  // AN ELEVATOR IN A SUITE'S FILE (elevators.js, jb 17 Dec 2026: "can we make
  // the elevator and stairs both holograms"): its shaft's walls are blocks on
  // every floor it serves, the same as a suite's walls, so an ELEVATOR.draft
  // brought in as a suite is a type here, on both floors, sliding as one.
  const elevatorBodiesOn = (source, levelId) => {
    const EL = window.DraftElevators;
    if (!EL || !Array.isArray(source?.elevators)) return [];
    return EL.cleanList(source.elevators)
      .filter(e => EL.roleOn(e, levelId, source.levels) === 'shaft')
      .flatMap(e => EL.wallBodies(e));
  };
  const storeyId = id => id !== null && id > 0 && id !== SITE_LEVEL_ID && id !== ROOF_LEVEL_ID;
  // ── BUILDINGS, AND THE SUITES INSIDE THEM ────────────────────────────────
  //
  // jb, 17 Dec 2026, on a COMPILED PLAN (the site with PHASE 1 and PHASE 2
  // brought in whole): "within Phase 1 and Phase 2 there are holograms placed
  // ... but in the compiled plan those are dropped off ... can we keep the
  // multiple levels of holograms so the suites will also show up?" -- and
  // "phase 2 is a sidewys T, but there is extra filled in lines that make it
  // look like a large square building with a T inside it" (it was drawn as
  // one suite, its rectangle round the whole T).
  //
  // A suite hologram that holds suites of its own is a BUILDING: its walls are
  // shell (black, no rectangle, not a type), and its suites are pieces like
  // any other, each placed through every hologram it sits in (MODEL's own
  // nesting, hologram.js drawn). A CHAIN is that path, outermost first; its
  // id is the ids joined with '/', as hologram.js names a nested one.
  const NEST_DEPTH = 3;
  const offSet = holo => new Set((Array.isArray(holo?.hiddenInside) ? holo.hiddenInside : []).map(String));
  const shownSuites = (list, off = new Set()) => (Array.isArray(list) ? list : [])
    .filter(holo => holo && (holo.mode === 'suite' || holo.mode === 'shell') && holo.hidden !== true
      && holo.source && typeof holo.source === 'object' && !off.has(String(holo.id)));
  const holdsSuites = holo => shownSuites(holo?.source?.holograms, offSet(holo)).length > 0;
  const walk = saved => {
    const out = [];
    const go = (list, off, chain, depth) => shownSuites(list, off).forEach(holo => {
      const here = [...chain, holo];
      // A SHELL is a building by its own say, suites in it or not.
      const building = depth < NEST_DEPTH && (holo.mode === 'shell' || holdsSuites(holo));
      out.push({ chain: here, building });
      if (building) go(holo.source.holograms, offSet(holo), here, depth + 1);
    });
    go(saved?.holograms, new Set(), [], 0);
    return out;
  };
  const chainId = chain => chain.map(h => String(h.id)).join('/');
  const chainPoint = (chain, p) => chain.reduceRight((q, h) => window.DraftDrawingFormat.hologramPoint(h, q), p);
  // Its level on this drawing: through its own levelMap, then each parent's.
  const chainLevel = (chain, id) => {
    let v = id;
    for (let i = chain.length - 1; i >= 0; i--) {
      const m = chain[i].levelMap;
      if (m && typeof m === 'object' && Object.prototype.hasOwnProperty.call(m, String(v))) {
        v = m[String(v)];
        if (v == null) return null;
      }
    }
    return v;
  };
  // The innermost file, its items on this drawing's levels (hologram.js
  // levelsMoved, through the whole chain).
  const chainSource = chain => {
    if (chain.length === 1) return window.DraftHologram.levelsMoved(chain[0]);
    const source = chain[chain.length - 1].source || {};
    const out = { ...source };
    Object.keys(source).forEach(key => {
      const list = source[key];
      if (key === 'levels' || !Array.isArray(list)) return;
      if (!list.some(item => item && typeof item === 'object' && 'levelId' in item)) return;
      out[key] = list.map(item => {
        if (!item || typeof item !== 'object' || !('levelId' in item)) return item;
        const levelId = chainLevel(chain, item.levelId);
        return levelId == null ? null : { ...item, levelId };
      }).filter(Boolean);
    });
    return out;
  };
  // The holograms on the path an id names, outermost first; null when gone.
  const chainOf = (saved, id) => {
    let list = saved?.holograms;
    const chain = [];
    for (const key of String(id).split('/')) {
      const holo = (Array.isArray(list) ? list : []).find(h => h && String(h.id) === key);
      if (!holo) return null;
      chain.push(holo);
      list = holo.source?.holograms;
    }
    return chain;
  };
  // A move on this drawing, as the move of a suite's x/z in the file it sits
  // in: undone through each parent's turn and mirror, outermost first.
  const vecInto = (holo, v) => {
    const F = window.DraftDrawingFormat;
    const a = F.hologramLocal(holo, v), o = F.hologramLocal(holo, { x: 0, z: 0 });
    return { x: a.x - o.x, z: a.z - o.z };
  };
  const localMove = (chain, v) => chain.slice(0, -1).reduce((q, parent) => vecInto(parent, q), v);

  // LOCKED (jb, 17 Dec 2026: "phase 1 is completed so we should have the
  // ability to LOCK that phase one suites in so they can't be moved by the
  // user"): `locked: true` on a hologram, written into the .draft. A locked
  // building locks every suite inside it.
  const isLocked = chain => chain.some(h => h && h.locked === true);
  const setLocked = (saved, id, on) => {
    const chain = chainOf(saved, id);
    if (!chain) return false;
    const holo = chain[chain.length - 1];
    if (on) holo.locked = true; else delete holo.locked;
    return true;
  };
  const buildingsOf = saved => {
    const all = walk(saved);
    return all.filter(n => n.building).map(({ chain }) => {
      const id = chainId(chain);
      const holo = chain[chain.length - 1];
      return {
        id, name: typeOf(holo), depth: chain.length,
        locked: holo.locked === true, lockedAbove: isLocked(chain.slice(0, -1)),
        suites: all.filter(n => !n.building && chainId(n.chain).startsWith(`${id}/`)).length,
      };
    });
  };
  // Each building's own walls (and its elevators' shafts) on a floor, placed,
  // with the box round them for its name.
  const buildingsOn = (saved, levelId) => walk(saved).filter(n => n.building).map(({ chain }) => {
    const moved = chainSource(chain);
    const walls = (Array.isArray(moved.walls) ? moved.walls : []).filter(w => isPlanWall(w) && num(w.levelId) === levelId);
    const bodies = [...wallBodies(walls), ...elevatorBodiesOn(moved, levelId)].map(poly => poly.map(p => chainPoint(chain, p)));
    const pts = bodies.flat();
    if (!pts.length) return null;
    const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
    return { id: chainId(chain), name: typeOf(chain[chain.length - 1]), locked: isLocked(chain), bodies,
      box: { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) } };
  }).filter(Boolean);
  const buildingBodiesOn = (saved, levelId) => buildingsOn(saved, levelId).flatMap(b => b.bodies);

  const piecesOf = saved => {
    const EL = window.DraftElevators;
    const top = Array.isArray(saved?.holograms) ? saved.holograms : [];
    return walk(saved).filter(n => !n.building).flatMap(({ chain }) => {
      const holo = chain[chain.length - 1];
      const index = top.indexOf(chain[0]);
      const moved = chainSource(chain);
      const byLevel = new Map();
      const on = id => { if (!byLevel.has(id)) byLevel.set(id, []); return byLevel.get(id); };
      (Array.isArray(moved.walls) ? moved.walls : []).filter(isPlanWall).forEach(w => {
        const id = num(w.levelId);
        if (storeyId(id)) on(id).push(w);
      });
      if (EL && Array.isArray(moved.elevators)) {
        EL.cleanList(moved.elevators).forEach(e => EL.floorsOf(e, moved.levels).forEach(id => { if (storeyId(id)) on(id); }));
      }
      const nested = chain.length > 1;
      return [...byLevel].map(([levelId, walls]) => {
        // The rectangle and the wall bodies are worked in the suite's own
        // feet, where its walls' left and right faces are its own, then every
        // point goes through the placement (and its building's, nested).
        const local = [...wallBodies(walls), ...elevatorBodiesOn(moved, levelId)];
        const pts = local.flat();
        if (pts.length < 3) return null;
        const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
        const put = p => chainPoint(chain, p);
        const rect = [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }].map(put);
        const rxs = rect.map(p => p.x), rzs = rect.map(p => p.z);
        return {
          id: chainId(chain), index, type: typeOf(holo), levelId,
          rect,
          box: { x0: Math.min(...rxs), x1: Math.max(...rxs), z0: Math.min(...rzs), z1: Math.max(...rzs) },
          bodies: local.map(poly => poly.map(put)),
          widthFt: x1 - x0, depthFt: z1 - z0,
          axis: walls.length ? slideAxis(walls, put) : { x: 1, z: 0 },
          nested, inside: nested ? typeOf(chain[chain.length - 2]) : null,
          locked: isLocked(chain), lockedOwn: holo.locked === true,
        };
      }).filter(Boolean);
    });
  };

  // ── WHICH WAY A SUITE SLIDES ─────────────────────────────────────────────
  //
  // jb: "select 1 suite and move it away from another suite or ... click all
  // the suites that are 'joined' so they can slide all of them back and
  // forth" -- along the building, its outside wall staying on the shell's.
  // The outside wall is the suite's THICKEST wall (a suite is drawn with the
  // shell's own ICF along its front, 2x6 party and corridor walls, 2x4
  // inside), the longest of those if several tie; the slide runs along it.
  // Returned placed, as a unit vector on the drawing.
  const slideAxis = (walls, put) => {
    const frames = walls.map(w => ({ w, t: thicknessFt(w), len: Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z) }))
      .filter(f => f.len > 1e-6);
    if (!frames.length) return { x: 1, z: 0 };
    const tMax = Math.max(...frames.map(f => f.t));
    const best = frames.filter(f => f.t > tMax - 1e-6).sort((a, b) => b.len - a.len)[0];
    const a = put(best.w.start), b = put(best.w.end);
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    let u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
    // One way round for every suite on a wall, so "right" means the same thing
    // for a whole row: +x first, then +z.
    if (u.x < -1e-6 || (Math.abs(u.x) <= 1e-6 && u.z < 0)) u = { x: -u.x, z: -u.z };
    // A drawn wall a hair off square slides square.
    if (Math.abs(u.x) > 0.9999) u = { x: Math.sign(u.x), z: 0 };
    if (Math.abs(u.z) > 0.9999) u = { x: 0, z: Math.sign(u.z) };
    return u;
  };

  // ── HOW FAR A SUITE CAN SLIDE ────────────────────────────────────────────
  //
  // "NEVER overlap suite". The suites being moved go `t` feet along `axis`;
  // what stops them is anything on their floor they would run into: another
  // suite, or a block of the shell's walls (an end wall, a corner, a stair
  // wall). Each is a box; the slide that would push a moving box into one by
  // more than a sliver is cut off at the point where the two touch. Something
  // the suite ALREADY overlaps when the slide starts -- the shell's outside
  // wall its own ICF front sits on, or its own stacked twin -- never stops it:
  // sliding along that wall is the whole point, and a stacked copy has to be
  // able to come out from under the other one.
  //
  // Returns { lo, hi }: how far back (lo <= 0) and forward (hi >= 0) the
  // group can go. Infinite where nothing is in the way.
  const TOUCH_FT = 0.02;
  const boxOfPoly = poly => {
    const xs = poly.map(p => p.x), zs = poly.map(p => p.z);
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  };
  // The open interval of t over which box m, slid t along a, overlaps box o
  // by more than TOUCH_FT both ways; null if it never does.
  const blockedRange = (m, o, a) => {
    let L = -Infinity, H = Infinity;
    const axis = (m0, m1, o0, o1, d) => {
      if (Math.abs(d) < 1e-9) {
        if (Math.min(m1, o1) - Math.max(m0, o0) <= TOUCH_FT) { L = Infinity; H = -Infinity; }
        return;
      }
      const p = (o0 - m1 + TOUCH_FT) / d, q = (o1 - m0 - TOUCH_FT) / d;
      L = Math.max(L, Math.min(p, q));
      H = Math.min(H, Math.max(p, q));
    };
    axis(m.x0, m.x1, o.x0, o.x1, a.x);
    axis(m.z0, m.z1, o.z0, o.z1, a.z);
    return L < H ? { L, H } : null;
  };
  const slideRange = (pieces, shellBoxesByLevel, movingIds, axis) => {
    const moving = new Set(movingIds.map(String));
    const mine = pieces.filter(p => moving.has(p.id));
    let lo = -Infinity, hi = Infinity;
    const lengthAlong = (b, a) => Math.abs((b.x1 - b.x0) * a.x) + Math.abs((b.z1 - b.z0) * a.z);
    const lengthAcross = (b, a) => Math.abs((b.x1 - b.x0) * a.z) + Math.abs((b.z1 - b.z0) * a.x);
    mine.forEach(m => {
      const stop = (o, shell) => {
        const r = blockedRange(m.box, o, axis);
        if (!r) return;
        if (r.L < 0 && r.H > 0) {
          // ALREADY OVER IT when the slide starts. Another suite: its stacked
          // twin, never a stop. The shell wall the suite runs along: never a
          // stop either. But a shell wall ACROSS the slide -- the building's
          // end wall a suite was drawn a hair into -- stops it going any
          // deeper; it can still come back out.
          if (!shell || lengthAlong(o, axis) >= lengthAcross(o, axis)) return;
          const ahead = ((o.x0 + o.x1) - (m.box.x0 + m.box.x1)) * axis.x + ((o.z0 + o.z1) - (m.box.z0 + m.box.z1)) * axis.z;
          if (ahead > 0) hi = Math.min(hi, 0); else lo = Math.max(lo, 0);
          return;
        }
        // The stop is where the two TOUCH, not where they would overlap by
        // the sliver blockedRange lets pass: clicked together means face to
        // face, not a quarter inch into each other.
        if (r.H <= 0) lo = Math.max(lo, r.H + TOUCH_FT);
        else hi = Math.min(hi, r.L - TOUCH_FT);
      };
      pieces.filter(p => p.levelId === m.levelId && !moving.has(p.id)).forEach(p => stop(p.box, false));
      (shellBoxesByLevel.get(m.levelId) || []).forEach(o => stop(o, true));
    });
    return { lo: Math.min(0, lo), hi: Math.max(0, hi) };
  };

  // "IF HE PLACES IT WITHIN 1 OR 2 FEET OF ANOTHER SUITE IT WOULD 'CLICK THEM
  // TOGETHER'": a slide that leaves a gap of CLICK_FT or less to a stop, on
  // either side, closes it -- so a suite pulled less than that away from its
  // neighbour clicks back, and one brought that close clicks on. Two suites
  // are either together or properly apart. Otherwise it lands on the half
  // inch.
  const CLICK_FT = 2;
  const settleSlide = (t, range) => {
    const v = Math.max(range.lo, Math.min(range.hi, t));
    const ahead = range.hi - v, behind = v - range.lo;
    if (ahead <= CLICK_FT && ahead <= behind) return range.hi;
    if (behind <= CLICK_FT) return range.lo;
    return Math.max(range.lo, Math.min(range.hi, Math.round(v * 24) / 24));
  };

  // THE SUITES JOINED TO ONE: on its floor, sliding the same way, in the same
  // row (their spans across the slide overlapping by more than a foot), and
  // end to end within JOIN_FT -- then everything joined to those, and so on
  // down the row. "click all the suites that are 'joined' so they can slide
  // all of them back and forth". Half a foot, not zero: in jb's own PHASE 2,
  // placed by hand before this program, neighbours stand 1" to 3" apart.
  const JOIN_FT = 0.5;
  const joinedTo = (pieces, id) => {
    const start = pieces.filter(p => p.id === String(id));
    const out = new Set(start.map(p => p.id));
    const queue = [...start];
    const along = (p, a) => [p.box.x0 * a.x + p.box.z0 * a.z, p.box.x1 * a.x + p.box.z1 * a.z].sort((m, n) => m - n);
    const across = (p, a) => [p.box.x0 * -a.z + p.box.z0 * a.x, p.box.x1 * -a.z + p.box.z1 * a.x].sort((m, n) => m - n);
    while (queue.length) {
      const p = queue.shift();
      const a = p.axis;
      pieces.forEach(q => {
        if (out.has(q.id) || q.levelId !== p.levelId) return;
        if (Math.abs(q.axis.x * a.z - q.axis.z * a.x) > 1e-3) return;
        const [p0, p1] = along(p, a), [q0, q1] = along(q, a);
        const [c0, c1] = across(p, a), [d0, d1] = across(q, a);
        if (Math.min(c1, d1) - Math.max(c0, d0) <= 1) return;
        if (Math.abs(p1 - q0) > JOIN_FT && Math.abs(q1 - p0) > JOIN_FT) return;
        out.add(q.id);
        queue.push(...pieces.filter(r => r.id === q.id));
      });
    }
    return [...out];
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
    const withWalls = new Set([
      ...(Array.isArray(saved?.walls) ? saved.walls : []),
      ...walk(saved).filter(n => n.building).flatMap(({ chain }) => chainSource(chain).walls || []),
    ].filter(isPlanWall).map(w => num(w.levelId)).filter(id => id !== null));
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

  // The shell's own walls on a floor, as filled bodies -- and every
  // building's brought in whole (a PHASE in a compiled plan).
  const shellBodies = (saved, levelId) => [...wallBodies((Array.isArray(saved?.walls) ? saved.walls : [])
    .filter(w => isPlanWall(w) && num(w.levelId) === levelId)), ...buildingBodiesOn(saved, levelId)];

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
      ...[...ids].flatMap(id => buildingBodiesOn(saved, id).flat()),
    ].filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.z));
    if (!pts.length) return null;
    const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  };

  // SUITES OFF THEIR WALL. jb, on PHASE 2 in the planner: "this 1 BD
  // sticks out a bit on the ext wall" -- 8 3/4" proud of the shell, placed so
  // by hand before this program; and his ask from the start, "it should always
  // drop it with the exterior wall automatically lined up with the shell
  // exterior wall". The test is MODEL's own (hologram.js suiteSnap): a suite
  // wall running beside a shell wall of the same thickness, its faces within
  // a foot of lining up -- the slide that lines them up. Anything over a
  // sixteenth is reported, with that slide, once per suite.
  const OFF_WALL_REACH_FT = 1;
  const OFF_WALL_MIN_FT = 1 / 192;
  const offWallOf = (saved, pieces) => {
    const H = window.DraftHologram;
    if (!H?.suiteSnap) return [];
    const out = [];
    const seen = new Set();
    pieces.forEach(p => {
      if (seen.has(p.id) || p.locked) return;
      // Inside a building, against that building's walls, in its file: the
      // slide comes back in the building's frame, which is where it is written.
      const sc = scopeOf(saved, p.id);
      if (!sc) return;
      const lv = levelInto(sc.parents, p.levelId);
      if (lv == null) return;
      const holo = sc.own;
      const snap = H.suiteSnap(sc.drawing, holo, lv, OFF_WALL_REACH_FT);
      const ft = Math.hypot(snap.x, snap.z);
      if (ft <= OFF_WALL_MIN_FT) return;
      seen.add(p.id);
      out.push({ id: p.id, type: p.type, levelId: p.levelId, dx: snap.x, dz: snap.z, inches: ft * 12 });
    });
    return out;
  };
  // LINE UP: the slide onto the wall, written to the hologram's x/z.
  const lineUp = (saved, item) => {
    const chain = chainOf(saved, item.id);
    const holo = chain && chain[chain.length - 1];
    if (!holo) return false;
    holo.x = round6((Number(holo.x) || 0) + item.dx);
    holo.z = round6((Number(holo.z) || 0) + item.dz);
    return true;
  };

// ── PUTTING A SUITE DOWN: PASTE, DROP FROM THE MENU, CHANGE TO ───────────
  //
  // jb: "able to click and drag a hologram from the side menu and drop it into
  // the plan", "select a hologram and then COPY and PASTE it in new
  // location", "change a suite from one type of hologram to a different
  // kind" -- and from the first ask, "HELP out the user by finding the
  // closest location that would be suitable to drop it ... it should always
  // drop it with the exterior wall automatically lined up with the shell
  // exterior wall", "if he places it within 1 or 2 feet of another suite it
  // would 'click them together' (and NEVER overlap suite)".
  //
  // ONE ROUTE FOR ALL THREE (settle): stand the suite with its middle where
  // it was put, line its outside wall up on the nearest shell wall of the
  // same make within PLACE_REACH_FT (MODEL's own suiteSnap), slide it along
  // that wall to the nearest spot where it overlaps nothing -- no suite, no
  // block of the shell's walls -- and close a gap of 2 ft or less to a
  // neighbour. A spot it cannot have is said, and nothing is left behind.
  const PLACE_REACH_FT = 40;
  const PLACE_SEARCH_FT = 400;

  // A new hologram's id, MODEL's way (newDrawingItemId): the drawing's own
  // counter, kept clear of every id already there.
  const newHoloId = saved => {
    const used = new Set((saved.holograms || []).map(h => String(h?.id)));
    let n = Number.isInteger(saved.nextDrawingItemId) ? saved.nextDrawingItemId : 1;
    (saved.holograms || []).forEach(h => {
      const m = String(h?.id || '').match(/-(\d+)$/);
      if (m) n = Math.max(n, Number(m[1]) + 1);
    });
    while (used.has(`hologram-${n}`)) n += 1;
    saved.nextDrawingItemId = n + 1;
    return `hologram-${n}`;
  };

  // The floors a hologram stands on, and how to move it to stand from
  // another: every one of its floors shifted the same number of storeys, so
  // a two-storey suite or an elevator keeps its floors together. null when
  // the shift would run off the building.
  const storeyIds = saved => storeysOf(saved, []).map(s => s.id).reverse();   // lowest first
  const retarget = (saved, holo, fromLevel, toLevel) => {
    const order = storeyIds(saved);
    const shift = order.indexOf(Number(toLevel)) - order.indexOf(Number(fromLevel));
    if (order.indexOf(Number(toLevel)) < 0 || order.indexOf(Number(fromLevel)) < 0) return null;
    if (!shift) return holo.levelMap ? { ...holo.levelMap } : null;
    const H = window.DraftHologram;
    const own = new Set();
    const src = holo.source || {};
    Object.keys(src).forEach(k => (Array.isArray(src[k]) ? src[k] : []).forEach(item => {
      const id = num(item?.levelId);
      if (item && typeof item === 'object' && storeyId(id)) own.add(id);
    }));
    const map = {};
    for (const id of own) {
      const now = holo.levelMap && Object.prototype.hasOwnProperty.call(holo.levelMap, String(id)) ? holo.levelMap[String(id)] : id;
      if (now == null) { map[id] = null; continue; }
      const at = order.indexOf(Number(now));
      if (at < 0 || !order[at + shift]) return null;
      map[id] = order[at + shift];
    }
    void H;
    return map;
  };

  const piecesFor = (saved, id) => piecesOf(saved).filter(p => p.id === String(id));
  const shellBoxesFor = (saved, pieces) => shellBoxes(saved, [...new Set(pieces.map(p => p.levelId))]);
  const centreOf = b => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
  const shiftHolo = (holo, dx, dz) => {
    holo.x = round6((Number(holo.x) || 0) + dx);
    holo.z = round6((Number(holo.z) || 0) + dz);
  };
  // Every move t along a that leaves the moving pieces overlapping nothing:
  // the candidates are where each would just touch something, and 0.
  const freeAlong = (saved, id) => {
    const all = piecesOf(saved);
    const mine = all.filter(p => p.id === String(id));
    if (!mine.length) return null;
    const axis = mine[0].axis;
    const boxes = shellBoxesFor(saved, mine);
    const lengthAlong = (b, a) => Math.abs((b.x1 - b.x0) * a.x) + Math.abs((b.z1 - b.z0) * a.z);
    const lengthAcross = (b, a) => Math.abs((b.x1 - b.x0) * a.z) + Math.abs((b.z1 - b.z0) * a.x);
    const blocks = [];
    mine.forEach(m => {
      all.filter(p => p.levelId === m.levelId && p.id !== m.id).forEach(p => {
        const r = blockedRange(m.box, p.box, axis);
        if (r) blocks.push(r);
      });
      (boxes.get(m.levelId) || []).forEach(o => {
        const r = blockedRange(m.box, o, axis);
        // The shell wall it runs along (lined up on it) never blocks.
        if (!r || (r.L < 0 && r.H > 0 && lengthAlong(o, axis) >= lengthAcross(o, axis))) return;
        blocks.push(r);
      });
    });
    const free = t => blocks.every(r => !(t > r.L + 1e-9 && t < r.H - 1e-9));
    const tries = [0, ...blocks.flatMap(r => [r.L - TOUCH_FT, r.H + TOUCH_FT])]
      .filter(t => Math.abs(t) <= PLACE_SEARCH_FT && free(t))
      .sort((p, q) => Math.abs(p) - Math.abs(q));
    return tries.length ? { t: tries[0], axis } : null;
  };

  // Stand hologram `id` on floor `levelId` with its middle at `at`, then
  // line it up, find it room and click it to a neighbour. Returns
  // { ok: true, movedFt } or { ok: false, why }; on false nothing moved.
  // `turn`: may it face the other way round to reach a nearer wall (a drop
  // or a paste in the middle of a floor, nearer the far side)?
  const settleIn = (saved, id, levelId, at, { turn = false, reachFt = PLACE_REACH_FT } = {}) => {
    const holo = (saved.holograms || []).find(h => h && String(h.id) === String(id));
    if (!holo) return { ok: false, why: 'no such suite' };
    const before = { x: holo.x, z: holo.z, angleDeg: holo.angleDeg };
    const undo = why => { holo.x = before.x; holo.z = before.z; holo.angleDeg = before.angleDeg; return { ok: false, why }; };
    const H = window.DraftHologram;
    const centreOn = () => {
      const piece = piecesFor(saved, id).find(p => p.levelId === Number(levelId));
      if (!piece) return false;
      if (at) { const c = centreOf(piece.box); shiftHolo(holo, at.x - c.x, at.z - c.z); }
      return true;
    };
    const snapNow = () => (H?.suiteSnap ? H.suiteSnap(saved, holo, Number(levelId), reachFt) : { x: 0, z: 0 });
    const lined = () => Boolean(H?.suiteNear && H.suiteNear(saved, holo, Number(levelId), 0.01).some(n => n.lined));
    if (!centreOn()) return undo('it has nothing on that floor');
    // The nearer wall, this way round or turned about: the one that needs
    // the shorter slide across to line up (a suite already on one wins).
    if (turn && !lined()) {
      const options = [0, 180].map(spin => {
        holo.angleDeg = (((Number(before.angleDeg) || 0) + spin) % 360 + 360) % 360;
        holo.x = before.x; holo.z = before.z;
        centreOn();
        const sn = snapNow();
        const d = Math.hypot(sn.x, sn.z);
        return { spin, d: d > 1e-9 || lined() ? d : Infinity };
      }).sort((a, b) => a.d - b.d);
      holo.angleDeg = (((Number(before.angleDeg) || 0) + options[0].spin) % 360 + 360) % 360;
      holo.x = before.x; holo.z = before.z;
      centreOn();
    }
    const snap = snapNow();
    // No slide is either "already on the wall" or "no wall in reach".
    if (Math.hypot(snap.x, snap.z) <= 1e-9
      && !(H?.suiteNear && H.suiteNear(saved, holo, Number(levelId), 0.01).some(n => n.lined))) {
      return undo('it is not near an exterior wall it can line up on');
    }
    shiftHolo(holo, snap.x, snap.z);
    const room = freeAlong(saved, id);
    if (!room) return undo('there is no room for it along that wall');
    shiftHolo(holo, room.axis.x * room.t, room.axis.z * room.t);
    // Clicked to a neighbour 2 ft or less away.
    const pcs = piecesOf(saved);
    const rng = slideRange(pcs, shellBoxesFor(saved, pcs.filter(p => p.id === String(id))), [String(id)], room.axis);
    const click = settleSlide(0, rng);
    if (Math.abs(click) > 1e-9 && Math.abs(click) <= CLICK_FT) shiftHolo(holo, room.axis.x * click, room.axis.z * click);
    return { ok: true };
  };

  // PASTE / DROP: a copy of hologram `srcId` (as it stands on `fromLevel`)
  // put down on `toLevel` at `at`. The copy is the drafter's suite through
  // and through -- the same file, turn and mirror -- with its own id.
  const placeCopyIn = (saved, src, fromLevel, toLevel, at) => {
    if (!src) return { ok: false, why: 'nothing copied' };
    if (!Array.isArray(saved.holograms)) saved.holograms = [];
    const map = retarget(saved, src, fromLevel, toLevel);
    if (map === null && Number(fromLevel) !== Number(toLevel)) return { ok: false, why: 'it would run past the top or bottom floor' };
    const copy = { ...src, id: newHoloId(saved) };
    delete copy.hiddenInside;
    if (map && Object.keys(map).length) copy.levelMap = map; else delete copy.levelMap;
    saved.holograms.push(copy);
    const r = settleIn(saved, copy.id, toLevel, at, { turn: true });
    if (!r.ok) { saved.holograms.pop(); return r; }
    return { ok: true, id: copy.id };
  };

  // CHANGE TO: suite `id` becomes the type `templateId` is -- its file, its
  // middle, its layers -- standing where `id` stood, the same way round, on
  // the same floor, then lined up and given room as anything put down is.
  const changeTypeIn = (saved, id, tpl, tplLevel, levelId) => {
    const list = saved.holograms || [];
    const at = list.findIndex(h => h && String(h.id) === String(id));
    if (at < 0 || !tpl) return { ok: false, why: 'no such suite' };
    const old = list[at];
    const piece = piecesFor(saved, id).find(p => p.levelId === Number(levelId));
    if (!piece) return { ok: false, why: 'it has nothing on that floor' };
    const map = retarget(saved, tpl, tplLevel, levelId);
    const next = { ...tpl, id: old.id, angleDeg: old.angleDeg, flip: old.flip, x: old.x, z: old.z };
    delete next.hiddenInside;
    if (map && Object.keys(map).length) next.levelMap = map; else delete next.levelMap;
    list[at] = next;
    const r = settleIn(saved, old.id, levelId, centreOf(piece.box));
    if (!r.ok) { list[at] = old; return r; }
    return { ok: true, before: old };
  };

  // FLIP (jb: "the option to FLIP the plan the side to side direction"): the
  // suite's handed twin -- mirrored along its wall, its outside wall still on
  // the shell's, its middle where it was. A hologram's own `flip` mirrors
  // across its file's x; whether that is along the wall or across it depends
  // on how the suite was drawn, so both ways are tried -- mirrored as is,
  // and mirrored and turned about -- and the one that stays on the same wall
  // is kept. Then it is given room as anything put down is.
  const flipIn = (saved, id, levelId) => {
    const holo = (saved.holograms || []).find(h => h && String(h.id) === String(id));
    const piece = piecesFor(saved, id).find(p => p.levelId === Number(levelId));
    if (!holo || !piece) return { ok: false, why: 'no such suite' };
    const before = { x: holo.x, z: holo.z, angleDeg: holo.angleDeg, flip: holo.flip };
    const c = centreOf(piece.box);
    const a = piece.axis, n = { x: -a.z, z: a.x };
    const across = b => [b.x0 * n.x + b.z0 * n.z, b.x1 * n.x + b.z1 * n.z].sort((p, q) => p - q);
    const was = across(piece.box);
    for (const spin of [0, 180]) {
      Object.assign(holo, before);
      holo.flip = before.flip !== true;
      holo.angleDeg = (((Number(before.angleDeg) || 0) + spin) % 360 + 360) % 360;
      const r = settleIn(saved, id, levelId, c, { reachFt: 2 });
      const now = piecesFor(saved, id).find(p => p.levelId === Number(levelId));
      if (r.ok && now) {
        const is = across(now.box);
        if (Math.abs(is[0] - was[0]) < 0.6 && Math.abs(is[1] - was[1]) < 0.6) return { ok: true, before };
      }
      Object.assign(holo, before);
    }
    Object.assign(holo, before);
    return { ok: false, why: 'its mirror would not stand on the same wall' };
  };


  // ── THE SAME TOOLS FOR A SUITE INSIDE A BUILDING ─────────────────────────
  //
  // jb, 18 Dec 2026, on the compiled plan: "i can't move the suite to rest it
  // outside the building to move stuff around and then put it back in and i
  // can't seperate it from the exterior wall and move it to the other side
  // and (autoflip it) to line up the ext walls". A suite inside a BUILDING (a
  // PHASE brought in whole) is worked in that building's own file -- its
  // walls, its suites, its floors, its frame -- exactly as when that file is
  // opened on its own, and seen through the building's placement again. The
  // ids are the paths (`P2/hologram-12`), so the page does not need to know.
  const scopeOf = (saved, id) => {
    const chain = chainOf(saved, id);
    if (!chain) return null;
    const parents = chain.slice(0, -1);
    const drawing = parents.length ? parents[parents.length - 1].source : saved;
    return { chain, parents, drawing, own: chain[chain.length - 1], prefix: parents.length ? `${chainId(parents)}/` : '' };
  };
  // A point and a floor of this drawing, in the file the parents lead into.
  const pointInto = (parents, p) => parents.reduce((q, h) => window.DraftDrawingFormat.hologramLocal(h, q), p);
  const levelInto = (parents, id) => {
    let v = Number(id);
    for (const h of parents) {
      const m = h.levelMap && typeof h.levelMap === 'object' ? h.levelMap : {};
      const from = Object.keys(m).find(k => m[k] != null && Number(m[k]) === v);
      if (from != null) { v = Number(from); continue; }
      if (Object.prototype.hasOwnProperty.call(m, String(v))) return null;   // its own floor stands elsewhere
    }
    return v;
  };
  // The turn and mirror of a hologram as a 2x2: x' = a x + b z, z' = c x + d z.
  const linearOf = h => {
    const r = (Number(h?.angleDeg) || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), m = h?.flip === true ? -1 : 1;
    return [[c * m, -s], [s * m, c]];
  };
  const mul = (A, B) => [[A[0][0] * B[0][0] + A[0][1] * B[1][0], A[0][0] * B[0][1] + A[0][1] * B[1][1]],
    [A[1][0] * B[0][0] + A[1][1] * B[1][0], A[1][0] * B[0][1] + A[1][1] * B[1][1]]];
  const chainLinear = list => list.reduce((L, h) => mul(L, linearOf(h)), [[1, 0], [0, 1]]);
  // A copy of the suite at the end of `srcChain`, made a suite of the file
  // `parents` lead into, facing the same way on this drawing and standing on
  // the same floors of it: its turn, mirror and levelMap worked over.
  const recordFor = (srcChain, parents) => {
    const src = srcChain[srcChain.length - 1];
    const P = chainLinear(parents), W = chainLinear(srcChain);
    const N = mul([[P[0][0], P[1][0]], [P[0][1], P[1][1]]], W);   // P is a turn and mirror: its inverse is its transpose
    const flip = N[0][0] * N[1][1] - N[0][1] * N[1][0] < 0;
    const R = flip ? [[-N[0][0], N[0][1]], [-N[1][0], N[1][1]]] : N;
    const deg = Math.round(Math.atan2(R[1][0], R[0][0]) * 180 / Math.PI * 1e6) / 1e6;
    const rec = { ...src, angleDeg: ((deg % 360) + 360) % 360, flip };
    const own = new Set();
    Object.keys(src.source || {}).forEach(k => (Array.isArray(src.source[k]) ? src.source[k] : []).forEach(item => {
      const lv = num(item?.levelId);
      if (item && typeof item === 'object' && storeyId(lv)) own.add(lv);
    }));
    const map = {};
    own.forEach(k => {
      const world = chainLevel(srcChain, k);
      map[k] = world == null ? null : levelInto(parents, world);
    });
    if (Object.keys(map).some(k => map[k] !== Number(k))) rec.levelMap = map; else delete rec.levelMap;
    delete rec.locked;
    return rec;
  };
  // The building a point on a floor stands in, the innermost; none is this file.
  const scopeAt = (saved, levelId, at) => {
    const inside = buildingsOn(saved, Number(levelId))
      .filter(b => at && at.x >= b.box.x0 && at.x <= b.box.x1 && at.z >= b.box.z0 && at.z <= b.box.z1)
      .sort((a, b) => b.id.split('/').length - a.id.split('/').length);
    const parents = inside.length ? chainOf(saved, inside[0].id) : [];
    if (!parents) return { parents: [], drawing: saved, prefix: '' };
    return { parents, drawing: parents.length ? parents[parents.length - 1].source : saved, prefix: parents.length ? `${chainId(parents)}/` : '' };
  };

  // A suite its building switches off (hiddenInside) is not on the plan, so
  // nothing put down in that building makes room for it: hidden for the
  // length of the one step, and given back.
  const inScope = (parents, run) => {
    const parent = parents[parents.length - 1];
    const off = parent ? offSet(parent) : new Set();
    const list = parent && Array.isArray(parent.source?.holograms) ? parent.source.holograms : [];
    const was = list.filter(h => h && off.has(String(h.id)) && h.hidden !== true)
      .map(h => ({ h, had: Object.prototype.hasOwnProperty.call(h, 'hidden'), v: h.hidden }));
    was.forEach(({ h }) => { h.hidden = true; });
    try { return run(); } finally { was.forEach(({ h, had, v }) => { if (had) h.hidden = v; else delete h.hidden; }); }
  };

  const settle = (saved, id, levelId, at, opts) => {
    const sc = scopeOf(saved, id);
    if (!sc) return { ok: false, why: 'no such suite' };
    const lv = levelInto(sc.parents, levelId);
    if (lv == null) return { ok: false, why: 'that floor is not in its building' };
    return inScope(sc.parents, () => settleIn(sc.drawing, sc.own.id, lv, at ? pointInto(sc.parents, at) : at, opts));
  };
  const flipSuite = (saved, id, levelId) => {
    const sc = scopeOf(saved, id);
    if (!sc) return { ok: false, why: 'no such suite' };
    const lv = levelInto(sc.parents, levelId);
    if (lv == null) return { ok: false, why: 'that floor is not in its building' };
    return inScope(sc.parents, () => flipIn(sc.drawing, sc.own.id, lv));
  };
  // PASTE / DROP: into the building the spot is in (or this file, outside
  // every building), whichever building the copy came from.
  const placeCopy = (saved, srcId, fromLevel, toLevel, at) => {
    const srcChain = chainOf(saved, srcId);
    if (!srcChain) return { ok: false, why: 'nothing copied' };
    const target = scopeAt(saved, toLevel, at);
    const from = levelInto(target.parents, fromLevel), to = levelInto(target.parents, toLevel);
    if (from == null || to == null) return { ok: false, why: 'that floor is not in that building' };
    // Into another building, two ways round to try: facing its new building
    // as it faced its own (the phases are built alike), then facing the way
    // it faced on this drawing. Into its own building the two are one.
    const onSite = recordFor(srcChain, target.parents);
    const src = srcChain[srcChain.length - 1];
    const asBuilt = { ...onSite, angleDeg: src.angleDeg, flip: src.flip === true };
    const localAt = at ? pointInto(target.parents, at) : at;
    let r = inScope(target.parents, () => placeCopyIn(target.drawing, asBuilt, from, to, localAt));
    if (!r.ok && (asBuilt.angleDeg !== onSite.angleDeg || asBuilt.flip !== onSite.flip)) r = inScope(target.parents, () => placeCopyIn(target.drawing, onSite, from, to, localAt));
    return r.ok ? { ok: true, id: `${target.prefix}${r.id}` } : r;
  };
  const changeType = (saved, id, templateId, levelId) => {
    const sc = scopeOf(saved, id);
    const tplChain = chainOf(saved, templateId);
    if (!sc || !tplChain) return { ok: false, why: 'no such suite' };
    const tplPiece = piecesOf(saved).find(p => p.id === String(templateId));
    const lv = levelInto(sc.parents, levelId);
    const tplLv = tplPiece ? levelInto(sc.parents, tplPiece.levelId) : null;
    if (lv == null || tplLv == null) return { ok: false, why: 'that floor is not in its building' };
    return inScope(sc.parents, () => changeTypeIn(sc.drawing, sc.own.id, recordFor(tplChain, sc.parents), tplLv, lv));
  };
  // A move on this drawing, for any suite (PULLED LOOSE, parked).
  const moveBy = (saved, id, v) => {
    const chain = chainOf(saved, id);
    if (!chain) return false;
    const d = localMove(chain, v);
    shiftHolo(chain[chain.length - 1], d.x, d.z);
    return true;
  };
  // A suite's record put back, or taken out, wherever it sits (UNDO).
  const listOf = (saved, id) => {
    const sc = scopeOf(saved, id);
    return sc ? { list: sc.drawing.holograms, at: sc.drawing.holograms.indexOf(sc.own) } : null;
  };
  const replaceHolo = (saved, id, record) => {
    const l = listOf(saved, id);
    if (!l || l.at < 0) return false;
    l.list[l.at] = record;
    return true;
  };
  const removeHolo = (saved, id) => {
    const l = listOf(saved, id);
    if (!l || l.at < 0) return false;
    l.list.splice(l.at, 1);
    return true;
  };

  // Everything the page needs from one drawing, worked out once.
  const read = saved => {
    const pieces = piecesOf(saved);
    const storeys = storeysOf(saved, pieces);
    const stacked = stackedOf(pieces);
    return {
      pieces, storeys, stacked,
      types: typesOf(pieces),
      buildings: buildingsOf(saved),
      overlaps: overlapsOf(pieces, stacked),
      offWall: offWallOf(saved, pieces),
      extents: extentsOf(saved, storeys, pieces),
    };
  };

  // A LOCKED COPY (locked-copy.js) is a .draft too, but a sealed one: its
  // drawing is encrypted, and only the drafter's pad code opens it.
  const isLockedCopy = saved => Boolean(saved && typeof saved === 'object'
    && saved.format === 'rough-3d' && saved.pack);

  // The shell's wall blocks on each floor, as boxes: what a slide stops at.
  const shellBoxes = (saved, levelIds) => new Map(levelIds.map(id => [id, shellBodies(saved, id).map(boxOfPoly)]));

  // ── WRITING A MOVE BACK ──────────────────────────────────────────────────
  //
  // The only thing this program ever writes into a suite: its place. A slide
  // is a shift of the whole hologram on the drawing, so it is added to `x`
  // and `z` -- after the turn and the mirror (drawing-format.js
  // hologramPoint), which is why no angle comes into it. Rounded to a
  // millionth of a foot, as plan-rotate.js keeps its lattice, so a suite slid
  // and slid back is the number it started as.
  const round6 = v => Math.round(v * 1e6) / 1e6;
  // A suite inside a building moves in its building's file (as written into
  // this drawing), its slide turned back through the building's placement.
  const slideSuites = (saved, ids, axis, t) => {
    [...new Set(ids.map(String))].forEach(id => {
      const chain = chainOf(saved, id);
      if (!chain) return;
      const holo = chain[chain.length - 1];
      const v = localMove(chain, { x: axis.x * t, z: axis.z * t });
      holo.x = round6((Number(holo.x) || 0) + v.x);
      holo.z = round6((Number(holo.z) || 0) + v.z);
    });
  };
  // Where each suite stands, to put back for UNDO.
  const placesOf = (saved, ids) => [...new Set(ids.map(String))].map(id => {
    const chain = chainOf(saved, id);
    const holo = chain && chain[chain.length - 1];
    return holo ? { id, x: holo.x, z: holo.z, angleDeg: holo.angleDeg, flip: holo.flip } : null;
  }).filter(Boolean);
  const putPlaces = (saved, places) => {
    places.forEach(p => {
      const chain = chainOf(saved, p.id);
      const holo = chain && chain[chain.length - 1];
      if (!holo) return;
      holo.x = p.x;
      holo.z = p.z;
      if ('angleDeg' in p) holo.angleDeg = p.angleDeg;
      if ('flip' in p) holo.flip = p.flip;
    });
  };

  // ── AREAS: WHERE THE SPECIAL ROOMS GO ────────────────────────────────────
  //
  // jb: "allow him to place additional 'room tag' or text for the areas he
  // wants me to put a 'special' room or area so he can leave a space with no
  // suite and then mark it 'nurse area' or 'lounge area' or 'office' etc."
  //
  // AN AREA IS AN ORDINARY MODEL NOTE: on its floor's PLAN, no leader
  // (`end: 'none'`, so the words sit on the spot), boxed and filled so it
  // reads as a label -- the record drawing-format.js `notes` reads, so the
  // drafter opens the customer's file and finds every area already standing
  // on his plan, to draw the room round. `areaMark` says this program put it
  // there and may move, rename or delete it; MODEL drops the flag when it
  // saves, and from then on the note is the drafter's.
  const AREA_NAMES = Object.freeze(['NURSE STATION', 'LOUNGE', 'OFFICE', 'ELEVATOR', 'STAIRS', 'STORAGE',
    'LAUNDRY', 'MECHANICAL', 'AMENITY', 'DINING']);
  const isPlanNote = n => n && (n.view == null || n.view === 'plan') && n.anchor && n.text && String(n.body || '').trim();
  const areasOf = (saved, levelIds) => {
    const on = new Set(levelIds.map(Number));
    return (Array.isArray(saved?.notes) ? saved.notes : [])
      .filter(n => isPlanNote(n) && on.has(Number(n.levelId)))
      .map(n => ({ id: n.id, levelId: Number(n.levelId), body: String(n.body).trim(), at: { x: Number(n.text.x), z: Number(n.text.z) },
        mine: n.areaMark === true }));
  };
  const cleanAreaName = text => String(text || '').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 60);
  const addArea = (saved, levelId, at, name) => {
    const body = cleanAreaName(name);
    if (!body) return null;
    if (!Array.isArray(saved.notes)) saved.notes = [];
    const id = saved.notes.reduce((top, n) => Math.max(top, Number(n?.id) || 0), 0) + 1;
    const p = { x: round6(at.x), y: 0, z: round6(at.z) };
    const note = {
      id, anchor: { ...p }, text: { ...p }, levelId: Number(levelId), view: 'plan',
      body, end: 'none', fill: true, fillOpacity: 0.85, outline: true, bullnose: 0,
      align: 'center', node: 'c', caps: true,
      layer: 'A-ANNO-NOTE', areaMark: true,
    };
    saved.notes.push(note);
    return note;
  };
  const noteById = (saved, id) => (Array.isArray(saved?.notes) ? saved.notes : []).find(n => n && n.id === id && n.areaMark === true);
  const moveArea = (saved, id, at) => {
    const n = noteById(saved, id);
    if (!n) return false;
    const p = { x: round6(at.x), y: 0, z: round6(at.z) };
    n.anchor = { ...p };
    n.text = { ...p };
    return true;
  };
  const renameArea = (saved, id, name) => {
    const n = noteById(saved, id);
    const body = cleanAreaName(name);
    if (!n || !body) return false;
    n.body = body;
    return true;
  };
  const deleteArea = (saved, id) => {
    if (!noteById(saved, id)) return false;
    saved.notes = saved.notes.filter(n => !(n && n.id === id));
    return true;
  };

  // REMOVE EXTRAS: the hidden copies of a stacked suite, out of the file.
  // Returns what came out, with where it was, so UNDO can put it back.
  const removeSuites = (saved, ids) => {
    // Inside a building too: each comes out of the list it is in, and says
    // which (`in`, the building's path, '' for this file).
    const removed = [];
    [...new Set(ids.map(String))].forEach(id => {
      const sc = scopeOf(saved, id);
      if (!sc) return;
      const list = sc.drawing.holograms;
      const index = list.indexOf(sc.own);
      if (index < 0) return;
      list.splice(index, 1);
      removed.push({ index, holo: sc.own, in: sc.prefix.replace(/\/$/, '') });
    });
    return removed;
  };
  const restoreSuites = (saved, removed) => {
    removed.slice().reverse().forEach(r => {
      const parents = r.in ? chainOf(saved, r.in) : [];
      const drawing = parents && parents.length ? parents[parents.length - 1].source : saved;
      if (!Array.isArray(drawing.holograms)) drawing.holograms = [];
      drawing.holograms.splice(r.index, 0, r.holo);
    });
  };

  window.DraftSuitePlan = Object.freeze({
    removeSuites, restoreSuites, offWallOf, lineUp, OFF_WALL_REACH_FT,
    PLACE_REACH_FT, newHoloId, retarget, settle, placeCopy, changeType, freeAlong, flipSuite, shiftHolo,
    AREA_NAMES, areasOf, addArea, moveArea, renameArea, deleteArea, cleanAreaName,
    SITE_LEVEL_ID, ROOF_LEVEL_ID, STACK_TOL_FT, OVERLAP_SQFT, CLICK_FT, TOUCH_FT, JOIN_FT,
    wallBodies, piecesOf, storeysOf, shellBodies, shellBoxes, typesOf, stackedOf, overlapsOf, extentsOf, read,
    isLockedCopy, typeOf, slideAxis, blockedRange, slideRange, settleSlide, joinedTo,
    slideSuites, placesOf, putPlaces,
    NEST_DEPTH, buildingsOf, buildingsOn, buildingBodiesOn, chainOf, setLocked, localMove,
    moveBy, replaceHolo, removeHolo, recordFor,
  });
})();
