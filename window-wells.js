// WINDOW WELLS — a three-sided wood box dug in outside a basement window.
//
// jb, 2 Dec 2026: "i will need to place 'WINDOW WELLS' on the Basement plan
// and Foundation plan, and sections if they cut through. can we make it
// outside deck material make a 1.5" x 1.5" box that is open at the
// house/window side against the house and other 2 dimensions make them
// 3ftx3ft ... allow user to adjust the side" -- "at the base should be 6"
// 'granular rock fill' and a round drainage pipe that leads to the footing
// and connects to the footing drainage pipe" -- "i think drainage tile pipe
// is 6" dia", then "ok ya 4" (the SPECS' 4" perforated tile). His answers, asked: "just 1.5" thick wall 3 sides about 2"
// above grade"; the depth: "adjust it to a depth where the top of the gravel
// fill layer at the bottom is 4" to the bottom of the window"; placing: "yes
// add snaps please but allow user to adjust location and sizings";
// elevations and 3D: "yes".
//
// ITS RECORD (drawing.windowWells[]):
//
//   { id: 'windowwell-N', levelId: 1,
//     wallId,                 -- the FOUNDATION wall it stands against
//     alongFt,                -- its middle, along that wall from its start
//     side: 1 | -1,           -- which face of the wall: the wall's left
//                                normal (+1) or the other (-1); the outside
//     widthIn: 36,            -- along the wall, outside to outside
//     outIn: 36,              -- out from the wall, outside to outside
//     aboveGradeIn: 2,        -- its top over the ground at the well
//     toWindowIn: 4,          -- the rock fill's top under the window's foot
//     fillIn: 6,              -- the granular rock fill
//     pipeIn: 4,              -- the drain pipe, down to the footing tile
//     gradeIn, gradeHand,     -- the ground at the well (MODEL fills it from
//                                the GROUND, as a deck stair's pad)
//   }
//
// THE WINDOW IT SERVES is not stored: it is the window in that wall whose
// width the well's middle is over (else the nearest one the well overlaps),
// so a well slid along to another window takes that window's depth. With no
// window over it, the fill's top is 3'-0" under the ground.
//
// THE DRAIN: a 4" round pipe stood up from the fill (its top at the fill's
// top) down beside the footing to the FOOTING DRAIN TILE, which lies on the
// footing's level against its outside edge. Its centre is where the tile's
// is across, so the one lands on the other.
//
// Loaded by MODEL.html (the tool, the plans, the panel), the elevations and
// sections (cut-view.js windowWellBuilds) and the ROUGH 3D viewer, so all of
// them build the well from the same numbers.
if (!window.DraftWindowWells) {
(() => {
  const DEFAULTS = Object.freeze({
    widthIn: 36,
    outIn: 36,
    thickIn: 1.5,
    aboveGradeIn: 2,
    toWindowIn: 4,
    fillIn: 6,
    // jb: "ok ya 4\"" -- the SPECS' 4" perforated tile, the well's pipe the same.
    pipeIn: 4,
    // THE FOOTING DRAIN TILE the pipe runs down to (SPECS 2-B: "4"
    // PERFORATED DRAINAGE TILE FULL PERIMETER OF FOOTING"), the house's own.
    tileIn: 4,
    // No window over the well: the fill's top this far under the ground.
    noWindowDepthIn: 36,
  });
  const LIMITS = Object.freeze({
    widthIn: [18, 144],
    outIn: [12, 96],
    aboveGradeIn: [0, 24],
    toWindowIn: [0, 24],
    fillIn: [0, 24],
    pipeIn: [2, 12],
    gradeIn: [-240, 240],
  });
  const KEYS = ['widthIn', 'outIn', 'aboveGradeIn', 'toWindowIn', 'fillIn', 'pipeIn'];

  const num = v => (v === null || v === undefined || v === '' ? NaN : Number(v));
  const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
  const valueOf = (well, key) => (Number.isFinite(num(well && well[key])) ? num(well[key]) : DEFAULTS[key]);

  // ── THE RECORD ──────────────────────────────────────────────────────────
  const clean = (raw, { levelIds } = {}) => {
    if (!raw || typeof raw !== 'object') return null;
    if (typeof raw.id !== 'string' || !raw.id) return null;
    if (raw.wallId === undefined || raw.wallId === null || raw.wallId === '') return null;
    const along = num(raw.alongFt);
    if (!Number.isFinite(along)) return null;
    const levelId = Number.isFinite(num(raw.levelId)) ? num(raw.levelId) : 1;
    if (levelIds && typeof levelIds.has === 'function' && levelIds.size && !levelIds.has(levelId)) return null;
    const out = { id: raw.id, levelId, wallId: raw.wallId, alongFt: along, side: Number(raw.side) < 0 ? -1 : 1 };
    KEYS.forEach(key => {
      const v = num(raw[key]);
      if (Number.isFinite(v) && v !== DEFAULTS[key]) out[key] = clamp(v, LIMITS[key]);
    });
    const g = num(raw.gradeIn);
    if (Number.isFinite(g)) out.gradeIn = clamp(g, LIMITS.gradeIn);
    if (raw.gradeHand === true) out.gradeHand = true;
    return out;
  };
  const cleanList = (list, opts) => {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).map(r => clean(r, opts))
      .filter(r => r && !seen.has(r.id) && seen.add(r.id));
  };

  // ── THE WALL IT STANDS AGAINST ──────────────────────────────────────────
  const thickFtOf = wall => {
    const WT = window.DraftWallTypes;
    try { const t = WT && WT.wallThicknessFt ? WT.wallThicknessFt(wall) : 0; if (t > 0) return t; } catch (e) { /* fall through */ }
    const w = num(wall && wall.widthIn);
    return Number.isFinite(w) && w > 0 ? w / 12 : 8 / 12;
  };
  // The wall's line, its unit along and its left normal, and its two faces
  // as offsets along that normal.
  const wallFrame = wall => {
    if (!wall || !wall.start || !wall.end) return null;
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z, len = Math.hypot(dx, dz);
    if (!(len > 1e-6)) return null;
    const u = { x: dx / len, z: dz / len }, n = { x: -u.z, z: u.x };
    const t = thickFtOf(wall);
    const G = window.DraftGeometry2D;
    const faces = G && G.wallFaceOffsets ? G.wallFaceOffsets(wall, t) : { startOff: -t / 2, endOff: t / 2 };
    return { wall, len, u, n, t, startOff: faces.startOff, endOff: faces.endOff };
  };
  // WHICH SIDE THE HOUSE IS ON: ray parity against the foundation walls'
  // own lines from a foot off the wall's middle (footing-outline.js
  // insideSide). +1 the left normal, -1 the other, 0 when neither side is
  // closed in.
  const insideSide = (wall, walls) => {
    const fr = wallFrame(wall);
    if (!fr) return 0;
    const mid = { x: (wall.start.x + wall.end.x) / 2, z: (wall.start.z + wall.end.z) / 2 };
    const lines = (walls || []).filter(w => w && w.start && w.end);
    const enclosed = p => {
      let odd = false;
      lines.forEach(o => {
        const a = o.start, b = o.end;
        if ((a.z > p.z) !== (b.z > p.z)) {
          const x = a.x + (p.z - a.z) * (b.x - a.x) / (b.z - a.z);
          if (x > p.x) odd = !odd;
        }
      });
      return odd;
    };
    const pos = enclosed({ x: mid.x + fr.n.x, z: mid.z + fr.n.z });
    const neg = enclosed({ x: mid.x - fr.n.x, z: mid.z - fr.n.z });
    return pos === neg ? 0 : pos ? 1 : -1;
  };

  // ── THE FRAME ───────────────────────────────────────────────────────────
  // a out from the wall's outside face, v along the wall (from the well's
  // middle, the wall's own way), in plan feet.
  const frame = (well, wall) => {
    const fr = wallFrame(wall);
    if (!fr) return null;
    const side = Number(well.side) < 0 ? -1 : 1;
    const faceOff = side > 0 ? fr.endOff : fr.startOff;
    const along = num(well.alongFt);
    const o = { x: wall.start.x + fr.u.x * along + fr.n.x * faceOff, z: wall.start.z + fr.u.z * along + fr.n.z * faceOff };
    const d = { x: fr.n.x * side, z: fr.n.z * side };
    const s = fr.u;
    const at = (a, v) => ({ x: o.x + d.x * a + s.x * v, z: o.z + d.z * a + s.z * v });
    const local = p => ({ a: (p.x - o.x) * d.x + (p.z - o.z) * d.z, v: (p.x - o.x) * s.x + (p.z - o.z) * s.z });
    return { o, d, s, at, local, wallFrame: fr };
  };

  // THE WINDOW IT SERVES: in its wall, the one its middle is over, else the
  // nearest it overlaps. `fens` every fenestration.
  const servedWindow = (well, fens) => {
    const along = num(well.alongFt), half = valueOf(well, 'widthIn') / 24;
    const list = (fens || []).filter(f => f && f.type === 'window' && String(f.wallId) === String(well.wallId)
      && Number(f.width) > 0 && Number.isFinite(Number(f.offset)));
    const over = list.filter(f => Math.abs(along - f.offset) <= f.width / 2 + 1e-6);
    const pool = over.length ? over : list.filter(f => Math.abs(along - f.offset) < f.width / 2 + half - 1e-6);
    return pool.sort((a, b) => Math.abs(along - a.offset) - Math.abs(along - b.offset))[0] || null;
  };

  // ── THE HEIGHTS ─────────────────────────────────────────────────────────
  // In the elevations' own feet (cut-view.js sectionLevelStack).
  //   gradeFt        the house's grade (stack.foundation.grade)
  //   windowFootFt   the window's foot (its wall's floor + its sill), or null
  //   footingBottomFt, footingOutFt   the footing's underside, and how far
  //                  its outside edge stands out past the wall's outside face
  const layout = (well, { gradeFt = 0, windowFootFt = null, footingBottomFt = null, footingOutFt = 0.5 } = {}) => {
    const T = DEFAULTS.thickIn / 12;
    const W = valueOf(well, 'widthIn') / 12, A = valueOf(well, 'outIn') / 12;
    const groundFt = gradeFt + (Number.isFinite(num(well.gradeIn)) ? num(well.gradeIn) : 0) / 12;
    const topFt = groundFt + valueOf(well, 'aboveGradeIn') / 12;
    const hasWindow = Number.isFinite(windowFootFt);
    const fillTopFt = hasWindow ? windowFootFt - valueOf(well, 'toWindowIn') / 12
      : groundFt - DEFAULTS.noWindowDepthIn / 12;
    const fillBottomFt = fillTopFt - valueOf(well, 'fillIn') / 12;
    const bottomFt = fillBottomFt;
    const R = valueOf(well, 'pipeIn') / 24, TR = DEFAULTS.tileIn / 24;
    // The pipe stands over the tile's middle, which lies against the
    // footing's outside edge -- kept inside the well, if the well is too
    // short out for the footing.
    const pipeA = Math.min(Math.max(footingOutFt, 0) + TR, Math.max(R, A - T - R));
    const tileFt = Number.isFinite(footingBottomFt) ? footingBottomFt + TR : null;
    let warn = null;
    if (!(topFt - fillTopFt > 1 / 12)) warn = 'shallow';
    else if (hasWindow && fillTopFt > groundFt) warn = 'above';
    return { W, A, T, groundFt, topFt, fillTopFt, fillBottomFt, bottomFt, hasWindow, windowFootFt: hasWindow ? windowFootFt : null,
      depthFt: topFt - bottomFt, pipeR: R, pipeA, tileFt, tileR: TR, warn };
  };

  // ── THE PLAN ────────────────────────────────────────────────────────────
  const planParts = (well, wall, lay) => {
    const F = frame(well, wall);
    if (!F) return null;
    const { W, A, T } = lay;
    const h = W / 2;
    const rect = (a0, a1, v0, v1) => [F.at(a0, v0), F.at(a1, v0), F.at(a1, v1), F.at(a0, v1)];
    return {
      walls: [rect(0, A, -h, -h + T), rect(0, A, h - T, h), rect(A - T, A, -h + T, h - T)],
      inside: rect(0, A - T, -h + T, h - T),
      outline: rect(0, A, -h, h),
      pipe: { c: F.at(lay.pipeA, 0), r: lay.pipeR },
      footprint: rect(0, A, -h, h),
      frame: F,
    };
  };

  // ── THE SOLIDS ──────────────────────────────────────────────────────────
  // What the 3D, the elevations and the sections all draw:
  //   { part, ring: [4 plan points], y0, y1 }
  // `part`: 'wall' (three, the deck's wood) | 'fill' (the rock) | 'pipe'
  // (the drain, stood up; a box as wide as the pipe, which is what a cut
  // down its middle shows).
  const solids = (well, wall, lay) => {
    const F = frame(well, wall);
    if (!F) return [];
    const { W, A, T } = lay;
    const h = W / 2;
    const rect = (a0, a1, v0, v1) => [F.at(a0, v0), F.at(a1, v0), F.at(a1, v1), F.at(a0, v1)];
    const out = [];
    if (lay.topFt - lay.bottomFt > 1e-4) {
      out.push({ part: 'wall', ring: rect(0, A, -h, -h + T), y0: lay.bottomFt, y1: lay.topFt });
      out.push({ part: 'wall', ring: rect(0, A, h - T, h), y0: lay.bottomFt, y1: lay.topFt });
      out.push({ part: 'wall', ring: rect(A - T, A, -h + T, h - T), y0: lay.bottomFt, y1: lay.topFt });
    }
    if (lay.fillTopFt - lay.fillBottomFt > 1e-4) {
      out.push({ part: 'fill', ring: rect(0, A - T, -h + T, h - T), y0: lay.fillBottomFt, y1: lay.fillTopFt });
    }
    const R = lay.pipeR;
    if (Number.isFinite(lay.tileFt) && lay.fillTopFt - lay.tileFt > 1e-4) {
      out.push({ part: 'pipe', ring: rect(lay.pipeA - R, lay.pipeA + R, -R, R), y0: lay.tileFt, y1: lay.fillTopFt });
    }
    return out;
  };

  // Every corner of a solid in the world.
  const corners = solid => solid.ring.flatMap(p => [{ x: p.x, y: solid.y0, z: p.z }, { x: p.x, y: solid.y1, z: p.z }]);

  // ── CUT BY A SECTION ────────────────────────────────────────────────────
  // Where a vertical plane (a line on plan: point `o`, unit `t` along it)
  // slices a box: [s0, s1] along `t` from `o`, or null when it misses. The
  // rings are convex, so the line's run inside is one stretch.
  const sliceRing = (ring, o, t) => {
    let s0 = -Infinity, s1 = Infinity;
    const n = ring.length;
    // Signed area: which side of each edge is in.
    const area = ring.reduce((sum, a, i) => { const b = ring[(i + 1) % n]; return sum + a.x * b.z - b.x * a.z; }, 0);
    const sign = area > 0 ? 1 : -1;
    for (let i = 0; i < n; i += 1) {
      const a = ring[i], b = ring[(i + 1) % n];
      // Inside: sign * cross(b - a, p - a) >= 0.
      const ex = b.x - a.x, ez = b.z - a.z;
      const f0 = sign * (ex * (o.z - a.z) - ez * (o.x - a.x));
      const df = sign * (ex * t.z - ez * t.x);
      if (Math.abs(df) < 1e-12) { if (f0 < -1e-9) return null; continue; }
      const sHit = -f0 / df;
      if (df > 0) s0 = Math.max(s0, sHit); else s1 = Math.min(s1, sHit);
    }
    return s1 - s0 > 1e-6 ? [s0, s1] : null;
  };

  // ── ON AN ELEVATION ─────────────────────────────────────────────────────
  // A box seen square on: the hull of its corners. `proj(p)` gives { u, d }
  // (across the sheet, toward the viewer).
  const hull = pts => {
    const P = pts.slice().sort((a, b) => a.u - b.u || a.y - b.y);
    if (P.length < 3) return P;
    const cross = (o, a, b) => (a.u - o.u) * (b.y - o.y) - (a.y - o.y) * (b.u - o.u);
    const lower = [], upper = [];
    P.forEach(p => { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); });
    P.slice().reverse().forEach(p => { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); });
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  };
  const seen = (solidList, proj) => solidList.map(solid => {
    const cs = corners(solid);
    return { poly: hull(cs.map(p => ({ u: proj(p).u, y: p.y }))), depth: Math.max(...cs.map(p => proj(p).d)), part: solid.part, solid };
  }).sort((p, q) => p.depth - q.depth);

  // ── PLACING ─────────────────────────────────────────────────────────────
  // The nearest foundation wall to a point, where on it, and which face is
  // the outside. `walls` the FOUNDATION plan's walls; `fens` every
  // fenestration; `catchFt` how near a window's middle has to be to catch.
  const distSeg = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
  };
  const onWall = (walls, fens, p, { reachFt = Infinity, catchFt = 0, widthIn = DEFAULTS.widthIn, onlyWall = null } = {}) => {
    let best = null;
    (walls || []).forEach(wall => {
      if (onlyWall && wall !== onlyWall) return;
      const fr = wallFrame(wall);
      if (!fr) return;
      const dist = distSeg(p, wall.start, wall.end);
      if (dist > reachFt + fr.t || (best && dist >= best.dist)) return;
      const t = (p.x - wall.start.x) * fr.u.x + (p.z - wall.start.z) * fr.u.z;
      let along = Math.max(0, Math.min(fr.len, t));
      // The outside: the side the house is not on; a lone wall, the side of
      // the press.
      const inside = insideSide(wall, walls);
      const across = (p.x - wall.start.x) * fr.n.x + (p.z - wall.start.z) * fr.n.z;
      const side = inside !== 0 ? -inside : (across >= (fr.startOff + fr.endOff) / 2 ? 1 : -1);
      // A WINDOW'S MIDDLE CATCHES IT (jb: "add snaps please").
      let caught = null;
      if (catchFt > 0) {
        (fens || []).filter(f => f && f.type === 'window' && String(f.wallId) === String(wall.id) && Number.isFinite(Number(f.offset)))
          .forEach(f => {
            const d = Math.abs(f.offset - along);
            if (d <= Math.max(catchFt, f.width / 2) && (!caught || d < caught.d)) caught = { f, d };
          });
      }
      if (caught) along = caught.f.offset;
      best = { wall, dist, alongFt: along, side, window: caught ? caught.f : null, widthIn };
    });
    return best;
  };

  // ── ON A PLAN: ONE PAINTER FOR MODEL AND THE SHEETS ───────────────────
  //
  // A build from cut-view.js windowWellBuilds, drawn as the BASEMENT and
  // FOUNDATION plans show it: its three wood walls, the drain dashed under
  // the fill and W.W. (no rock fill on plan, jb 4 Dec 2026). MODEL
  // (model/28) and the LAYOUT / REAL ESTATE sheets (plan-composition.js) both
  // call this, so a well on a sheet cannot drift from the one in MODEL (jb,
  // 13 Dec 2026: the CONSTRUCTION LAYOUT foundation sheet had none).
  //
  // `opts`: mode 'full' | 'ghost' (the one following the cursor), ink,
  // ghostInk, paper (the halo behind W.W.), pxPerFt (the drawing's scale,
  // for the pipe's radius and whether the name fits), label (true: always
  // write W.W.; false: never, as the LAYOUT sheets).
  const paintPlan2D = (c, toS, b, opts = {}) => {
    const parts = b && b.plan;
    if (!c || !parts) return;
    const ghost = opts.mode === 'ghost';
    const ink = ghost ? (opts.ghostInk || '#d4500a') : (opts.ink || '#222');
    const pxPerFt = Number(opts.pxPerFt) || 0;
    const path = pts => {
      c.beginPath();
      pts.map(toS).forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
      c.closePath();
    };
    c.save();
    c.setLineDash(ghost ? [6, 4] : []);
    if (ghost) {
      path(parts.inside);
      c.fillStyle = 'rgba(212,80,10,0.06)';
      c.fill();
    }
    parts.walls.forEach(ring => {
      path(ring);
      c.fillStyle = ghost ? 'rgba(212,80,10,0.12)' : 'rgba(176,150,116,0.75)';
      c.fill();
      c.strokeStyle = ink;
      c.lineWidth = 1;
      c.stroke();
    });
    if (!ghost && b.lay && Number.isFinite(b.lay.tileFt)) {
      const p = toS(parts.pipe.c), r = parts.pipe.r * pxPerFt;
      c.setLineDash([3, 2]);
      c.strokeStyle = ink;
      c.lineWidth = 0.9;
      c.beginPath(); c.arc(p.x, p.y, Math.max(2, r), 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
    }
    if (!ghost && (opts.label === true || (pxPerFt > 14 && opts.label !== false))) {
      const F = parts.frame, m = toS(F.at((b.lay.A - b.lay.T) * 0.62, 0));
      c.font = opts.font || '700 9px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineWidth = 3;
      c.strokeStyle = opts.paper || '#ffffff';
      c.strokeText('W.W.', m.x, m.y);
      c.fillStyle = ink;
      c.fillText('W.W.', m.x, m.y);
    }
    c.restore();
  };

  window.DraftWindowWells = Object.freeze({
    DEFAULTS, LIMITS, KEYS, clean, cleanList, valueOf, wallFrame, insideSide, frame, servedWindow,
    layout, planParts, solids, corners, sliceRing, seen, onWall, paintPlan2D,
  });
})();
}
