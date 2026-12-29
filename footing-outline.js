// THE STRIP FOOTING UNDER THE CONCRETE, AS ONE DASHED OUTLINE.
//
// jb, 16 Nov 2026, on the FOUNDATION plan: "i should actually show the
// dotted line for the footing on the foundation wall. for 8" conc.
// foundation it needs a 20" wide footing so the lines will be 6" from the
// ext and in lines of the foundation wall", then "all 8" conc walls will
// need this 'outline' to show the footing and it can connect on the inside
// and blend we only need the outline", and for ICF "24" footing so will be
// centered on the center of the wall ... try to keep it to 1/2"".
//
// WORKED OUT FROM THE WALLS EVERY PAINT, not stored. BUILD HOUSE writes its
// footing rings as S-FOOTING lines once, and a wall moved or drawn by hand
// afterwards leaves them behind; this follows whatever concrete is there.
//
// HOW: each bearing concrete wall gives a rectangle -- its two faces pushed
// out by the footing's projection, its ends pushed past the end by the same
// (a free end) or out to the far side of the footing of the wall it meets
// (a corner or a T). The OUTLINE is every rectangle edge with the stretches
// that lie inside another rectangle cut away, so where footings meet they
// blend and only the outside and inside edges are left.
if (!window.DraftFootingOutline) {
(() => {
  const EPS = 1e-6;
  const TOUCH_FT = 0.05;
  // A PIECE OF A STEPPED FOUNDATION WALL (jb, 21 Dec 2026; see the STEPPED
  // FOUNDATION section below). Its BASE may sit above the footing level and
  // it still bears on a footing of its own -- not a grade beam hung off
  // piles, which is what a raised base means on any other foundation wall.
  const isStepPiece = wall => !!(wall && wall.fdnStep === true
    && (wall.view || 'plan') === 'foundation');
  // ... unless it is set GRADE BEAM ON PILES (jb, 21 Dec 2026: "other times
  // it might be a 2ft deep grade beam - min but sometimes deeper.. with piles
  // every so often"): then it hangs, no footing, on the piles drawn under it.
  const isHungPiece = wall => isStepPiece(wall) && wall.fdnHung === true;
  // The concrete a strip footing sits under. A PT wood foundation stands on
  // gravel, not a poured strip, and a grade beam hung off piles has none.
  const FOOTED_TYPES = ['concrete_8', 'icf', 'icf_13'];
  // The stock 8" CONC + 2X6 BSMT (wall-types.js) stands on a footing under
  // its concrete slice; see concreteBandIn.
  const isFooted = wall => wall && (wall.view || 'plan') === 'foundation'
    && (FOOTED_TYPES.includes(String(wall.wallType || ''))
      || !!(typeof window !== 'undefined' && window.DraftWallTypes?.isStockWallType?.(wall.wallType)))
    && (!(Number(wall.baseHeight) > 0.01) || isStepPiece(wall)) && !isHungPiece(wall);

  // The footing's projection past each face, in feet. The OUTSIDE one is a
  // clean 1/2" ("try to keep it to 1/2""), rounded down, and what is left of
  // the footing's width goes to the inside ("adjust to inside a bit"): 8"
  // concrete on 20" is 6" and 6"; 11 1/4" ICF on 24" is 6" out, 6 3/4" in.
  // THE SLICES A STOCK SLICED TYPE SHOWS ON FOUNDATION, as inches from its
  // first face (the low offset), its slices turned round by sliceFlip. Null
  // for every other wall, which bears across its whole width.
  const concreteBandIn = wall => {
    const WT = typeof window !== 'undefined' ? window.DraftWallTypes : null;
    if (!WT?.isStockWallType?.(wall.wallType)) return null;
    const type = WT.wallTypeOf(wall);
    const layers = wall.sliceFlip === true ? [...type.layers].reverse() : type.layers;
    let at = 0, from = null, to = null;
    layers.forEach(layer => {
      if (WT.sliceShows(layer, 'fdn')) { if (from == null) from = at; to = at + layer.in; }
      at += layer.in;
    });
    return from == null || !(to > from) ? null : { from, to };
  };
  const projectionFt = (footingWidthIn, wallIn) => {
    const total = Math.max(0, footingWidthIn - wallIn);
    const out = Math.floor(total / 2 * 2 + 1e-9) / 2;
    return { out: out / 12, in: (total - out) / 12, even: total / 2 / 12 };
  };

  // Which side of a wall the building is on: +1 its n side, -1 the other, 0
  // when neither side is closed in (a stub, a lone wall). Ray parity against
  // the footed walls' own lines, from a foot off the wall's middle.
  const insideSide = (f, frames) => {
    const mid = { x: (f.wall.start.x + f.wall.end.x) / 2, z: (f.wall.start.z + f.wall.end.z) / 2 };
    const enclosed = p => {
      let odd = false;
      frames.forEach(o => {
        const a = o.wall.start, b = o.wall.end;
        if ((a.z > p.z) !== (b.z > p.z)) {
          const x = a.x + (p.z - a.z) * (b.x - a.x) / (b.z - a.z);
          if (x > p.x) odd = !odd;
        }
      });
      return odd;
    };
    const pos = enclosed({ x: mid.x + f.n.x, z: mid.z + f.n.z });
    const neg = enclosed({ x: mid.x - f.n.x, z: mid.z - f.n.z });
    return pos === neg ? 0 : pos ? 1 : -1;
  };

  const frameOf = (wall, totalFt, faceOffsets) => {
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
    const len = Math.hypot(dx, dz);
    if (len < EPS) return null;
    const u = { x: dx / len, z: dz / len }, n = { x: -u.z, z: u.x };
    const { startOff, endOff } = faceOffsets(wall, totalFt);
    return { wall, u, n, len, lo: Math.min(startOff, endOff), hi: Math.max(startOff, endOff) };
  };

  const segDist = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
    const t = l2 > EPS ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)) : 0;
    return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
  };

  // How far past its end point a wall's footing runs: its own projection at a
  // free end; where another wall meets it, out to the far edge of THAT wall's
  // footing, measured along this wall.
  const reachPast = (f, end, outDir, frames) => {
    let reach = -Infinity;
    frames.forEach(o => {
      if (o === f || segDist(end, o.wall.start, o.wall.end) > TOUCH_FT) return;
      const cos = outDir.x * o.n.x + outDir.z * o.n.z;
      if (Math.abs(cos) < 0.05) return;   // running on in line: they overlap
      // Offsets of the other footing's two edges, against its own line.
      const base = (end.x - o.wall.start.x) * o.n.x + (end.z - o.wall.start.z) * o.n.z;
      [o.lo - o.projLo, o.hi + o.projHi].forEach(edge => {
        const along = (edge - base) / cos;
        if (along > reach) reach = along;
      });
    });
    // A free end (or one running on in line): the footing's own share past it.
    return reach === -Infinity ? f.proj : reach;
  };

  const rectOf = (f, frames) => {
    const back = { x: -f.u.x, z: -f.u.z };
    const r0 = reachPast(f, f.wall.start, back, frames);
    const r1 = reachPast(f, f.wall.end, f.u, frames);
    const at = (along, off) => ({
      x: f.wall.start.x + f.u.x * along + f.n.x * off,
      z: f.wall.start.z + f.u.z * along + f.n.z * off,
    });
    const a0 = -r0, a1 = f.len + r1, o0 = f.lo - f.projLo, o1 = f.hi + f.projHi;
    // Counter-clockwise in (u, n): outward normals point away from the inside.
    return [at(a0, o0), at(a1, o0), at(a1, o1), at(a0, o1)];
  };

  const inside = (p, poly) => {
    // Convex, either winding: strictly on one side of every edge.
    let sign = 0;
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const c = (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
      if (Math.abs(c) < 1e-9) return false;
      const s = c > 0 ? 1 : -1;
      if (!sign) sign = s; else if (s !== sign) return false;
    }
    return true;
  };

  const crossT = (a, b, c, d) => {
    const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z;
    const den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-12) return null;
    const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / den;
    const v = ((c.x - a.x) * rz - (c.z - a.z) * rx) / den;
    return t > EPS && t < 1 - EPS && v > -EPS && v < 1 + EPS ? t : null;
  };

  // The outline: every rectangle edge, cut where another rectangle's edge
  // crosses it, keeping the pieces with open ground on their outer side.
  const outlineOf = rects => {
    const out = [];
    rects.forEach((poly, i) => {
      // Winding of this rectangle, for its outward side.
      const area = poly.reduce((s, p, k) => {
        const q = poly[(k + 1) % poly.length];
        return s + (p.x * q.z - q.x * p.z);
      }, 0);
      const w = area > 0 ? 1 : -1;
      poly.forEach((a, k) => {
        const b = poly[(k + 1) % poly.length];
        const ts = [0, 1];
        rects.forEach((other, j) => {
          if (j === i) return;
          other.forEach((c, m) => {
            const t = crossT(a, b, c, other[(m + 1) % other.length]);
            if (t != null) ts.push(t);
            // A corner of the other lying ON this edge cuts it too, so two
            // footings sharing a stretch of edge give the same pieces.
            const l2 = (b.x - a.x) ** 2 + (b.z - a.z) ** 2;
            if (l2 > EPS) {
              const tc = ((c.x - a.x) * (b.x - a.x) + (c.z - a.z) * (b.z - a.z)) / l2;
              const off = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / Math.sqrt(l2);
              if (tc > EPS && tc < 1 - EPS && off < 1e-6) ts.push(tc);
            }
          });
        });
        ts.sort((x, y) => x - y);
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < EPS) return;
        // Outward normal (right of travel on a CCW ring).
        const nx = w * (b.z - a.z) / len, nz = -w * (b.x - a.x) / len;
        for (let s = 0; s < ts.length - 1; s += 1) {
          if (ts[s + 1] - ts[s] < 1e-6) continue;
          const tm = (ts[s] + ts[s + 1]) / 2;
          const mid = { x: a.x + (b.x - a.x) * tm, z: a.z + (b.z - a.z) * tm };
          const outPt = { x: mid.x + nx * 1e-3, z: mid.z + nz * 1e-3 };
          const inPt = { x: mid.x - nx * 1e-3, z: mid.z - nz * 1e-3 };
          // Open ground outside, and not a seam shared with another footing.
          if (rects.some((o, j) => j !== i && (inside(outPt, o) || inside(mid, o)))) continue;
          if (!inside(inPt, poly)) continue;
          out.push({
            start: { x: a.x + (b.x - a.x) * ts[s], z: a.z + (b.z - a.z) * ts[s] },
            end: { x: a.x + (b.x - a.x) * ts[s + 1], z: a.z + (b.z - a.z) * ts[s + 1] },
          });
        }
      });
    });
    // A stretch two footings share is drawn once.
    const key = p => `${p.x.toFixed(4)},${p.z.toFixed(4)}`;
    const seen = new Set();
    const unique = out.filter(seg => {
      const k = [key(seg.start), key(seg.end)].sort().join('|');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    // AND ONE LINE PER STRAIGHT RUN, so the dashes run on through the cuts.
    const merged = [];
    const used = new Set();
    const dirOf = sg => {
      const l = Math.hypot(sg.end.x - sg.start.x, sg.end.z - sg.start.z);
      return { x: (sg.end.x - sg.start.x) / l, z: (sg.end.z - sg.start.z) / l };
    };
    const same = (p, q) => Math.abs(p.x - q.x) < 1e-4 && Math.abs(p.z - q.z) < 1e-4;
    unique.forEach((seg, i) => {
      if (used.has(i)) return;
      used.add(i);
      let run = { start: seg.start, end: seg.end };
      const d = dirOf(seg);
      let grew = true;
      while (grew) {
        grew = false;
        unique.forEach((o, j) => {
          if (used.has(j)) return;
          const e = dirOf(o);
          if (Math.abs(d.x * e.z - d.z * e.x) > 1e-6) return;
          const ends = [[o.start, o.end], [o.end, o.start]];
          for (const [p, q] of ends) {
            if (same(p, run.end)) { run = { start: run.start, end: q }; used.add(j); grew = true; return; }
            if (same(q, run.start)) { run = { start: p, end: run.end }; used.add(j); grew = true; return; }
          }
        });
      }
      merged.push(run);
    });
    return merged;
  };

  // walls: the drawing's walls (any level, any view; only the given level's
  //   bearing foundation concrete is used).
  // levelId: the foundation level drawn.
  // levelAssemblies: the drawing's, for a footing width set in PROJECT
  //   (20" when none is; ICF never under 24").
  // THE FOOTING RECTANGLES THEMSELVES, one per bearing concrete wall, each
  // with the wall it is under: the plan draws their outline, and the 3D
  // viewer (viewer/house-mesh.js) stands their union up as one solid, so
  // the two show the same footing.
  const footingRects = ({ walls, levelId, levelAssemblies,
    footingWidthIn = null, wallTotalIn = null, faceOffsets = null }) => {
    const LA = window.DraftLevelAssembly, WT = window.DraftWallTypes, G = window.DraftGeometry2D;
    footingWidthIn = footingWidthIn || (id => (LA && LA.levelAssemblyFor
      ? LA.levelAssemblyFor(levelAssemblies, id).footingWidthIn : null) || 20);
    wallTotalIn = wallTotalIn || (wall => {
      const type = WT && (WT.isCustomWall && WT.isCustomWall(wall) ? WT.wallTypeOf(wall)
        : (WT.WALL_TYPES || []).find(t => t.id === wall.wallType));
      return type ? type.totalIn : 8;
    });
    faceOffsets = faceOffsets || G.wallFaceOffsets;
    const mine = (walls || []).filter(wall => Number(wall.levelId) === Number(levelId) && isFooted(wall));
    if (!mine.length) return [];
    const widthIn = Number(footingWidthIn(levelId)) || 20;
    const frames = mine.map(wall => {
      const totalIn = Number(wallTotalIn(wall)) || 8;
      const band = concreteBandIn(wall);
      const wallIn = band ? band.to - band.from : totalIn;
      // ICF takes 24" whatever the level says for plain concrete.
      const fIn = String(wall.wallType).startsWith('icf') ? Math.max(widthIn, 24) : widthIn;
      const f = frameOf(wall, totalIn / 12, faceOffsets);
      // ONLY THE CONCRETE BEARS: the footing centres under the slices the
      // FOUNDATION plan shows, not under the basement lining beside them.
      if (f && band) { const lo = f.lo; f.lo = lo + band.from / 12; f.hi = lo + band.to / 12; }
      if (f) f.p = projectionFt(fIn, wallIn);
      return f;
    }).filter(f => f && f.p.in > 0);
    frames.forEach(f => {
      const side = insideSide(f, frames);
      f.projHi = side > 0 ? f.p.in : side < 0 ? f.p.out : f.p.even;
      f.projLo = side > 0 ? f.p.out : side < 0 ? f.p.in : f.p.even;
      // Past a free end: the even share.
      f.proj = f.p.even;
    });
    return frames.map(f => ({ wall: f.wall, ring: rectOf(f, frames) }));
  };

  const footingOutline = args => {
    const rects = footingRects(args);
    return rects.length ? outlineOf(rects.map(r => r.ring)) : [];
  };

  // ── THE FOOTING DRAIN TILE (jb, 2 Dec 2026) ───────────────────────────
  //
  // "can we draw that pipe around the outside of the footing too" -- the
  // SPECS' 4" perforated drainage tile, "FULL PERIMETER OF FOOTING", the one
  // a window well's drain runs down to. It lies against the footing's
  // OUTSIDE edge, so its middle is half the pipe out from it: every edge of
  // the footing outline with open ground (not the house) on its far side,
  // pushed out by `offsetFt`; at a corner going round the house the two
  // lines are run on to meet, at one going in they are cut where they cross.
  const drainTileLines = (args, offsetFt) => {
    const rects = footingRects(args);
    if (!rects.length || !(offsetFt >= 0)) return [];
    const rings = rects.map(r => r.ring);
    const segs = outlineOf(rings);
    const walls = rects.map(r => r.wall);
    const enclosed = p => {
      let odd = false;
      walls.forEach(w => {
        const a = w.start, b = w.end;
        if ((a.z > p.z) !== (b.z > p.z)) {
          const x = a.x + (p.z - a.z) * (b.x - a.x) / (b.z - a.z);
          if (x > p.x) odd = !odd;
        }
      });
      return odd;
    };
    const out = [];
    segs.forEach(sg => {
      const len = Math.hypot(sg.end.x - sg.start.x, sg.end.z - sg.start.z);
      if (len < EPS) return;
      const d = { x: (sg.end.x - sg.start.x) / len, z: (sg.end.z - sg.start.z) / len };
      const n = { x: -d.z, z: d.x };
      const mid = { x: (sg.start.x + sg.end.x) / 2, z: (sg.start.z + sg.end.z) / 2 };
      const p1 = { x: mid.x + n.x * 0.01, z: mid.z + n.z * 0.01 }, p2 = { x: mid.x - n.x * 0.01, z: mid.z - n.z * 0.01 };
      const in1 = rings.some(r => inside(p1, r)), in2 = rings.some(r => inside(p2, r));
      if (in1 === in2) return;
      const away = in1 ? { x: -n.x, z: -n.z } : n;
      const probe = { x: mid.x + away.x * 0.25, z: mid.z + away.z * 0.25 };
      if (enclosed(probe)) return;                       // the inside edge
      const o = { x: away.x * offsetFt, z: away.z * offsetFt };
      out.push({ start: { x: sg.start.x + o.x - d.x * offsetFt, z: sg.start.z + o.z - d.z * offsetFt },
        end: { x: sg.end.x + o.x + d.x * offsetFt, z: sg.end.z + o.z + d.z * offsetFt }, d, len: len + 2 * offsetFt });
    });
    // Cut each end back to the nearest crossing with another line near it.
    const cross = (a, b, c, e) => {
      const rx = b.x - a.x, rz = b.z - a.z, sx = e.x - c.x, sz = e.z - c.z;
      const den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-12) return null;
      const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / den;
      const v = ((c.x - a.x) * rz - (c.z - a.z) * rx) / den;
      return v >= -1e-6 && v <= 1 + 1e-6 ? t : null;
    };
    return out.map((sg, i) => {
      let t0 = 0, t1 = 1;
      const reach = (2 * offsetFt + 1e-4) / sg.len;
      out.forEach((o, j) => {
        if (j === i) return;
        const t = cross(sg.start, sg.end, o.start, o.end);
        if (t == null) return;
        if (t >= -1e-6 && t <= reach) t0 = Math.max(t0, t);
        if (t <= 1 + 1e-6 && t >= 1 - reach) t1 = Math.min(t1, t);
      });
      const at = t => ({ x: sg.start.x + (sg.end.x - sg.start.x) * t, z: sg.start.z + (sg.end.z - sg.start.z) * t });
      return t1 - t0 > 1e-6 ? { start: at(t0), end: at(t1) } : null;
    }).filter(Boolean);
  };

  // ── THE UNDER-SLAB RIGID INSULATION'S GAP (jb, 22 Dec 2026) ──────────
  //
  // "that interior rigid can be shown on the foundation plan as a dotted line
  // 4ft in too please when it is placed on the section of the foundation".
  // The under-slab boards stop `gapFt` short of the concrete's INSIDE face
  // all the way round (cut-view.js RIGID_KINDS); this is that edge. Worked
  // out the way the footing outline is, with the "footing" made the concrete
  // plus `gapFt` each side: the inside edges of that ring -- the ones with the
  // house on their far side -- are the line, cut and joined at the corners by
  // the same outline union.
  const rigidGapLines = (args, gapFt) => {
    if (!(gapFt > 0)) return [];
    const mine = (args.walls || []).filter(w => Number(w.levelId) === Number(args.levelId) && isFooted(w));
    if (!mine.length) return [];
    const band = concreteBandIn(mine[0]);
    const concreteIn = band ? band.to - band.from : 8;
    const rects = footingRects({ ...args, footingWidthIn: () => concreteIn + gapFt * 24 });
    if (!rects.length) return [];
    const rings = rects.map(r => r.ring);
    const walls = rects.map(r => r.wall);
    const enclosed = p => {
      let odd = false;
      walls.forEach(w => {
        const a = w.start, b = w.end;
        if ((a.z > p.z) !== (b.z > p.z)) {
          const x = a.x + (p.z - a.z) * (b.x - a.x) / (b.z - a.z);
          if (x > p.x) odd = !odd;
        }
      });
      return odd;
    };
    return outlineOf(rings).filter(sg => {
      const len = Math.hypot(sg.end.x - sg.start.x, sg.end.z - sg.start.z);
      if (len < EPS) return false;
      const n = { x: -(sg.end.z - sg.start.z) / len, z: (sg.end.x - sg.start.x) / len };
      const mid = { x: (sg.start.x + sg.end.x) / 2, z: (sg.start.z + sg.end.z) / 2 };
      const p1 = { x: mid.x + n.x * 0.01, z: mid.z + n.z * 0.01 }, p2 = { x: mid.x - n.x * 0.01, z: mid.z - n.z * 0.01 };
      const in1 = rings.some(r => inside(p1, r)), in2 = rings.some(r => inside(p2, r));
      if (in1 === in2) return false;
      const away = in1 ? { x: -n.x, z: -n.z } : n;
      return enclosed({ x: mid.x + away.x * 0.25, z: mid.z + away.z * 0.25 });
    }).map(sg => ({ start: { ...sg.start }, end: { ...sg.end } }));
  };
  // ── THE FOOTING'S RIGID, OUTSIDE (jb, 28 Dec 2026) ───────────────────
  //
  // "are we showing dotted lines if they pick the 4ft on the outside": the
  // far edge of the wing the section lays off the footing (cut-view.js),
  // `reachFt` out from the footing's outside edge, round the house. The same
  // outline union with the footing made that much wider, its edges with open
  // ground past them. A garage's own walls have no wing on a section, so none
  // here; they still say which side is indoors.
  const rigidWingLines = (args, reachFt) => {
    if (!(reachFt > 0)) return [];
    const real = footingRects(args);
    if (!real.length) return [];
    const LA = window.DraftLevelAssembly;
    const widthIn = (args.footingWidthIn ? args.footingWidthIn(args.levelId)
      : LA && LA.levelAssemblyFor ? LA.levelAssemblyFor(args.levelAssemblies, args.levelId).footingWidthIn : null) || 20;
    const rings = footingRects({ ...args, footingWidthIn: () => widthIn + reachFt * 24 })
      .filter(r => String(r.wall.body || '').trim() !== 'garage').map(r => r.ring);
    if (!rings.length) return [];
    const walls = real.map(r => r.wall);
    const indoors = p => {
      let odd = false;
      walls.forEach(w => {
        const a = w.start, b = w.end;
        if ((a.z > p.z) !== (b.z > p.z)) {
          const x = a.x + (p.z - a.z) * (b.x - a.x) / (b.z - a.z);
          if (x > p.x) odd = !odd;
        }
      });
      return odd;
    };
    return outlineOf(rings).filter(sg => {
      const len = Math.hypot(sg.end.x - sg.start.x, sg.end.z - sg.start.z);
      return len >= EPS && !indoors({ x: (sg.start.x + sg.end.x) / 2, z: (sg.start.z + sg.end.z) / 2 });
    }).map(sg => ({ start: { ...sg.start }, end: { ...sg.end } }));
  };
  // How far out the drawing's footing insulation reaches, or 0.
  const rigidWingFt = saved => {
    const r = (Array.isArray(saved?.rigidInsulation) ? saved.rigidInsulation : []).find(x => x && x.kind === 'footing');
    if (!r) return 0;
    const n = Number(r.reachFt);
    return r.reachFt != null && Number.isFinite(n) ? Math.min(12, Math.max(0.5, n)) : 4;
  };
  // DOTTED, finer than the footing's dashes, so the two never read as one.
  // THE THINNEST LINE ON THE SHEET (jb, 28 Dec 2026: "make that dotted line the
  // thinnest possible so in case text does cover it it won't matter as much");
  // MODEL asks for a touch more, so a screen's own pixels still show it.
  const RIGID_GAP_DASH = [1.5, 3];
  const RIGID_GAP_WIDTH = 0.3;
  const drawRigidGap2D = (ctx, toS, segs, { ink = '#1d1f20', alpha = 1, width = RIGID_GAP_WIDTH } = {}) => {
    const list = Array.isArray(segs) ? segs : [];
    if (!list.length) return;
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = width;
    ctx.globalAlpha *= alpha;
    ctx.setLineDash(RIGID_GAP_DASH);
    ctx.beginPath();
    list.forEach(seg => {
      const a = toS(seg.start), b = toS(seg.end);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  };
  // How far inside the walls the drawing's under-slab insulation has its
  // edge, or 0: the foot of the GAP, or the far side of the STRIP (jb, 28 Dec
  // 2026: "a dotted line that shows where that insul will be on the
  // foundation plan (4ft from int. foundation perimeter)").
  const rigidGapFt = saved => {
    const r = (Array.isArray(saved?.rigidInsulation) ? saved.rigidInsulation : []).find(x => x && x.kind === 'underslab');
    const s = r ? Number(r.stripFt) : 0;
    const g = s > 0 ? s : r ? Number(r.gapFt) : 0;
    return Number.isFinite(g) && g > 0 ? Math.min(20, g) : 0;
  };

  // Dashed, the way a footing under the concrete is shown on a plan.
  const FOOTING_DASH = [6, 4];
  const drawFootingOutline2D = (ctx, toS, segs, { ink = '#1d1f20', alpha = 1 } = {}) => {
    const list = Array.isArray(segs) ? segs : [];
    if (!list.length) return;
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    ctx.globalAlpha *= alpha;
    ctx.setLineDash(FOOTING_DASH);
    ctx.beginPath();
    list.forEach(seg => {
      const a = toS(seg.start), b = toS(seg.end);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  };

  // ── STEPPED FOUNDATION WALLS (jb, 21 Dec 2026) ─────────────────────────
  //
  // "later i will need to add stepped down foundation wall for walkout"; "i
  // will want to mark on the foundation where the steps down will be myself
  // so i can be precise"; "sometimes the top will stay at the regular
  // foundation height before dropping so the top and bottom of the stepped
  // foundation walls will need to have two entry options"; "a typical step
  // down is 2ft down ... usually every 4ft but sometimes only go 1ft down or
  // 1'6 etc."
  //
  // A STEPPED WALL IS ITS PIECES: a straight run of foundation walls end to
  // end, each cut where it steps (`fdnStep: true` on every piece), each with
  // its own TOP (topHeight) and BOTTOM (baseHeight, up from the regular
  // bottom; negative is deeper). Everything that draws a foundation wall
  // already draws a piece; what is new is that a piece whose bottom is
  // raised still stands on a footing (isStepPiece above).
  //
  // WHERE A STEP CAN GO is where the forms break (jb's pick, 21 Dec): 2'-0"
  // panels with a 4"x4" inside corner, so on an 8" wall the joints land at
  // 1'-0", 3'-0", 5'-0" ... from the OUTSIDE corner. The first good step is
  // 3'-0" back, then every 4'-0" ("that should be easy for a foundation guy
  // to adjust to his form type if he needs to"). Each end of a run is laid
  // out from its own corner; the filler goes in the middle.
  const STEP_FORM = Object.freeze({ cornerFt: 1, panelFt: 2, firstFt: 3, everyFt: 4, dropFt: 2 });
  const STEP_SAME_FT = 1e-3;

  // The regular TOP of concrete a drop is measured from: PROJECT's
  // foundation height, as a wall top (the pour, not the bearing line).
  const regularPourFt = (levelAssemblies, levelId = 1) => {
    const LA = window.DraftLevelAssembly;
    if (!LA || !LA.levelAssemblyFor) return 8;
    const h = LA.storeyWallTopFt(levelId, LA.levelAssemblyFor(levelAssemblies, levelId).wallHeightFt);
    return Number.isFinite(h) ? h : 8;
  };

  // THE STRAIGHT RUN A FOUNDATION WALL IS PART OF: every foundation wall on
  // its level on the same line, end to end with it. `s` is along `u` from
  // the picked wall's start; the run's ends are its corners.
  const stepRun = (walls, wall) => {
    if (!wall || !wall.start || !wall.end || (wall.view || 'plan') !== 'foundation') return null;
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) return null;
    const o = { x: wall.start.x, z: wall.start.z };
    const u = { x: dx / len, z: dz / len }, n = { x: -u.z, z: u.x };
    const sOf = p => (p.x - o.x) * u.x + (p.z - o.z) * u.z;
    const off = p => (p.x - o.x) * n.x + (p.z - o.z) * n.z;
    const line = (walls || []).filter(w => w && w.start && w.end && (w.view || 'plan') === 'foundation'
      && Number(w.levelId) === Number(wall.levelId)
      && Math.abs(off(w.start)) < STEP_SAME_FT * 10 && Math.abs(off(w.end)) < STEP_SAME_FT * 10)
      .map(w => {
        const a = sOf(w.start), b = sOf(w.end);
        return { wall: w, a: Math.min(a, b), b: Math.max(a, b), flip: b < a };
      })
      .filter(p => p.b - p.a > 0.01)
      .sort((p, q) => p.a - q.a);
    const at = line.findIndex(p => p.wall === wall);
    if (at < 0) return null;
    // A CORNER ENDS THE RUN: where a foundation wall off the line meets it,
    // that is the outside corner the forms are laid out from, even when a
    // stub carries on in line past it (TIMBER's front stubs under the
    // columns).
    const crossAt = s => {
      const p = { x: o.x + u.x * s, z: o.z + u.z * s };
      return (walls || []).some(w => w && w.start && w.end && (w.view || 'plan') === 'foundation'
        && Number(w.levelId) === Number(wall.levelId) && !line.some(q => q.wall === w)
        && (Math.hypot(w.start.x - p.x, w.start.z - p.z) < 0.05 || Math.hypot(w.end.x - p.x, w.end.z - p.z) < 0.05));
    };
    let lo = at, hi = at;
    while (lo > 0 && Math.abs(line[lo - 1].b - line[lo].a) < STEP_SAME_FT * 10 && !crossAt(line[lo].a)) lo -= 1;
    while (hi < line.length - 1 && Math.abs(line[hi + 1].a - line[hi].b) < STEP_SAME_FT * 10 && !crossAt(line[hi].b)) hi += 1;
    const pieces = line.slice(lo, hi + 1);
    const s0 = pieces[0].a, s1 = pieces[pieces.length - 1].b;
    const point = s => ({ x: o.x + u.x * s, z: o.z + u.z * s });
    return { origin: o, u, n, s0, s1, len: s1 - s0, pieces, point, sOf,
      levelId: wall.levelId, start: point(s0), end: point(s1) };
  };

  // THE FORM JOINTS ALONG A RUN, as `t` from the run's start: every 2'-0"
  // from 1'-0" off each corner, each corner's own up to the middle.
  // `suggested`: 3'-0" from a corner and every 4'-0" after it.
  const stepLines = run => {
    if (!run || !(run.len > 0)) return [];
    const L = run.len, half = L / 2, out = [];
    const F = STEP_FORM;
    const good = k => k >= F.firstFt - 1e-6 && Math.abs(((k - F.firstFt) / F.everyFt) - Math.round((k - F.firstFt) / F.everyFt)) < 1e-6;
    for (let k = F.cornerFt; k < L - 0.25; k += F.panelFt) {
      if (k <= half + 1e-6) out.push({ t: k, fromStart: true, k, suggested: good(k) });
      const t = L - k;
      if (t > half + 1e-6 && t > 0.25) out.push({ t, fromStart: false, k, suggested: good(k) });
    }
    return out.sort((a, b) => a.t - b.t);
  };

  // The drops a piece stands at, against the regular top and bottom: down is
  // positive. A top stored over the pour (the doubled plate of older files)
  // reads as no drop; the concrete is drawn at the pour either way.
  const pieceDrops = (wall, regularTop) => {
    const r = v => Math.round(v * 192) / 192;
    const top = Number(wall.topHeight);
    const topDrop = Number.isFinite(top) && top < regularTop - 1 / 96 ? r(regularTop - top) : 0;
    const botDrop = r(-(Number(wall.baseHeight) || 0));
    return { top: topDrop, bottom: Math.abs(botDrop) < 1 / 192 ? 0 : botDrop };
  };

  // EVERY STEP ON A LEVEL, for the plan and the sheet: where two pieces of a
  // stepped run meet and their top or bottom differ. Each carries the drops
  // of both sides and the side that is outside the building.
  const stepMarks = ({ walls, levelId, levelAssemblies }) => {
    const all = (walls || []).filter(w => w && Number(w.levelId) === Number(levelId)
      && (w.view || 'plan') === 'foundation' && w.start && w.end);
    const steps = all.filter(isStepPiece);
    if (!steps.length) return [];
    const regular = regularPourFt(levelAssemblies, levelId);
    const enclosed = p => {
      let odd = false;
      all.forEach(w => {
        const a = w.start, b = w.end;
        if ((a.z > p.z) !== (b.z > p.z)) {
          const x = a.x + (p.z - a.z) * (b.x - a.x) / (b.z - a.z);
          if (x > p.x) odd = !odd;
        }
      });
      return odd;
    };
    const seen = new Set(), out = [], corners = new Set();
    steps.forEach(wall => {
      if (seen.has(wall)) return;
      const run = stepRun(all, wall);
      if (!run) return;
      run.pieces.forEach(p => seen.add(p.wall));
      for (let i = 0; i + 1 < run.pieces.length; i += 1) {
        const A = run.pieces[i], B = run.pieces[i + 1];
        if (!isStepPiece(A.wall) && !isStepPiece(B.wall)) continue;
        const dA = pieceDrops(A.wall, regular), dB = pieceDrops(B.wall, regular);
        if (Math.abs(dA.top - dB.top) < 1 / 192 && Math.abs(dA.bottom - dB.bottom) < 1 / 192) continue;
        const p = run.point(A.b);
        const pos = enclosed({ x: p.x + run.n.x * 0.75, z: p.z + run.n.z * 0.75 });
        const neg = enclosed({ x: p.x - run.n.x * 0.75, z: p.z - run.n.z * 0.75 });
        const sign = pos && !neg ? -1 : 1;
        out.push({ at: p, u: run.u, out: { x: run.n.x * sign, z: run.n.z * sign },
          before: dA, after: dB, footingStep: Math.abs(dA.bottom - dB.bottom) >= 1 / 192,
          walls: [A.wall, B.wall] });
      }
      // ── AND AT A CORNER (jb, 21 Dec 2026) ─────────────────────────────
      // A back wall dropped all the way across meets the side walls at the
      // corners: the drops either side of the corner are written there too,
      // the wall round the corner first, then this run's end piece.
      const ends = [[run.s0, run.pieces[0], 1], [run.s1, run.pieces[run.pieces.length - 1], -1]];
      ends.forEach(([sEnd, piece, into]) => {
        if (!piece) return;
        const p = run.point(sEnd);
        const key = `${p.x.toFixed(2)},${p.z.toFixed(2)}`;
        if (corners.has(key)) return;
        const other = all.find(w => !run.pieces.some(q => q.wall === w)
          && [w.start, w.end].some(v => Math.hypot(v.x - p.x, v.z - p.z) < 0.5));
        if (!other) return;
        const dO = pieceDrops(other, regular), dP = pieceDrops(piece.wall, regular);
        if (Math.abs(dO.top - dP.top) < 1 / 192 && Math.abs(dO.bottom - dP.bottom) < 1 / 192) return;
        corners.add(key);
        const u = { x: run.u.x * into, z: run.u.z * into };
        const pos = enclosed({ x: p.x + run.n.x * 0.75 + u.x * 1.5, z: p.z + run.n.z * 0.75 + u.z * 1.5 });
        const neg = enclosed({ x: p.x - run.n.x * 0.75 + u.x * 1.5, z: p.z - run.n.z * 0.75 + u.z * 1.5 });
        const sign = pos && !neg ? -1 : 1;
        out.push({ at: p, u, out: { x: run.n.x * sign, z: run.n.z * sign },
          before: dO, after: dP, footingStep: Math.abs(dO.bottom - dP.bottom) >= 1 / 192,
          walls: [other, piece.wall], corner: true });
      });
    });
    return out;
  };

  // T/C and B/C beside each step line, a drop as "-2'-0"" (up as "+").
  const dropText = (feet, fmt) => {
    if (Math.abs(feet) < 1 / 192) return '0"';
    const f = fmt || (window.DraftFormatters && window.DraftFormatters.formatArchitecturalInches);
    const body = f ? f(Math.abs(feet) * 12) : `${(Math.abs(feet) * 12).toFixed(1)}"`;
    return `${feet > 0 ? '-' : '+'}${body}`;
  };
  // The step line across the wall and footing, solid, and the two pieces'
  // drops written outside it, each on its own side of the line.
  const drawStepMarks2D = (ctx, toS, marks, { ink = '#1d1f20', font = "600 10px 'Barlow Condensed', system-ui, sans-serif", alpha = 1 } = {}) => {
    const list = Array.isArray(marks) ? marks : [];
    if (!list.length) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = 1.5;
    ctx.font = font;
    // STEPS CLOSE TOGETHER (2'-0" apart is common) would write over each
    // other: a block that would land on one already written moves out
    // another two lines, and its step line runs on out to it.
    const taken = [];
    const hits = r => taken.some(o => r.x0 < o.x1 && r.x1 > o.x0 && r.y0 < o.y1 && r.y1 > o.y0);
    const lh = 11;
    list.forEach(m => {
      const P = (along, outFt) => toS({ x: m.at.x + m.u.x * along + m.out.x * outFt, z: m.at.z + m.u.z * along + m.out.z * outFt });
      // Written along the wall, reading upright.
      const s0 = P(0, 0), s1 = P(1, 0);
      let ang = Math.atan2(s1.y - s0.y, s1.x - s0.x);
      let flip = 1;
      if (ang > Math.PI / 2 || ang < -Math.PI / 2) { ang += Math.PI; flip = -1; }
      const px = Math.hypot(s1.x - s0.x, s1.y - s0.y) || 1;   // px per foot
      const blocks = [[m.before, -1], [m.after, 1]].map(([d, side]) => {
        const lines = [`T/C ${dropText(d.top)}`, `B/C ${dropText(d.bottom)}`];
        const w = Math.max(...lines.map(t => ctx.measureText(t).width));
        return { d, side, lines, w };
      });
      // The screen box a block covers when written `outPx` off the wall.
      const boxAt = (blk, outPx) => {
        const at = P(blk.side * 0.25, 1.4 + outPx / px);
        const far = P(blk.side * 0.25, 1.4 + (outPx + 1.5 * lh) / px);
        const along = P(blk.side * 0.25 + blk.side * blk.w / px, 1.4 + outPx / px);
        const xs = [at.x, far.x, along.x, along.x + far.x - at.x], ys = [at.y, far.y, along.y, along.y + far.y - at.y];
        const pad = lh / 2;
        return { x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, y0: Math.min(...ys) - pad, y1: Math.max(...ys) + pad };
      };
      let tier = 0;
      while (tier < 6 && blocks.some(b => hits(boxAt(b, 9 + tier * 2.2 * lh)))) tier++;
      const outPx = 9 + tier * 2.2 * lh;
      const a = P(0, -1.6), b = P(0, 1.4 + (tier ? (outPx + 2 * lh) / px : 0));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      blocks.forEach(blk => {
        taken.push(boxAt(blk, outPx));
        const at = P(blk.side * 0.25, 1.4 + outPx / px);
        ctx.save();
        ctx.translate(at.x, at.y);
        ctx.rotate(ang);
        ctx.textAlign = blk.side * flip > 0 ? 'left' : 'right';
        ctx.textBaseline = 'middle';
        // Outside first: the line nearer the wall is T/C, the next B/C.
        const q = P(blk.side * 0.25, 2.4 + outPx / px);
        const dx = q.x - at.x, dy = q.y - at.y;
        const outY = (-Math.sin(ang) * dx + Math.cos(ang) * dy) >= 0 ? 1 : -1;
        ctx.fillText(blk.lines[0], 0, 0);
        ctx.fillText(blk.lines[1], 0, outY * lh);
        ctx.restore();
      });
    });
    ctx.restore();
  };

  window.DraftFootingOutline = Object.freeze({ footingOutline, footingRects, drainTileLines, outlineOf, drawFootingOutline2D, projectionFt, isFooted, concreteBandIn,
    rigidGapLines, drawRigidGap2D, rigidGapFt, rigidWingLines, rigidWingFt,
    isStepPiece, isHungPiece, STEP_FORM, regularPourFt, stepRun, stepLines, pieceDrops, stepMarks, dropText, drawStepMarks2D });
})();
}
