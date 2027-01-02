// Plan-view geometry helpers shared by the Model Space tools.
//
// Everything here is pure and works on plain { x, y, z } objects: no THREE, no
// component state, no canvas. Callers own the Vector3 pool and the camera, and
// pass in the numbers these functions need. That keeps the snapping and trim
// maths testable on its own rather than only through the canvas.
if (!window.DraftGeometry2D) {
(() => {
  // Plan distance ignores y: levels are stacked, drafting happens in x/z.
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  // Feet per screen pixel for the top-view ortho camera. Snap radii are given in
  // pixels so they stay the same size on screen at any zoom.
  const worldPerPixel = (orthoHalfHeight, canvasHeight) =>
    (orthoHalfHeight * 2) / (canvasHeight || 600);

  // Nearest vertex within radius, or null. Ties keep the earlier vertex, so a
  // stable input order gives a stable snap.
  const nearestVertex = (vertices, point, radius) => {
    let best = null;
    let bestDistance = radius;
    vertices.forEach(vertex => {
      const d = distance(vertex, point);
      if (d < bestDistance) { bestDistance = d; best = vertex; }
    });
    return best;
  };

  const midpoint = seg => ({
    x: (seg.start.x + seg.end.x) / 2,
    y: seg.start.y,
    z: (seg.start.z + seg.end.z) / 2,
  });

  const nearestMidpoint = (segments, point, radius) => {
    let best = null;
    let bestDistance = radius;
    segments.forEach(seg => {
      const mid = midpoint(seg);
      const d = distance(mid, point);
      if (d < bestDistance) { bestDistance = d; best = mid; }
    });
    return best;
  };

  // Position of point projected onto the ray leaving start at angle radians.
  const projectOntoRay = (start, angle, point) => {
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    const along = (point.x - start.x) * dirX + (point.z - start.z) * dirZ;
    return { x: start.x + dirX * along, y: point.y ?? start.y, z: start.z + dirZ * along };
  };

  // Nearest step multiple (45° by default) to the direction start → point, or
  // null when the two points coincide and there is no meaningful direction yet.
  const lockAngleFor = (start, point, step = Math.PI / 4) => {
    if (distance(start, point) < 0.001) return null;
    const raw = Math.atan2(point.z - start.z, point.x - start.x);
    return Math.round(raw / step) * step;
  };

  // Compass bearing in whole degrees with North at 90°, or null for a zero-length
  // segment. Used for the status-bar readout.
  const angleDeg = (start, end) => {
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    if (Math.hypot(dx, dz) < 0.001) return null;
    const deg = Math.round(Math.atan2(-dz, dx) * 180 / Math.PI);
    return deg < 0 ? deg + 360 : deg;
  };

  // Where point falls along seg, clamped to [0, 1].
  const paramAlongSegment = (seg, point) => {
    const dx = seg.end.x - seg.start.x;
    const dz = seg.end.z - seg.start.z;
    const len2 = dx * dx + dz * dz;
    if (len2 <= 0) return 0;
    const t = ((point.x - seg.start.x) * dx + (point.z - seg.start.z) * dz) / len2;
    return Math.max(0, Math.min(1, t));
  };

  // Intersection of two plan segments, or null when they are parallel or cross
  // outside either segment. t is along a, u along b; the small tolerance lets
  // endpoints that meet count as an intersection.
  const segmentIntersection = (a, b) => {
    const ax = a.start.x, az = a.start.z, bx = a.end.x, bz = a.end.z;
    const cx = b.start.x, cz = b.start.z, dx = b.end.x, dz = b.end.z;
    const den = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
    if (Math.abs(den) < 1e-10) return null;
    const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / den;
    const u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / den;
    if (t < -0.001 || t > 1.001 || u < -0.001 || u > 1.001) return null;
    const tc = Math.max(0, Math.min(1, t));
    return {
      t: tc,
      u: Math.max(0, Math.min(1, u)),
      x: ax + tc * (bx - ax),
      z: az + tc * (bz - az),
    };
  };

  // Does a closed ring cross itself? Reuses segmentIntersection rather than
  // repeating the math, and skips the pairs that always touch: adjacent edges
  // share a corner, and the first and last edges share the closing one. Their
  // shared endpoint lands inside segmentIntersection's own tolerance, so
  // counting them would report every polygon as self-intersecting.
  //
  // WHAT THIS IS FOR, and what it deliberately is not. A self-intersecting
  // outline is drawable today: the T-square forces segments onto an axis and
  // hides it, but `t` stows the T-square. polygonArea then returns 0 for a
  // bowtie, because the two lobes wind oppositely and cancel exactly -- the
  // shoelace formula doing precisely what it says, and no way for the caller
  // to tell that 0 from an honest zero.
  //
  // This answers only "does it cross itself". What the app should DO about one
  // -- refuse the outline, warn and continue, or report the area as unknown --
  // is a ruling nobody has made, so it is not made here.
  const selfIntersects = points => {
    if (!Array.isArray(points) || points.length < 4) return false;
    const n = points.length;
    // PROPER crossings only -- strict sign changes on both segments. Touching
    // at a point and lying along each other are deliberately NOT crossings,
    // and that distinction is the whole of this function.
    //
    // WHY, measured 2 Sep. The vertex magnet merges corners closer together
    // than its screen-space reach, so a drafter's small jog becomes a
    // ZERO-WIDTH SPIKE in the stored ring -- out and back along one line, as
    // in (3,6) -> (3,3) -> (3,6). That spike is normal, permanent, and present
    // in ordinary drawings. An earlier version of this function used
    // segmentIntersection, whose tolerance counts a touch as a hit, so it
    // called every spike a crossing and refused houses the app itself draws.
    //
    // The strict test separates them exactly: rectangle, L, T, deep C, U and
    // spike ring all false; a bowtie true whether its lobes are equal or not.
    // That last case matters -- an unequal bowtie defeats every area-ratio
    // test, because a deep C encloses the same fraction of itself that one
    // does.
    const side = (a, b, p) => Math.sign((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x));
    for (let i = 0; i < n; i += 1) {
      const a = points[i], b = points[(i + 1) % n];
      for (let j = i + 2; j < n; j += 1) {
        if (i === 0 && j === n - 1) continue;   // the closing pair share a corner
        const c = points[j], d = points[(j + 1) % n];
        if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
      }
    }
    return false;
  };

  // WHAT TO DO ABOUT A CROSSING, ruled at last (jb, 14 Nov 2026, from
  // ArchiCAD: a broken edge pulled "across and over the other side edge ...
  // would split it into 2 shapes when i finish the command"): the ring is
  // CUT AT THE CROSSING into two rings, each lobe of the bow-tie its own
  // loop, and a lobe that still crosses itself is cut again. Every output
  // corner says which edge of the given ring its outgoing edge lies along
  // (`edge`), so a caller with arrays parallel to the ring -- a roof's edge
  // kinds, overhangs, heels -- can hand each piece its own entries; a corner
  // the cut MADE (the crossing point) is a fresh {x, z} with `made: true`,
  // the rest are the given ring's own point objects. Lobes of no area (a
  // sliver thinner than a quarter inch, or fewer than three distinct
  // corners) are dropped. Returns null when the ring does not cross itself.
  const splitCrossedLoop = points => {
    if (!Array.isArray(points) || points.length < 4 || !selfIntersects(points)) return null;
    const area = ring => Math.abs(ring.reduce((sum, e, k) => {
      const q = ring[(k + 1) % ring.length].pt;
      return sum + e.pt.x * q.z - q.x * e.pt.z;
    }, 0)) / 2;
    const side = (a, b, p) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
    const cutOnce = ring => {
      const n = ring.length;
      for (let i = 0; i < n; i += 1) {
        const a = ring[i].pt, b = ring[(i + 1) % n].pt;
        for (let j = i + 2; j < n; j += 1) {
          if (i === 0 && j === n - 1) continue;
          const c = ring[j].pt, d = ring[(j + 1) % n].pt;
          if (!(Math.sign(side(a, b, c)) * Math.sign(side(a, b, d)) < 0 && Math.sign(side(c, d, a)) * Math.sign(side(c, d, b)) < 0)) continue;
          const den = (b.x - a.x) * (d.z - c.z) - (b.z - a.z) * (d.x - c.x);
          if (Math.abs(den) < 1e-12) continue;
          const t = ((c.x - a.x) * (d.z - c.z) - (c.z - a.z) * (d.x - c.x)) / den;
          const x = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
          // Lobe one: the crossing, then corners i+1 .. j, closing back along
          // edge j's line. Lobe two: the crossing, then j+1 .. i, closing
          // along edge i's line.
          const run = (from, to) => { const out = []; for (let k = from; ; k = (k + 1) % n) { out.push(ring[k]); if (k === to) break; } return out; };
          return [
            [{ pt: x, edge: ring[i].edge, made: true }, ...run((i + 1) % n, j)],
            [{ pt: x, edge: ring[j].edge, made: true }, ...run((j + 1) % n, i)],
          ];
        }
      }
      return null;
    };
    const dedupe = ring => ring.filter((e, k) => {
      const q = ring[(k + 1) % ring.length].pt;
      return Math.hypot(q.x - e.pt.x, q.z - e.pt.z) > 1e-6;
    });
    const out = [];
    const todo = [points.map((pt, edge) => ({ pt, edge, made: false }))];
    let guard = 0;
    while (todo.length && guard < 64) {
      guard += 1;
      const ring = dedupe(todo.pop());
      if (ring.length < 3 || area(ring) < 0.02) continue;
      const cut = ring.length >= 4 ? cutOnce(ring) : null;
      if (cut) todo.push(...cut); else out.push(ring);
    }
    return out.length ? out : null;
  };

  // Is `inner` wholly inside `outer`? Both must be simple rings.
  //
  // Corner containment alone is NOT enough: on a concave host, every corner of
  // the inner ring can sit inside while an edge between two of them leaves and
  // comes back. So this asks twice — every corner inside, AND no edge of the
  // inner ring crossing any edge of the outer one — and reuses
  // segmentIntersection for the second question rather than repeating the math.
  //
  // WHY IT EXISTS. A floor opening is deducted from its host's area
  // ARITHMETICALLY: the slab polygon is never cut, so nothing else ever asks
  // whether the hole is actually in the floor it is charged against. Cutting
  // the hole geometrically would have answered that for free; subtracting it
  // has to ask out loud.
  // ── WHAT NOTHING SITS ON ─────────────────────────────────────────────────
  //
  // Movie, 14 Sep: "if a main floor is added a roof should be added on it at
  // the lower level if the 2nd floor doesn't cover it, or also if the 2nd
  // floor is pulled back a main floor roof should cover the open ceiling".
  //
  // So a roof is not a thing attached to the top storey. It belongs to every
  // part of a floor the storey above does not cover, which is a polygon
  // DIFFERENCE -- and this module had no boolean operation of any kind.
  //
  // RECTILINEAR, BY DECOMPOSITION, and that is a decision worth its lines. A
  // general clipper is a large and delicate thing; TOY guarantees every
  // footprint is axis-aligned (there are no angles in TOY, ruled 14 Sep), so
  // the cheap exact method works: cut the plane on every x and every z either
  // outline mentions, ask of each cell whether it is inside the lower and
  // outside the upper, and glue the surviving cells back into rectangles.
  //
  // IT RETURNS RECTANGLES, NOT ONE POLYGON, and that is architecture rather
  // than laziness. A storey set back on all four sides leaves a RING
  // uncovered, and a ring is not expressible as a roof footprint -- the format
  // stores `points`, with no holes. Four lean-to roofs, one per side, is how
  // such a house is actually built and what the format can hold.
  const uncoveredRegions = (lower, upper) => {
    if (!Array.isArray(lower) || lower.length < 3) return [];
    const inside = (ring, x, z) => {
      let on = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
        const a = ring[i], b = ring[j];
        if ((a.z > z) !== (b.z > z)
          && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) on = !on;
      }
      return on;
    };
    const cover = Array.isArray(upper) && upper.length >= 3 ? upper : null;
    const axis = pick => {
      const all = lower.map(pick).concat(cover ? cover.map(pick) : []);
      return [...new Set(all.map(v => Number(v.toFixed(6))))].sort((a, b) => a - b);
    };
    const xs = axis(p => p.x), zs = axis(p => p.z);
    if (xs.length < 2 || zs.length < 2) return [];

    // One row of flags per band of z, so the glue below can run down columns.
    const open = [];
    for (let r = 0; r < zs.length - 1; r += 1) {
      const zMid = (zs[r] + zs[r + 1]) / 2;
      open.push(xs.slice(0, -1).map((x, c) => {
        const xMid = (x + xs[c + 1]) / 2;
        return inside(lower, xMid, zMid) && !(cover && inside(cover, xMid, zMid));
      }));
    }

    // GREEDY MAXIMAL RECTANGLES: take a cell, run right while the row stays
    // open, then run DOWN while every column of that span stays open, and
    // strike out what was taken. Fewest pieces for the common shapes -- one
    // rectangle for a storey pulled back from one side, four for a setback all
    // round -- and no piece is ever left one cell wide by accident.
    const out = [];
    for (let r = 0; r < open.length; r += 1) {
      for (let c = 0; c < open[r].length; c += 1) {
        if (!open[r][c]) continue;
        let c2 = c;
        while (c2 + 1 < open[r].length && open[r][c2 + 1]) c2 += 1;
        let r2 = r;
        while (r2 + 1 < open.length
          && open[r2 + 1].slice(c, c2 + 1).every(Boolean)) r2 += 1;
        for (let rr = r; rr <= r2; rr += 1) {
          for (let cc = c; cc <= c2; cc += 1) open[rr][cc] = false;
        }
        const x0 = xs[c], x1 = xs[c2 + 1], z0 = zs[r], z1 = zs[r2 + 1];
        out.push([{ x: x0, y: 0, z: z0 }, { x: x1, y: 0, z: z0 },
          { x: x1, y: 0, z: z1 }, { x: x0, y: 0, z: z1 }]);
      }
    }
    return out;
  };

  const ringInsideRing = (inner, outer) => {
    if (!Array.isArray(inner) || !Array.isArray(outer)) return false;
    if (inner.length < 3 || outer.length < 3) return false;
    const EPS = 0.001;
    // On the boundary counts as inside. A stair opening run flush to an
    // exterior wall shares that wall's line exactly, and refusing it would
    // force the drafter to leave the sliver of floor this design exists to
    // make unnecessary.
    const onEdge = pt => outer.some((a, i) => {
      const b = outer[(i + 1) % outer.length];
      const cross = (b.x - a.x) * (pt.z - a.z) - (b.z - a.z) * (pt.x - a.x);
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < EPS || Math.abs(cross) / len > EPS) return false;
      const t = ((pt.x - a.x) * (b.x - a.x) + (pt.z - a.z) * (b.z - a.z)) / (len * len);
      return t >= -EPS && t <= 1 + EPS;
    });
    const within = pt => {
      if (onEdge(pt)) return true;
      let hit = false;
      for (let i = 0, j = outer.length - 1; i < outer.length; j = i, i += 1) {
        const a = outer[i], b = outer[j];
        if ((a.z > pt.z) !== (b.z > pt.z)
          && pt.x < (b.x - a.x) * (pt.z - a.z) / (b.z - a.z) + a.x) hit = !hit;
      }
      return hit;
    };
    if (!inner.every(within)) return false;
    // Corners alone are not enough on a CONCAVE host: a triangle with all three
    // corners on an L-shaped floor can still run its long edge through the
    // notch. So also require that no edge PROPERLY crosses a host edge —
    // strict sign changes on both sides, which is deliberately false for edges
    // that merely touch at a point or lie along each other. Collinear must not
    // count: an opening flush to an exterior wall shares that wall's line, and
    // that is the case this whole guard exists to keep legal.
    const side = (a, b, p) => Math.sign((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x));
    const properlyCrosses = (a, b, c, d) =>
      side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
    for (let i = 0; i < inner.length; i += 1) {
      const a = inner[i], b = inner[(i + 1) % inner.length];
      for (let j = 0; j < outer.length; j += 1) {
        const c = outer[j], d = outer[(j + 1) % outer.length];
        if (properlyCrosses(a, b, c, d)) return false;
      }
    }
    return true;
  };

  // Intersection nearest to where the user clicked along seg.
  const nearestIntersection = (seg, others, point) => {
    const hits = [];
    others.forEach(other => {
      const hit = segmentIntersection(seg, other);
      if (hit) hits.push({ ...hit, other });
    });
    if (!hits.length) return null;
    const tPoint = paramAlongSegment(seg, point);
    hits.sort((first, second) => Math.abs(first.t - tPoint) - Math.abs(second.t - tPoint));
    return { ...hits[0], tPoint };
  };

  // Enclosed rooms from plan wall centerlines. Segments are { start:{x,z},
  // end:{x,z}, ... } and ride through untouched, so callers can hang wall
  // data on them. Endpoints weld within joinFt, a welded endpoint near a
  // foreign segment pulls onto it (the T against a wall centerline) and cuts
  // it there, and X-crossings cut both walls. Faces trace the half-edge
  // subdivision; only the enclosed interiors return, each as
  // { points:[{x,z}], segments:[seg], area } with area in square feet.
  const roomLoops = (rawSegments, joinFt = 0.7) => {
    const eps = 0.01;
    const segs = rawSegments
      .map(seg => ({ seg, cuts: [] }))
      .filter(s => distance(s.seg.start, s.seg.end) > 0.05);

    const nodes = [];
    const nodeFor = (pt, tol) => {
      let best = null, bestD = tol;
      nodes.forEach(n => {
        const d = Math.hypot(n.x - pt.x, n.z - pt.z);
        if (d < bestD) { bestD = d; best = n; }
      });
      if (best) return best;
      const node = { x: pt.x, z: pt.z };
      nodes.push(node);
      return node;
    };
    segs.forEach(s => { s.aNode = nodeFor(s.seg.start, joinFt); s.bNode = nodeFor(s.seg.end, joinFt); });

    nodes.forEach(node => {
      let best = null, bestD = joinFt;
      segs.forEach(s => {
        if (s.aNode === node || s.bNode === node) return;
        const dx = s.bNode.x - s.aNode.x, dz = s.bNode.z - s.aNode.z;
        const len2 = dx * dx + dz * dz;
        if (len2 <= 0) return;
        const t = ((node.x - s.aNode.x) * dx + (node.z - s.aNode.z) * dz) / len2;
        if (t < 0 || t > 1) return;
        const px = s.aNode.x + dx * t, pz = s.aNode.z + dz * t;
        const d = Math.hypot(node.x - px, node.z - pz);
        if (d < bestD) { bestD = d; best = { s, t, px, pz }; }
      });
      if (!best) return;
      if (bestD > 1e-9) { node.x = best.px; node.z = best.pz; }
      best.s.cuts.push({ t: best.t, node });
    });

    for (let i = 0; i < segs.length; i++) {
      for (let j = i + 1; j < segs.length; j++) {
        const s1 = segs[i], s2 = segs[j];
        const ax = s1.aNode.x, az = s1.aNode.z, bx = s1.bNode.x, bz = s1.bNode.z;
        const cx = s2.aNode.x, cz = s2.aNode.z, dx = s2.bNode.x, dz = s2.bNode.z;
        const den = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
        if (Math.abs(den) < 1e-10) continue;
        const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / den;
        const u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / den;
        const len1 = Math.hypot(bx - ax, bz - az), len2 = Math.hypot(dx - cx, dz - cz);
        const m1 = eps / len1, m2 = eps / len2;
        if (t <= m1 || t >= 1 - m1 || u <= m2 || u >= 1 - m2) continue;
        const node = nodeFor({ x: ax + t * (bx - ax), z: az + t * (bz - az) }, 0.05);
        s1.cuts.push({ t, node });
        s2.cuts.push({ t: u, node });
      }
    }

    const edgeKeys = new Set();
    const edges = [];
    segs.forEach(s => {
      const stops = [{ t: 0, node: s.aNode }, ...s.cuts.sort((p, q) => p.t - q.t), { t: 1, node: s.bNode }];
      for (let i = 1; i < stops.length; i++) {
        const n1 = stops[i - 1].node, n2 = stops[i].node;
        if (n1 === n2 || Math.hypot(n2.x - n1.x, n2.z - n1.z) < eps) continue;
        const i1 = nodes.indexOf(n1), i2 = nodes.indexOf(n2);
        const key = i1 < i2 ? `${i1}:${i2}` : `${i2}:${i1}`;
        if (edgeKeys.has(key)) continue;
        edgeKeys.add(key);
        edges.push({ n1, n2, seg: s.seg });
      }
    });

    const half = [];
    edges.forEach(edge => {
      const fwd = { from: edge.n1, to: edge.n2, seg: edge.seg };
      const rev = { from: edge.n2, to: edge.n1, seg: edge.seg };
      fwd.twin = rev; rev.twin = fwd;
      half.push(fwd, rev);
    });
    const out = new Map();
    half.forEach(h => {
      h.angle = Math.atan2(h.to.z - h.from.z, h.to.x - h.from.x);
      if (!out.has(h.from)) out.set(h.from, []);
      out.get(h.from).push(h);
    });
    out.forEach(list => list.sort((p, q) => p.angle - q.angle));
    const next = h => {
      const list = out.get(h.to) || [];
      if (!list.length) return null;
      let pick = null;
      list.forEach(cand => {
        if (cand.angle > h.twin.angle + 1e-9 && (!pick || cand.angle < pick.angle)) pick = cand;
      });
      return pick || list[0];
    };
    const faces = [];
    const visited = new Set();
    half.forEach(start => {
      if (visited.has(start)) return;
      const points = [];
      const edgeSegs = [];
      const faceSegs = new Set();
      let h = start, guard = half.length + 2;
      while (h && guard-- > 0) {
        visited.add(h);
        points.push(h.from);
        faceSegs.add(h.seg);
        edgeSegs.push(h.seg);
        h = next(h);
        if (h === start) break;
      }
      if (!h || h !== start || points.length < 3) return;
      let doubled = 0;
      for (let i = 0; i < points.length; i++) {
        const p = points[i], q = points[(i + 1) % points.length];
        doubled += p.x * q.z - q.x * p.z;
      }
      // Interior faces trace with negative signed area in x/z; the outer face
      // of each connected component comes out positive and is dropped.
      if (doubled >= 0) return;
      faces.push({
        points: points.map(p => ({ x: p.x, z: p.z })),
        segments: [...faceSegs],
        edgeSegments: edgeSegs,       // the segment each side runs on, side i from points[i]
        area: -doubled / 2,
      });
    });
    return faces;
  };

  // A ROOM'S RING ON ITS WALLS' OWN LINES (jb, 24 Dec 2026: "the flooring
  // goes outside the WC"). roomLoops welds wall ends up to 0.7 ft apart, so
  // where a 2x4 partition ends beside a 2x6 corner the side between the welds
  // leans off the wall it stands for. Here each side is its wall's line again:
  // a corner is where two of them cross, and two running the same way meet in
  // a step. A crossing far off its weld is not that corner; the weld stays.
  const loopOnWalls = loop => {
    const pts = loop?.points || [], segs = loop?.edgeSegments || [];
    const n = pts.length;
    if (n < 3 || segs.length !== n) return pts;
    const FAR_FT = 1.5, PARALLEL = 0.17;                  // about 10 degrees
    const lineOf = s => {
      const len = distance(s.start, s.end);
      return { x: s.start.x, z: s.start.z, ux: (s.end.x - s.start.x) / len, uz: (s.end.z - s.start.z) / len };
    };
    const onto = (l, p) => {
      const t = (p.x - l.x) * l.ux + (p.z - l.z) * l.uz;
      return { x: l.x + l.ux * t, z: l.z + l.uz * t };
    };
    const out = [];
    const put = p => {
      const last = out[out.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.z - last.z) > 1e-6) out.push({ x: p.x, z: p.z });
    };
    pts.forEach((p, i) => {
      const a = lineOf(segs[(i - 1 + n) % n]), b = lineOf(segs[i]);
      const den = a.ux * b.uz - a.uz * b.ux;
      if (Math.abs(den) < PARALLEL) { put(onto(a, p)); put(onto(b, p)); return; }
      const t = ((b.x - a.x) * b.uz - (b.z - a.z) * b.ux) / den;
      const c = { x: a.x + a.ux * t, z: a.z + a.uz * t };
      put(Math.hypot(c.x - p.x, c.z - p.z) <= FAR_FT ? c : p);
    });
    if (out.length > 1 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].z - out[out.length - 1].z) <= 1e-6) out.pop();
    return out.length >= 3 ? out : pts;
  };

  // Offset a closed outline outward by a distance: each edge line shifts along
  // its outward normal and each corner is the intersection of its two shifted
  // edges, so angled footprints stay true. Orientation-agnostic — whichever
  // normal direction grows the area is outward; a negative distance insets.
  // GABLE CORNER (board #252): the overhang a roof edge is BUILT with, given
  // its kind and the office's gable-corner style. The boxed treatments
  // ('porkchop', 'boxed') halve the gable-edge overhang for proportion —
  // 2' eaves → 1' rake; 'flat' and 'return' keep the full overhang, and
  // eave edges always do. Pure rule: every footprint derivation (bone,
  // garage roof, tour preview) reads it so plan, faces, and auto-dims all
  // see one geometry.
  const gableOverhangFt = (kind, overhangFt, cornerStyle) => (
    kind === 'gable' && (cornerStyle === 'porkchop' || cornerStyle === 'boxed')
      ? overhangFt / 2 : overhangFt
  );

  // Per-edge offset (board #238): like offsetOutline — line displacement plus
  // corner re-intersection — but each edge carries its own distance, so one
  // roof edge can be pulled further out than its neighbours. Outward
  // orientation is resolved once with a uniform unit probe, so zero or mixed
  // distances cannot fool the area test.
  const offsetOutlineVariable = (points, distances) => {
    const count = points.length;
    const area = pts => Math.abs(pts.reduce((sum, pt, index) => {
      const next = pts[(index + 1) % pts.length];
      return sum + (pt.x * next.z - next.x * pt.z);
    }, 0) / 2);
    const offsetWith = (flip, dists) => {
      const edges = points.map((pt, index) => {
        const next = points[(index + 1) % count];
        const dx = next.x - pt.x, dz = next.z - pt.z;
        const len = Math.hypot(dx, dz) || 1;
        const d = dists[index] || 0;
        const nx = flip * dz / len, nz = -flip * dx / len;
        return { ax: pt.x + nx * d, az: pt.z + nz * d, dx: dx / len, dz: dz / len, nx, nz, d };
      });
      return points.map((pt, index) => {
        const prev = edges[(index + count - 1) % count], edge = edges[index];
        const cross = prev.dx * edge.dz - prev.dz * edge.dx;
        if (Math.abs(cross) < 1e-9) return { x: pt.x + edge.nx * edge.d, z: pt.z + edge.nz * edge.d };
        const t = ((edge.ax - prev.ax) * edge.dz - (edge.az - prev.az) * edge.dx) / cross;
        return { x: prev.ax + prev.dx * t, z: prev.az + prev.dz * t };
      });
    };
    const unit = offsetWith(1, points.map(() => 1));
    const flip = area(unit) >= area(points) ? 1 : -1;
    return offsetWith(flip, distances);
  };

  // ── A SPIKE IS NOT A CORNER ──────────────────────────────────────────────
  //
  // A loop can come back along the edge it just walked: ... (-56,0) ->
  // (0,0) -> (-6,0) ... is six feet of north wall drawn twice, with no area
  // between the two passes. A drafter makes one by tracing a notch and
  // carrying the wall past its mouth before turning back; Movie's own MOD
  // BILEVEL trace carries exactly that, and it is what this was written for.
  //
  // IT IS NOT A HARMLESS EXTRA POINT. Every offset in this file meets a
  // vertex by intersecting its two offset edges, and at a spike tip those
  // edges are ANTIPARALLEL: the intersection is at infinity, the `cross < 1e-9`
  // branch takes over and lands one point on one side, and the ring comes
  // back with a DIAGONAL across the building. Measured on his house: the
  // roof's offset ran (-58,2) straight to (0,-2), which then made the ring
  // non-square, which made cutLoops refuse it, which silently cancelled the
  // rule that stops a roof draining into a 2nd-storey wall. One stray vertex,
  // three consequences, no error anywhere.
  //
  // THE TIP GOES, NOT THE PAIR. Dropping the tip joins the two passes into
  // the single wall they always were -- (-56,0) -> (-6,0) -- which is the
  // drawing the drafter meant and the one every other rule can work with.
  //
  // UNTIL IT IS STABLE, because removing one tip can make its neighbour one.
  // `kept` is the surviving points' ORIGINAL indices: a caller that names
  // edges by index (raiseRoofOver's flush and rake lists) has to be able to
  // follow them across the clean, and one that cannot read the map is one
  // that would silently gable the wrong edge.
  const loopWithoutSpikes = points => {
    const ring = Array.isArray(points) ? points.map(pt => ({ x: pt.x, z: pt.z })) : [];
    let kept = ring.map((_, index) => index);
    let live = ring;
    let cut = true;
    while (cut && live.length > 3) {
      cut = false;
      const n = live.length;
      for (let i = 0; i < n; i += 1) {
        const v = live[i], a = live[(i + n - 1) % n], b = live[(i + 1) % n];
        const ax = a.x - v.x, az = a.z - v.z;
        const bx = b.x - v.x, bz = b.z - v.z;
        const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
        if (la < 1e-9 || lb < 1e-9) continue;
        // BOTH EDGES LEAVE THE VERTEX THE SAME WAY: parallel (no cross) and
        // pointing together (positive dot). That is a tip and nothing else
        // is -- a straight-through vertex has them pointing apart.
        const cross = (ax * bz - az * bx) / (la * lb);
        const dot = (ax * bx + az * bz) / (la * lb);
        if (Math.abs(cross) > 1e-9 || dot < 1 - 1e-9) continue;
        live = live.filter((_, index) => index !== i);
        kept = kept.filter((_, index) => index !== i);
        cut = true;
        break;
      }
    }
    return { points: live, kept };
  };

  // ── A JOG IN THE WALL IS NOT A JOG IN THE ROOF ────────────────────────
  //
  // Movie, 17 Oct, on his garage roof: "the lower garage wall should have a
  // jog in it, should just be a normal hip without the extra little hip
  // where it jogs". His garage's front wall stands a foot north of the
  // house's line where the two meet, and the roof ring followed the foot:
  // a one-foot edge between two parallel ones, which the skeleton reads as
  // a corner pair and answers with a little hip of its own.
  //
  // So a short edge (JOG_FT or less) joining two parallel edges is taken
  // out: the inner of the two is moved OUT onto the outer's line, so the
  // roof still covers both walls, and the corner past it slides the same
  // foot along its own edge. The wall keeps its jog; the roof does not.
  // `kept` is the surviving vertices' old indices, moved ones included, so
  // a caller's edge indices follow (raiseRoofOver's flush / rake lists).
  //
  // HOW SHORT IS A JOG: 10" (jb, 13 Nov 2026, on a house whose corner
  // stepped back a foot and a half: "how come it didn't jog the roof
  // overhang where the gable jogged back?" ... "everywhere else make it
  // 10in"). The limit was 1'-6"; a step of more than 10" in a body's own
  // wall is a step the roof follows with a hip of its own. Movie's garage
  // jog is one foot, but it is AT THE HOUSE SEAM, and that is the rule below.
  const ROOF_JOG_FT = 10 / 12;
  // ...EXCEPT WHERE THE GARAGE MEETS THE HOUSE (jb, 13 Nov 2026: "don't jog
  // if its connected to the house, allow 2-6 even ... when it connects to
  // the house if it jogs back it messes up the drainage ... maybe we should
  // even make it 4 ft" -- jb chose 6 ft). A garage front set back from the house
  // front, roofed as the walls stand, puts a valley into the inside corner
  // against the house wall and drains the roof onto it. So a step there is
  // roofed straight up to ROOF_SEAM_JOG_FT. A step is AT THE SEAM when the
  // jog edge and the parallel edge after it belong to different bodies
  // (`opts.bodies`: the house loop FIRST, then the garage loop, the room
  // over it) -- a step in the house's own front stays a step past 10".
  // AND IT IS THE GARAGE'S ROOF THAT GROWS, NOT THE HOUSE'S: past the old
  // 1'-6" the edge that slides out must not be the house's. A garage front
  // 3 ft behind the house's front slides out to the house's line; a garage
  // side 5 ft proud of the house's side (the premade bungalow's) would slide
  // the house's 40 ft wall out 5 ft and hang a storey's length of roof off
  // nothing, so it stays a step. Movie's 17 Oct garage, a foot proud of the
  // house's front, still slides the house's front out that foot (the rule
  // as it stood, kept for the house's edge: ROOF_SEAM_HOUSE_JOG_FT).
  const ROOF_SEAM_JOG_FT = 6;
  const ROOF_SEAM_HOUSE_JOG_FT = 1.5;
  const loopWithoutJogs = (points, jogFt = ROOF_JOG_FT, opts = {}) => {
    const ring = Array.isArray(points) ? points.map(pt => ({ x: pt.x, z: pt.z })) : [];
    const bodies = (Array.isArray(opts.bodies) ? opts.bodies : [])
      .filter(body => Array.isArray(body) && body.length >= 3);
    const seamJogFt = Number.isFinite(opts.seamJogFt) ? opts.seamJogFt : ROOF_SEAM_JOG_FT;
    const limit = bodies.length > 1 ? Math.max(jogFt, seamJogFt) : jogFt;
    // WHICH BODIES AN EDGE LIES ON: its middle sits on one of the body's
    // walls (within a tenth of an inch).
    const onWall = (p, body) => body.some((a, k) => {
      const b = body[(k + 1) % body.length];
      const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
      if (len2 < 1e-12) return false;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2));
      return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t)) < 0.01;
    });
    const bodiesOf = (p, q) => {
      const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
      return bodies.map((body, k) => (onWall(mid, body) ? k : -1)).filter(k => k >= 0);
    };
    const atSeam = (p, q, r, s) => {
      const first = bodiesOf(p, q), second = bodiesOf(r, s);
      return first.length > 0 && second.length > 0
        && (first.some(k => !second.includes(k)) || second.some(k => !first.includes(k)));
    };
    let kept = ring.map((_, index) => index);
    let live = ring;
    const eps = 1e-6;
    // A removed vertex's edge is taken over by a neighbour's: the jog edge
    // by the edge before it, the slid edge by the one it slid onto. So a
    // caller's EDGE index (its start vertex) still finds its edge.
    const absorbed = new Map();
    const insideOf = (p, poly) => {
      let on = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
        const a = poly[i], b = poly[j];
        if ((a.z > p.z) !== (b.z > p.z) && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) on = !on;
      }
      return on;
    };
    let cut = true;
    while (cut && live.length > 4) {
      cut = false;
      const n = live.length;
      for (let i = 0; i < n; i += 1) {
        const v = live[i], b = live[(i + 1) % n];
        const a = live[(i + n - 1) % n], c = live[(i + 2) % n];
        const jx = b.x - v.x, jz = b.z - v.z;
        const jl = Math.hypot(jx, jz);
        if (jl < eps || jl > limit + eps) continue;
        // A and B axis-aligned, parallel to each other and square to J.
        const ax = v.x - a.x, az = v.z - a.z, bx = c.x - b.x, bz = c.z - b.z;
        const al = Math.hypot(ax, az), bl = Math.hypot(bx, bz);
        if (al < eps || bl < eps) continue;
        const parallel = Math.abs(ax * bz - az * bx) < 1e-6 * al * bl;
        const square = Math.abs(ax * jx + az * jz) < 1e-6 * al * jl;
        if (!parallel || !square) continue;
        // PAST THE PLAIN LIMIT only a step at the house seam is a jog: the
        // jog edge is one body's wall and the edge after it another's.
        if (jl > jogFt + eps && !atSeam(v, b, b, c) && !atSeam(a, v, v, b)) continue;
        // Which of the two lines is the outer one: J points outward when a
        // step along it from the MIDDLE of A leaves the ring (from A's end
        // the step lands in B's own strip and says nothing).
        const probe = { x: (a.x + v.x) / 2 + jx / jl * 0.01, z: (a.z + v.z) / 2 + jz / jl * 0.01 };
        const jOutward = !insideOf(probe, live);
        // AT THE SEAM the inner edge, the one about to slide out, must be
        // the garage's (or the room's) past 1'-6": bodies[0] is the house.
        if (jl > Math.max(jogFt, ROOF_SEAM_HOUSE_JOG_FT) + eps) {
          const inner = jOutward ? bodiesOf(a, v) : bodiesOf(b, c);
          if (inner.includes(0)) continue;
        }
        const next = live.map(pt => ({ ...pt }));
        const keptNext = kept.slice();
        if (jOutward) {
          // B's line is the outer: A slides out onto it -- a moves by J,
          // and the vertex before a slides the same way along its edge.
          const ia = (i + n - 1) % n;
          next[ia] = { x: a.x + jx, z: a.z + jz };
          absorbed.set(kept[i], kept[ia]);
          next.splice(i, 1); keptNext.splice(i, 1);
        } else {
          // A's line is the outer: B slides out onto it -- c moves back by J.
          const ic = (i + 2) % n;
          next[ic] = { x: c.x - jx, z: c.z - jz };
          absorbed.set(kept[(i + 1) % n], kept[i]);
          next.splice((i + 1) % n, 1); keptNext.splice((i + 1) % n, 1);
        }
        live = next; kept = keptNext;
        cut = true;
        break;
      }
    }
    // A VERTEX LEFT STANDING IN A STRAIGHT LINE by the slide goes too: its
    // edge carries straight on from the one before it.
    for (let i = 0; i < live.length && live.length > 3; i += 1) {
      const n = live.length;
      const v = live[i], a = live[(i + n - 1) % n], b = live[(i + 1) % n];
      const ax = v.x - a.x, az = v.z - a.z, bx = b.x - v.x, bz = b.z - v.z;
      const al = Math.hypot(ax, az), bl = Math.hypot(bx, bz);
      if (al < eps || bl < eps) continue;
      if (Math.abs(ax * bz - az * bx) > 1e-6 * al * bl || (ax * bx + az * bz) <= 0) continue;
      absorbed.set(kept[i], kept[(i + n - 1) % n]);
      live = live.filter((_, k) => k !== i);
      kept = kept.filter((_, k) => k !== i);
      i = -1;
    }
    const edgeIndexOf = new Map();
    ring.forEach((_, old) => {
      let at = old;
      for (let guard = 0; absorbed.has(at) && guard < ring.length; guard += 1) at = absorbed.get(at);
      const now = kept.indexOf(at);
      if (now >= 0) edgeIndexOf.set(old, now);
    });
    return { points: live, kept, edgeIndexOf };
  };

  const offsetOutline = (points, distance) => {
    if (!distance) return points.map(pt => ({ ...pt }));
    const count = points.length;
    const polygonArea = pts => Math.abs(pts.reduce((sum, pt, index) => {
      const next = pts[(index + 1) % pts.length];
      return sum + (pt.x * next.z - next.x * pt.z);
    }, 0) / 2);
    const offsetWith = flip => {
      const edges = points.map((pt, index) => {
        const next = points[(index + 1) % count];
        const dx = next.x - pt.x, dz = next.z - pt.z;
        const len = Math.hypot(dx, dz) || 1;
        const nx = flip * dz / len, nz = -flip * dx / len;
        return { ax: pt.x + nx * distance, az: pt.z + nz * distance, dx: dx / len, dz: dz / len, nx, nz };
      });
      return points.map((pt, index) => {
        const prevEdge = edges[(index + count - 1) % count], edge = edges[index];
        const cross = prevEdge.dx * edge.dz - prevEdge.dz * edge.dx;
        if (Math.abs(cross) < 1e-9) return { x: pt.x + edge.nx * distance, z: pt.z + edge.nz * distance };
        const t = ((edge.ax - prevEdge.ax) * edge.dz - (edge.az - prevEdge.az) * edge.dx) / cross;
        return { x: prevEdge.ax + prevEdge.dx * t, z: prevEdge.az + prevEdge.dz * t };
      });
    };
    const first = offsetWith(1);
    return (polygonArea(first) >= polygonArea(points)) === (distance > 0) ? first : offsetWith(-1);
  };

  // A JOINT (jb, 13 Nov 2026) is the edge a busted roof's piece shares with
  // the piece next door -- the hip, valley or ridge the whole roof solved --
  // and it holds the plane the way a gable does: the wavefront does not
  // move off it. Everything that asks "does this edge move" asks this.
  const isSolidEdge = kind => kind === 'gable' || kind === 'joint';
  // ── A STEP BETWEEN TWO GABLES IS PART OF THE GABLE WALL ────────────────
  //
  // jb, 13 Nov 2026 ("when i change the autoroof to gable it goes nuts"): a
  // 2 storey whose end wall stepped back a foot for its last ten feet. Both
  // pieces of that end made GABLE, the foot between them stayed an EAVE --
  // and the solver, asked for a plane off a one-foot eave, raised one that
  // ran the whole length of the house: on E2 a shed slope past the house, a
  // second peak under it, a stray wall line. There is no roof there to
  // drain; the step is the gable wall turning a corner. So an eave of up to
  // ROOF_GABLE_JOG_FT that runs square between two parallel solid edges
  // (gable or joint) is a gable too, wherever the kinds are read or set --
  // the ROOF panel's chips and GABLE END, the autoroof, a file opening, and
  // the solver itself (stepVirtual) for a record nothing else touched.
  // Past that, a step is a real wing end and the ordinary rules hold.
  // jb, same night: the AUTOROOF never makes a shed (one eave) up top; a
  // lower roof against a taller wall may (roofAgainstWall's shed arm).
  //
  // AND A GABLE RUNS PAST THE STEP ON ITS OWN (jb, 14 Nov 2026, a hand roof
  // over the same house with only the long front piece made GABLE: "the
  // front gable only likes to gable all the way across ... the jogged back
  // gable wall should be flush across"). One gable, the foot of step and
  // the parallel eave beyond it: the solver raised a plane off the foot
  // that met the gable's own plane in a sliver ridge eight feet short of
  // the real one, with the hip over the stepped piece wedged under it.
  // There is no small gable to make there -- a gable end that stops at a
  // step would need a wall up the step to close it -- so a step of up to
  // ROOF_GABLE_JOG_FT between a solid edge and an eave running on the same
  // way is a step in the gable wall too: the foot and the eave beyond go
  // GABLE with it, and the roof runs flush across the whole end.
  const ROOF_GABLE_JOG_FT = 6;
  // ONE PIECE AT A TIME (jb, 15 Nov 2026: "when i switch the hip to gable it
  // changes BOTH ... sometimes i'd like only one to be hip and the other to
  // be gable"). Running a gable on past the step onto the eave beyond is now
  // only what GABLE END and the autoroof ask for (`runPast`); a press on one
  // piece of a stepped end changes that piece, and the roof is cut into the
  // pieces that say so (jogEndPieces).
  const gableJogKinds = (points, kinds, { jogFt = ROOF_GABLE_JOG_FT, runPast = false } = {}) => {
    const pts = Array.isArray(points) ? points : [];
    const n = pts.length;
    const out = pts.map((_, i) => (Array.isArray(kinds) ? kinds[i] : 'eave'));
    if (n < 4) return out;
    const eps = 1e-6;
    const solid = i => isSolidEdge(out[((i % n) + n) % n]);
    const dirOf = i => {
      const a = pts[((i % n) + n) % n], b = pts[(((i + 1) % n) + n) % n];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      return len < eps ? null : { x: (b.x - a.x) / len, z: (b.z - a.z) / len, len };
    };
    for (let guard = 0; guard < n; guard += 1) {
      let changed = false;
      for (let i = 0; i < n; i += 1) {
        if (solid(i) || out[i] === 'sloped') continue;
        const d = dirOf(i);
        if (!d || d.len > jogFt + eps) continue;
        // One side solid at least; the other solid, or an eave the gable
        // runs on past the step (never a sloped edge: that is a roof's own
        // business, not a wall's).
        const eaveOn = k => out[((k % n) + n) % n] === 'eave';
        const before = solid(i - 1), after = solid(i + 1);
        if (!before && !after) continue;
        if (!runPast && (!before || !after)) continue;
        if ((!before && !eaveOn(i - 1)) || (!after && !eaveOn(i + 1))) continue;
        const p = dirOf(i - 1), q = dirOf(i + 1);
        if (!p || !q) continue;
        const squareToBoth = Math.abs(p.x * d.x + p.z * d.z) < 1e-6 && Math.abs(q.x * d.x + q.z * d.z) < 1e-6;
        // A STEP, NOT A NOTCH: the gables either side run the SAME way (the
        // wall carries on past the step). Run opposite ways they are the two
        // sides of a notch cut into the ring, and its bottom keeps its kind.
        const sameWay = p.x * q.x + p.z * q.z > 1 - 1e-6;
        if (!squareToBoth || !sameWay) continue;
        out[i] = 'gable';
        if (!before) out[(i + n - 1) % n] = 'gable';
        if (!after) out[(i + 1) % n] = 'gable';
        changed = true;
      }
      if (!changed) break;
    }
    return out;
  };
  const solveNotchedGableRoof = (roof) => {
    const EPS = 1e-6;
    const pts = roof.points.map(p => ({ x: p.x, z: p.z }));
    const n = pts.length;
    const kinds = pts.map((_, i) => (isSolidEdge(roof.edges?.[i]) ? 'gable' : 'eave'));
    const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % n]; return s + p.x * q.z - q.x * p.z; }, 0);
    const sign = area > 0 ? 1 : -1;
    const edges = pts.map((a, i) => {
      const b = pts[(i + 1) % n];
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
      return { a, b, kind: kinds[i], len, nx: sign * -dz / (len || 1), nz: sign * dx / (len || 1) };
    }).filter(e => e.len > EPS);
    if (!edges.every(e => Math.abs(e.a.x - e.b.x) < EPS || Math.abs(e.a.z - e.b.z) < EPS)) return null;
    const inside = p => {
      let hit = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const a = pts[i], b = pts[j];
        if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) hit = !hit;
      }
      return hit;
    };
    // A box lies inside the footprint: its centre is in, and no footprint edge
    // runs through its open interior.
    const boxInside = (x0, x1, z0, z1) => {
      if (!inside({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 })) {
        // A zero-width box is a segment; nudge the test point off any edge it lies on.
        return false;
      }
      return !edges.some(e => {
        const ex0 = Math.min(e.a.x, e.b.x), ex1 = Math.max(e.a.x, e.b.x);
        const ez0 = Math.min(e.a.z, e.b.z), ez1 = Math.max(e.a.z, e.b.z);
        if (ex1 - ex0 < EPS) return ex0 > x0 + EPS && ex0 < x1 - EPS && ez1 > z0 + EPS && ez0 < z1 - EPS;
        return ez0 > z0 + EPS && ez0 < z1 - EPS && ex1 > x0 + EPS && ex0 < x1 - EPS;
      });
    };
    // Eave planes: collinear eave edges facing the same way are one plane.
    const planes = [];
    edges.filter(e => e.kind === 'eave').forEach(e => {
      const alongX = Math.abs(e.a.z - e.b.z) < EPS;
      const c = alongX ? e.a.z : e.a.x;
      const lo = alongX ? Math.min(e.a.x, e.b.x) : Math.min(e.a.z, e.b.z);
      const hi = alongX ? Math.max(e.a.x, e.b.x) : Math.max(e.a.z, e.b.z);
      let plane = planes.find(p => p.alongX === alongX && Math.abs(p.c - c) < EPS
        && Math.sign(alongX ? p.nz : p.nx) === Math.sign(alongX ? e.nz : e.nx));
      if (!plane) planes.push(plane = { alongX, c, nx: e.nx, nz: e.nz, segs: [] });
      plane.segs.push([lo, hi]);
    });
    if (!planes.length) return null;
    const planeDist = (plane, p) => {
      const perp = plane.alongX ? (p.z - plane.c) * plane.nz : (p.x - plane.c) * plane.nx;
      if (perp < -EPS) return Infinity;
      const s = plane.alongX ? p.x : p.z;
      let best = Infinity;
      plane.segs.forEach(([lo, hi]) => {
        const q = Math.min(hi, Math.max(lo, s));
        const d = Math.max(perp, Math.abs(s - q));
        if (d >= best) return;
        const qx = plane.alongX ? q : plane.c, qz = plane.alongX ? plane.c : q;
        const x0 = Math.min(p.x, qx), x1 = Math.max(p.x, qx), z0 = Math.min(p.z, qz), z1 = Math.max(p.z, qz);
        // Pad a flat box so its centre is off the eave line it touches.
        const pad = 1e-4;
        const ok = boxInside(x0 - (x1 - x0 < pad ? pad : 0), x1 + (x1 - x0 < pad ? pad : 0),
          z0 - (z1 - z0 < pad ? pad : 0), z1 + (z1 - z0 < pad ? pad : 0))
          || boxInside(x0, Math.max(x1, x0 + pad), z0, Math.max(z1, z0 + pad));
        if (ok) best = d;
      });
      return best;
    };
    const height = p => {
      let best = Infinity, owner = -1;
      planes.forEach((plane, i) => {
        const d = planeDist(plane, p);
        if (d < best - 1e-9) { best = d; owner = i; }
      });
      return { h: best, owner };
    };
    // A point on an arc or the footprint: the height just inside, nearest wins.
    const tAt = p => {
      let best = Infinity;
      [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([u, v]) => {
        const s = { x: p.x + u * 2e-4, z: p.z + v * 2e-4 };
        if (!inside(s)) return;
        const h = height(s).h;
        if (h < best) best = h;
      });
      return Number.isFinite(best) ? Math.round(best * 1e3) / 1e3 : 0;
    };
    // Candidate lines.
    const uniq = vs => [...new Set(vs.map(v => Math.round(v * 1e6) / 1e6))].sort((a, b) => a - b);
    const xs = uniq(pts.map(p => p.x)), zs = uniq(pts.map(p => p.z));
    const mids = vs => vs.flatMap((a, i) => vs.slice(i + 1).map(b => (a + b) / 2));
    const X = uniq([...xs, ...mids(xs)]), Z = uniq([...zs, ...mids(zs)]);
    const DP = uniq(xs.flatMap(x => zs.map(z => x + z)));
    const DM = uniq(xs.flatMap(x => zs.map(z => x - z)));
    const splitBy = (poly, f) => {
      // f(p) > 0 one side. Returns [neg, pos] pieces.
      const out = [[], []];
      poly.forEach((p, i) => {
        const q = poly[(i + 1) % poly.length];
        const fp = f(p), fq = f(q);
        if (fp <= EPS) out[0].push(p);
        if (fp >= -EPS) out[1].push(p);
        if ((fp < -EPS && fq > EPS) || (fp > EPS && fq < -EPS)) {
          const t = fp / (fp - fq);
          const m = { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t };
          out[0].push(m); out[1].push(m);
        }
      });
      return out.filter(pc => pc.length >= 3);
    };
    const segsOut = [];
    for (let i = 0; i < X.length - 1; i++) {
      for (let j = 0; j < Z.length - 1; j++) {
        const x0 = X[i], x1 = X[i + 1], z0 = Z[j], z1 = Z[j + 1];
        if (!inside({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 })) continue;
        let pieces = [[{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }]];
        DP.forEach(c => {
          if (c <= x0 + z0 + EPS || c >= x1 + z1 - EPS) return;
          pieces = pieces.flatMap(pc => splitBy(pc, p => p.x + p.z - c));
        });
        DM.forEach(c => {
          if (c <= x0 - z1 + EPS || c >= x1 - z0 - EPS) return;
          pieces = pieces.flatMap(pc => splitBy(pc, p => p.x - p.z - c));
        });
        pieces.forEach(pc => pc.forEach((p, k) => {
          const q = pc[(k + 1) % pc.length];
          const len = Math.hypot(q.x - p.x, q.z - p.z);
          if (len < 1e-5) return;
          const m = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
          const ox = -(q.z - p.z) / len * 1e-3, oz = (q.x - p.x) / len * 1e-3;
          const s1 = { x: m.x + ox, z: m.z + oz }, s2 = { x: m.x - ox, z: m.z - oz };
          if (!inside(s1) || !inside(s2)) return;
          const o1 = height(s1).owner, o2 = height(s2).owner;
          if (o1 !== o2) segsOut.push([p, q]);
        }));
      }
    }
    // Merge collinear touching pieces by line.
    const lineKey = ([p, q]) => {
      const dx = q.x - p.x, dz = q.z - p.z;
      if (Math.abs(dz) < EPS) return `z${(p.z).toFixed(4)}`;
      if (Math.abs(dx) < EPS) return `x${(p.x).toFixed(4)}`;
      return dx * dz > 0 ? `m${(p.x - p.z).toFixed(4)}` : `p${(p.x + p.z).toFixed(4)}`;
    };
    const groups = new Map();
    segsOut.forEach(s => {
      const k = lineKey(s);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(s);
    });
    const merged = [];
    groups.forEach((list, k) => {
      const param = p => (k[0] === 'z' ? p.x : p.z);
      const ivs = list.map(([p, q]) => (param(p) <= param(q) ? [p, q] : [q, p]))
        .sort((a, b) => param(a[0]) - param(b[0]));
      let cur = null;
      ivs.forEach(([p, q]) => {
        if (cur && param(p) <= param(cur[1]) + 1e-4) { if (param(q) > param(cur[1])) cur[1] = q; return; }
        if (cur) merged.push(cur);
        cur = [p, q];
      });
      if (cur) merged.push(cur);
    });
    // Split at every other arc's end and every footprint corner lying inside.
    const ends = merged.flatMap(s => s).concat(pts);
    const arcs = [];
    merged.forEach(([p, q]) => {
      const dx = q.x - p.x, dz = q.z - p.z, len2 = dx * dx + dz * dz;
      const ts = [0, 1];
      ends.forEach(e => {
        const t = ((e.x - p.x) * dx + (e.z - p.z) * dz) / len2;
        if (t <= 1e-6 || t >= 1 - 1e-6) return;
        if (Math.hypot(p.x + dx * t - e.x, p.z + dz * t - e.z) < 1e-4) ts.push(t);
      });
      ts.sort((a, b) => a - b);
      for (let i = 0; i < ts.length - 1; i++) {
        if (ts[i + 1] - ts[i] < 1e-9) continue;
        const a = { x: p.x + dx * ts[i], z: p.z + dz * ts[i] };
        const b = { x: p.x + dx * ts[i + 1], z: p.z + dz * ts[i + 1] };
        const snap = v => Math.round(v * 1e6) / 1e6;
        a.x = snap(a.x); a.z = snap(a.z); b.x = snap(b.x); b.z = snap(b.z);
        arcs.push({ a, b, ta: tAt(a), tb: tAt(b) });
      }
    });
    return arcs;
  };

  // ── A SQUARE-CORNERED ROOF NOTCHED ROUND A TALLER BODY ─────────────────
  //
  // Movie, 10 Oct, on the MOD BILEVEL: the main roof sloped down into the
  // room over the garage and the walls round the stair strip -- "see how the
  // house roof slopes and creates a spot along the back of the 2nd floor
  // where rainwater and snow will build up" -- and his sketch: "just take out
  // the part sloping to the house". So the roof is notched round the taller
  // body, and every edge it shares with that body is a GABLE: nothing drains
  // into the wall.
  //
  // THE WAVEFRONT BELOW GETS THIS SHAPE WRONG. Fronts that run head-on into a
  // gable edge, and inside corners between two gables, tie its events, and
  // on his roof the ridge bent off along the strip's south wall. So this
  // shape is solved directly: a point's height is its distance to the
  // nearest eave line it can reach -- measured square, so two eaves meet at
  // 45 degrees -- where "reach" means the box between the point and its foot
  // on the eave lies inside the roof. Gable edges are walls: they bound the
  // roof and drain nothing. Every ridge, hip and valley is where two eaves
  // tie, and those lines can only lie on a vertex's x or z, a midpoint of
  // two, or a 45-degree line through a vertex -- so the footprint is cut on
  // those lines and each piece asks which eave it belongs to.
  //
  // ONLY THE SHAPES IT IS EXACT FOR: square-cornered, with at least one
  // inside corner, and every inside corner between two gables. An inside
  // corner with an eave on it is a valley, which the wavefront solves and
  // this does not (the square distance runs a valley along an axis instead
  // of at 45 degrees). Null for everything else.
  const NOTCHED_ROOF_CACHE = new Map();
  const notchedGableRoof = (roof) => {
    const pts = roof.points || [];
    const n = pts.length;
    if (n < 4) return null;
    const kinds = pts.map((_, i) => (isSolidEdge(roof.edges?.[i]) ? 'gable' : 'eave'));
    if (!kinds.includes('gable') || !kinds.includes('eave')) return null;
    if (!pts.every((p, i) => {
      const q = pts[(i + 1) % n];
      return Math.abs(p.x - q.x) < 1e-6 || Math.abs(p.z - q.z) < 1e-6;
    })) return null;
    const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % n]; return s + p.x * q.z - q.x * p.z; }, 0);
    let reflex = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n];
      const cross = (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x);
      if (Math.abs(cross) < 1e-9 || Math.sign(cross) === Math.sign(area)) continue;
      reflex += 1;
      if (kinds[(i + n - 1) % n] !== 'gable' || kinds[i] !== 'gable') return null;
    }
    if (!reflex) return null;
    const key = JSON.stringify([pts.map(p => [p.x, p.z]), kinds]);
    if (NOTCHED_ROOF_CACHE.has(key)) return NOTCHED_ROOF_CACHE.get(key).map(a => ({ ...a }));
    const arcs = solveNotchedGableRoof(roof);
    if (!arcs) return null;
    if (NOTCHED_ROOF_CACHE.size > 64) NOTCHED_ROOF_CACHE.delete(NOTCHED_ROOF_CACHE.keys().next().value);
    NOTCHED_ROOF_CACHE.set(key, arcs);
    return arcs.map(a => ({ ...a }));
  };

  // ── THE CRICKET: A VALLEY MUST NOT RUN INTO A CORNER ────────────────────
  //
  // Movie, 19 Sep, on two roofs at different heights: "it will need a
  // 'cricket' between the roofs at places where low points could cause water
  // damage". Asked on 14 Oct what the two feet in his note measured: "keep
  // the valley 2ft from the corner so 2ft of extra watershed rather than
  // valley running into the corner".
  //
  // WHERE THE LOW POINT IS. An L-shaped roof -- a house with a garage on the
  // same plate, or a house with a room over one -- has a REFLEX corner, and
  // the straight skeleton runs a valley out of it. Measured on the premade
  // bungalow + garage: one arc, (-4,20) -> (6,10), starting exactly at the
  // corner. Everything that falls on either wing drains along that line into
  // one point, which is the dead corner he is naming.
  //
  // WHAT A CRICKET IS, GEOMETRICALLY: the corner cut off. Chamfer the reflex
  // vertex 2 ft back along each leg and the wavefront answers differently --
  // the single valley becomes TWO, starting at the two ends of the chamfer,
  // and the chamfer itself raises a small hip face between them. That face is
  // the cricket, and the valleys now stop 2 ft short of where the corner was.
  // Measured the same way: (-4,22) -> (6,17.86) and (-6,20) -> (-1.86,10).
  //
  // WHICH IS WHY THIS IS A CHANGE TO THE RING AND NOT A NEW KIND OF RECORD.
  // A cricket bears on another roof's sloping plane, so a roof record -- which
  // bears on a level's plate -- cannot hold one. As a chamfer it needs
  // nothing new: the skeleton, the faces, the 3D lift, the elevations, the
  // sections and the DXF all read the ring they already read.
  //
  // ONLY BETWEEN TWO EAVES. A flush edge is a roof dying into a wall; there
  // is no open air to shed into and a chamfer there would cut across the
  // wall it dies on.
  //
  // AND ONLY WHERE THE DISCHARGE HAS NOWHERE GOOD TO GO. Movie, 15 Oct,
  // looking at the MOD BILEVEL's upper roof: "those 45 degree corners aren't
  // necessary in these situations either, they should been all 90 degrees no
  // 45s" -- and then the rule: "there might be a 45 but not in those
  // situation, only if you really need it for a cricket to not shed water in
  // the direction of the 2nd floor wall".
  //
  // SO THE CHAMFER IS NOT A PROPERTY OF AN L-SHAPED ROOF. Two inside corners
  // can be the same shape and want opposite answers, and the two he has named
  // are exactly that pair:
  //
  //   THE GARAGE WING'S CORNER (14 Oct, and he asked for the cricket): the
  //   valley discharges at the eave over the building's own inside corner,
  //   where two walls meet and nothing is underneath to carry it away. Water
  //   off both wings arrives at one point on the wall.
  //
  //   THE ROOM'S OWN CORNER (15 Oct, and he does not want one): the same L,
  //   one storey up, discharging onto the MAIN ROOF -- which is a roof, and
  //   sheds. A chamfer there buys nothing and puts a 45 on the plan.
  //
  // Which of the two a corner is depends on what lies under it, and that is a
  // fact about the REST of the drawing that this function cannot see. So the
  // caller answers it, and a caller that answers nothing gets no crickets.
  //
  // AND ONLY WHERE THERE IS ROOM. Both legs have to be longer than twice the
  // cut, or the chamfer eats a whole edge and the ring it leaves is a
  // different roof rather than the same roof with its corner taken off.
  const CRICKET_FT = 2;
  const cricketRing = (points, edges, edgeOverhang, options = CRICKET_FT) => {
    const opts = typeof options === 'number' ? { cricketFt: options } : (options || {});
    const cricketFt = opts.cricketFt === undefined ? CRICKET_FT : opts.cricketFt;
    const needsCricket = typeof opts.needsCricket === 'function'
      ? opts.needsCricket : () => false;
    const ring = Array.isArray(points) ? points : [];
    const n = ring.length;
    const cut = Number(cricketFt);
    if (n < 4 || !Number.isFinite(cut) || cut <= 0) return null;
    const kinds = Array.isArray(edges) ? edges : [];
    const overs = Array.isArray(edgeOverhang) ? edgeOverhang : null;
    const area = ring.reduce((sum, p, i) => {
      const q = ring[(i + 1) % n];
      return sum + (p.x * q.z - q.x * p.z);
    }, 0);
    // A reflex corner turns the opposite way to the ring's own winding.
    const sign = area >= 0 ? 1 : -1;
    const len = i => {
      const a = ring[i], b = ring[(i + 1) % n];
      return Math.hypot(b.x - a.x, b.z - a.z);
    };
    const outPts = [];
    const outKinds = [];
    const outOvers = [];
    let cutAny = false;
    ring.forEach((v, i) => {
      const prev = (i + n - 1) % n;
      const a = ring[prev], b = ring[(i + 1) % n];
      const inLen = Math.hypot(v.x - a.x, v.z - a.z);
      const outLen = Math.hypot(b.x - v.x, b.z - v.z);
      const reflex = inLen > 1e-9 && outLen > 1e-9
        && sign * ((v.x - a.x) * (b.z - v.z) - (v.z - a.z) * (b.x - v.x)) < -1e-9;
      const openAir = kinds[prev] !== 'gable' && kinds[i] !== 'gable';
      const room = len(prev) > 2 * cut && len(i) > 2 * cut;
      // ASKED LAST, so a caller's test is only run on a corner that would
      // otherwise take a chamfer -- it can be as expensive as it needs to be.
      if (!reflex || !openAir || !room || !needsCricket({ x: v.x, z: v.z }, i)) {
        outPts.push({ x: v.x, z: v.z });
        outKinds.push(kinds[i] || 'eave');
        outOvers.push(overs ? overs[i] : null);
        return;
      }
      cutAny = true;
      // Back along the incoming edge, then forward along the outgoing one.
      outPts.push({ x: v.x - ((v.x - a.x) / inLen) * cut, z: v.z - ((v.z - a.z) / inLen) * cut });
      // THE CHAMFER IS AN EAVE and takes the overhang of the edge it leads
      // into: it is open roof over the corner, with a board along it like any
      // other eave. Its own entry is the NEW edge; the two it sits between
      // keep their kinds.
      outKinds.push('eave');
      outOvers.push(overs ? overs[i] : null);
      outPts.push({ x: v.x + ((b.x - v.x) / outLen) * cut, z: v.z + ((b.z - v.z) / outLen) * cut });
      outKinds.push(kinds[i] || 'eave');
      outOvers.push(overs ? overs[i] : null);
    });
    if (!cutAny) return null;
    return {
      points: outPts,
      edges: outKinds,
      ...(overs ? { edgeOverhang: outOvers.map(v => (Number.isFinite(v) ? v : 0)) } : {}),
    };
  };

  // Straight-skeleton wavefront for the tagged footprint: eave edges advance
  // inward at a uniform rate while gable edges stay put, and the paths the
  // corners trace as edges collapse become the hip / valley / ridge lines.
  // Concave footprints (L / T / U) split the ring at reflex corners so each
  // wing resolves to its own ridge, joined by valleys.
  // ── A SLOPED EDGE: THE PLANES KEPT, THE CORNER CUT (Movie, 18 Oct) ────
  //
  // "if i delete the corner node could we connect those 2 nodes and allow the
  // slope to be drawn is as it would be ... and keep the slope consisten when
  // those points are moved" -- "keep the PLANE / SLOPE of roof FIXED" -- "that
  // corner node i would delete to cut off the corner and match the 45 (it
  // would be a sloped eave)". So a SLOPED edge is not a third kind of plane:
  // it is the roof the two edges either side of it WOULD make, meeting at
  // their corner, with that corner's triangle cut away -- the same `cuts` a
  // hood or a cross gable takes out. The planes are the full roof's; the
  // sloped edge is where they stop, so it climbs as the planes do.
  const slopedVirtual = roof => {
    const pts = roof.points || [];
    const n = pts.length;
    const kinds = Array.isArray(roof.edges) ? roof.edges : [];
    if (n < 3 || !kinds.includes('sloped')) return null;
    const kindAt = k => (isSolidEdge(kinds[(k + n) % n]) ? 'gable' : 'eave');
    const per = Array.isArray(roof.edgeOverhang) && roof.edgeOverhang.length === n;
    const overAt = k => (per ? Number(roof.edgeOverhang[(k + n) % n]) : Number(roof.overhang) || 0);
    const foot = Array.isArray(roof.footprint) && roof.footprint.length === n ? roof.footprint : null;
    const area2 = pts.reduce((sum, p, i) => { const q = pts[(i + 1) % n]; return sum + p.x * q.z - q.x * p.z; }, 0);
    const s = area2 >= 0 ? 1 : -1;
    const dir = (p, q) => { const l = Math.hypot(q.x - p.x, q.z - p.z) || 1; return { x: (q.x - p.x) / l, z: (q.z - p.z) / l }; };
    const meet = (p, u, q, v) => {
      const cross = u.x * v.z - u.z * v.x;
      if (Math.abs(cross) < 1e-9) return null;
      const t = ((q.x - p.x) * v.z - (q.z - p.z) * v.x) / cross;
      return { x: p.x + u.x * t, z: p.z + u.z * t };
    };
    const outPts = [], outEdges = [], outOvers = [], outFoot = [], cuts = [];
    for (let i = 0; i < n; i += 1) {
      const a = pts[i], b = pts[(i + 1) % n];
      outPts.push(a);
      if (foot) outFoot.push(foot[i]);
      if (kinds[i] !== 'sloped') { outEdges.push(kindAt(i)); outOvers.push(overAt(i)); continue; }
      const prev = pts[(i - 1 + n) % n], next = pts[(i + 2) % n];
      const c = kinds[(i - 1 + n) % n] !== 'sloped' && kinds[(i + 1) % n] !== 'sloped'
        ? meet(a, dir(prev, a), b, dir(next, b)) : null;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const outside = c && s * ((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) < -1e-9
        && Math.hypot(c.x - a.x, c.z - a.z) < len * 20;
      // A SLOPED EDGE WITH NO CORNER TO STAND FOR (its neighbours parallel,
      // or meeting inside the roof) is read as the eave it most nearly is.
      if (!outside) { outEdges.push('eave'); outOvers.push(overAt(i)); continue; }
      outEdges.push(kindAt(i - 1), kindAt(i + 1));
      outOvers.push(overAt(i - 1), overAt(i + 1));
      outPts.push({ x: c.x, y: a.y || 0, z: c.z });
      if (foot) {
        const fa = foot[i], fb = foot[(i + 1) % n];
        const fc = meet(fa, dir(foot[(i - 1 + n) % n], fa), fb, dir(foot[(i + 2) % n], fb)) || c;
        outFoot.push({ x: fc.x, y: fa.y || 0, z: fc.z });
      }
      cuts.push({ points: [{ x: a.x, z: a.z }, { x: c.x, z: c.z }, { x: b.x, z: b.z }] });
    }
    if (!cuts.length) {
      return { roof: { ...roof, edges: kinds.map((k, i) => kindAt(i)) }, cuts };
    }
    const virtual = { ...roof, points: outPts, edges: outEdges, edgeOverhang: outOvers,
      cuts: [...(Array.isArray(roof.cuts) ? roof.cuts : []), ...cuts] };
    if (foot) virtual.footprint = outFoot; else delete virtual.footprint;
    return { roof: virtual, cuts };
  };

  // ── A RAISED HEEL: ONE EAVE LIFTED, ITS PLANE KEPT AT THE PITCH ──────
  //
  // Movie, 28 Oct: "an option to 'Raise' roof heel when i click a roof edge
  // on the roof plan" -- just that edge, "it will cause the ridge of that roof
  // to need to change location in most cases". A plane at the roof's pitch
  // lifted h is the very plane an eave line pushed OUT by h x 12 / pitch would
  // raise, from the same height. So the roof is solved off a ring with each
  // raised edge's line pushed out that far -- the ridge comes TOWARD it (the
  // lifted plane has less to climb) and rises by half the lift on a plain
  // hip, and the hips beside it skew, by the wavefront's own rule -- and the strip
  // between the pushed line and the real one is cut away (the `cuts` a hood
  // and a SLOPED edge take). The real eave is left standing h higher, on the
  // pushed plane; every other eave stays where it was.
  //
  // `edgeHeelIn` is per edge, inches, on eaves only; a gable or a sloped
  // edge has no eave to lift.
  // ── A STEP IN A GABLE WALL: THE PLANES CARRY ON PAST IT ─────────────────
  //
  // The ring with a gable step (gableJogKinds) is solved as if the stepped
  // piece stood on the outer line -- the wall turns a corner under the roof,
  // the roof does not -- and the strip between the two lines is cut away
  // afterwards (heelVirtual's pattern). Solved as it stands, the notched
  // solver handed the sliver behind the step to the other plane and the
  // ridge stopped a foot short with a stray line up the step. roofFaces
  // needs no hook of its own: built from these arcs on the real ring, the
  // planes come out whole and cover it.
  // ── OR TWO GABLES (jb, 15 Nov 2026) ───────────────────────────────────
  //
  // "can you make it 2 seperate gables ?" -- the stepped end as jb roofed it
  // by hand that afternoon: the big gable across the whole house, standing
  // on the stepped-back line, and a small lower gable over the part that
  // sticks out, peaking at ITS middle and running back under the big roof.
  // Two plain records: the big one is the ring with the protrusion cut off
  // at the back line, the small one the protrusion run back to that line --
  // its two sides eaves, its front the gable, its back a JOINT along the big
  // gable. Under the big roof the small one is hidden (its far slope is
  // parallel and lower), so the painters need nothing new: it is the
  // three-piece hand roof, made in one press.
  //
  // Returns null when the ring has no such step (or the corner beyond the
  // protrusion is not square), else { big, small } rings (x, z), their
  // kinds, `bigFrom` / `smallFrom` (piece edge k came from ring edge
  // from[k], -1 for the small piece's new JOINT) so the caller can carry
  // per-edge lists across, and `three`: the ring edges of the gable that
  // sticks out, the step, and the gable stepped back.
  const gableJogSplit = (points, kinds, opts) => {
    const pts0 = (Array.isArray(points) ? points : []).map(p => ({ x: Number(p.x), z: Number(p.z) }));
    const n = pts0.length;
    if (n < 6) return null;
    const healed0 = gableJogKinds(pts0, kinds);
    // `anyKinds`: find the step by its shape alone (jogEndPieces reads the
    // kinds itself); `pick(three)` passes over steps the caller does not want.
    const anyKinds = Boolean(opts && opts.anyKinds);
    const pick = opts && typeof opts.pick === 'function' ? opts.pick : null;
    const eps = 1e-6;
    const area2 = ring => ring.reduce((sum, p, k) => {
      const q = ring[(k + 1) % ring.length];
      return sum + p.x * q.z - q.x * p.z;
    }, 0);
    // In one winding: the ring R and its kinds K (edge k = R[k] -> R[k+1]).
    // `idx` maps a position back to the caller's point / edge index.
    const tryWinding = (R, K, ptIdx, edgeIdx) => {
      const at = k => ((k % n) + n) % n;
      const dirOf = k => {
        const a = R[at(k)], b = R[at(k + 1)];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        return len < eps ? null : { x: (b.x - a.x) / len, z: (b.z - a.z) / len, len };
      };
      for (let i = 0; i < n; i += 1) {
        // P = edge i-1 (the protruding gable), S = edge i (the step),
        // Q = edge i+1 (the gable stepped back), and edge i-2 runs square
        // from the protrusion's far corner back past Q's line.
        const d = dirOf(i), p = dirOf(i - 1), q = dirOf(i + 1), beyond = dirOf(i - 2);
        if (!d || !p || !q || !beyond || d.len > ROOF_GABLE_JOG_FT + eps) continue;
        if (!anyKinds && ![i - 1, i, i + 1].every(k => isSolidEdge(K[at(k)]))) continue;
        if (pick && !pick([edgeIdx[at(i - 1)], edgeIdx[at(i)], edgeIdx[at(i + 1)]])) continue;
        if (Math.abs(p.x * d.x + p.z * d.z) > eps || Math.abs(q.x * d.x + q.z * d.z) > eps) continue;
        if (p.x * q.x + p.z * q.z < 1 - eps) continue;
        if (Math.abs(beyond.x * p.x + beyond.z * p.z) > eps) continue;
        // Edge i-2 runs INTO the far corner; back along it is -beyond.
        const shift = d.len;
        if (beyond.len <= shift + 0.05) continue;
        const A = R[at(i - 1)], B = R[at(i)], C = R[at(i + 1)];
        const farIn = { x: A.x - beyond.x * shift, z: A.z - beyond.z * shift };
        // farIn must sit on Q's line, inward of P: the step runs the way
        // edge i-2 runs back (otherwise P is the stepped-back one).
        if (Math.abs((C.x - farIn.x) * -q.z + (C.z - farIn.z) * q.x) > 1e-4) continue;
        const big = [], bigKinds = [], bigFrom = [];
        for (let k = i + 2; k < i + n - 1; k += 1) {           // R[i+2] .. R[i-2]
          big.push(R[at(k)]); bigKinds.push(K[at(k)]); bigFrom.push(edgeIdx[at(k)]);
        }
        // R[i-2] -> farIn is edge i-2 cut short; farIn -> R[i+2] is Q run out.
        big.push(farIn); bigKinds.push(K[at(i + 1)]); bigFrom.push(edgeIdx[at(i + 1)]);
        let small = [A, B, C, farIn];
        let smallKinds = [K[at(i - 1)], 'eave', 'joint', K[at(i - 2)]];
        let smallFrom = [edgeIdx[at(i - 1)], edgeIdx[at(i)], -1, edgeIdx[at(i - 2)]];
        const a0 = area2(R), a1 = area2(big), a2 = area2(small);
        if (Math.sign(a1) !== Math.sign(a0) || Math.sign(a2) !== Math.sign(a0)) continue;
        if (Math.abs(a1 + a2 - a0) > 1e-3 * Math.max(1, Math.abs(a0))) continue;
        // TUCKED BACK OVER THE JOG-OUT (jb, 15 Nov 2026: "should cover
        // overtop of the jog out and go to the larger gable wall"). From
        // its peak to the step side the small roof runs on back, under the
        // big roof's gable overhang, to the big gable's wall line -- there
        // its slope falls away from the big one's, so it must reach the wall
        // or the jog-out's top stands open under the big rake. On the other
        // half its slope is the big roof's own plane (one eave line, one
        // pitch), so it stops at the big roof's edge as before.
        const backBy = Number(opts && opts.backBy) || 0;
        const mode = opts && opts.mode;
        if (mode === 'hipBump') {
          // THE PART THAT STICKS OUT, HIPPED (jb, 15 Nov 2026: "the hip
          // should end at the 'gable wall' that goes across for the large
          // gable"). The big gable across the house as for two gables; the
          // part in front of it a small roof with its front and sides EAVES
          // (hipped at both front corners) and its back a JOINT on the big
          // gable's wall line, `backBy` behind the big roof's gable edge.
          const deep = shift + backBy;
          small = [A, B, { x: B.x + d.x * deep, z: B.z + d.z * deep }, { x: A.x + d.x * deep, z: A.z + d.z * deep }];
          smallKinds = [K[at(i - 1)], 'eave', 'joint', K[at(i - 2)]];
          smallFrom = [edgeIdx[at(i - 1)], edgeIdx[at(i)], -1, edgeIdx[at(i - 2)]];
        } else if (mode === 'gableBump') {
          // THE OTHER WAY ROUND (jb: "othe way around needs a valley"). The
          // end hipped across the stepped-back line, and the part that
          // sticks out a small gable that runs back into the hip: its two
          // side eaves rise to a ridge over its middle, which meets the big
          // roof's end plane half its width behind that plane's eave -- the
          // two JOINTs from the eave line to there are the valleys (or, where
          // a side is the house's own side eave, the big roof's hip).
          const half = Math.hypot(B.x - A.x, B.z - A.z) / 2;
          const M = { x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 };
          const apex = { x: M.x + d.x * (shift + half), z: M.z + d.z * (shift + half) };
          small = [A, B, C, apex, farIn];
          smallKinds = [K[at(i - 1)], 'eave', 'joint', 'joint', K[at(i - 2)]];
          smallFrom = [edgeIdx[at(i - 1)], edgeIdx[at(i)], -1, -1, edgeIdx[at(i - 2)]];
        } else if (backBy > 1e-3) {
          const M = { x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 };
          const deep = shift + backBy;
          const C2 = { x: B.x + d.x * deep, z: B.z + d.z * deep };
          const Mb = { x: M.x + d.x * deep, z: M.z + d.z * deep };
          const Mf = { x: M.x + d.x * shift, z: M.z + d.z * shift };
          small = [A, B, C2, Mb, Mf, farIn];
          smallKinds = [K[at(i - 1)], 'eave', 'joint', 'joint', 'joint', K[at(i - 2)]];
          smallFrom = [edgeIdx[at(i - 1)], edgeIdx[at(i)], -1, -1, -1, edgeIdx[at(i - 2)]];
        }
        return { big, bigKinds, bigFrom, small, smallKinds, smallFrom, ptIdx,
          three: [edgeIdx[at(i - 1)], edgeIdx[at(i)], edgeIdx[at(i + 1)]] };
      }
      return null;
    };
    const ids = pts0.map((_, k) => k);
    const fwd = tryWinding(pts0, healed0, ids, ids);
    if (fwd) return fwd;
    // The other way round: point k of the reversed ring is pts0[n-1-k], and
    // its edge k (R[k] -> R[k+1]) is the caller's edge n-2-k.
    const R = pts0.slice().reverse();
    const edgeIdx = R.map((_, k) => ((n - 2 - k) % n + n) % n);
    const K = edgeIdx.map(e => healed0[e]);
    const back = tryWinding(R, K, ids, edgeIdx);
    if (!back) return null;
    // Put both rings back in the caller's winding (edges follow their points).
    const flip = (ring, kindsOf, fromOf) => {
      const m = ring.length;
      const rp = ring.slice().reverse();
      // reversed edge k = rp[k] -> rp[k+1] = old edge m-2-k
      const rk = rp.map((_, k) => kindsOf[((m - 2 - k) % m + m) % m]);
      const rf = rp.map((_, k) => fromOf[((m - 2 - k) % m + m) % m]);
      return [rp, rk, rf];
    };
    const [big, bigKinds, bigFrom] = flip(back.big, back.bigKinds, back.bigFrom);
    const [small, smallKinds, smallFrom] = flip(back.small, back.smallKinds, back.smallFrom);
    return { big, bigKinds, bigFrom, small, smallKinds, smallFrom, three: back.three };
  };
  // The two records gableJogSplit names, built off a roof record: the big
  // one keeps everything the roof had (pitch, fascia, SITS ON ...), the
  // small one is a plain piece. Per-edge lists ride across by `from`; the
  // small piece's JOINT hangs nothing. Wall rings (footprint) and cut-outs
  // are left behind: neither ring is the old one any more.
  //
  // WHICH PIECES (jb, 15 Nov 2026, one piece of a stepped end at a time): the
  // kinds of the part that sticks out (P) and the stepped-back part (Q) say.
  // Both solid: TWO GABLES (`mode` 'two'). Only Q a gable: the big gable
  // across, the part that sticks out hipped against its wall ('hipBump').
  // Only P a gable: the end hipped across, a small gable over the part that
  // sticks out running back into it with valleys ('gableBump'). `index`, when
  // given, is the edge just pressed: the step must be the one it belongs to.
  const gableJogPieces = (roof, { index = null } = {}) => {
    if (!roof || !Array.isArray(roof.points)) return null;
    const n = roof.points.length;
    const per = list => (Array.isArray(list) && list.length === n ? list : null);
    const overs = per(roof.edgeOverhang);
    const kindsIn = roof.points.map((_, k) => (Array.isArray(roof.edges) ? roof.edges[k] : 'eave'));
    const modeOf = three => {
      const p = kindsIn[three[0]], q = kindsIn[three[2]];
      if (isSolidEdge(p) && isSolidEdge(q)) return 'two';
      if (q === 'gable' && (p === 'eave' || p == null)) return 'hipBump';
      if (p === 'gable' && (q === 'eave' || q == null)) return 'gableBump';
      return null;
    };
    const wanted = three => (index == null || three.includes(index)) && Boolean(modeOf(three));
    const solid = gableJogSplit(roof.points, roof.edges);
    const plain = solid && wanted(solid.three) ? solid
      : gableJogSplit(roof.points, roof.edges, { anyKinds: true, pick: wanted });
    if (!plain) return null;
    const mode = modeOf(plain.three);
    if (mode === 'two' && !solid) return null;   // two gables still want the step solid
    const q = plain.three[2];
    const pick = three => three.every((e, k) => e === plain.three[k]);
    // The big gable's wall stands its overhang in from its rake.
    const backBy = overs ? Math.max(0, Number(overs[q]) || 0) : Math.max(0, Number(roof.overhang) || 0);
    const split = gableJogSplit(roof.points, roof.edges, mode === 'two' ? { backBy, pick }
      : { backBy, pick, anyKinds: true, mode });
    if (!split) return null;
    const y = Number(roof.points[0]?.y) || 0;
    const heels = per(roof.edgeHeelIn);
    const overAt = (k, kind) => (kind === 'joint' || k < 0 ? 0
      : overs ? Math.max(0, Number(overs[k]) || 0) : Math.max(0, Number(roof.overhang) || 0));
    const make = (pts, kinds, from) => {
      const { footprint, crossGables, cuts, flushOf, ...rest } = roof;
      void footprint; void crossGables; void cuts; void flushOf;
      const out = { ...rest,
        points: pts.map(p => ({ x: p.x, y, z: p.z })),
        edges: kinds.slice(),
        edgeOverhang: from.map((k, i) => overAt(k, kinds[i])) };
      if (heels) out.edgeHeelIn = from.map((k, i) => (k < 0 || kinds[i] !== 'eave' ? 0 : Number(heels[k]) || 0));
      else delete out.edgeHeelIn;
      return out;
    };
    const bigRec = make(split.big, split.bigKinds, split.bigFrom);
    const smallRec = make(split.small, split.smallKinds, split.smallFrom);
    // THE HIP GIVES UP WHAT THE SMALL GABLE COVERS (jb, 15 Nov 2026: "the
    // purple triangle cut from large hip roof"). See jogTailOf.
    const tail = mode === 'gableBump' ? jogTailOf(smallRec) : null;
    if (tail) bigRec.cuts = [{ points: tail, jog: true }];
    return {
      mode,
      three: split.three.slice(),
      big: bigRec,
      small: smallRec,
      bigFrom: split.bigFrom.slice(),
      smallFrom: split.smallFrom.slice(),
    };
  };
  // ── THE SMALL GABLE'S TAIL, CUT OUT OF THE HIP UNDER IT ──────────────
  //
  // jb, 15 Nov 2026, the stepped end hipped with a small gable over the part
  // in front ('gableBump'): on the ROOF plan the triangle where the small
  // gable runs back over the hip to its valleys read as an extra roof laid on
  // top ("that extra roof can be removed ... the purple triangle cut from
  // large hip roof"), and in the elevations the hip's front eave, which runs
  // on under the small gable, showed across its gable wall. The tail is the
  // run of the small piece's JOINT edges closed back on itself: the eave line
  // across and the two valleys. It goes on the big roof as a `cuts` loop
  // (`jog: true`), which keeps every plane where it was and only takes paper
  // away (cutRoofFaces) -- notching the outline instead re-solves the hip.
  const jogTailOf = small => {
    const pts = Array.isArray(small?.points) ? small.points : [];
    const kinds = Array.isArray(small?.edges) ? small.edges : [];
    const n = pts.length;
    if (n < 4 || kinds.length !== n) return null;
    const isJoint = k => kinds[((k % n) + n) % n] === 'joint';
    let first = -1;
    for (let k = 0; k < n; k++) if (isJoint(k) && !isJoint(k - 1)) { first = k; break; }
    if (first < 0) return null;
    const loop = [pts[first]];
    for (let k = first; isJoint(k) && loop.length <= n; k++) loop.push(pts[(k + 1) % n]);
    if (loop.length < 3) return null;
    const area2 = loop.reduce((sum, p, i) => {
      const q = loop[(i + 1) % loop.length];
      return sum + p.x * q.z - q.x * p.z;
    }, 0);
    if (Math.abs(area2) < 1e-3) return null;
    // Convex only: a cut loop is taken out a half-plane at a time.
    const sign = Math.sign(area2);
    const convex = loop.every((p, i) => {
      const q = loop[(i + 1) % loop.length], r = loop[(i + 2) % loop.length];
      return ((q.x - p.x) * (r.z - q.z) - (q.z - p.z) * (r.x - q.x)) * sign >= -1e-9;
    });
    return convex ? loop.map(p => ({ x: p.x, z: p.z })) : null;
  };
  // Every big roof's jog cut, read again off its small piece: on open and on
  // save (MODEL's trimSlivers), so a file cut before this rule gets it and a
  // dragged valley takes the cut with it. Answers how many roofs changed.
  const refreshJogCuts = roofs => {
    const list = Array.isArray(roofs) ? roofs : [];
    let changed = 0;
    list.forEach(big => {
      if (!big || !Array.isArray(big.points)) return;
      const smalls = list.filter(r => r && r.jogOf != null && String(r.jogOf) === String(big.id));
      const tails = smalls.map(jogTailOf).filter(Boolean).map(points => ({ points, jog: true }));
      const kept = (Array.isArray(big.cuts) ? big.cuts : []).filter(c => !c?.jog);
      const was = JSON.stringify((Array.isArray(big.cuts) ? big.cuts : []).filter(c => c?.jog)
        .map(c => (c.points || []).map(p => [+(+p.x).toFixed(4), +(+p.z).toFixed(4)])));
      const now = JSON.stringify(tails.map(c => c.points.map(p => [+(+p.x).toFixed(4), +(+p.z).toFixed(4)])));
      if (was === now) return;
      const cuts = [...kept, ...tails];
      if (cuts.length) big.cuts = cuts; else delete big.cuts;
      changed += 1;
    });
    return changed;
  };
  const stepVirtual = roof => {
    const pts = roof.points || [];
    const n = pts.length;
    if (n < 5) return null;
    const kinds = gableJogKinds(pts, Array.isArray(roof.edges) ? roof.edges : pts.map(() => 'eave'));
    const eps = 1e-6;
    const dirOf = i => {
      const a = pts[((i % n) + n) % n], b = pts[(((i + 1) % n) + n) % n];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      return len < eps ? null : { x: (b.x - a.x) / len, z: (b.z - a.z) / len, len };
    };
    let at = -1;
    for (let i = 0; i < n && at < 0; i += 1) {
      const d = dirOf(i), p = dirOf(i - 1), q = dirOf(i + 1);
      if (!d || !p || !q || d.len > ROOF_GABLE_JOG_FT + eps) continue;
      if (!isSolidEdge(kinds[i]) || !isSolidEdge(kinds[(i + n - 1) % n]) || !isSolidEdge(kinds[(i + 1) % n])) continue;
      if (Math.abs(p.x * d.x + p.z * d.z) > eps || Math.abs(q.x * d.x + q.z * d.z) > eps) continue;
      if (p.x * q.x + p.z * q.z < 1 - eps) continue;
      at = i;
    }
    if (at < 0) return null;
    const a = pts[at], b = pts[(at + 1) % n];
    const jx = b.x - a.x, jz = b.z - a.z;
    // Which side is the outer line: the step vector points OUT of the ring
    // from the middle of the edge before it when the edge after it is the
    // outer one.
    const prevA = pts[(at + n - 1) % n];
    const probe = { x: (prevA.x + a.x) / 2 + jx * 0.01 / Math.hypot(jx, jz), z: (prevA.z + a.z) / 2 + jz * 0.01 / Math.hypot(jx, jz) };
    const nextOuter = !ringInside(probe, pts);
    const pick = (list, drop) => (Array.isArray(list) && list.length === n ? list.filter((_, k) => k !== drop) : list);
    let virt, cut, dropAt, kindsOut;
    if (nextOuter) {
      // The edge before the step slides out onto the next one's line.
      const ia = (at + n - 1) % n;
      virt = pts.map((p, k) => (k === ia ? { ...p, x: p.x + jx, z: p.z + jz } : { ...p }));
      cut = [prevA, { x: prevA.x + jx, z: prevA.z + jz }, b, a];
      dropAt = at;
      kindsOut = kinds.slice();
    } else {
      // The edge after the step slides back onto the one before it.
      const ic = (at + 2) % n, ib = (at + 1) % n;
      const c = pts[ic];
      virt = pts.map((p, k) => (k === ic ? { ...p, x: p.x - jx, z: p.z - jz } : { ...p }));
      cut = [b, a, { x: c.x - jx, z: c.z - jz }, c];
      dropAt = ib;
      kindsOut = kinds.slice();
      kindsOut[at] = kinds[ib];
    }
    virt = virt.filter((_, k) => k !== dropAt);
    // THE WALL LINE GOES: it was drawn point for point against the stepped ring.
    const rest = { ...roof };
    delete rest.footprint;
    const cuts = [{ points: cut.map(p => ({ x: p.x, z: p.z })) }];
    const virtual = { ...rest, points: virt, edges: pick(kindsOut, dropAt),
      edgeOverhang: pick(roof.edgeOverhang, dropAt), edgeHeelIn: pick(roof.edgeHeelIn, dropAt) };
    return { roof: virtual, cuts };
  };
  // ── A GABLE END FLUSH WITH THE EAVE BESIDE IT (jb, 7 Dec 2026) ─────────
  //
  // "drag the main front hip over the garage so that the valley will come
  // down at or in front of the front corner of the front gable overhang".
  // The bungalow's front gable stood out ahead of the kitchen's hip end;
  // pulled forward to the gable's corner, the hip's eave ran on in one line
  // with the gable end, and the wavefront, with nothing standing between
  // the two, ran the main ridge down onto the joint and the gable lost its
  // own ridge. The gable is the piece standing out, so it is traced that
  // way: the eave beside it steps in a hair (FLUSH_GABLE_STEP_FT) and that
  // step is an eave of its own. Its plane is the gable's side plane, so the
  // gable keeps its ridge, and the valley between it and the hip comes down
  // on the gable's corner -- where a gable that stood out further puts it.
  // Trace only; the stored roof keeps its one straight line.
  const FLUSH_GABLE_STEP_FT = 1 / 96;
  const flushGableVirtual = roof => {
    const pts = roof.points || [];
    const n = pts.length;
    if (n < 4) return null;
    const kindOf = i => {
      const k = roof.edges?.[i];
      return k === 'gable' ? 'gable' : (k === 'joint' || k === 'sloped') ? 'other' : 'eave';
    };
    const area2 = pts.reduce((sum, p, i) => { const q = pts[(i + 1) % n]; return sum + p.x * q.z - q.x * p.z; }, 0);
    if (Math.abs(area2) < 1e-9) return null;
    const turn = area2 > 0 ? 1 : -1;
    let steps = [];
    pts.forEach((pt, i) => {
      const before = (i - 1 + n) % n;
      const kb = kindOf(before), ka = kindOf(i);
      if (!((kb === 'eave' && ka === 'gable') || (kb === 'gable' && ka === 'eave'))) return;
      const prev = pts[before], next = pts[(i + 1) % n];
      const ax = pt.x - prev.x, az = pt.z - prev.z, bx = next.x - pt.x, bz = next.z - pt.z;
      const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      if (la < 1e-6 || lb < 1e-6) return;
      if (Math.abs(ax * bz - az * bx) > 1e-6 * la * lb || ax * bx + az * bz <= 0) return;
      // Inward is the left of the run on a ring with positive area.
      const ux = bx / lb, uz = bz / lb;
      const step = { x: pt.x - uz * turn * FLUSH_GABLE_STEP_FT, z: pt.z + ux * turn * FLUSH_GABLE_STEP_FT };
      steps.push({ i, step, eaveFirst: kb === 'eave' });
    });
    // A gable with the eave running on in line at BOTH ends (one standing
    // in the middle of a straight eave) is left as it was: stepped both
    // sides, the wavefront folds a line of no width off its ridge.
    const gableAt = s => (s.eaveFirst ? s.i : (s.i - 1 + n) % n);
    const both = new Set(steps.map(gableAt).filter((g, k, all) => all.indexOf(g) !== k));
    steps = steps.filter(s => !both.has(gableAt(s)));
    if (!steps.length) return null;
    const out = { points: [], edges: [], edgeOverhang: [], edgeHeelIn: [], footprint: [] };
    const over = Array.isArray(roof.edgeOverhang) && roof.edgeOverhang.length === n ? roof.edgeOverhang : null;
    const heel = Array.isArray(roof.edgeHeelIn) && roof.edgeHeelIn.length === n ? roof.edgeHeelIn : null;
    const foot = Array.isArray(roof.footprint) && roof.footprint.length === n ? roof.footprint : null;
    const push = (pt, i, fp) => {
      out.points.push(pt);
      out.edges.push(roof.edges?.[i]);
      out.edgeOverhang.push(over ? over[i] : undefined);
      out.edgeHeelIn.push(heel ? heel[i] : undefined);
      out.footprint.push(fp);
    };
    pts.forEach((pt, i) => {
      const s = steps.find(e => e.i === i);
      const fp = foot ? foot[i] : null;
      const moved = q => (q && s ? { x: q.x + (s.step.x - pt.x), z: q.z + (s.step.z - pt.z) } : q);
      if (!s) { push(pt, i, fp); return; }
      const eave = s.eaveFirst ? (i - 1 + n) % n : i;
      if (s.eaveFirst) {
        // the hip's eave runs to the step; the step's own eave out to the gable.
        out.points.push(s.step);
        out.edges.push(roof.edges?.[eave]);
        out.edgeOverhang.push(over ? over[eave] : undefined);
        out.edgeHeelIn.push(heel ? heel[eave] : undefined);
        out.footprint.push(moved(fp));
        push(pt, i, fp);
      } else {
        // the gable runs to its corner, the step in, then the hip's eave on.
        out.points.push(pt);
        out.edges.push(roof.edges?.[eave]);
        out.edgeOverhang.push(over ? over[eave] : undefined);
        out.edgeHeelIn.push(heel ? heel[eave] : undefined);
        out.footprint.push(fp);
        push(s.step, i, moved(fp));
      }
    });
    const virtual = { ...roof, points: out.points, edges: out.edges };
    if (over) virtual.edgeOverhang = out.edgeOverhang;
    if (heel) virtual.edgeHeelIn = out.edgeHeelIn;
    if (foot) virtual.footprint = out.footprint; else delete virtual.footprint;
    ['edgeOpen', 'edgeGableWall', 'flushOf'].forEach(k => { delete virtual[k]; });
    return virtual;
  };
  const heelVirtual = roof => {
    const pts = roof.points || [];
    const n = pts.length;
    const heel = Array.isArray(roof.edgeHeelIn) && roof.edgeHeelIn.length === n ? roof.edgeHeelIn : null;
    if (n < 3 || !heel) return null;
    const pitch = Number(roof.pitch) || 4;
    const kinds = Array.isArray(roof.edges) ? roof.edges : [];
    const push = pts.map((_, i) => {
      const h = Number(heel[i]);
      return isSolidEdge(kinds[i]) || kinds[i] === 'sloped' || !(h > 0) ? 0 : h / pitch;
    });
    if (!push.some(d => d > 0)) return null;
    const area2 = pts.reduce((sum, p, i) => { const q = pts[(i + 1) % n]; return sum + p.x * q.z - q.x * p.z; }, 0);
    const s = area2 >= 0 ? 1 : -1;
    // Each edge's line: its start, pushed out, and its direction.
    const lines = pts.map((a, i) => {
      const b = pts[(i + 1) % n];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
      const out = { x: s * u.z, z: -s * u.x };
      return { p: { x: a.x + out.x * push[i], z: a.z + out.z * push[i] }, u };
    });
    const meet = (l1, l2, fallback) => {
      const cross = l1.u.x * l2.u.z - l1.u.z * l2.u.x;
      if (Math.abs(cross) < 1e-9) return fallback;
      const t = ((l2.p.x - l1.p.x) * l2.u.z - (l2.p.z - l1.p.z) * l2.u.x) / cross;
      return { x: l1.p.x + l1.u.x * t, z: l1.p.z + l1.u.z * t };
    };
    const virt = pts.map((a, i) => {
      const prev = (i - 1 + n) % n;
      if (!push[i] && !push[prev]) return { x: a.x, z: a.z };
      return meet(lines[prev], lines[i], lines[i].p);
    });
    const cuts = [];
    push.forEach((d, i) => {
      if (!d) return;
      const j = (i + 1) % n;
      cuts.push({ points: [pts[i], virt[i], virt[j], pts[j]].map(p => ({ x: p.x, z: p.z })) });
    });
    // THE WALL LINE STAYS THE REAL ONE: a cross gable stands on it.
    const wall = roofWallLine(roof);
    const { edgeHeelIn, ...rest } = roof;
    void edgeHeelIn;
    // `heelCuts`, NOT `cuts`: a hood's cut leaves seams where the sheet runs
    // on past it, but the strip's sides lie along the plain eaves beside it,
    // and those are where the sheet STOPS -- read as seams they lost their
    // fascia in the elevations.
    const virtual = { ...rest, points: virt.map((p, i) => ({ x: p.x, y: pts[i].y || 0, z: p.z })),
      heelCuts: cuts };
    if (wall) virtual.footprint = wall.ring.map(p => ({ x: p.x, y: 0, z: p.z })); else delete virtual.footprint;
    return { roof: virtual, cuts };
  };

  // ── A SLIVER OR A SPIKE IN THE EAVE RING IS NOT ROOF (Movie, 18 Oct,
  // North Point's E1 and E3: "it might make the roof do weird stuff or the
  // roof already did weird stuff") ──────────────────────────────────────
  //
  // His gable was drawn a hair out of plumb (x 0.001 against 0), so its foot
  // carried a 0.001' eave; an edge later slid against that sliver ran back up
  // the gable's own line, and the ring went down to z -8 and back to -2 -- a
  // spike of no width that the planes traced as a step and a wall standing in
  // mid-roof. An edge under a sixteenth of an inch, and a point the ring
  // doubles back through, are taken out before anything is traced; the edge
  // kept is the one coming in. Nothing else is touched (a straight run
  // between two edges, a BREAK's node, stays for the skeleton's own rule).
  const ROOF_SLIVER_FT = 1 / 192;
  const cleanRoofRing = roof => {
    const pts = roof.points || [];
    if (pts.length < 4) return null;
    const keep = pts.map((_, i) => i);
    let changed = false;
    for (let guard = 0; guard < 400 && keep.length > 3; guard += 1) {
      const n = keep.length;
      let hit = -1;
      for (let k = 0; k < n && hit < 0; k += 1) {
        const p = pts[keep[(k - 1 + n) % n]], c = pts[keep[k]], q = pts[keep[(k + 1) % n]];
        if (Math.hypot(q.x - c.x, q.z - c.z) < ROOF_SLIVER_FT) { hit = k; break; }
        const ax = c.x - p.x, az = c.z - p.z, bx = q.x - c.x, bz = q.z - c.z;
        const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
        if (Math.abs(ax * bz - az * bx) < 1e-3 * la * lb && ax * bx + az * bz < 0) hit = k;
      }
      if (hit < 0) break;
      keep.splice(hit, 1);
      changed = true;
    }
    if (!changed) return null;
    const pick = list => (Array.isArray(list) && list.length === pts.length ? keep.map(i => list[i]) : list);
    // Edge i runs point i to i+1: a dropped point's outgoing edge goes, the
    // incoming one runs on -- so each kept point keeps its own edge's kind,
    // except that the kept point BEFORE a dropped run inherits nothing new.
    // THE WALL LINE IS DRAWN AGAIN off the cleaned ring and each edge's
    // overhang: the slide that left the spike carried the stored footprint
    // with it -- his ran eight feet OUT past the gable, and the elevations
    // stood a wall and the dormer's front up off it.
    const { footprint, ...rest } = roof;
    void footprint;
    return { ...rest, points: keep.map(i => pts[i]), edges: pick(roof.edges),
      edgeOverhang: pick(roof.edgeOverhang), edgeHeelIn: pick(roof.edgeHeelIn) };
  };

  // ── A CORNER A HAIR OFF SQUARE IS SQUARE (jb, 2 Dec 2026) ─────────────
  //
  // TIMBERHOUSE's lower porch roof (a shed: one eave, the rest gables) had
  // two corners drawn an eighth of an inch off the line their neighbours
  // stand on (x -41.4894 and -41.4990 against -41.5). The gable between
  // them leaned about a degree, so when the eave swept up to it the two
  // lines met almost parallel: the corner between them shot off along the
  // gable's line at fifty feet a foot and drew a dashed "ridge" a hundred
  // feet up the SITE PLAN, through three lots, that nothing could pick or
  // delete -- it is not a line in the drawing, it is the roof's own guide.
  //
  // FOR THE TRACE ONLY, AND ONLY WHEN IT RAN OFF (arcsRunOff). Ring x
  // values within a quarter inch of each other become one (the one most
  // corners already share), and the same for z, and the wavefront and the
  // planes are traced again off that. The stored roof is left as drawn; no
  // corner moves more than the quarter inch.
  const ROOF_SQUARE_FT = 1 / 48;
  const squareRoofRing = roof => {
    const pts = roof.points || [];
    if (pts.length < 3) return null;
    const snapOf = key => {
      const order = pts.map((p, i) => ({ v: Number(p[key]), i })).sort((a, b) => a.v - b.v);
      const out = new Map();
      for (let g = 0; g < order.length;) {
        let h = g + 1;
        while (h < order.length && order[h].v - order[h - 1].v < ROOF_SQUARE_FT) h += 1;
        const group = order.slice(g, h);
        if (group.length > 1 && group[group.length - 1].v - group[0].v > 1e-9) {
          const counts = new Map();
          group.forEach(e => counts.set(e.v, (counts.get(e.v) || 0) + 1));
          let best = group[0].v, most = 0;
          counts.forEach((c, v) => { if (c > most) { most = c; best = v; } });
          group.forEach(e => { if (e.v !== best) out.set(e.i, best); });
        }
        g = h;
      }
      return out;
    };
    const xs = snapOf('x'), zs = snapOf('z');
    if (!xs.size && !zs.size) return null;
    const points = pts.map((p, i) => ({ ...p,
      x: xs.has(i) ? xs.get(i) : p.x, z: zs.has(i) ? zs.get(i) : p.z }));
    const squared = { ...roof, points };
    delete squared.footprint;
    return squared;
  };

  // ONLY WHERE THE TRACE RAN OFF: a guide with an end outside the roof's
  // own box by more than the quarter inch. Every ring that traces on itself
  // is traced exactly as drawn, as it always was.
  const arcsRunOff = (arcs, roof) => {
    const pts = roof.points || [];
    if (!arcs.length || !pts.length) return false;
    const xs = pts.map(p => Number(p.x)), zs = pts.map(p => Number(p.z));
    const x0 = Math.min(...xs) - ROOF_SQUARE_FT, x1 = Math.max(...xs) + ROOF_SQUARE_FT;
    const z0 = Math.min(...zs) - ROOF_SQUARE_FT, z1 = Math.max(...zs) + ROOF_SQUARE_FT;
    return arcs.some(arc => [arc.a, arc.b].some(p => p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1));
  };

  // ── AN ARC RUNNING ON ALONG A SOLID EDGE (jb, 15 Nov 2026) ───────────
  //
  // The small of two gables tucked back over the jog-out has its ridge end
  // on the peak's JOINT, and the trace ran on down that joint as one arc --
  // half ridge, half edge. Only the stretch off the edge is a roof line;
  // left whole, the faces could not be traced at all. `solid` is the
  // roof's JOINT edges as { a, b } (solidEdgesOf).
  const arcsOffSolidEdges = (arcs, solid) => arcs.flatMap(arc => {
    const ax = arc.b.x - arc.a.x, az = arc.b.z - arc.a.z;
    const alen2 = ax * ax + az * az;
    if (alen2 < 1e-12) return [arc];
    let pieces = [[0, 1]];
    solid.forEach(edge => {
      const dx = edge.b.x - edge.a.x, dz = edge.b.z - edge.a.z;
      const len = Math.hypot(dx, dz);
      if (len < 1e-6) return;
      const off = p => Math.abs((p.x - edge.a.x) * dz - (p.z - edge.a.z) * dx) / len;
      if (off(arc.a) > 0.01 || off(arc.b) > 0.01) return;
      const tOf = p => ((p.x - arc.a.x) * ax + (p.z - arc.a.z) * az) / alen2;
      const lo = Math.min(tOf(edge.a), tOf(edge.b)), hi = Math.max(tOf(edge.a), tOf(edge.b));
      pieces = pieces.flatMap(([s0, s1]) => {
        if (hi <= s0 || lo >= s1) return [[s0, s1]];
        return [[s0, Math.max(s0, lo)], [Math.min(s1, hi), s1]].filter(([u0, u1]) => u1 - u0 > 1e-6);
      });
    });
    const at = t => ({ x: arc.a.x + ax * t, z: arc.a.z + az * t });
    return pieces.filter(([s0, s1]) => (s1 - s0) * Math.sqrt(alen2) > 0.01)
      .map(([s0, s1]) => (s0 === 0 && s1 === 1 ? arc : { ...arc, a: at(s0), b: at(s1) }));
  });
  const solidEdgesOf = roof => {
    const rp = roof.points || [];
    // JOINTS only: a gable's own trace is dropped whole above, and a hip that
    // happens to run on along a gable's line (his staircase in
    // proto/roof-skeleton-harness.js) has always been kept whole.
    return rp.map((a, i) => ({ a, b: rp[(i + 1) % rp.length], solid: roof.edges?.[i] === 'joint' }))
      .filter(e => e.solid);
  };
  const roofSkeleton = (roof, asDrawn) => {
    const initialCount = roof.points.length;
    if (initialCount < 3) return [];
    const cleaned = cleanRoofRing(roof);
    if (cleaned) return roofSkeleton(cleaned);
    // A RING THAT RUNS OFF ITSELF IS SQUARED AND TRACED AGAIN; one that
    // stays on itself is traced as drawn (squareRoofRing).
    if (asDrawn !== true) {
      const arcs = roofSkeleton(roof, true);
      const squared = arcsRunOff(arcs, roof) ? squareRoofRing(roof) : null;
      if (!squared) return arcs;
      // THE SQUARED RING RIDES ON THE ARCS, so roofFaces traces its planes
      // off the same ring without running the wavefront a second time.
      const again = roofSkeleton(squared, true);
      again.squaredRing = squared;
      return again;
    }
    // A GABLE END FLUSH WITH THE EAVE BESIDE IT: the gable stands out a hair.
    const flush = flushGableVirtual(roof);
    if (flush) return roofSkeleton(flush);
    // A STEP IN A GABLE WALL: the ring squared past it, the strip cut away.
    const stepped = stepVirtual(roof);
    if (stepped) {
      return arcsOffSolidEdges(roofSkeleton(stepped.roof).flatMap(seg => cutRoofSegment(seg, { cuts: stepped.cuts })),
        solidEdgesOf(roof));
    }
    // A RAISED HEEL: the pushed-out roof's lines, the strip outside cut away.
    const raised = heelVirtual(roof);
    if (raised) return roofSkeleton(raised.roof).flatMap(seg => cutRoofSegment(seg, { cuts: raised.cuts }));
    // A SLOPED EDGE: the full roof's lines, the corner's triangle cut from them.
    const sloped = slopedVirtual(roof);
    if (sloped) {
      return roofSkeleton(sloped.roof).flatMap(seg => (sloped.cuts.length
        ? cutRoofSegment(seg, { cuts: sloped.cuts }) : [seg]));
    }
    const notched = notchedGableRoof(roof);
    if (notched) return arcsOffSolidEdges(notched, solidEdgesOf(roof));
    let pts = roof.points.map(pt => ({ x: pt.x, z: pt.z }));
    let kinds = pts.map((_, index) => (isSolidEdge(roof.edges[index]) ? 'gable' : 'eave'));
    // A CORNER THAT IS NOT A CORNER IS DROPPED BEFORE THE WAVEFRONT RUNS.
    // Movie, 18 Oct: the main eave at 8' and the jog-out's front at 2' put
    // the two on ONE line -- the jog's short sides shrink to nothing and its
    // front corners sit in the middle of a straight eave. Left in, each of
    // those points walks inward on its own and draws a hip across the plane
    // where the PDF has none. Dropping point i hands edge i-1 the run to
    // point i+1, which is the same line whether edge i had no length or ran
    // straight on; a straight-through corner between an EAVE and a GABLE
    // stays, because there the kind really does change.
    for (let index = 0; pts.length > 3 && index < pts.length;) {
      const size = pts.length;
      const prev = pts[(index + size - 1) % size], pt = pts[index], next = pts[(index + 1) % size];
      const zero = Math.hypot(next.x - pt.x, next.z - pt.z) < 1e-6;
      const ax = pt.x - prev.x, az = pt.z - prev.z, bx = next.x - pt.x, bz = next.z - pt.z;
      const straight = Math.abs(ax * bz - az * bx) < 1e-9 * Math.max(1, Math.hypot(ax, az) * Math.hypot(bx, bz))
        && ax * bx + az * bz > 0 && kinds[(index + size - 1) % size] === kinds[index];
      if (zero || straight) { pts.splice(index, 1); kinds.splice(index, 1); } else index += 1;
    }
    const count = pts.length;
    const signedArea = list => list.reduce((sum, pt, index) => {
      const next = list[(index + 1) % list.length];
      return sum + (pt.x * next.z - next.x * pt.z);
    }, 0);
    // Work on a CCW copy so the inward normals are consistent. Edge i runs
    // point i → i+1, so reversing the points remaps edge kinds too.
    if (signedArea(pts) < 0) {
      const original = kinds;
      pts = pts.slice().reverse();
      kinds = pts.map((_, index) => original[(count * 2 - 2 - index) % count]);
    }
    const gableEdges = [];
    pts.forEach((pt, index) => {
      if (kinds[index] === 'gable') gableEdges.push({ a: pt, b: pts[(index + 1) % pts.length] });
    });
    const eps = 1e-6;
    const arcs = [];
    // Concave footprints split the shrinking ring in two when a reflex corner
    // reaches an opposite edge (the valley), so the wavefront runs as a queue
    // of independent loops.
    // Each loop carries t0, its elapsed wavefront advance at entry: arc
    // endpoints record their advance (ta/tb) so a roof plane's height can be
    // read straight off an arc — height = t × pitch/12 above the eave line.
    // 2D consumers read only a/b; the t fields are for the 3D lift.
    const queue = [{ pts, kinds, t0: 0 }];
    // Two events at the same instant fold a ring back over itself: one edge
    // of the ring ends up lying on top of another, pointing the other way,
    // and between them is a spike of no width. That spike is a finished
    // ridge -- the two wavefronts have already met along it -- so emit it and
    // trim the ring back to the shape that is actually left.
    //
    // THE RING MUST NOT BE QUEUED WITH THE SPIKE STILL ON IT. The corner at
    // the spike's base has one edge facing each way, its velocity solves to
    // the outward direction, and from the next event on the wavefront walks
    // out of the building. That is how a garage-plus-house outline came back
    // with its ridge a full storey too high.
    const trimSpikes = (loopPts, loopKinds, t) => {
      let trimmed = true;
      while (trimmed && loopPts.length >= 3) {
        trimmed = false;
        for (let index = 0; index < loopPts.length; index++) {
          const size = loopPts.length;
          const prev = loopPts[(index + size - 1) % size];
          const pt = loopPts[index];
          const next = loopPts[(index + 1) % size];
          const lenA = Math.hypot(pt.x - prev.x, pt.z - prev.z) || 1;
          const lenB = Math.hypot(next.x - pt.x, next.z - pt.z) || 1;
          const ax = (pt.x - prev.x) / lenA, az = (pt.z - prev.z) / lenA;
          const bx = (next.x - pt.x) / lenB, bz = (next.z - pt.z) / lenB;
          if (Math.abs(ax * bz - az * bx) > 1e-4 || ax * bx + az * bz > -0.9999) continue;
          const tail = lenA <= lenB ? prev : next;
          if (Math.hypot(pt.x - tail.x, pt.z - tail.z) > eps) arcs.push({ a: pt, b: tail, ta: t, tb: t });
          // THE LEFTOVER KEEPS ITS OWN KIND, AND IT IS NOT ALWAYS THE FIRST
          // EDGE'S. The two edges either side of a spike point the opposite
          // way, so one of them is entirely swallowed and the other is left
          // with the difference. Dropping the point merges them into
          // prev → next, which inherits loopKinds[prev] -- right when the
          // FIRST edge is the longer one, wrong when it is the second, and
          // the second is exactly the case `tail === prev` picks out. Left
          // alone, an eave that still has run left in it carries on as a
          // gable: it stops advancing, and the wavefront that should have
          // met it halfway walks all the way over to it instead. That is a
          // ridge in the wrong place -- a foot out on Movie's 13 Oct roof,
          // where the two fronts should have met at 16 ft and the far one
          // marched 17 -- and the planes either side of it inherit the
          // error.
          if (tail === prev) loopKinds[(index + size - 1) % size] = loopKinds[index];
          loopPts.splice(index, 1);
          loopKinds.splice(index, 1);
          trimmed = true;
          break;
        }
      }
    };
    // A ring is done when it is a single segment: that segment is the ridge.
    const settle = (loop) => {
      trimSpikes(loop.pts, loop.kinds, loop.t0);
      if (loop.pts.length === 2) {
        if (Math.hypot(loop.pts[1].x - loop.pts[0].x, loop.pts[1].z - loop.pts[0].z) > eps) {
          arcs.push({ a: loop.pts[0], b: loop.pts[1], ta: loop.t0, tb: loop.t0 });
        }
        return;
      }
      if (loop.pts.length >= 3) queue.push(loop);
    };
    let guard = initialCount * 8;
    while (queue.length && guard-- > 0) {
      const loop = queue.shift();
      pts = loop.pts;
      kinds = loop.kinds;
      const t0 = loop.t0 || 0;
      if (pts.length < 3 || Math.abs(signedArea(pts)) < eps) continue;
      const count = pts.length;
      const normals = pts.map((pt, index) => {
        const next = pts[(index + 1) % count];
        const dx = next.x - pt.x, dz = next.z - pt.z;
        const len = Math.hypot(dx, dz) || 1;
        return { x: -dz / len, z: dx / len };
      });
      const speeds = kinds.map(kind => (kind === 'gable' ? 0 : 1));
      // Each vertex moves so both adjacent offset edges stay in contact:
      // v · nA = speedA and v · nB = speedB.
      const velocities = pts.map((pt, index) => {
        const nA = normals[(index + count - 1) % count], nB = normals[index];
        const sA = speeds[(index + count - 1) % count], sB = speeds[index];
        const det = nA.x * nB.z - nA.z * nB.x;
        if (Math.abs(det) < 1e-9) {
          const speed = Math.max(sA, sB);
          return { x: nB.x * speed, z: nB.z * speed };
        }
        return { x: (sA * nB.z - sB * nA.z) / det, z: (sB * nA.x - sA * nB.x) / det };
      });
      // Earliest edge collapse: endpoints closing along the edge direction.
      let collapseT = Infinity;
      for (let index = 0; index < count; index++) {
        const next = (index + 1) % count;
        const dx = pts[next].x - pts[index].x, dz = pts[next].z - pts[index].z;
        const len = Math.hypot(dx, dz);
        if (len < eps) { collapseT = 0; break; }
        const closing = (velocities[index].x - velocities[next].x) * (dx / len)
          + (velocities[index].z - velocities[next].z) * (dz / len);
        if (closing > eps) collapseT = Math.min(collapseT, len / closing);
      }
      // Earliest split: a reflex corner catching a non-adjacent advancing edge —
      // where the ring pinches in two and a valley forms.
      let splitT = Infinity, splitVertex = -1, splitEdge = -1;
      for (let index = 0; index < count; index++) {
        const prev = pts[(index + count - 1) % count], next = pts[(index + 1) % count];
        const cross = (pts[index].x - prev.x) * (next.z - pts[index].z)
          - (pts[index].z - prev.z) * (next.x - pts[index].x);
        if (cross >= -eps) continue; // convex corner
        for (let edge = 0; edge < count; edge++) {
          if (edge === index || (edge + 1) % count === index) continue;
          const n = normals[edge];
          const denom = n.x * velocities[index].x + n.z * velocities[index].z - speeds[edge];
          if (Math.abs(denom) < 1e-9) continue;
          const t = (n.x * (pts[edge].x - pts[index].x) + n.z * (pts[edge].z - pts[index].z)) / denom;
          if (t < eps || t >= Math.min(splitT, collapseT) - eps) continue;
          const hit = {
            x: pts[index].x + velocities[index].x * t,
            z: pts[index].z + velocities[index].z * t,
          };
          const a = {
            x: pts[edge].x + velocities[edge].x * t,
            z: pts[edge].z + velocities[edge].z * t,
          };
          const bIndex = (edge + 1) % count;
          const b = {
            x: pts[bIndex].x + velocities[bIndex].x * t,
            z: pts[bIndex].z + velocities[bIndex].z * t,
          };
          const dx = b.x - a.x, dz = b.z - a.z;
          const len2 = dx * dx + dz * dz;
          if (len2 < eps) continue;
          const u = ((hit.x - a.x) * dx + (hit.z - a.z) * dz) / len2;
          if (u < -0.001 || u > 1.001) continue;
          splitT = t; splitVertex = index; splitEdge = edge;
        }
      }
      const bestT = Math.min(collapseT, splitT);
      if (!Number.isFinite(bestT)) continue;
      const t1 = t0 + bestT;
      const moved = pts.map((pt, index) => ({
        x: pt.x + velocities[index].x * bestT,
        z: pt.z + velocities[index].z * bestT,
      }));
      moved.forEach((pt, index) => {
        if (Math.hypot(pt.x - pts[index].x, pt.z - pts[index].z) > eps) arcs.push({ a: pts[index], b: pt, ta: t0, tb: t1 });
      });
      if (splitT < collapseT - eps) {
        // Pinch the ring at the reflex corner: two loops share the split point.
        const s = moved[splitVertex];
        const loopA = { pts: [ { ...s } ], kinds: [kinds[splitVertex]], t0: t1 };
        for (let index = (splitVertex + 1) % count; index !== (splitEdge + 1) % count; index = (index + 1) % count) {
          loopA.pts.push(moved[index]);
          loopA.kinds.push(kinds[index]);
        }
        loopA.kinds[loopA.kinds.length - 1] = kinds[splitEdge];
        const loopB = { pts: [ { ...s } ], kinds: [kinds[splitEdge]], t0: t1 };
        for (let index = (splitEdge + 1) % count; index !== splitVertex; index = (index + 1) % count) {
          loopB.pts.push(moved[index]);
          loopB.kinds.push(kinds[index]);
        }
        settle(loopA);
        settle(loopB);
        continue;
      }
      // Drop collapsed edges; each surviving edge keeps its start vertex.
      let nextPts = [];
      let nextKinds = [];
      for (let index = 0; index < count; index++) {
        const next = (index + 1) % count;
        if (Math.hypot(moved[next].x - moved[index].x, moved[next].z - moved[index].z) <= eps * 10) continue;
        nextPts.push(moved[index]);
        nextKinds.push(kinds[index]);
      }
      if (nextPts.length === count && splitT >= collapseT) continue; // no topological change — stop this loop
      settle({ pts: nextPts, kinds: nextKinds, t0: t1 });
    }
    // A gable corner slides along its own gable edge — that trace is the edge
    // itself, not a roof line, so drop arcs lying on a single gable edge.
    const onSegment = (pt, seg) => {
      const dx = seg.b.x - seg.a.x, dz = seg.b.z - seg.a.z;
      const len2 = dx * dx + dz * dz;
      if (len2 < eps) return false;
      const t = ((pt.x - seg.a.x) * dx + (pt.z - seg.a.z) * dz) / len2;
      if (t < -0.01 || t > 1.01) return false;
      const px = seg.a.x + dx * t, pz = seg.a.z + dz * t;
      return Math.hypot(pt.x - px, pt.z - pz) < 0.01;
    };
    return arcsOffSolidEdges(arcs.filter(arc => !gableEdges.some(edge => onSegment(arc.a, edge) && onSegment(arc.b, edge))),
      solidEdgesOf(roof));
  };


// ── CROSS GABLES ─────────────────────────────────────────────────────────
//
// Movie, 18 Oct, North Point: "i will need to put in the GABLE where they are
// located. its a full gable that extend down to meet the roof in the valley
// (no dormer sidewall/ only a front wall that is aligned with the ext
// perimter wall below". On the roof PDF they are the triangles: 20' + 20'
// across, 12/4 on a 12/3 roof.
//
// Each is `{ at: {x, z}, widthFt, pitch }` on its roof: `at` is the middle
// of its front wall, on the WALL LINE under the eave. Its front corners sit
// on that line at the height the main roof has there (the eave's overhang
// times the main pitch); its ridge runs straight in at its own pitch until it
// meets the main plane -- (width / 2) x (its pitch / main pitch) in from the
// wall line -- and the two valleys run from the front corners to that point.
// In plan it is a triangle, the PDF's own.
//
// AS FACES, so everything that reads a roof's faces reads the gable too:
// the main faces lose the triangle (the same `cuts` a hood takes out) and two
// faces of the gable's own go in FRONT of them, each carrying its own pitch
// and `lift` -- the rise its zero line stands above the main eave.
const roofWallLine = roof => {
  const pts = (roof.points || []).map(pt => ({ x: pt.x, z: pt.z }));
  const n = pts.length;
  const per = Array.isArray(roof.edgeOverhang) && roof.edgeOverhang.length === n;
  const overs = pts.map((_, i) => {
    const v = per ? Number(roof.edgeOverhang[i]) : NaN;
    return Number.isFinite(v) ? v : (Number(roof.overhang) || 0);
  });
  const kept = Array.isArray(roof.footprint) && roof.footprint.length === n
    ? roof.footprint.map(pt => ({ x: pt.x, z: pt.z })) : null;
  if (kept) return { ring: kept, overs };
  if (pts.some((pt, i) => { const q = pts[(i + 1) % n]; return Math.hypot(q.x - pt.x, q.z - pt.z) < 1e-6; })) return null;
  return { ring: offsetOutlineVariable(pts, overs.map(v => -v)), overs };
};
const crossGableShapes = roof => {
  const list = Array.isArray(roof?.crossGables) ? roof.crossGables : [];
  const pm = Number(roof?.pitch) || 0;
  if (!list.length || pm <= 0 || (roof.points || []).length < 3) return [];
  const wall = roofWallLine(roof);
  if (!wall) return [];
  const { ring, overs } = wall;
  const n = ring.length;
  const area2 = ring.reduce((sum, p, i) => { const q = ring[(i + 1) % n]; return sum + p.x * q.z - q.x * p.z; }, 0);
  return list.map(gable => {
    const at = gable?.at, w = Number(gable?.widthFt), pg = Number(gable?.pitch);
    if (!at || !(w > 0) || !(pg > 0)) return null;
    // The wall-line edge it stands on: the nearest one.
    let best = null;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % n];
      const ex = b.x - a.x, ez = b.z - a.z, len = Math.hypot(ex, ez);
      if (len < 1e-6) return;
      const t = ((at.x - a.x) * ex + (at.z - a.z) * ez) / (len * len);
      const px = a.x + ex * t, pz = a.z + ez * t;
      const d = Math.hypot(at.x - px, at.z - pz);
      if (!best || d < best.d) best = { i, d, ux: ex / len, uz: ez / len, mid: { x: px, z: pz } };
    });
    if (!best) return null;
    // INWARD is the left of the edge on a counter-clockwise ring.
    const sign = area2 > 0 ? 1 : -1;
    const inx = -best.uz * sign, inz = best.ux * sign;
    const half = w / 2;
    const A = { x: best.mid.x - best.ux * half, z: best.mid.z - best.uz * half };
    const B = { x: best.mid.x + best.ux * half, z: best.mid.z + best.uz * half };
    const depth = half * pg / pm;
    const P = { x: best.mid.x + inx * depth, z: best.mid.z + inz * depth };
    const lift = (overs[best.i] || 0) * pm / 12;
    return { A, B, M: best.mid, P, lift, pitch: pg, ridgeDir: { x: inx, z: inz } };
  }).filter(Boolean);
};
const crossGableLines = roof => crossGableShapes(roof).flatMap(g => [
  { a: g.A, b: g.B, kind: 'wall' },
  { a: g.M, b: g.P, kind: 'ridge' },
  { a: g.A, b: g.P, kind: 'valley' },
  { a: g.B, b: g.P, kind: 'valley' },
]);

// Planar face tracing over footprint edges + skeleton arcs: standard
// half-edge walk taking the sharpest counter-clockwise turn, keeping
// bounded faces. Each bounded face names the one EAVE footprint edge on
// its boundary — that edge's line plus the pitch is the face's plane.
// A GABLE EDGE LEFT OPEN (jb, 30 Nov 2026): GABLE WALL OFF in OBJ/PROP, a
// SHED ROOF's sloped sides to start ("can we make the standalone roofs not
// have the autogables for SHED roof"). The edge is still a GABLE to the
// solver and keeps its rake board; only the wall under it is not built.
// A list that no longer matches the ring (an edit that forgot it) reads as
// every wall on, as before the switch existed.
const roofGableOpen = (roof, i) => {
  const list = roof && roof.edgeOpen;
  const n = (roof && roof.points || []).length;
  return Array.isArray(list) && list.length === n && list[i] === true;
};
// A GABLE WALL PIECE'S OWN BOTTOM AND THICKNESS (jb, 4 Dec 2026: "'break'
// the gable wall and move it around and change the 'bottom height' of the
// gable wall"). roof.edgeGableWall, one entry per edge: null, or
// { bottom: feet from MAIN FL 0'-0" where the wall starts, thick: inches }.
// No bottom = the wall starts at the plate as before; no thickness = 5 1/2".
// A list that no longer matches the ring reads as every edge plain.
const GABLE_WALL_THICK_IN = 5.5;
const roofGableWallOf = (roof, i) => {
  const list = roof && roof.edgeGableWall;
  const n = (roof && roof.points || []).length;
  if (!Array.isArray(list) || list.length !== n) return null;
  const e = list[i];
  return e && typeof e === 'object' ? e : null;
};
// A ROOF EDGE'S WALL LINE: the edge moved in by its own overhang, its ends
// where it meets the next edges' wall lines -- except where the next edge
// runs on IN LINE with it (a bust gable's pieces, jb 4 Dec 2026): there the
// end is the edge's own corner moved in by its own overhang, so a piece set
// back under the roof stands square and the pieces beside it do not slant
// back to meet it. `overs` per edge, feet. { a, b } or null.
const roofEdgeWallLine = (points, overs, i) => {
  const n = (points || []).length;
  if (n < 3) return null;
  const P = k => points[((k % n) + n) % n];
  const area = points.reduce((sum, p, k) => sum + (p.x * P(k + 1).z - P(k + 1).x * p.z), 0);
  const sign = area > 0 ? 1 : -1;
  const line = k => {
    const a = P(k), b = P(k + 1);
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (!(len > 1e-9)) return null;
    const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
    // Into the roof: the left of a ring of positive area in x/z.
    const inw = { x: -u.z * sign, z: u.x * sign };
    const o = Number(overs[((k % n) + n) % n]) || 0;
    return { a: { x: a.x + inw.x * o, z: a.z + inw.z * o }, b: { x: b.x + inw.x * o, z: b.z + inw.z * o }, u };
  };
  const me = line(i);
  if (!me) return null;
  const meet = (q, other) => {
    if (!other) return q;
    const cross = me.u.x * other.u.z - me.u.z * other.u.x;
    if (Math.abs(cross) < 1e-6) return q;
    const t = ((other.a.x - me.a.x) * other.u.z - (other.a.z - me.a.z) * other.u.x) / cross;
    return { x: me.a.x + me.u.x * t, z: me.a.z + me.u.z * t };
  };
  return { a: meet(me.a, line(i - 1)), b: meet(me.b, line(i + 1)) };
};
// EAVE WALL/BEAM (jb, 4 Dec 2026: "i want the gable to go all 3 edges (even
// flat one"): a wall under an EAVE edge, switched on per edge, standing
// `back` feet in from the roof edge (0 = the roof edge), from its BOTTOM
// HEIGHT up under the roof. Kept in the same per-edge entry as a gable
// wall's bottom and thickness.
const roofEaveWallOn = (roof, i) => {
  const kind = Array.isArray(roof?.edges) ? roof.edges[i] : null;
  if (kind === 'gable' || kind === 'sloped' || kind === 'joint') return false;
  const e = roofGableWallOf(roof, i);
  return !!(e && e.on === true);
};
// ON PLAN, SEPARATE FROM ON ELEVATION (jb, 14 Dec 2026: "i need a method
// to show the some gables on the elevation but not on the floor plan" --
// "some i'd like to not show on both" -- "and some to show on both"). The
// wall's own switch (roofGableOpen / roofEaveWallOn) says whether it is
// BUILT: elevations, sections and 3D. `plan` on its edgeGableWall record
// says whether its band is drawn on the ROOF / CEILING plans and the ROOF
// PLAN sheet. No `plan` = the plan follows the wall, as every file before.
const roofWallOnPlan = (roof, i) => {
  const e = roofGableWallOf(roof, i);
  if (e && typeof e.plan === 'boolean') return e.plan;
  const kind = Array.isArray(roof?.edges) ? roof.edges[i] : null;
  return kind === 'gable' ? !roofGableOpen(roof, i) : !!roofEaveWallOn(roof, i);
};
const roofEaveWallBackFt = (roof, i) => {
  const e = roofGableWallOf(roof, i);
  const v = e ? Number(e.back) : NaN;
  return Number.isFinite(v) && v > 0 ? v : 0;
};
// Each edge's WALL LINE distance in from the roof edge: a gable's overhang
// (its wall's set back), an eave with its EAVE WALL on at that wall's set
// back, any other eave at its overhang (the plate line). `overs` per edge.
const roofWallOvers = (roof, overs) => (overs || []).map((v, i) => (roofEaveWallOn(roof, i) ? roofEaveWallBackFt(roof, i) : v));
// THE GABLE WALL BANDS, ONE PER GABLE EDGE (and per EAVE WALL switched on):
// the 3D's gable slab seen from above, its own thickness in from the edge's
// wall line. MODEL's ROOF + CEILING plans paint and pick these (model/15
// gableWallBands), and the LAYOUT ROOF PLAN sheet prints the same bands
// (jb, 12 Dec 2026: "the 'grey gable walls' aren't showing the same way on
// the construction layout"). [{ index, a, b, open, eave, quad }].
const roofGableWallBands = roof => {
  const pts = (roof && roof.points) || [];
  const n = pts.length;
  if (n < 3) return [];
  const per = Array.isArray(roof.edgeOverhang) && roof.edgeOverhang.length === n;
  const fallback = Number(roof.overhang) || 0;
  const overs0 = pts.map((_, i) => { const v = per ? Number(roof.edgeOverhang[i]) : NaN; return Number.isFinite(v) ? v : fallback; });
  const overs = roofWallOvers(roof, overs0);
  const flat = pts.map(pt => ({ x: pt.x, z: pt.z }));
  const ring = overs.some(v => v > 0) ? offsetOutlineVariable(flat, overs.map(v => -v)) : flat;
  const P = k => pts[((k % n) + n) % n];
  const dirOf = k => { const a = P(k), b = P(k + 1); const l = Math.hypot(b.x - a.x, b.z - a.z); return l > 1e-9 ? { x: (b.x - a.x) / l, z: (b.z - a.z) / l } : null; };
  const inLine = i => { const me = dirOf(i); return !!me && [i - 1, i + 1].some(k => { const o = dirOf(k); return o && Math.abs(me.x * o.z - me.z * o.x) < 1e-6 && me.x * o.x + me.z * o.z > 0; }); };
  const area = pts.reduce((sum, p, i) => sum + (p.x * P(i + 1).z - P(i + 1).x * p.z), 0);
  const sign = area > 0 ? 1 : -1;
  // A PARAPET EDGE (jb, 2 Jan 2027) bands as the parapet itself, the wall
  // the plan sees from above; any gable or eave wall is under it.
  const parapets = new Map(roofParapets(roof).map(p => [p.index, p]));
  return pts.map((_, index) => {
    const kind = Array.isArray(roof.edges) ? roof.edges[index] : null;
    const eave = !!roofEaveWallOn(roof, index);
    const pp = parapets.get(index);
    if (pp) return { index, a: pp.a, b: pp.b, open: false, eave: kind !== 'gable', parapet: true, onPlan: true, quad: pp.quad };
    if (kind !== 'gable' && !eave) return null;
    let a = ring && ring[index], b = ring && ring[(index + 1) % n];
    if (inLine(index)) { const own = roofEdgeWallLine(pts, overs, index); if (own) { a = own.a; b = own.b; } }
    if (!a || !b || ![a.x, a.z, b.x, b.z].every(Number.isFinite)) return null;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (!(len > 1e-6)) return null;
    const t = roofGableThickFt(roof, index);
    const ix = -(b.z - a.z) / len * sign * t, iz = (b.x - a.x) / len * sign * t;
    a = { x: a.x, z: a.z }; b = { x: b.x, z: b.z };
    return { index, a, b, open: roofGableOpen(roof, index), eave,
      onPlan: roofWallOnPlan(roof, index),
      quad: [a, b, { x: b.x + ix, z: b.z + iz }, { x: a.x + ix, z: a.z + iz }] };
  }).filter(Boolean);
};
const roofGableBottomFt = (roof, i) => {
  const e = roofGableWallOf(roof, i);
  const v = e ? Number(e.bottom) : NaN;
  return e && e.bottom != null && Number.isFinite(v) ? v : null;
};
const roofGableThickFt = (roof, i) => {
  const e = roofGableWallOf(roof, i);
  const v = e ? Number(e.thick) : NaN;
  return (Number.isFinite(v) && v > 0 ? v : GABLE_WALL_THICK_IN) / 12;
};
// PARAPETS (jb, 2 Jan 2027: "parapets and drains also a good idea"). A wall
// standing up past the roof at its edge, on any eave or gable edge, kept in
// the same per-edge entry as `parapet`, inches above the roof; the entry's
// `thick` is its thickness. Its outside face is the roof edge and it runs in
// from there. LEVEL ALL ROUND: the height is over the highest the roof
// reaches along any of its parapet edges, so a roof falling 1/4" in 12
// behind them does not slope their tops.
const PARAPET_IN = 24;
const PARAPET_MAX_IN = 120;
const PARAPET_CAP_IN = 3;          // the cap flashing's face
const PARAPET_CAP_OUT_IN = 0.75;   // and how far it stands off the wall
const roofParapetIn = (roof, i) => {
  const kind = Array.isArray(roof?.edges) ? roof.edges[i] : null;
  if (kind === 'sloped' || kind === 'joint' || kind === 'flush') return 0;
  const e = roofGableWallOf(roof, i);
  const v = e ? Number(e.parapet) : NaN;
  return Number.isFinite(v) && v > 0 ? v : 0;
};
// One per parapet edge: its outside face a-b, its inside face ia-ib, `out`
// (unit, away from the roof), `free` whether each end stands with no parapet
// round the corner, and heights in feet off the roof's EAVE line: `low` the
// lowest the roof comes to along it, `top` the parapet's own top. `cap` is
// the flashing's ring, a little bigger all round.
const roofParapets = roof => {
  const pts = ((roof && roof.points) || []).map(p => ({ x: p.x, z: p.z }));
  const n = pts.length;
  if (n < 3) return [];
  const high = pts.map((_, i) => roofParapetIn(roof, i) / 12);
  if (!high.some(v => v > 0)) return [];
  const area = pts.reduce((sum, p, i) => sum + p.x * pts[(i + 1) % n].z - pts[(i + 1) % n].x * p.z, 0);
  const sign = area > 0 ? 1 : -1;
  const thick = pts.map((_, i) => (high[i] ? roofGableThickFt(roof, i) : 0));
  const lip = PARAPET_CAP_OUT_IN / 12;
  const capIn = thick.map(t => (t ? t + lip : 0)), capOut = thick.map(t => (t ? -lip : 0));
  const faces = roofFaces(roof, roofSkeleton(roof));
  const out = [];
  pts.forEach((a, i) => {
    if (!high[i]) return;
    const b = pts[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (!(len > 1e-6)) return;
    const inw = { x: -(b.z - a.z) / len * sign, z: (b.x - a.x) / len * sign };
    const inner = roofEdgeWallLine(pts, thick, i);
    const capA = roofEdgeWallLine(pts, capOut, i), capB = roofEdgeWallLine(pts, capIn, i);
    if (!inner || !capA || !capB) return;
    const rises = [];
    const steps = Math.max(8, Math.min(64, Math.ceil(len)));
    for (let k = 0; k <= steps; k += 1) {
      const t = Math.min(1 - 1e-4, Math.max(1e-4, k / steps));
      const r = roofRiseAt(roof, { x: a.x + (b.x - a.x) * t + inw.x * 1e-3, z: a.z + (b.z - a.z) * t + inw.z * 1e-3 }, faces);
      if (r != null) rises.push(r);
    }
    out.push({ index: i, a, b, ia: inner.a, ib: inner.b, out: { x: -inw.x, z: -inw.z },
      free: [!high[(i - 1 + n) % n], !high[(i + 1) % n]],
      quad: [a, b, inner.b, inner.a], cap: [capA.a, capA.b, capB.b, capB.a],
      heightFt: high[i], thickFt: thick[i],
      low: rises.length ? Math.min(...rises) : 0, high: rises.length ? Math.max(...rises) : 0 });
  });
  const level = out.length ? Math.max(...out.map(p => p.high)) : 0;
  return out.map(p => ({ ...p, top: level + p.heightFt }));
};
// A ROOF'S SOFFIT HEIGHT (jb, 4 Dec 2026), feet from the bottom of its
// fascia (+ lifts, - drops), or null where none is set: then each soffit
// stands where it always did (an eave's at the fascia's foot, a porch
// ceiling at the plate).
const roofSoffitLiftFt = roof => {
  const v = roof && roof.soffitIn != null ? Number(roof.soffitIn) : NaN;
  return Number.isFinite(v) ? v / 12 : null;
};
const roofFaces = (roof, arcs) => {
  // A SLIVER OR A SPIKE IN THE RING: the ring without it (cleanRoofRing).
  const cleaned = cleanRoofRing(roof);
  if (cleaned) return roofFaces(cleaned, roofSkeleton(cleaned));
  // Off the arcs handed in: squared already (squaredRing), or ones that ran
  // off this ring -- never a second wavefront for a ring that traced clean.
  // A GABLE END FLUSH WITH THE EAVE BESIDE IT: traced on the stepped ring.
  const flush = flushGableVirtual(roof);
  if (flush) return roofFaces(flush, arcs || roofSkeleton(flush));
  const squared = arcs && arcs.squaredRing
    ? arcs.squaredRing : (arcsRunOff(arcs || [], roof) ? squareRoofRing(roof) : null);
  if (squared) return roofFaces(squared, roofSkeleton(squared, true));
  // A RAISED HEEL: the pushed-out roof's planes, cut back to the real eave.
  const raised = heelVirtual(roof);
  if (raised) return roofFaces(raised.roof, roofSkeleton(raised.roof));
  // A SLOPED EDGE: the full roof's planes, cut along it (slopedVirtual).
  const sloped = slopedVirtual(roof);
  if (sloped) return roofFaces(sloped.roof, roofSkeleton(sloped.roof));
  const pts = roof.points.map(pt => ({ x: pt.x, z: pt.z }));
  const kinds = pts.map((_, i) => (isSolidEdge(roof.edges?.[i]) ? 'gable' : 'eave'));
  // Arc endpoints can land mid-edge on the footprint (the skeleton drops
  // arcs that slide along a gable, leaving a ridge end sitting on it), so
  // each footprint edge splits at any such point. Sub-segments keep the
  // PARENT edge as the face's eave line — the plane uses the infinite line,
  // so the distance is identical.
  const arcEnds = [];
  arcs.forEach(arc => { arcEnds.push(arc.a, arc.b); });
  const segments = [];
  pts.forEach((pt, i) => {
    const a = pt, b = pts[(i + 1) % pts.length];
    const ex = b.x - a.x, ez = b.z - a.z;
    const len2 = ex * ex + ez * ez;
    // A HAIR OFF THE EDGE STILL SPLITS IT, AT THE ARC'S OWN END (Movie, 18
    // Oct, North Point: "the upper left corner roof ... got all messed up on
    // the side view"). His gable end ran from x = 0.001 to x = 0 -- a
    // thousandth of a foot out of plumb over 91' -- and the arcs landing on
    // it sat 2e-4 off its line. Under the old 1e-4 the edge did not split
    // there, the arcs ended in mid-air, and the tracing walked two faces as
    // one bow-tie the elevations then drew as a stray slab. A sixty-fourth of
    // an inch is the reach now, and the cut is made AT the arc's end rather
    // than at its projection, so the two meet in one node.
    const cuts = [{ t: 0, p: a }, { t: 1, p: b }];
    arcEnds.forEach(p => {
      const t = ((p.x - a.x) * ex + (p.z - a.z) * ez) / len2;
      if (t <= 1e-6 || t >= 1 - 1e-6) return;
      const px = a.x + ex * t, pz = a.z + ez * t;
      if (Math.hypot(p.x - px, p.z - pz) < 1 / 768) cuts.push({ t, p: { x: p.x, z: p.z } });
    });
    cuts.sort((p, q) => p.t - q.t);
    for (let c = 0; c < cuts.length - 1; c++) {
      if (cuts[c + 1].t - cuts[c].t < 1e-9) continue;
      segments.push({
        a: { x: cuts[c].p.x, z: cuts[c].p.z },
        b: { x: cuts[c + 1].p.x, z: cuts[c + 1].p.z },
        boundary: true, kind: kinds[i], parent: { a, b }, index: i,
      });
    }
  });
  arcs.forEach(arc => segments.push({ a: arc.a, b: arc.b, boundary: false }));

  // Node pool with epsilon dedup.
  const nodes = [];
  const nodeAt = p => {
    for (let i = 0; i < nodes.length; i++) {
      if (Math.abs(nodes[i].x - p.x) < 1e-4 && Math.abs(nodes[i].z - p.z) < 1e-4) return i;
    }
    nodes.push({ x: p.x, z: p.z });
    return nodes.length - 1;
  };
  // Half-edges.
  const half = [];
  segments.forEach(segment => {
    const na = nodeAt(segment.a), nb = nodeAt(segment.b);
    if (na === nb) return;
    const fwd = { from: na, to: nb, seg: segment, twin: null, next: null, used: false };
    const rev = { from: nb, to: na, seg: segment, twin: fwd, next: null, used: false };
    fwd.twin = rev;
    half.push(fwd, rev);
  });
  // Angular order of outgoing half-edges per node.
  const out = new Map();
  half.forEach(h => {
    if (!out.has(h.from)) out.set(h.from, []);
    out.get(h.from).push(h);
  });
  const angleOf = h => Math.atan2(nodes[h.to].z - nodes[h.from].z, nodes[h.to].x - nodes[h.from].x);
  out.forEach(list => list.sort((p, q) => angleOf(p) - angleOf(q)));
  // next(h): at h.to, the outgoing edge one step clockwise from h.twin.
  half.forEach(h => {
    const list = out.get(h.to);
    const i = list.indexOf(h.twin);
    h.next = list[(i - 1 + list.length) % list.length];
  });
  // Trace faces.
  const faces = [];
  half.forEach(start => {
    if (start.used) return;
    const ring = [];
    let h = start;
    let guard = half.length + 1;
    while (!h.used && guard-- > 0) {
      h.used = true;
      ring.push(h);
      h = h.next;
    }
    if (h !== start) return; // open walk (shouldn't happen on a tiled graph)
    const poly = ring.map(e => nodes[e.from]);
    const area2 = poly.reduce((sum, pt, i) => {
      const nxt = poly[(i + 1) % poly.length];
      return sum + (pt.x * nxt.z - nxt.x * pt.z);
    }, 0);
    if (area2 <= 1e-6) return; // outer face or degenerate
    const eaves = ring.filter(e => e.seg.boundary && e.seg.kind === 'eave');
    if (!eaves.length) return; // gable-only sliver: no roof plane
    const edge = eaves[0].seg;
    const line = edge.parent || { a: edge.a, b: edge.b };
    faces.push({ points: poly, area: area2 / 2, eave: { a: line.a, b: line.b } });
  });
  const gables = crossGableShapes(roof);
  if (!gables.length) return cutRoofFaces(faces, roof);
  // The main roof gives up each gable's triangle, and the gable's two faces
  // stand in front of it -- first in the list, so a point asked of the roof
  // finds the gable before anything else.
  const triangles = gables.map(g => ({ points: [g.A, g.B, g.P] }));
  const main = cutRoofFaces(faces, { ...roof, cuts: [...(Array.isArray(roof.cuts) ? roof.cuts : []), ...triangles] });
  const own = gables.flatMap(g => [g.A, g.B].map(corner => {
    const poly = [corner, g.M, g.P];
    const area2 = polyArea2(poly);
    return { points: area2 < 0 ? poly.slice().reverse() : poly, area: Math.abs(area2) / 2,
      eave: { a: corner, b: { x: corner.x + g.ridgeDir.x, z: corner.z + g.ridgeDir.z } },
      pitch: g.pitch, lift: g.lift, crossGable: true };
  }));
  return [...own, ...main];
};

// ── A ROOF WITH A PIECE CUT OUT OF IT ──────────────────────────────────────
//
// Movie, 5 Oct, on a MOD BILEVEL whose upper roof was pushed out over the
// main roof: "the main floor roof should stop at the new wall". The roof
// keeps its own outline -- and so its own ridge and hips -- and `roof.cuts`
// lists the convex loops taken out of it. Notching the outline instead was
// measured and is wrong: the skeleton re-solves round the notch and the
// ridge west of it climbs by up to two feet. A cut leaves every plane where
// it was and only takes paper away, so every face keeps its eave line (and
// so its height) and only its polygon shrinks.
//
// THE PIECES OF A POLYGON OUTSIDE A CONVEX HOLE: for each hole edge in turn,
// the part of the polygon beyond that edge and inside every edge before it.
// Disjoint, and together exactly the polygon less the hole.
const cutLoopsOf = roof => (Array.isArray(roof?.cuts) ? roof.cuts : [])
  .map(cut => (Array.isArray(cut?.points) ? cut.points : []).map(p => ({ x: Number(p.x), z: Number(p.z) })))
  .filter(loop => loop.length >= 3 && loop.every(p => Number.isFinite(p.x) && Number.isFinite(p.z)))
  .map(loop => {
    const area2 = loop.reduce((sum, p, i) => {
      const q = loop[(i + 1) % loop.length];
      return sum + p.x * q.z - q.x * p.z;
    }, 0);
    return area2 < 0 ? loop.slice().reverse() : loop;
  });
// Keeps the side of a -> b where the cross product has sign `side`.
const clipToHalfPlane = (poly, a, b, side) => {
  const sideOf = p => ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) * side;
  const out = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const sp = sideOf(p), sq = sideOf(q);
    if (sp >= 0) out.push(p);
    if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) {
      const t = sp / (sp - sq);
      out.push({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t });
    }
  });
  return out;
};
const polyArea2 = poly => poly.reduce((sum, p, i) => {
  const q = poly[(i + 1) % poly.length];
  return sum + p.x * q.z - q.x * p.z;
}, 0);
const minusConvex = (poly, hole) => {
  const pieces = [];
  let rest = poly;
  for (let i = 0; i < hole.length && rest.length >= 3; i++) {
    const a = hole[i], b = hole[(i + 1) % hole.length];
    const outside = clipToHalfPlane(rest, a, b, -1);
    if (outside.length >= 3 && Math.abs(polyArea2(outside)) > 1e-6) pieces.push(outside);
    rest = clipToHalfPlane(rest, a, b, 1);
  }
  return pieces;
};
// A PIECE'S EDGE THAT IS ONLY A SEAM between two pieces of one face: it lies
// on a hole edge's LINE but off that edge itself, so the same plane carries
// on across it. `seams[i]` marks edge i (points[i] -> points[i + 1]) so a
// painter that strokes face edges can leave them out; the cut's own edges,
// where the sheet really stops, are not seams.
// AND NOT ONE ON THE ROOF'S OWN OUTLINE (jb, 15 Nov 2026): the small
// gable's tail cut out of a hip (jogTailOf) has its base on the hip's eave
// line, and the eave beyond the cut runs on along that same line -- it is
// still the sheet's edge, not a seam, and took its fascia band with it.
const onOutline = (p, q, outline) => (Array.isArray(outline) ? outline : []).some((a, j) => {
  const b = outline[(j + 1) % outline.length];
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (len < 1e-9) return false;
  const off = pt => Math.abs((b.x - a.x) * (pt.z - a.z) - (b.z - a.z) * (pt.x - a.x)) / len;
  if (off(p) > 1e-6 || off(q) > 1e-6) return false;
  const t = pt => ((pt.x - a.x) * (b.x - a.x) + (pt.z - a.z) * (b.z - a.z)) / (len * len);
  return [t(p), t(q)].every(v => v > -1e-6 && v < 1 + 1e-6);
});
const seamsOf = (points, holes, outline = null) => points.map((p, i) => {
  const q = points[(i + 1) % points.length];
  const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
  if (outline && onOutline(p, q, outline)) return false;
  return holes.some(hole => hole.some((a, j) => {
    const b = hole[(j + 1) % hole.length];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const off = pt => Math.abs((b.x - a.x) * (pt.z - a.z) - (b.z - a.z) * (pt.x - a.x)) / len;
    if (off(p) > 1e-6 || off(q) > 1e-6) return false;
    const t = ((mid.x - a.x) * (b.x - a.x) + (mid.z - a.z) * (b.z - a.z)) / (len * len);
    return t < -1e-9 || t > 1 + 1e-9;
  }));
});
const cutRoofFaces = (faces, roof) => {
  const seamHoles = cutLoopsOf(roof);
  // A RAISED HEEL's strip (heelVirtual) is cut away like any hole, but its
  // edges are the roof's own outline and never a seam.
  const holes = [...seamHoles, ...cutLoopsOf({ cuts: roof?.heelCuts })];
  if (!holes.length) return faces;
  return faces.flatMap(face => holes
    .reduce((polys, hole) => polys.flatMap(poly => minusConvex(poly, hole)), [face.points])
    .map(points => splitAtCorners(points, holes))
    .map(points => ({ ...face, points, area: Math.abs(polyArea2(points)) / 2, seams: seamsOf(points, seamHoles, Array.isArray(roof?.points) ? roof.points : null) })));
};
// A piece's edge along a hole's line can run past the hole's corner -- part
// of it the cut, part a seam. Putting the corner in as a vertex makes each
// edge one or the other, which is what seamsOf answers per edge.
const splitAtCorners = (points, holes) => points.flatMap((p, i) => {
  const q = points[(i + 1) % points.length];
  const dx = q.x - p.x, dz = q.z - p.z;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-12) return [p];
  const ts = holes.flat().map(c => {
    const t = ((c.x - p.x) * dx + (c.z - p.z) * dz) / len2;
    const off = Math.abs(dx * (c.z - p.z) - dz * (c.x - p.x)) / Math.sqrt(len2);
    return off < 1e-6 && t > 1e-6 && t < 1 - 1e-6 ? t : null;
  }).filter(t => t != null).sort((u, v) => u - v);
  return [p, ...ts.map(t => ({ x: p.x + dx * t, z: p.z + dz * t }))];
});
// The stretches of a segment (a ridge or hip guide) outside every cut.
const cutRoofSegment = (seg, roof) => cutLoopsOf(roof).reduce((parts, hole) => parts.flatMap(part => {
  let t0 = 0, t1 = 1;
  const dx = part.b.x - part.a.x, dz = part.b.z - part.a.z;
  for (let i = 0; i < hole.length; i++) {
    const a = hole[i], b = hole[(i + 1) % hole.length];
    // Inside is the left of a -> b: (b - a) x (p - a) > 0.
    const num = (b.x - a.x) * (part.a.z - a.z) - (b.z - a.z) * (part.a.x - a.x);
    const den = (b.x - a.x) * dz - (b.z - a.z) * dx;
    if (Math.abs(den) < 1e-12) { if (num <= 0) return [part]; continue; }
    const t = -num / den;
    if (den > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
  }
  if (t1 - t0 < 1e-9) return [part];
  const at = t => ({ x: part.a.x + dx * t, z: part.a.z + dz * t });
  return [[0, t0], [t1, 1]].filter(([u, v]) => v - u > 1e-6).map(([u, v]) => ({ ...part, a: at(u), b: at(v) }));
}), [seg]);

// A CROSS GABLE'S FACE brings its own pitch and the rise its zero line
// stands at above the main eave (`lift`); every other face uses the roof's.
const roofFaceRise = (face, p, pitch) => {
  const ex = face.eave.b.x - face.eave.a.x, ez = face.eave.b.z - face.eave.a.z;
  const len = Math.hypot(ex, ez) || 1;
  return (Number(face.lift) || 0)
    + Math.abs((p.x - face.eave.a.x) * ez - (p.z - face.eave.a.z) * ex) / len * ((face.pitch ?? pitch) || 4) / 12;
};

// The rise of a roof's surface above its own eave line at a point, or null
// when the point is off the roof. cut-view's `sectionRoofHeightAt` is this
// same predicate over these same faces and should collapse into it; it is
// left alone here because this change is Movie's extra line and nothing else.
const roofRiseAt = (roof, p, faces) => {
  const list = faces || roofFaces(roof, roofSkeleton(roof));
  for (const face of list) {
    const poly = face.points;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const pi = poly[i], pj = poly[j];
      if ((pi.z > p.z) !== (pj.z > p.z)
        && p.x < (pj.x - pi.x) * (p.z - pi.z) / (pj.z - pi.z) + pi.x) inside = !inside;
    }
    if (inside) return roofFaceRise(face, p, roof.pitch || 4);
  }
  return null;
};

// ── A ROOF BUSTED INTO ITS PLANES (jb, 13 Nov 2026) ──────────────────────
//
// "the autoroof is really cool for doing the quick house but unless it is
// nearly perfect at the begining its hard to modify" -- "would it be
// possible to BUST it in to peices". Every solved face becomes a roof of
// its own: the same polygon, ONE eave edge (the plane's own line, with that
// edge's overhang and heel), the parent's rakes kept as GABLE, and every
// hip, valley, ridge or cut line a JOINT -- the edge a piece shares with
// the piece next door, which the elevations draw no fascia and no gable
// wall under. A piece solves as the one plane it is (roofSkeleton: one eave
// is one plane; roofFaces: the face whose eave line is that edge), so the
// busted roof paints exactly as the whole one did, and each piece's
// corners, pitch and overhang are the drafter's from then on.
//
// WHAT RIDES ALONG. A raised heel: the faces are read off the pushed-out
// ring the heel is solved on (heelVirtual), then each piece's eave is pulled
// back IN by the same push and the heel put on it, so heelVirtual on the
// piece raises the very plane again. A hood cut (an upper roof's walls
// coming down through this one) goes to every piece its box reaches, and
// cutRoofFaces clips the piece as it clipped the face. A cross gable goes
// to the piece whose eave it stands on -- crossGableShapes finds the same
// wall line there, at the same overhang, so the dormer solves where it did.
// A SLOPED edge's cut lines come out as JOINTs, which is what they are.
//
// An empty list means there is nothing to bust: a roof that is already one
// plane, or one the solver cannot face.
const ROOF_PIECE_EPS = 1 / 384;
const ROOF_PIECE_KEYS = ['levelId', 'sourceLevelId', 'sourceShapeId', 'drawnOn', 'garage',
  'plateHeightFt', 'bearAtFt', 'porch', 'canopy', 'fascia', 'roofing', 'gableCorner', 'layer'];
const roofPieces = roof => {
  if (!roof || !Array.isArray(roof.points) || roof.points.length < 3) return [];
  const { crossGables, cuts, ...bare } = roof;
  const pitch = Number(bare.pitch) || 4;
  const y = Number(bare.points[0]?.y) || 0;
  // 1. The real ring: slivers out, a SLOPED edge's virtual corner put in
  // (its triangle a cut). The heels ride slopedVirtual's own index rule by
  // going through as the overhangs of a second pass.
  const cleaned = cleanRoofRing(bare) || { ...bare };
  const n0 = cleaned.points.length;
  const heels0 = Array.isArray(cleaned.edgeHeelIn) && cleaned.edgeHeelIn.length === n0
    ? cleaned.edgeHeelIn.map(v => Math.max(0, Number(v) || 0)) : cleaned.points.map(() => 0);
  const plain = { ...cleaned };
  delete plain.edgeHeelIn;
  const slopedReal = slopedVirtual(plain);
  const real = slopedReal ? { ...slopedReal.roof } : plain;
  let heels = heels0;
  if (slopedReal) {
    const pass = slopedVirtual({ ...plain, edgeOverhang: heels0, overhang: 0 });
    heels = pass ? pass.roof.edgeOverhang.map(v => Number(v) || 0) : real.points.map(() => 0);
  }
  const ring = real.points.map(p => ({ x: Number(p.x), z: Number(p.z) }));
  const n = ring.length;
  if (heels.length !== n) heels = ring.map(() => 0);
  const kinds = ring.map((_, i) => (isSolidEdge(real.edges?.[i]) ? 'gable' : 'eave'));
  const per = Array.isArray(real.edgeOverhang) && real.edgeOverhang.length === n;
  const overs = ring.map((_, i) => {
    const v = per ? Number(real.edgeOverhang[i]) : NaN;
    return Number.isFinite(v) ? Math.max(0, v) : Math.max(0, Number(real.overhang) || 0);
  });
  // 2. The ring the planes are SOLVED on: the real one with each raised
  // eave pushed out (heelVirtual), the strips between kept to cut away.
  const raised = heelVirtual({ ...real, edgeHeelIn: heels });
  const solved = { ...(raised ? raised.roof : real) };
  delete solved.heelCuts;
  delete solved.edgeHeelIn;
  solved.cuts = Array.isArray(solved.cuts) ? solved.cuts : [];
  const virt = solved.points.map(p => ({ x: Number(p.x), z: Number(p.z) }));
  const strips = raised ? cutLoopsOf({ cuts: raised.cuts }) : [];
  const faces = roofFaces(solved, roofSkeleton(solved));
  if (!faces.length) return [];
  // ── Which real ring edge a polygon edge lies along, if any ──────────
  const offLine = (a, b, p) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return Math.abs((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) / len;
  };
  const alongT = (a, b, p) => ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z))
    / (Math.pow(b.x - a.x, 2) + Math.pow(b.z - a.z, 2) || 1);
  const onEdge = (a, b, p) => offLine(a, b, p) < ROOF_PIECE_EPS
    && alongT(a, b, p) > -1e-6 && alongT(a, b, p) < 1 + 1e-6;
  const ringEdgeOf = (p, q) => {
    for (let i = 0; i < n; i += 1) {
      const a = ring[i], b = ring[(i + 1) % n];
      if (Math.hypot(b.x - a.x, b.z - a.z) < ROOF_PIECE_EPS) continue;
      if (onEdge(a, b, p) && onEdge(a, b, q)) return i;
    }
    return -1;
  };
  // The plane's own eave is the SOLVED ring's edge j, on the face's line.
  const planeEdge = (face, j) => virt.length === n
    && offLine(face.eave.a, face.eave.b, virt[j]) < ROOF_PIECE_EPS
    && offLine(face.eave.a, face.eave.b, virt[(j + 1) % n]) < ROOF_PIECE_EPS;
  const inside = (p, poly) => {
    let on = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const pi = poly[i], pj = poly[j];
      if ((pi.z > p.z) !== (pj.z > p.z) && p.x < (pj.x - pi.x) * (p.z - pi.z) / (pj.z - pi.z) + pi.x) on = !on;
    }
    return on;
  };
  const rawCuts = (Array.isArray(cuts) ? cuts : []).filter(c => Array.isArray(c?.points) && c.points.length >= 3);
  const rawGables = (Array.isArray(crossGables) ? crossGables : []).filter(g => g?.at);
  const box = pts => pts.reduce((b, p) => ({
    x0: Math.min(b.x0, p.x), x1: Math.max(b.x1, p.x), z0: Math.min(b.z0, p.z), z1: Math.max(b.z1, p.z) }),
  { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity });
  const boxesMeet = (a, b) => a.x0 <= b.x1 + 1e-6 && b.x0 <= a.x1 + 1e-6 && a.z0 <= b.z1 + 1e-6 && b.z0 <= a.z1 + 1e-6;
  const pieceOf = (face, polygon) => {
    // Doubled points out; then each edge named.
    const poly = [];
    polygon.forEach(p => {
      const last = poly[poly.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.z - last.z) >= ROOF_PIECE_EPS) poly.push({ x: p.x, z: p.z });
    });
    while (poly.length > 1 && Math.hypot(poly[0].x - poly[poly.length - 1].x, poly[0].z - poly[poly.length - 1].z) < ROOF_PIECE_EPS) poly.pop();
    if (poly.length < 3 || Math.abs(polyArea2(poly)) < 1e-4) return null;
    const named = poly.map((p, i) => {
      const q = poly[(i + 1) % poly.length];
      const j = ringEdgeOf(p, q);
      if (j < 0) return { p, kind: 'joint', over: 0, heel: 0 };
      if (kinds[j] === 'gable') return { p, kind: 'gable', over: overs[j], heel: 0 };
      return planeEdge(face, j) ? { p, kind: 'eave', over: overs[j], heel: heels[j] } : { p, kind: 'joint', over: 0, heel: 0 };
    });
    if (!named.some(e => e.kind === 'eave')) return null;
    // A point in the middle of a straight run of one kind is not a corner.
    const merged = named.filter((e, i) => {
      const prev = named[(i - 1 + named.length) % named.length];
      if (prev.kind !== e.kind || prev.over !== e.over || prev.heel !== e.heel) return true;
      const next = named[(i + 1) % named.length];
      const ax = e.p.x - prev.p.x, az = e.p.z - prev.p.z, bx = next.p.x - e.p.x, bz = next.p.z - e.p.z;
      const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      return !(Math.abs(ax * bz - az * bx) < 1e-7 * Math.max(1, la * lb) && ax * bx + az * bz > 0);
    });
    if (merged.length < 3) return null;
    const pts = merged.map(e => e.p);
    const edges = merged.map(e => e.kind);
    const eo = merged.map(e => Number(e.over.toFixed(4)));
    const eh = merged.map(e => (e.kind === 'eave' ? e.heel : 0));
    const foot = offsetOutlineVariable(pts, eo.map(v => -v));
    const footOk = foot.length === pts.length && foot.every(p => Number.isFinite(p.x) && Number.isFinite(p.z));
    const piece = {};
    ROOF_PIECE_KEYS.forEach(key => { if (bare[key] !== undefined) piece[key] = bare[key]; });
    piece.points = pts.map(p => ({ x: p.x, y, z: p.z }));
    piece.edges = edges;
    piece.overhang = eo[edges.indexOf('eave')];
    piece.edgeOverhang = eo;
    if (eh.some(v => v > 0)) piece.edgeHeelIn = eh;
    if (footOk) piece.footprint = foot.map(p => ({ x: p.x, y: 0, z: p.z }));
    piece.pitch = pitch;
    piece.follows = 'none';
    // The hoods this piece reaches, and the cross gables standing on its eave.
    const mine = box(pts);
    const reached = rawCuts.filter(c => boxesMeet(mine, box(c.points.map(p => ({ x: Number(p.x), z: Number(p.z) })))));
    if (reached.length) {
      piece.cuts = reached.map(c => ({ points: c.points.map(p => ({ x: Number(p.x), z: Number(p.z) })),
        ...(c.hoodOf ? { hoodOf: c.hoodOf } : {}) }));
    }
    const standing = rawGables.filter(g => edges.some((kind, i) => {
      if (kind !== 'eave') return false;
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const t = alongT(a, b, g.at);
      return Math.abs(offLine(a, b, g.at) - eo[i]) < 0.01 && t > -1e-6 && t < 1 + 1e-6
        && (eo[i] === 0 || inside(g.at, pts));
    }));
    if (standing.length) piece.crossGables = standing.map(g => ({ ...g, at: { x: Number(g.at.x), z: Number(g.at.z) } }));
    return piece;
  };
  const pieces = faces.flatMap(face => {
    if (face.crossGable) return [];
    // The strip outside a raised eave is not roof: cut away, as roofFaces
    // cuts it from the face.
    const polys = strips.reduce((list, strip) => list.flatMap(poly => minusConvex(poly, strip)), [face.points || []]);
    return polys.map(poly => pieceOf(face, poly)).filter(Boolean);
  });
  return pieces.length >= 2 ? pieces : [];
};

// ── WHICH ENDS OF A ROOF HIP, AND WHICH GABLE (Movie, 16 Oct) ────────────
//
// "the peak of the roof should be at the 2nd floor wall if there is main
// floor roof beside the 2nd floor wall slope that roof AWAY or to the SIDES
// of that 2nd floor wall" -- and, on the ends: "the back on this one could
// have been a hip", "the upper roof should have been 2 separate roofs with a
// gable on both", and of the room over the garage, "the upper 2nd floor roof
// can be hip no problem because it won't have to worry about height of other
// walls".
//
// A ROOF RING IS A SET OF WINGS, each a rectangle with a long axis the ridge
// runs along. The ring's edges are either SIDES of a wing (along the ridge:
// eaves, unless they die into a taller wall) or ENDS of one (across the
// ridge). An end standing in open air HIPS. An end that lands on something
// at least as tall as the roof's own walls -- a narrower wing of the same
// roof, a body on another level whose wall is right there -- GABLES, so that
// whatever stands there meets a wall and not a plane falling onto it. An
// end over something LOWER hips: the lower roof is the one that has to
// answer to this one's wall, not the other way round. The edge against a
// taller wall is already a gable (speed zero in the skeleton), which is
// what puts the peak AT that wall: the wavefront walks up from the far eave
// until it reaches it, however far that is -- "if the main peak doesn't hit
// the 2nd floor the roof will need to go even to a higher peak where it hits
// the 2nd floor".
//
// MEASURED ON HIS HOUSE (proto/repro-movie-roof-wings.draft): the main
// block's back end is one 26 ft edge with nothing past it -> hip, his V.
// Its garage end lands on the stub and the landing -> gable. The stub's far
// end is open -> hip, his 45-degree line. The room over the garage stands
// higher than the main block on one side and the garage stub on the other
// -> hip both ends.
//
// SLIVERS ARE NOT WINGS. An overhang beside a flush edge, or a landing
// standing a foot and a half proud of a wall, leaves a rectangle a few feet
// wide in the decomposition; read as a wing of its own its "ends" are
// nonsense. Anything narrower than SLIVER_FT joins the neighbour it shares
// the most boundary with, and only counts toward that neighbour's end when
// it sits at the neighbour's extreme.
const SLIVER_FT = 4.1;   // two feet of overhang each way, and a little
// A JOG IS NOT A STEP: the foot a garage wall stands off the house's corner
// (Movie's 17 Oct house) joins two wings into one block; four feet is a
// narrower wing standing on the other's end (his 16 Oct stub).
const JOG_FT = 1.5;

const ringInside = (p, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const pi = ring[i], pj = ring[j];
    if ((pi.z > p.z) !== (pj.z > p.z)
      && p.x < (pj.x - pi.x) * (p.z - pi.z) / (pj.z - pi.z) + pi.x) inside = !inside;
  }
  return inside;
};

// The rectilinear ring as grid cells and the wings cut from them.
const roofWingsOf = (points, { edgeOverhang = null, overhangFt = 0 } = {}) => {
  const pts = (points || []).map(pt => ({ x: pt.x, z: pt.z }));
  const n = pts.length;
  const eps = 1e-6;
  if (n < 4) return null;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    if (Math.abs(a.x - b.x) > eps && Math.abs(a.z - b.z) > eps) return null;
    // A SPIKE IS NOT A WING. Two adjacent edges running back along each
    // other enclose nothing; a ring carrying one is a traced loop nobody
    // has cleaned (loopWithoutSpikes), and reading it as wings would quietly
    // rebuild it clean -- hiding the clean it should have had.
    const c = pts[(i + 2) % n];
    const ux = b.x - a.x, uz = b.z - a.z, vx = c.x - b.x, vz = c.z - b.z;
    const ul = Math.hypot(ux, uz), vl = Math.hypot(vx, vz);
    if (ul > eps && vl > eps && Math.abs(ux * vz - uz * vx) < eps && (ux * vx + uz * vz) < 0) return null;
  }
  const uniq = list => [...new Set(list.map(v => Math.round(v * 1e6) / 1e6))].sort((a, b) => a - b);
  const xs = uniq(pts.map(p => p.x)), zs = uniq(pts.map(p => p.z));
  const cols = xs.length - 1, rows = zs.length - 1;
  const inside = [];
  for (let i = 0; i < cols; i++) {
    inside.push([]);
    for (let j = 0; j < rows; j++) {
      inside[i].push(ringInside({ x: (xs[i] + xs[i + 1]) / 2, z: (zs[j] + zs[j + 1]) / 2 }, pts));
    }
  }
  const covered = inside.map(col => col.map(() => false));
  const wings = [];
  for (let guard = 0; guard < 64; guard++) {
    let best = null;
    for (let i0 = 0; i0 < cols; i0++) for (let i1 = i0 + 1; i1 <= cols; i1++) {
      for (let j0 = 0; j0 < rows; j0++) for (let j1 = j0 + 1; j1 <= rows; j1++) {
        let ok = true;
        for (let i = i0; i < i1 && ok; i++) for (let j = j0; j < j1; j++) {
          if (!inside[i][j] || covered[i][j]) { ok = false; break; }
        }
        if (!ok) continue;
        // THE WIDEST SPAN FIRST, then the biggest. The ridge height is set by
        // the span, so the wing that spans furthest is the main roof and
        // everything narrower attaches to it lower down. By area alone a
        // 24 x 22 block with a 6 ft strip beside it read as a 30 x 18 wing
        // and a 4 ft sliver along the back -- the wrong house.
        const span = Math.min(xs[i1] - xs[i0], zs[j1] - zs[j0]);
        const area = (xs[i1] - xs[i0]) * (zs[j1] - zs[j0]);
        if (!best || span > best.span + eps || (Math.abs(span - best.span) <= eps && area > best.area + eps)) {
          best = { i0, i1, j0, j1, area, span };
        }
      }
    }
    if (!best) break;
    for (let i = best.i0; i < best.i1; i++) for (let j = best.j0; j < best.j1; j++) covered[i][j] = true;
    wings.push({ rects: [{ x0: xs[best.i0], x1: xs[best.i1], z0: zs[best.j0], z1: zs[best.j1] }] });
  }
  if (!wings.length) return null;
  const main = wing => wing.rects[0];
  const width = r => r.x1 - r.x0, depth = r => r.z1 - r.z0;
  const shared = (a, b) => {
    const ox = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
    const oz = Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0));
    const touchX = Math.abs(a.x1 - b.x0) < eps || Math.abs(b.x1 - a.x0) < eps;
    const touchZ = Math.abs(a.z1 - b.z0) < eps || Math.abs(b.z1 - a.z0) < eps;
    return (touchX ? oz : 0) + (touchZ ? ox : 0);
  };
  // ── SLIVERS JOIN THE NEIGHBOUR THEY LEAN ON ──────────────────────────────
  let merged = true;
  while (merged) {
    merged = false;
    for (let w = 0; w < wings.length; w++) {
      const r = main(wings[w]);
      if (wings[w].rects.length > 1 || Math.min(width(r), depth(r)) >= SLIVER_FT) continue;
      let host = -1, most = 0;
      wings.forEach((other, k) => {
        if (k === w) return;
        const len = other.rects.reduce((sum, orect) => sum + shared(orect, r), 0);
        if (len > most + eps) { most = len; host = k; }
      });
      if (host < 0) continue;
      wings[host].rects.push(r);
      wings.splice(w, 1);
      merged = true;
      break;
    }
  }
  // THE RIDGE RUNS THE LONG WAY OF THE WALLS, not of the sheet: a wing cut
  // flush on one side and overhung on the others reads two feet longer the
  // wrong way. Each side of the wing that the ring runs along gives back its
  // overhang before the two are compared.
  const overAt = i => (Array.isArray(edgeOverhang) && Number.isFinite(Number(edgeOverhang[i]))
    ? Number(edgeOverhang[i]) : (Number(overhangFt) || 0));
  const sideOverhang = (r, axis, value) => {
    const other = axis === 'x' ? 'z' : 'x';
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      if (Math.abs(a[axis] - value) > eps || Math.abs(b[axis] - value) > eps) continue;
      const lo = Math.min(a[other], b[other]), hi = Math.max(a[other], b[other]);
      if (hi > r[other + '0'] + eps && lo < r[other + '1'] - eps) return overAt(i);
    }
    return 0;
  };
  const wallSpan = (r, axis) => r[axis + '1'] - r[axis + '0']
    - sideOverhang(r, axis, r[axis + '0']) - sideOverhang(r, axis, r[axis + '1']);
  wings.forEach(wing => {
    wing.axis = wallSpan(main(wing), 'x') >= wallSpan(main(wing), 'z') - eps ? 'x' : 'z';
  });
  return { pts, xs, zs, inside, wings, overAt };
};

const roofWingKinds = (points, kinds, bodies = [], { edgeOverhang = null, overhangFt = 0, top = null } = {}) => {
  const out = (kinds || []).slice();
  const made = roofWingsOf(points, { edgeOverhang, overhangFt });
  if (!made || out.length !== made.pts.length) return out;
  const { pts, xs, zs, wings, overAt } = made;
  const n = pts.length;
  const eps = 1e-6;
  const rectHas = (r, p) => p.x > r.x0 - eps && p.x < r.x1 + eps && p.z > r.z0 - eps && p.z < r.z1 + eps;
  const wingAt = p => wings.findIndex(wing => wing.rects.some(r => rectHas(r, p)));
  // the ring runs either way round; the inward side of an edge is the side a
  // point just off its midpoint falls inside the ring
  const inwardOf = (a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const probe = { x: mid.x + nx * 0.01, z: mid.z + nz * 0.01 };
    return ringInside(probe, pts) ? { x: nx, z: nz } : { x: -nx, z: -nz };
  };
  // Which wing owns each edge: the one under the longest stretch of it.
  const edges = pts.map((a, i) => {
    const b = pts[(i + 1) % n];
    const along = Math.abs(a.z - b.z) < eps ? 'x' : 'z';
    const inward = inwardOf(a, b);
    const stops = (along === 'x' ? xs : zs).filter(v => v > Math.min(a[along], b[along]) + eps
      && v < Math.max(a[along], b[along]) - eps);
    const breaks = [Math.min(a[along], b[along]), ...stops, Math.max(a[along], b[along])];
    const share = new Map();
    for (let k = 0; k + 1 < breaks.length; k++) {
      const mid = { ...a };
      mid[along] = (breaks[k] + breaks[k + 1]) / 2;
      const probe = { x: mid.x + inward.x * 0.01, z: mid.z + inward.z * 0.01 };
      const w = wingAt(probe);
      if (w < 0) continue;
      share.set(w, (share.get(w) || 0) + breaks[k + 1] - breaks[k]);
    }
    let owner = -1, most = 0;
    share.forEach((len, w) => { if (len > most) { most = len; owner = w; } });
    return { a, b, i, along, inward, owner, length: Math.hypot(b.x - a.x, b.z - a.z) };
  });
  // ── AN END IS ACROSS THE RIDGE, AT THE WING'S EXTREME ────────────────────
  const endOf = edge => {
    if (edge.owner < 0) return null;
    const wing = wings[edge.owner];
    const axis = wing.axis;
    if (edge.along === axis) return null;             // a side
    const dir = -edge.inward[axis];                    // outward, along the ridge
    if (Math.abs(dir) < 0.5) return null;
    const extreme = dir > 0
      ? Math.max(...wing.rects.map(r => r[axis + '1']))
      : Math.min(...wing.rects.map(r => r[axis + '0']));
    const at = edge.a[axis];
    // the edge is at the extreme, or within a sliver's width of it
    if (Math.abs(at - extreme) > SLIVER_FT + eps) return null;
    return { wing: edge.owner, axis, dir, extreme };
  };
  const ends = edges.map(endOf);
  // How wide the wing is across its ridge, and how much of that width the
  // ring's own end edges account for. Less is a wing attached there, which
  // is something to gable against.
  const across = (wing, axis) => {
    const other = axis === 'x' ? 'z' : 'x';
    const lo = Math.min(...wing.rects.map(r => r[other + '0']));
    const hi = Math.max(...wing.rects.map(r => r[other + '1']));
    return hi - lo;
  };
  // A body is a ring, or { points, top } with the top of its walls; a body
  // whose top is known to be below this roof's own is not something the end
  // has to gable for.
  const ownTop = Number.isFinite(Number(top)) ? Number(top) : null;
  const rings = (bodies || []).map(body => (Array.isArray(body)
    ? { points: body, top: null }
    : { points: body && body.points, top: Number.isFinite(Number(body && body.top)) ? Number(body.top) : null }))
    .filter(body => Array.isArray(body.points) && body.points.length >= 3)
    .filter(body => ownTop === null || body.top === null || body.top >= ownTop - 0.01);
  const SAMPLE_FT = 1;
  const meetsBody = edge => {
    // Walk the WALL line, half a foot out: anything standing there is a
    // body this end lands on. The wall is the ring's edge pulled IN by its
    // overhang, so the probe sits inside the sheet's edge by all but that
    // half foot; measured from the sheet instead it stood four and a half
    // feet past the wall and landed on a body a yard clear of it.
    const push = 0.5 - overAt(edge.i);
    const dx = edge.b.x - edge.a.x, dz = edge.b.z - edge.a.z;
    const len = edge.length;
    if (len < 0.5) return false;
    const steps = Math.max(1, Math.floor(len / SAMPLE_FT));
    for (let k = 0; k <= steps; k++) {
      const t = (k + 0.5) / (steps + 1);
      const p = {
        x: edge.a.x + dx * t - edge.inward.x * push,
        z: edge.a.z + dz * t - edge.inward.z * push,
      };
      if (rings.some(body => ringInside(p, body.points))) return true;
    }
    return false;
  };
  edges.forEach((edge, i) => {
    const end = ends[i];
    if (!end) return;
    if (out[i] === 'gable') return;                  // flush already, or named
    const wing = wings[end.wing];
    const own = edges.filter((e, k) => ends[k] && ends[k].wing === end.wing
      && ends[k].dir === end.dir).reduce((sum, e) => sum + e.length, 0);
    const attached = own < across(wing, end.axis) - 0.5;
    out[i] = (attached || meetsBody(edge)) ? 'gable' : 'eave';
  });
  return out;
};

// ── A WING ON ANOTHER'S END IS ITS OWN ROOF ──────────────────────────────
//
// Movie, 16 Oct: "the upper roof should have been 2 separate roofs with a
// gable on both" ... "can you draw the lower red roof that connects back to
// the house wall gable (show it as dotted line (under the upper roof
// overhang) make it clear they are 2 different roofs that way".
//
// A wing attached to the SIDE of another makes a valley with it and stays
// in the one ring (the bungalow and its garage: "ignore the line between
// house and garage and make the roof full perimeter"). A NARROWER wing on
// another's END cannot: the wider wing's ridge is higher, its end is a
// gable wall standing over the narrower roof, and the narrower roof dies
// into that wall. So the ring comes apart there: the narrower wing is handed
// back to be raised on its own, flush against the rest, and the rest keeps
// its end and the rake that hangs off it.
//
// Read on the WALL ring, before any overhang: the attachment is a fact
// about the walls.
const ringFromCells = (xs, zs, has) => {
  const edges = [];
  const cols = xs.length - 1, rows = zs.length - 1;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    if (!has(i, j)) continue;
    const x0 = xs[i], x1 = xs[i + 1], z0 = zs[j], z1 = zs[j + 1];
    if (j === 0 || !has(i, j - 1)) edges.push([{ x: x0, z: z0 }, { x: x1, z: z0 }]);
    if (i === cols - 1 || !has(i + 1, j)) edges.push([{ x: x1, z: z0 }, { x: x1, z: z1 }]);
    if (j === rows - 1 || !has(i, j + 1)) edges.push([{ x: x1, z: z1 }, { x: x0, z: z1 }]);
    if (i === 0 || !has(i - 1, j)) edges.push([{ x: x0, z: z1 }, { x: x0, z: z0 }]);
  }
  const key = p => `${Math.round(p.x * 1e6)},${Math.round(p.z * 1e6)}`;
  const byStart = new Map();
  edges.forEach(e => { const k = key(e[0]); if (!byStart.has(k)) byStart.set(k, []); byStart.get(k).push(e); });
  const used = new Set();
  const loops = [];
  edges.forEach(first => {
    if (used.has(first)) return;
    const loop = [first[0]];
    let cur = first;
    for (let guard = 0; guard < edges.length + 1; guard++) {
      used.add(cur);
      const nexts = (byStart.get(key(cur[1])) || []).filter(e => !used.has(e));
      if (!nexts.length) break;
      // at a pinch, carry straight on before turning
      const dx = cur[1].x - cur[0].x, dz = cur[1].z - cur[0].z;
      nexts.sort((p, q) => {
        const sp = (p[1].x - p[0].x) * dx + (p[1].z - p[0].z) * dz;
        const sq = (q[1].x - q[0].x) * dx + (q[1].z - q[0].z) * dz;
        return sq - sp;
      });
      cur = nexts[0];
      if (key(cur[0]) === key(first[0])) break;
      loop.push(cur[0]);
    }
    // drop collinear points
    const out = loop.filter((p, i) => {
      const a = loop[(i + loop.length - 1) % loop.length], b = loop[(i + 1) % loop.length];
      return Math.abs((p.x - a.x) * (b.z - p.z) - (p.z - a.z) * (b.x - p.x)) > 1e-9;
    });
    if (out.length >= 4) loops.push(out);
  });
  const area = ring => Math.abs(ring.reduce((sum, p, i) => {
    const q = ring[(i + 1) % ring.length]; return sum + p.x * q.z - q.x * p.z;
  }, 0)) / 2;
  loops.sort((p, q) => area(q) - area(p));
  return loops[0] || null;
};

const roofEndAttachment = (points) => {
  const made = roofWingsOf(points);
  if (!made || made.wings.length < 2) return null;
  const { xs, zs, inside, wings } = made;
  const eps = 1e-6;
  const extent = (wing, axis) => {
    const lo = Math.min(...wing.rects.map(r => r[axis + '0']));
    const hi = Math.max(...wing.rects.map(r => r[axis + '1']));
    return [lo, hi];
  };
  for (let h = 0; h < wings.length; h++) {
    const host = wings[h];
    const axis = host.axis, other = axis === 'x' ? 'z' : 'x';
    const [lo, hi] = extent(host, axis);
    const [alo, ahi] = extent(host, other);
    for (let w = 0; w < wings.length; w++) {
      if (w === h) continue;
      const wing = wings[w];
      const [wlo, whi] = extent(wing, axis);
      const [blo, bhi] = extent(wing, other);
      // on the host's end line, and narrower across it
      const onEnd = Math.abs(wlo - hi) < eps || Math.abs(whi - lo) < eps;
      const narrower = (bhi - blo) < (ahi - alo) - 0.5 && blo >= alo - eps && bhi <= ahi + eps;
      if (!onEnd || !narrower) continue;
      // EVERYTHING BEYOND THE HOST GOES WITH THE WING: whatever hangs off
      // the wing is reached through it, and left behind it would be a
      // piece of roof touching nothing.
      const cellIn = (rects, i, j) => rects.some(rr =>
        xs[i] >= rr.x0 - eps && xs[i + 1] <= rr.x1 + eps && zs[j] >= rr.z0 - eps && zs[j + 1] <= rr.z1 + eps);
      const cols = xs.length - 1, rows = zs.length - 1;
      const off = inside.map(col => col.map(() => false));
      const stack = [];
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        if (inside[i][j] && cellIn(wing.rects, i, j)) { off[i][j] = true; stack.push([i, j]); }
      }
      while (stack.length) {
        const [i, j] = stack.pop();
        [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].forEach(([p, q]) => {
          if (p < 0 || q < 0 || p >= cols || q >= rows) return;
          if (!inside[p][q] || off[p][q] || cellIn(host.rects, p, q)) return;
          off[p][q] = true; stack.push([p, q]);
        });
      }
      const rest = ringFromCells(xs, zs, (i, j) => inside[i][j] && !off[i][j]);
      const wingRing = ringFromCells(xs, zs, (i, j) => off[i][j]);
      if (!rest || !wingRing) return null;
      return { wing: wingRing, rest };
    }
  }
  return null;
};

// ── A MAIN ROOF BESIDE A TALLER WALL: GABLE INTO IT, SHED AWAY FROM IT ────
//
// Movie, 17 Oct, on his MOD BILEVEL (scratchpad sample movie-roof-
// 20261017T0911): "the 2nd floor wall will be where the roof should be at
// highest point, but try to keep the roof lower by making the gable from the
// 2 closest sides (rather than 2 sides further from each other) so the peak
// won't be as high" ... "on main roof split the roof into 2 roofs -- front
// will be gabled away slope from 2nd floor, and back roof can be gabled at
// front to connect to back of 2nd floor and shed water to sides and hip at
// back" ... "will need the main roof to have a 'gable wall' ... where the
// lower green roof will meet the GABLE wall of the main roof".
//
// THE RING IS READ AS WINGS (roofWingsOf), the wings that carry straight on
// within a sliver of each other joined into one BLOCK -- his west block is
// 20 ft deep for half its length and 19 ft for the other half, because the
// garage wall it meets stands a foot off the house's own corner, and that
// foot is not two roofs. The PRIMARY block is the one touching the taller
// wall the most. Its touched side is its WALL SIDE, and that whole side is a
// gable: flush where the taller wall actually stands, a rake standing in
// open air everywhere else -- the gable wall. Its two flanks are eaves, so
// the ridge runs square INTO the taller wall and the water goes to the
// sides; its far end is an eave too, and the skeleton hips it. Any wing
// attached to the block on that wall side is an ARM in front of the gable
// wall and comes off as a roof of its own, flush against the block. An arm
// that touches the taller wall itself cannot gable (one flank is the block's
// gable wall), so it SHEDS away from the wall: eave on the side facing away,
// gables on the rest -- flush against the block and the wall, a rake on its
// open end. An arm touching no taller wall is handed back undecided, for the
// ordinary rules.
//
// NULL when nothing touches the wall for more than a sliver: the ordinary
// rules (roofEndAttachment, roofWingKinds) take the ring as before.
const roofAgainstWall = (points, wall, { sliverFt = SLIVER_FT } = {}) => {
  const made = roofWingsOf(points);
  const wallRing = (wall || []).map(pt => ({ x: pt.x, z: pt.z }));
  if (!made || wallRing.length < 3) return null;
  const { xs, zs, inside } = made;
  const wings = made.wings.map(wing => ({ rects: wing.rects.slice() }));
  const eps = 1e-6;
  const ext = (wing, axis) => [Math.min(...wing.rects.map(r => r[axis + '0'])), Math.max(...wing.rects.map(r => r[axis + '1']))];
  // ── WINGS THAT CARRY ON WITHIN A SLIVER OF EACH OTHER ARE ONE BLOCK ──
  let joined = true;
  while (joined) {
    joined = false;
    for (let a = 0; a < wings.length && !joined; a++) {
      for (let b = a + 1; b < wings.length && !joined; b++) {
        for (const axis of ['x', 'z']) {
          const other = axis === 'x' ? 'z' : 'x';
          const [alo, ahi] = ext(wings[a], axis), [blo, bhi] = ext(wings[b], axis);
          const [aw0, aw1] = ext(wings[a], other), [bw0, bw1] = ext(wings[b], other);
          const touch = Math.abs(ahi - blo) < eps || Math.abs(bhi - alo) < eps;
          const widthClose = Math.abs(aw0 - bw0) <= JOG_FT + eps && Math.abs(aw1 - bw1) <= JOG_FT + eps;
          if (touch && widthClose) {
            wings[a].rects.push(...wings[b].rects);
            wings.splice(b, 1);
            joined = true;
            break;
          }
        }
      }
    }
  }
  const cols = xs.length - 1, rows = zs.length - 1;
  const cellIn = (rects, i, j) => rects.some(r =>
    xs[i] >= r.x0 - eps && xs[i + 1] <= r.x1 + eps && zs[j] >= r.z0 - eps && zs[j + 1] <= r.z1 + eps);
  const wingAt = p => wings.findIndex(wing => wing.rects.some(r =>
    p.x > r.x0 - eps && p.x < r.x1 + eps && p.z > r.z0 - eps && p.z < r.z1 + eps));
  // ── A NARROWER WING ON A BLOCK'S END IS STILL A ROOF OF ITS OWN ──────
  //
  // roofEndAttachment's rule, read on the JOINED wings: his 16 Oct house
  // (proto/repro-movie-roof-wings.draft) has a stub standing on the main
  // block's end, "2 separate roofs with a gable on both", and that stays so
  // -- the wall rule below is read on what is left, not on the stub. Read
  // on the raw wings instead, his 17 Oct house's own west block split in
  // two at the foot of step, which is the reading this function exists to
  // replace. Everything beyond the host goes with the wing, as there.
  const endArms = new Set();
  const endArmCells = inside.map(col => col.map(() => false));
  {
    const extentOf = (wing, axis) => ext(wing, axis);
    for (let h = 0; h < wings.length; h++) {
      const host = wings[h];
      const axis = host.rects.length && (extentOf(host, 'x')[1] - extentOf(host, 'x')[0]) >= (extentOf(host, 'z')[1] - extentOf(host, 'z')[0]) ? 'x' : 'z';
      const other = axis === 'x' ? 'z' : 'x';
      const [lo, hi] = extentOf(host, axis);
      const [alo, ahi] = extentOf(host, other);
      for (let w = 0; w < wings.length; w++) {
        if (w === h || endArms.has(w) || endArms.has(h)) continue;
        const [wlo, whi] = extentOf(wings[w], axis);
        const [blo, bhi] = extentOf(wings[w], other);
        const onEnd = Math.abs(wlo - hi) < eps || Math.abs(whi - lo) < eps;
        const narrower = (bhi - blo) < (ahi - alo) - 0.5 && blo >= alo - eps && bhi <= ahi + eps;
        if (!onEnd || !narrower) continue;
        const stack = [];
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
          if (inside[i][j] && cellIn(wings[w].rects, i, j) && !endArmCells[i][j]) { endArmCells[i][j] = true; stack.push([i, j]); }
        }
        while (stack.length) {
          const [i, j] = stack.pop();
          [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].forEach(([p, q]) => {
            if (p < 0 || q < 0 || p >= cols || q >= rows) return;
            if (!inside[p][q] || endArmCells[p][q] || cellIn(host.rects, p, q)) return;
            endArmCells[p][q] = true; stack.push([p, q]);
          });
        }
        endArms.add(w);
        wings.forEach((wing, k) => {
          if (k === w || k === h || endArms.has(k)) return;
          if (wing.rects.every(r => endArmCells[xs.indexOf(r.x0)] && endArmCells[xs.indexOf(r.x0)][zs.indexOf(r.z0)])) endArms.add(k);
        });
      }
    }
  }
  const endArmRing = endArms.size ? ringFromCells(xs, zs, (i, j) => endArmCells[i][j]) : null;
  const liveWing = k => !endArms.has(k);
  // ── WHAT EACH SIDE OF A WING TOUCHES: the taller wall, another wing, air ─
  const STEP = 0.25;
  const sideOf = (wing, axis, end) => {
    const other = axis === 'x' ? 'z' : 'x';
    const out = end === 1 ? 1 : -1;
    const me = wings.indexOf(wing);
    let wallLen = 0;
    const sharedWith = new Map();
    const vs = [];
    // PER RECTANGLE, not per block: a block joined from two wings whose
    // sides stand a foot apart has that side at two coordinates, and the
    // probe has to leave from each.
    wing.rects.forEach(r => {
      const v = r[axis + (end === 1 ? '1' : '0')];
      const lo = r[other + '0'], hi = r[other + '1'];
      let own = false;
      for (let t = lo + STEP / 2; t < hi; t += STEP) {
        const p = { x: 0, z: 0 }; p[axis] = v + out * STEP; p[other] = t;
        const w = wingAt(p);
        if (w === me) continue;                                  // inside the block itself
        own = true;
        if (w >= 0) { sharedWith.set(w, (sharedWith.get(w) || 0) + STEP); continue; }
        if (ringInside(p, wallRing)) wallLen += STEP;
      }
      if (own) vs.push(v);
    });
    return { axis, end, vs, v: vs.length ? vs[0] : null, wallLen, sharedWith };
  };
  const sidesOf = wing => [sideOf(wing, 'x', 0), sideOf(wing, 'x', 1), sideOf(wing, 'z', 0), sideOf(wing, 'z', 1)];
  const info = wings.map(wing => {
    const sides = sidesOf(wing);
    const wallSide = sides.reduce((best, side) => (side.wallLen > (best ? best.wallLen : 0) ? side : best), null);
    return { wing, sides, wallSide, contact: sides.reduce((sum, side) => sum + side.wallLen, 0) };
  });
  let noWall = false;
  const primaryAt = info.reduce((best, item, k) => (liveWing(k) && item.contact > (best < 0 ? 0 : info[best].contact) + eps ? k : best), -1);
  const restRing = ringFromCells(xs, zs, (i, j) => inside[i][j] && !endArmCells[i][j]);
  if (primaryAt < 0 || !(info[primaryAt].wallSide.wallLen > sliverFt)) {
    // NO WALL TO GABLE INTO. With a stub on the block's end there is still
    // the end split to hand back, undecided, for the ordinary rules.
    if (!endArmRing || !restRing) return null;
    noWall = true;
  }
  const primary = noWall ? null : info[primaryAt];
  const wallSide = noWall ? null : primary.wallSide;
  // ARMS: wings attached to the primary on its wall side.
  const armsAt = noWall ? [] : [...wallSide.sharedWith.keys()].filter(liveWing);
  const armSet = new Set(armsAt);
  const primaryRing = noWall ? restRing : ringFromCells(xs, zs, (i, j) => inside[i][j] && !endArmCells[i][j]
    && wings.some((wing, k) => !armSet.has(k) && cellIn(wing.rects, i, j)));
  if (!primaryRing) return null;
  // ── EDGE KINDS, READ OFF A PIECE'S RING ──────────────────────────────
  // Along an edge, where does it stand: against the taller wall, against
  // another piece, or in open air? The edge is split where that changes,
  // so one wall-side edge can be flush for the room's run and a rake past
  // it. Each returned piece is { ring, flush, rake } with edge indices into
  // its own ring; `decided` says the kinds are this rule's.
  const probeInside = (ring, a, b, dist, test) => {
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    if (len < eps) return [];
    const nx = -dz / len, nz = dx / len;
    const mid = { x: (a.x + b.x) / 2 + nx * 0.01, z: (a.z + b.z) / 2 + nz * 0.01 };
    const sign = ringInside(mid, ring) ? -1 : 1;    // outward normal
    const ox = nx * sign, oz = nz * sign;
    const marks = [];
    const steps = Math.max(1, Math.round(len / STEP));
    for (let k = 0; k < steps; k++) {
      const t0 = k / steps, t1 = (k + 1) / steps;
      const p = { x: a.x + dx * (t0 + t1) / 2 + ox * dist, z: a.z + dz * (t0 + t1) / 2 + oz * dist };
      marks.push([t0, t1, test(p)]);
    }
    return marks;
  };
  const splitWhere = (ring, test) => {
    const out = [];
    const kinds = [];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const marks = probeInside(ring, a, b, STEP, test);
      const runs = [];
      marks.forEach(([t0, t1, hit]) => {
        const last = runs[runs.length - 1];
        if (last && last.hit === hit) last.t1 = t1; else runs.push({ t0, t1, hit });
      });
      if (!runs.length) runs.push({ t0: 0, t1: 1, hit: false });
      // A run shorter than a sliver joins its neighbour: a probe straddling
      // a corner is not a stretch of wall.
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      for (let k = runs.length - 1; k >= 0 && runs.length > 1; k--) {
        if ((runs[k].t1 - runs[k].t0) * len >= sliverFt / 2) continue;
        const into = k > 0 ? runs[k - 1] : runs[k + 1];
        into.t0 = Math.min(into.t0, runs[k].t0); into.t1 = Math.max(into.t1, runs[k].t1);
        runs.splice(k, 1);
      }
      runs.sort((p, q) => p.t0 - q.t0);
      runs.forEach(run => {
        const at = t => ({ x: Math.round((a.x + (b.x - a.x) * t) * 1e4) / 1e4, z: Math.round((a.z + (b.z - a.z) * t) * 1e4) / 1e4 });
        out.push(at(run.t0));
        kinds.push(run.hit);
      });
    });
    return { ring: out, hit: kinds };
  };
  const onWall = p => ringInside(p, wallRing);
  const pieces = [];
  // NO WALL TO GABLE INTO, only the stub to hand back: the block goes to
  // the ordinary rules undecided, the stub flush where it stands against it.
  if (noWall) {
    const split = splitWhere(endArmRing, p => ringInside(p, restRing));
    const flush = [];
    split.ring.forEach((a, i) => { if (split.hit[i]) flush.push(i); });
    return {
      pieces: [{ ring: restRing, flush: [], rake: [], decided: false, role: 'rest' },
        { ring: split.ring, flush, rake: [], decided: false, role: 'arm' }],
      notchBlock: true, gableWalls: [], wallSide: null,
    };
  }
  // THE PRIMARY: every edge on its wall side a gable, flush or rake; the
  // rest eaves. "The wall side" is the whole line of it, across the block
  // and anything carried on with it, within a sliver of the side's own
  // coordinate.
  {
    const axis = wallSide.axis, out = wallSide.end === 1 ? 1 : -1;
    const split = splitWhere(primaryRing, onWall);
    const flush = [], rake = [];
    split.ring.forEach((a, i) => {
      const b = split.ring[(i + 1) % split.ring.length];
      const along = Math.abs(a.z - b.z) < eps ? 'x' : 'z';
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const onSide = along !== axis && wallSide.vs.some(v => Math.abs(a[axis] - v) <= sliverFt + eps);
      if (onSide) {
        // the side faces the wall: its outward normal points `out`
        const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        const probe = { ...mid }; probe[axis] = mid[axis] + out * 0.01;
        if (ringInside(probe, split.ring)) return;        // faces the other way
        (split.hit[i] ? flush : rake).push(i);
        return;
      }
      // A CONNECTOR shorter than a sliver between two wall-side edges (the
      // foot the garage wall stands off the corner) is flush.
      if (along === axis && len < sliverFt + eps
        && wallSide.vs.some(v => Math.abs(a[axis] - v) <= sliverFt + eps)
        && wallSide.vs.some(v => Math.abs(b[axis] - v) <= sliverFt + eps)) flush.push(i);
    });
    pieces.push({ ring: split.ring, flush, rake, decided: true, role: 'block' });
  }
  // THE ARMS, each its own ring.
  armsAt.forEach(k => {
    const armRing = ringFromCells(xs, zs, (i, j) => inside[i][j] && cellIn(wings[k].rects, i, j));
    if (!armRing) return;
    const armInfo = info[k];
    const armWall = armInfo.wallSide && armInfo.wallSide.wallLen > sliverFt ? armInfo.wallSide : null;
    const inPrimary = p => ringInside(p, primaryRing);
    const split = splitWhere(armRing, p => inPrimary(p) || onWall(p));
    const flush = [], rake = [];
    if (!armWall) {
      split.ring.forEach((a, i) => { if (split.hit[i]) flush.push(i); });
      pieces.push({ ring: split.ring, flush, rake, decided: false, role: 'arm' });
      return;
    }
    // SHED: the side facing away from the taller wall is the eave.
    split.ring.forEach((a, i) => {
      const b = split.ring[(i + 1) % split.ring.length];
      if (split.hit[i]) { flush.push(i); return; }
      const along = Math.abs(a.z - b.z) < eps ? 'x' : 'z';
      const away = along !== armWall.axis && Math.abs(a[armWall.axis] - ext(wings[k], armWall.axis)[armWall.end === 1 ? 0 : 1]) <= eps;
      if (!away) rake.push(i);
    });
    pieces.push({ ring: split.ring, flush, rake, decided: true, role: 'shed' });
  });
  // DOES THE TALLER WALL REACH INTO THE BLOCK? A corner of it standing more
  // than a sliver inside the block's ring is a bite the block must be
  // notched round; a foot of overlap along the gable line is not.
  const segDist = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
  };
  const notchBlock = wallRing.some(p => ringInside(p, primaryRing)
    && Math.min(...primaryRing.map((a, i) => segDist(p, a, primaryRing[(i + 1) % primaryRing.length]))) > sliverFt);
  // THE GABLE WALL: where a shed arm stands against the block, in the arm's
  // own winding, so the build can raise a wall there.
  const gableWalls = [];
  pieces.slice(1).forEach(piece => {
    if (piece.role !== 'shed') return;
    piece.ring.forEach((a, i) => {
      if (!piece.flush.includes(i)) return;
      const b = piece.ring[(i + 1) % piece.ring.length];
      const marks = probeInside(piece.ring, a, b, STEP, q => ringInside(q, primaryRing));
      if (marks.length && marks.every(m => m[2])) gableWalls.push({ start: { ...a }, end: { ...b } });
    });
  });
  if (endArmRing) {
    const split = splitWhere(endArmRing, p => ringInside(p, primaryRing));
    const flush = [];
    split.ring.forEach((a, i) => { if (split.hit[i]) flush.push(i); });
    pieces.push({ ring: split.ring, flush, rake: [], decided: false, role: 'arm' });
  }
  return { pieces, notchBlock, gableWalls, wallSide: { axis: wallSide.axis, end: wallSide.end, at: wallSide.vs } };
};

// ── AN OFFSET THAT STEPS, NOT SLANTS, WHERE TWO COLLINEAR EDGES DIFFER ────
//
// The sister of garage-roofs.js cutRoof, with the kinds handed in per edge:
// a ring whose wall side is flush for the room's run and a rake past it has
// those two stretches on ONE line with two overhangs, and offsetOutlineVariable
// slants between them. This steps: the rake's corner goes out by its
// overhang, the flush edge stays, and the foot between them is a gable with
// no overhang. `kinds[i]` is 'gable' or 'eave' and `overhangs[i]` the
// distance for edge i (from ring[i] to ring[i+1]).
const offsetOutlineStepped = (ring, kinds, overhangs) => {
  const n = (ring || []).length;
  if (n < 3) return null;
  const d = ring.map((_, i) => Math.max(0, Number(overhangs[i]) || 0));
  const area = ring.reduce((sum, p, i) => { const q = ring[(i + 1) % n]; return sum + (p.x * q.z - q.x * p.z); }, 0);
  const sign = area > 0 ? 1 : -1;
  const lines = ring.map((a, i) => {
    const b = ring[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
    const nx = sign * uz, nz = -sign * ux;
    return { ax: a.x + nx * d[i], az: a.z + nz * d[i], ux, uz, nx, nz };
  });
  const out = [];
  ring.forEach((v, i) => {
    const prev = lines[(i + n - 1) % n], cur = lines[i];
    const cross = prev.ux * cur.uz - prev.uz * cur.ux;
    const kind = { gable: kinds[i] === 'gable', over: d[i] };
    if (Math.abs(cross) > 1e-9) {
      const t = ((cur.ax - prev.ax) * cur.uz - (cur.az - prev.az) * cur.ux) / cross;
      out.push({ p: { x: prev.ax + prev.ux * t, z: prev.az + prev.uz * t }, kind });
      return;
    }
    const dPrev = d[(i + n - 1) % n];
    if (Math.abs(dPrev - d[i]) < 1e-9) {
      out.push({ p: { x: v.x + cur.nx * d[i], z: v.z + cur.nz * d[i] }, kind });
      return;
    }
    out.push({ p: { x: v.x + cur.nx * dPrev, z: v.z + cur.nz * dPrev }, kind: { gable: true, over: 0 } });
    out.push({ p: { x: v.x + cur.nx * d[i], z: v.z + cur.nz * d[i] }, kind });
  });
  if (out.some(o => !Number.isFinite(o.p.x) || !Number.isFinite(o.p.z))) return null;
  return {
    points: out.map(o => o.p),
    edges: out.map(o => (o.kind.gable ? 'gable' : 'eave')),
    edgeOverhang: out.map(o => o.kind.over),
  };
};

// ── A GABLE WALL THAT STANDS OVER A LOWER ROOF (jb, 15 Nov 2026) ─────────
//
// "i think we should show the back gable wall on the roof plan maybe grey or
// dotted lines". Two gables on a stepped end: the small lower piece runs back
// over the jog-out to the big gable's wall, and that wall stands on it, under
// the big rake. The plan's inner line of a gable (its wall face, the ring
// pulled in by the edge's overhang) is solid where the wall stands on its
// own plate; where it stands over another roof's sheet it is a hidden wall
// and is drawn grey and dashed. Per edge, in the wall line's own parameter:
// the stretches whose middle lies inside another roof's ring.
const gableWallOverSpans = (roof, others, wallRing) => {
  const n = (roof && roof.points || []).length;
  const none = Array.from({ length: n }, () => []);
  if (!Array.isArray(wallRing) || wallRing.length !== n) return none;
  const rings = (others || []).filter(o => o && o !== roof && (o.points || []).length >= 3)
    .map(o => o.points.map(pt => ({ x: pt.x, z: pt.z })));
  if (!rings.length) return none;
  return wallRing.map((a, index) => {
    if (!isSolidEdge(roof.edges && roof.edges[index]) || roof.edges[index] !== 'gable') return [];
    const b = wallRing[(index + 1) % n];
    const dx = b.x - a.x, dz = b.z - a.z;
    if (Math.hypot(dx, dz) < 1e-6) return [];
    const ts = new Set([0, 1]);
    rings.forEach(ring => ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const ex = q.x - p.x, ez = q.z - p.z;
      const den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-12) return;
      const t = ((p.x - a.x) * ez - (p.z - a.z) * ex) / den;
      const u = ((p.x - a.x) * dz - (p.z - a.z) * dx) / den;
      if (t > 1e-6 && t < 1 - 1e-6 && u > -1e-6 && u < 1 + 1e-6) ts.add(Math.round(t * 1e6) / 1e6);
      // A ring corner ON the wall line (the tucked piece's back corners sit
      // exactly on it) cuts it too.
      const tc = ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz);
      const off = Math.abs((p.x - a.x) * dz - (p.z - a.z) * dx) / Math.hypot(dx, dz);
      if (off < 1e-4 && tc > 1e-6 && tc < 1 - 1e-6) ts.add(Math.round(tc * 1e6) / 1e6);
    }));
    const cuts = [...ts].sort((p, q) => p - q);
    // Toward the rake (outward of the wall): the side the overhang hangs on,
    // where a piece tucked against the wall lies.
    const len = Math.hypot(dx, dz);
    const ra = roof.points[index], rb = roof.points[(index + 1) % n];
    const rm = { x: (ra.x + rb.x) / 2, z: (ra.z + rb.z) / 2 };
    let nx = -dz / len, nz = dx / len;
    const wm = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    if ((rm.x - wm.x) * nx + (rm.z - wm.z) * nz < 0) { nx = -nx; nz = -nz; }
    const spans = [];
    for (let k = 0; k + 1 < cuts.length; k++) {
      const t0 = cuts[k], t1 = cuts[k + 1];
      if (t1 - t0 < 1e-6) continue;
      const mid = { x: a.x + dx * (t0 + t1) / 2 + nx * 0.02, z: a.z + dz * (t0 + t1) / 2 + nz * 0.02 };
      if (!rings.some(ring => ringInside(mid, ring))) continue;
      const last = spans[spans.length - 1];
      if (last && Math.abs(last[1] - t0) < 1e-6) last[1] = t1; else spans.push([t0, t1]);
    }
    return spans;
  });
};

// ── WHAT A ROOF'S EDGE DOES UNDER A HIGHER ROOF ────────────────────────────
//
// Movie, 16 Oct: "show it as dotted line (under the upper roof overhang)".
// The stub's roof runs back to the house wall; the house's gable rake hangs
// two feet out over it, and the plan shows the stub's edge under that rake
// dotted, the way anything under something else is drawn. Per edge, in edge
// parameter, like roofWeldSpans: the stretches that lie inside another
// roof's ring where that roof's surface is the higher one.
const ROOF_UNDER_TOL_FT = 0.05;

const roofHiddenSpans = (roof, others) => {
  const ring = ((roof && roof.points) || []).map(pt => ({ x: pt.x, z: pt.z }));
  const none = ring.map(() => []);
  if (ring.length < 3) return none;
  const plateOf = r => (Number.isFinite(Number(r && r.plateHeightFt)) ? Number(r.plateHeightFt) : null);
  const myPlate = plateOf(roof);
  const mates = (others || []).filter(other => other && other !== roof && (other.points || []).length >= 3
    && ((plateOf(other) === null) === (myPlate === null)))
    .map(other => ({ roof: other, ring: other.points.map(pt => ({ x: pt.x, z: pt.z })),
      faces: roofFaces(other, roofSkeleton(other)), plate: plateOf(other) || 0 }));
  if (!mates.length) return none;
  const mine = roofFaces(roof, roofSkeleton(roof));
  const myBase = myPlate || 0;
  const eps = 1e-9;
  const inwardOf = (a, b) => {
    const ex = b.x - a.x, ez = b.z - a.z, len = Math.hypot(ex, ez) || 1;
    const nx = -ez / len, nz = ex / len;
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    return ringInside({ x: mid.x + nx * 0.01, z: mid.z + nz * 0.01 }, ring) ? { x: nx, z: nz } : { x: -nx, z: -nz };
  };
  return ring.map((a, index) => {
    const b = ring[(index + 1) % ring.length];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return [];
    // cut the edge wherever a mate's ring crosses it
    const ts = new Set([0, 1]);
    mates.forEach(mate => mate.ring.forEach((p, i) => {
      const q = mate.ring[(i + 1) % mate.ring.length];
      const ex = q.x - p.x, ez = q.z - p.z;
      const den = dx * ez - dz * ex;
      if (Math.abs(den) < eps) return;
      const t = ((p.x - a.x) * ez - (p.z - a.z) * ex) / den;
      const u = ((p.x - a.x) * dz - (p.z - a.z) * dx) / den;
      if (t > 1e-6 && t < 1 - 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) ts.add(Math.round(t * 1e6) / 1e6);
    }));
    const cuts = [...ts].sort((p, q) => p - q);
    const spans = [];
    for (let k = 0; k + 1 < cuts.length; k++) {
      const t0 = cuts[k], t1 = cuts[k + 1];
      if (t1 - t0 < 1e-6) continue;
      // A HAIR INSIDE MY OWN RING. The sample sits on my edge, and a point
      // on a face's boundary belongs to no face, so read straight off the
      // edge my own height came back null and every edge under anything
      // read as hidden. The mate's ring the sample is strictly inside of
      // is not moved by a fiftieth of a foot.
      const in0 = inwardOf(a, b);
      const mid = { x: a.x + dx * (t0 + t1) / 2 + in0.x * 0.02, z: a.z + dz * (t0 + t1) / 2 + in0.z * 0.02 };
      const myRise = roofRiseAt(roof, mid, mine);
      const myHeight = myBase + (myRise === null ? 0 : myRise);
      const under = mates.some(mate => {
        if (!ringInside(mid, mate.ring)) return false;
        const rise = roofRiseAt(mate.roof, mid, mate.faces);
        if (rise === null) return false;
        return mate.plate + rise > myHeight + ROOF_UNDER_TOL_FT;
      });
      if (!under) continue;
      const last = spans[spans.length - 1];
      if (last && Math.abs(last[1] - t0) < 1e-6) last[1] = t1; else spans.push([t0, t1]);
    }
    return spans;
  });
};

// ── WHERE TWO SHEETS MEET IN ONE PLANE THERE IS NO LINE ──────────────────
//
// Movie, 24 Sep, on the 2 STOREY once the tie piece was built: *"your updated
// roof has an extra line in it, that should be all one connected roof"* --
// two shots marked in the same place, the E4 elevation and the ROOF PLAN.
//
// The elevation's half was answered in cut-view by `carriedOn`, which asks
// the other roofs for their height at a station and drops the edge where one
// agrees. THE PLAN CANNOT ASK THAT QUESTION THE SAME WAY: cut-view holds a
// wall stack and can turn a roof into an absolute elevation, and the plan
// painter holds roof records and nothing else. So the comparison here is
// `plateHeightFt` plus the face's own rise, which is the whole of a roof's
// height and is carried on the record -- no stack, no env, no page.
//
// MEASURED on proto/repro-tie-gable.draft, which is a real drive-thru build:
// the garage roof strokes its rear edge `(-6,20)->(22,20)` and the tie piece
// strokes `(22,20)->(16,20)`, so both draw z=20 across x 16..22. Each is the
// same 4/12 plane falling to the shared x=22 eave -- 0.667 ft of rise at
// x=20 on both of them, 2.0 ft at x=16. That stretch is INTERIOR to the one
// sheet they make and carries no line. x -6..16 is still real boundary, with
// the house roof beneath it on a different plate, and keeps its line.
//
// A DIFFERENT PLATE IS A DIFFERENT SHEET, and that is the whole guard against
// welding the garage to the house: #32 put the garage roof over the house on
// purpose, so the two overlap across twenty-two feet of z=20 and agree
// nowhere in height. The house roof's `plateHeightFt` is null (it rides its
// own stack) and the garage's is 8.09375, which parts them before any
// geometry runs.
//
// PER EDGE, IN EDGE PARAMETER, because a weld is usually PART of an edge --
// six feet of the garage's twenty-eight. Returned as the welded stretches
// rather than the drawn ones: welded is the fact about the building, and
// inverting it is the painter's business.
const ROOF_WELD_NUDGE_FT = 0.05;   // off the edge, into the neighbour's face
const ROOF_WELD_TOL_FT = 0.01;     // ~1/8"; two sheets agree or they do not

const roofWeldSpans = (roof, others) => {
  const ring = ((roof && roof.points) || []).map(pt => ({ x: pt.x, z: pt.z }));
  const none = ring.map(() => []);
  if (ring.length < 3) return none;
  const plateOf = r => (Number.isFinite(Number(r && r.plateHeightFt))
    ? Number(r.plateHeightFt) : null);
  const myPlate = plateOf(roof);
  const samePlate = plate => (plate === null || myPlate === null
    ? plate === myPlate : Math.abs(plate - myPlate) < 1e-6);
  const myPitch = roof.pitch || 4;
  const mates = (others || []).filter(other => other && other !== roof
    && ((other.points || []).length >= 3)
    && samePlate(plateOf(other))
    // The pitch is the CHEAP half of this test and not the deciding one: two
    // planes off one eave line at different pitches are parted by their
    // heights anywhere but at the eave, and at the eave the valley guard
    // parts them. It is here to spare a skeleton and its faces for a roof
    // that cannot match. The PLATE is the deciding half -- see below.
    && Math.abs((other.pitch || 4) - myPitch) < 1e-6)
    .map(other => ({
      roof: other,
      faces: roofFaces(other, roofSkeleton(other)),
      plate: plateOf(other) || 0,
    }));
  if (!mates.length) return none;
  const mine = roofFaces(roof, roofSkeleton(roof));
  const myBase = myPlate || 0;
  const inRing = p => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const pi = ring[i], pj = ring[j];
      if ((pi.z > p.z) !== (pj.z > p.z)
        && p.x < (pj.x - pi.x) * (p.z - pi.z) / (pj.z - pi.z) + pi.x) inside = !inside;
    }
    return inside;
  };
  return ring.map((a, index) => {
    const b = ring[(index + 1) % ring.length];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return [];
    // WHICH WAY IS OUT. The ring's winding is not promised -- a design may be
    // drawn either way round and offsetOutline preserves whatever it got --
    // so the normal is chosen by stepping off the midpoint and asking the
    // ring itself, exactly as cut-view's `outwardOf` does.
    let nx = -dz / len, nz = dx / len;
    if (inRing({ x: (a.x + b.x) / 2 + nx * ROOF_WELD_NUDGE_FT,
      z: (a.z + b.z) / 2 + nz * ROOF_WELD_NUDGE_FT })) { nx = -nx; nz = -nz; }
    // THE ANSWER ONLY CHANGES WHERE A NEIGHBOUR'S BOUNDARY CROSSES. Sampling
    // at a fixed step would be a coarse probe, and this file has been bitten
    // by one: five stations once agreed on a roof that a dense grid then put
    // five feet out. Between two consecutive crossings the classification is
    // constant, so the exact breakpoints are cheaper AND right, and the test
    // runs at the midpoint of each interval where no endpoint can be a
    // coin toss on a neighbour's boundary.
    const ts = [0, 1];
    mates.forEach(({ roof: other }) => {
      const q = other.points;
      for (let i = 0; i < q.length; i++) {
        const p1 = q[i], p2 = q[(i + 1) % q.length];
        const ex = p2.x - p1.x, ez = p2.z - p1.z;
        const den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) {
          // Parallel. It breaks this edge only where it lies ALONG it, and
          // then at its own two ends.
          [p1, p2].forEach(p => {
            if (Math.abs((p.x - a.x) * dz - (p.z - a.z) * dx) > 1e-6 * len) return;
            const t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / (len * len);
            if (t > 1e-9 && t < 1 - 1e-9) ts.push(t);
          });
          continue;
        }
        const t = ((p1.x - a.x) * ez - (p1.z - a.z) * ex) / den;
        const s = ((p1.x - a.x) * dz - (p1.z - a.z) * dx) / den;
        if (t > 1e-9 && t < 1 - 1e-9 && s > -1e-9 && s < 1 + 1e-9) ts.push(t);
      }
    });
    const cuts = [...new Set(ts.map(t => Math.round(t * 1e9) / 1e9))].sort((p, q) => p - q);
    const welds = [];
    for (let k = 0; k + 1 < cuts.length; k++) {
      const t = (cuts[k] + cuts[k + 1]) / 2;
      const on = { x: a.x + dx * t, z: a.z + dz * t };
      const out = { x: on.x + nx * ROOF_WELD_NUDGE_FT, z: on.z + nz * ROOF_WELD_NUDGE_FT };
      const inn = { x: on.x - nx * ROOF_WELD_NUDGE_FT, z: on.z - nz * ROOF_WELD_NUDGE_FT };
      // MY OWN PLANE, CARRIED PAST MY EDGE. `roofFaceRise` measures from the
      // eave's INFINITE line, so the face that owns this edge answers for a
      // point just outside it too -- which is the sheet's height where the
      // neighbour has to meet it. Comparing at the edge itself instead would
      // stand both probes on a boundary and let winding decide the answer.
      const face = mine.find(f => roofRiseAt({ points: f.points, pitch: myPitch },
        inn, [f]) !== null);
      if (!face) continue;
      const myElev = myBase + roofFaceRise(face, out, myPitch);
      // ── A CARRIED-ON SHEET, NOT A MIRRORED ONE ──────────────────────
      //
      // Height alone says yes to a VALLEY, and that took a mutation table to
      // see. `roofFaceRise` measures the ABSOLUTE distance from the eave
      // line, so my plane carried past my own eave turns back UPWARD at the
      // same rate a neighbour on the far side rises: two sheds falling into
      // a shared low line agree exactly, at every probe distance, and the
      // valley between them would be welded away. Probing twice does not
      // part them -- the mirror is exact.
      //
      // WHICH SIDE OF THE EAVE, then. A sheet that really carries mine on
      // lies on the SAME side of my face's eave line as my own roof does:
      // the tie piece and the garage stub both fall to x=22 from x<22. Two
      // roofs meeting AT an eave are a valley and keep their line.
      const sideOf = pt => (pt.x - face.eave.a.x) * (face.eave.b.z - face.eave.a.z)
        - (pt.z - face.eave.a.z) * (face.eave.b.x - face.eave.a.x);
      if (sideOf(inn) * sideOf(out) <= 1e-12) continue;
      const welded = mates.some(mate => {
        const rise = roofRiseAt(mate.roof, out, mate.faces);
        return rise !== null && Math.abs(mate.plate + rise - myElev) < ROOF_WELD_TOL_FT;
      });
      if (!welded) continue;
      // COALESCE. The cuts include every neighbour's crossing, welded or not
      // -- the house's own wall line splits the garage's welded run at x=18
      // on the repro -- and two touching welds are one weld.
      const last = welds[welds.length - 1];
      if (last && Math.abs(last[1] - cuts[k]) < 1e-9) last[1] = cuts[k + 1];
      else welds.push([cuts[k], cuts[k + 1]]);
    }
    return welds;
  });
};

// Exact section profile: the cut segment clipped to each face, crossing
// points lifted by that face's plane. Returns u-sorted breakpoints only —
// straight lines between them at any cut angle.
const roofProfile = (roof, faces, cutA, cutB, axis) => {
  const pitch = roof.pitch || 4;
  const dx = cutB.x - cutA.x, dz = cutB.z - cutA.z;
  const pieces = [];
  faces.forEach(face => {
    const ts = [0, 1];
    const poly = face.points;
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i], p2 = poly[(i + 1) % poly.length];
      const ex = p2.x - p1.x, ez = p2.z - p1.z;
      const den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-6) continue;
      const t = ((p1.x - cutA.x) * ez - (p1.z - cutA.z) * ex) / den;
      const s = ((p1.x - cutA.x) * dz - (p1.z - cutA.z) * dx) / den;
      if (t > -1e-6 && t < 1 + 1e-6 && s > -1e-6 && s < 1 + 1e-6) ts.push(Math.min(1, Math.max(0, t)));
    }
    ts.sort((a, b) => a - b);
    const inside = p => {
      let inPoly = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const pi = poly[i], pj = poly[j];
        if ((pi.z > p.z) !== (pj.z > p.z)
          && p.x < (pj.x - pi.x) * (p.z - pi.z) / (pj.z - pi.z) + pi.x) inPoly = !inPoly;
      }
      return inPoly;
    };
    for (let i = 0; i < ts.length - 1; i++) {
      const t0 = ts[i], t1 = ts[i + 1];
      if (t1 - t0 < 1e-6) continue;
      const mid = { x: cutA.x + dx * (t0 + t1) / 2, z: cutA.z + dz * (t0 + t1) / 2 };
      if (!inside(mid)) continue;
      const p0 = { x: cutA.x + dx * t0, z: cutA.z + dz * t0 };
      const p1 = { x: cutA.x + dx * t1, z: cutA.z + dz * t1 };
      pieces.push({
        u0: p0.x * axis.x + p0.z * axis.z, rise0: roofFaceRise(face, p0, pitch),
        u1: p1.x * axis.x + p1.z * axis.z, rise1: roofFaceRise(face, p1, pitch),
      });
    }
  });
  pieces.sort((a, b) => Math.min(a.u0, a.u1) - Math.min(b.u0, b.u1));
  const points = [];
  pieces.forEach(piece => {
    const lo = piece.u0 <= piece.u1
      ? [{ u: piece.u0, rise: piece.rise0 }, { u: piece.u1, rise: piece.rise1 }]
      : [{ u: piece.u1, rise: piece.rise1 }, { u: piece.u0, rise: piece.rise0 }];
    lo.forEach(pt => {
      const last = points[points.length - 1];
      if (last && Math.abs(last.u - pt.u) < 1e-4 && Math.abs(last.rise - pt.rise) < 1e-4) return;
      points.push(pt);
    });
  });
  return points;
};


  // Upper envelope across several roofs' profiles: piecewise-linear max over
  // the union of breakpoints PLUS pairwise segment crossings — an envelope
  // vertexes where one roof passes another, not only at either one's kinks.
  const profileEnvelope = (profiles) => {
    // Event u-values stay EXACT (audit C6). Rounding them for de-duplication
    // moved each by up to 5e-6, five times the containment tolerance below,
    // so a profile's own endpoint could fall outside the segment it came
    // from — valueAt returned null, the point dropped, and a section with
    // fewer than two lit samples drew no roof at all. Near-equal events are
    // merged after sorting instead, which keeps the surviving value one the
    // profile really contains.
    //
    // The envelope-keeps-every-point guarantee holds for STRICTLY INCREASING
    // profiles, which is what roofProfile produces (sections draw fascia
    // drops themselves, so vertical steps never enter a profile). A profile
    // carrying two points at the same u would lose one to this merge.
    const EVENT_MERGE_EPS = 1e-9;
    const events = profiles.flat().map(p => p.u);
    const segs = profiles.map(profile => {
      const list = [];
      for (let i = 0; i < profile.length - 1; i++) list.push([profile[i], profile[i + 1]]);
      return list;
    });
    for (let a = 0; a < segs.length; a++) for (let b = a + 1; b < segs.length; b++) {
      segs[a].forEach(([p1, p2]) => segs[b].forEach(([q1, q2]) => {
        const lo = Math.max(p1.u, q1.u), hi = Math.min(p2.u, q2.u);
        if (hi - lo < 1e-9) return;
        const mP = (p2.rise - p1.rise) / (p2.u - p1.u), mQ = (q2.rise - q1.rise) / (q2.u - q1.u);
        if (Math.abs(mP - mQ) < 1e-12) return;
        const u = (q1.rise - mQ * q1.u - p1.rise + mP * p1.u) / (mP - mQ);
        if (u > lo + 1e-9 && u < hi - 1e-9) events.push(u);
      }));
    }
    const sorted = events.sort((x, y) => x - y)
      .filter((u, index, list) => index === 0 || u - list[index - 1] > EVENT_MERGE_EPS);
    const valueAt = (profile, u) => {
      for (let i = 0; i < profile.length - 1; i++) {
        const a = profile[i], b = profile[i + 1];
        if (u >= a.u - 1e-6 && u <= b.u + 1e-6 && b.u - a.u > 1e-9) {
          return a.rise + (b.rise - a.rise) * (u - a.u) / (b.u - a.u);
        }
      }
      return null;
    };
    // ── A ROOF THAT ENDS OVER ANOTHER IS A STEP, NOT A SLOPE ─────────────
    //
    // Movie, 1 Oct, on a section through a two-storey and its attached
    // garage: "the garage roof looks funny". The house roof ends at its eave,
    // 17'-2" up, two feet past the garage's gable; the garage roof runs on
    // below it at 13'-3". Sampled only by its VALUE at each event, the
    // envelope joined the house eave straight to the garage ridge's far end --
    // and both stretches are 4/12, so the house roof read as one long slope
    // running down over the garage to its far wall.
    //
    // So each event is asked from BOTH SIDES. Where the left and right
    // envelopes disagree, the event becomes a step: the left value, a break
    // (`rise: null`), then the right value. The break says which side carries
    // the eave: dropping onto a lower roof, the upper one ends at its fascia
    // and the lower one simply carries on (`resume`); climbing onto a higher
    // one, the lower roof runs in under an eave and draws no fascia of its
    // own (`noDrop`). And where NO profile covers one side -- open sky between
    // a house and a detached garage -- the line breaks there too, instead of
    // bridging the yard.
    const sideAt = (profile, u, side) => {
      for (let i = 0; i < profile.length - 1; i++) {
        const a = profile[i], b = profile[i + 1];
        if (b.u - a.u <= 1e-9) continue;
        const covers = side < 0
          ? (u > a.u + 1e-9 && u <= b.u + 1e-6)
          : (u >= a.u - 1e-6 && u < b.u - 1e-9);
        if (covers) return a.rise + (b.rise - a.rise) * (u - a.u) / (b.u - a.u);
      }
      return null;
    };
    const maxAt = (u, side) => {
      let best = null;
      profiles.forEach(profile => {
        const v = side ? sideAt(profile, u, side) : valueAt(profile, u);
        if (v != null && (best === null || v > best)) best = v;
      });
      return best;
    };
    const out = [];
    sorted.forEach((u, index) => {
      const left = index === 0 ? null : maxAt(u, -1);
      const right = index === sorted.length - 1 ? null : maxAt(u, 1);
      if (left != null && right != null && Math.abs(left - right) < 1e-6) {
        out.push({ u, rise: Math.max(left, right) });
        return;
      }
      if (left == null && right == null) {
        const at = maxAt(u, 0);
        if (at != null) out.push({ u, rise: at });
        return;
      }
      if (left != null) out.push({ u, rise: left });
      if (left != null && right != null) {
        out.push(left > right
          ? { u, rise: null }
          : { u, rise: null, noDrop: true });
        out.push(left > right ? { u, rise: right, resume: true } : { u, rise: right });
        return;
      }
      if (left != null) { out.push({ u, rise: null }); return; }
      out.push({ u, rise: right });
    });
    // A trailing break carries nothing the painter needs.
    while (out.length && out[out.length - 1].rise == null) out.pop();
    return out;
  };

  // ─── Where walls meet ─────────────────────────────────────────────────────
  // Groups wall endpoints by the SHARED POINT OBJECT and classifies each
  // vertex, returning a Map the wall painter reads to decide whether an end is
  // mitred, clipped, continued or capped. Identity, not proximity: two walls
  // at the same coordinate with separate point objects are not joined, which
  // is what keeps a garage wall from splicing into a coincident house wall.
  //
  // The four kinds it emits are miter, tee, continuation and multi. It never
  // emits `none` -- the painter honours that defensively, but nothing produces
  // it. See DEFINITIONS, JOIN.
  //
  // Lifted verbatim out of MODEL.dc.html's _wallJoins, which was already pure:
  // its only component reference was a default argument every caller overrode.
  //
  // THIS IS HALF OF WHAT THE NEW PAGE NEEDS, NOT ALL OF IT. MODEL.html passes
  // joins = null today, so every corner on it is a butt joint -- but sharing
  // this function does not by itself fix that. Identity is the key, and
  // MODEL.html builds its walls straight off parsed JSON, which restores
  // VALUES rather than references: its two walls at a shared corner hold
  // separate point objects, so this classifier finds no join and returns an
  // empty Map. Measured, not assumed. The other half is a vertex pool -- the
  // old page's _mergeVertex, which hands back ONE vector per corner -- and
  // until that moves too, the new page has nothing to pass here.
  function wallJoins(walls) {
    const endpointGroups = new Map();
    const add = (seg, pt, at) => {
      if (!endpointGroups.has(pt)) endpointGroups.set(pt, []);
      endpointGroups.get(pt).push({ seg, at });
    };
    walls.forEach(w => {
      add(w, w.start, 'start');
      add(w, w.end, 'end');
    });
    const joins = new Map();
    const outward = entry => {
      const vertex = entry.at === 'start' ? entry.seg.start : entry.seg.end;
      const other = entry.at === 'start' ? entry.seg.end : entry.seg.start;
      const dx = other.x - vertex.x, dz = other.z - vertex.z;
      const len = Math.sqrt(dx * dx + dz * dz);
      return len < 0.001 ? null : { x: dx / len, z: dz / len };
    };
    for (const [vertex, entries] of endpointGroups) {
      if (entries.length === 2) {
        const a = outward(entries[0]), b = outward(entries[1]);
        if (a && b) {
          if (Math.abs(a.x * b.z - a.z * b.x) > 0.001) {
            joins.set(vertex, { type: 'miter', entries });
          } else if (a.x * b.x + a.z * b.z < -0.995) {
            joins.set(vertex, { type: 'continuation', entries });
          }
        }
        continue;
      }
      if (entries.length === 3) {
        let hostPair = null;
        let strongestOpposition = -1;
        for (let i = 0; i < entries.length; i++) {
          for (let j = i + 1; j < entries.length; j++) {
            const a = outward(entries[i]), b = outward(entries[j]);
            if (!a || !b) continue;
            const opposition = -(a.x * b.x + a.z * b.z);
            if (opposition > strongestOpposition) {
              strongestOpposition = opposition;
              hostPair = [entries[i], entries[j]];
            }
          }
        }
        if (hostPair && strongestOpposition > 0.995) {
          joins.set(vertex, {
            type: 'tee',
            host: hostPair,
            stem: entries.find(entry => !hostPair.includes(entry)),
          });
        }
        continue;
      }
      if (entries.length >= 4) {
        // A cross or multi-stem node has no unambiguous two-wall miter. Keep
        // every arm open to the shared vertex rather than drawing cap lines
        // through it; the existing fill pass still draws every assembly.
        joins.set(vertex, { type: 'multi', entries });
      }
    }
    return joins;
  }

  // ── WALLS THAT MEET MID-SPAN, SPLIT FOR THE DRAWING ONLY ─────────────────
  //
  // Movie, 5 Oct: "TRIM interior walls against other INTERIOR and EXTERIOR
  // walls, and when the trim happens i'd like the walls to 'meld' together"
  // -- "2 interior wall that cross or meet at corner should meld".
  //
  // wallJoins only sees walls that SHARE a corner object. A partition ending
  // on the middle of another wall (a T), or two walls crossing (an X), share
  // none, so the T drew its end cap and the X drew all eight face lines
  // through each other. This hands the painter PIECES instead: each wall cut
  // where another wall's end lands on its centreline (cut AT that end's own
  // point object, so the three meet as a tee) and where two centrelines cross
  // inside both (cut at one new shared point, so the four meet as a multi).
  // The records are not touched -- openings, selection and the saved file all
  // keep reading the real walls -- and a piece carries `meldOf`, its wall.
  //
  // ONLY WALLS OF ONE POOL MELD: the pool key is (level, view, body) on the
  // pooled corner, so a garage wall crossing a house wall stays as it was,
  // the same rule wallJoins keeps by identity.
  // ENDS IN THE SAME PLACE ARE ONE CORNER, FOR THE DRAWING (Movie, 28 Oct:
  // "the ext / inside suite wall (hallway wall) where the door jogs in the
  // wall doesn't connect properly on the inside and outside corners doesn't
  // meld" -- "even if they aren't connected but in the same location, they
  // should meld"). wallJoins keys on the corner OBJECT, so two walls whose
  // ends merely coincide drew as two boxes. These are copies of the walls
  // with every end within a hair of another (same body) handed ONE point,
  // so the corner mitres; the records are not touched.
  const SAME_END_FT = 0.005;
  // WALLS SET OFF THEIR LINE DO NOT JOIN WALLS ON IT (OFFSET, jb 16 Nov
  // 2026). A basement's insulated wall traced on the foundation line and
  // pushed 8" in shares its corner points with the concrete, but its body is
  // nowhere near the concrete's: classified together, the four walls at a
  // corner make a cross and every end runs square to the line. So before the
  // joins are classified, a wall whose offset (wall-types.js
  // wallLineShiftFt) differs from the first wall at a corner point is given
  // its own copy of that point, shared only with walls of the same offset.
  // Walls of one offset still mitre among themselves.
  function offsetApart(walls) {
    const WT = typeof window !== 'undefined' ? window.DraftWallTypes : null;
    if (!WT || !WT.wallLineShiftFt) return walls;
    const keyOf = w => Math.round(WT.wallOffsetFt(w) * 1920) / 1920;
    if (!(walls || []).some(w => w && keyOf(w))) return walls;
    const firstKey = new Map(); // point object -> offset of its first wall
    const copies = new Map();   // point object -> Map(offset -> copy)
    const own = (pt, k) => {
      if (!pt) return pt;
      if (!firstKey.has(pt)) { firstKey.set(pt, k); return pt; }
      if (firstKey.get(pt) === k) return pt;
      if (!copies.has(pt)) copies.set(pt, new Map());
      const byKey = copies.get(pt);
      if (!byKey.has(k)) byKey.set(k, { ...pt });
      return byKey.get(k);
    };
    return walls.map(w => {
      if (!w || !w.start || !w.end) return w;
      const k = keyOf(w);
      const start = own(w.start, k), end = own(w.end, k);
      return start === w.start && end === w.end ? w : { ...w, start, end, meldOf: w.meldOf || w };
    });
  }

  function sharedEnds(walls) {
    const seen = [];
    const canon = (pt, body) => {
      const hit = seen.find(v => v.body === body
        && Math.abs(v.pt.x - pt.x) < SAME_END_FT && Math.abs(v.pt.z - pt.z) < SAME_END_FT);
      if (hit) return hit.pt;
      seen.push({ pt, body });
      return pt;
    };
    return (walls || []).map(w => {
      if (!w || !w.start || !w.end) return w;
      const body = w.body || 'house';
      const start = canon(w.start, body), end = canon(w.end, body);
      return start === w.start && end === w.end ? w : { ...w, start, end, meldOf: w.meldOf || w };
    });
  }

  function meldPieces(walls) {
    const EPS = 1e-6, NEAR = 1e-3;
    // The pooled corner's key where there is one; the wall's own fields where
    // a page did not pool (a LAYOUT sheet), so a garage still keeps to itself.
    const keyOf = w => [w.start?._draftLevelId ?? w.levelId,
      w.start?._draftViewId ?? (w.view || 'plan'),
      w.start?._draftBody ?? (w.body || 'house')].join('|');
    const live = walls.filter(w => w && w.start && w.end
      && Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z) > NEAR);
    const cuts = new Map(live.map(w => [w, []]));
    const crossPoints = [];
    const sharedCross = (x, z, like) => {
      const found = crossPoints.find(p => Math.abs(p.x - x) < NEAR && Math.abs(p.z - z) < NEAR);
      if (found) return found;
      const p = { x, y: Number.isFinite(like.y) ? like.y : 0, z,
        _draftLevelId: like._draftLevelId, _draftViewId: like._draftViewId, _draftBody: like._draftBody };
      crossPoints.push(p);
      return p;
    };
    const along = (w, p) => {
      const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z;
      const len2 = dx * dx + dz * dz;
      const t = ((p.x - w.start.x) * dx + (p.z - w.start.z) * dz) / len2;
      const off = Math.abs((p.x - w.start.x) * dz - (p.z - w.start.z) * dx) / Math.sqrt(len2);
      return { t, off };
    };
    for (let i = 0; i < live.length; i++) {
      for (let j = 0; j < live.length; j++) {
        if (i === j) continue;
        const a = live[i], b = live[j];
        if (keyOf(a) !== keyOf(b)) continue;
        // A TEE: b ends on a's centreline, inside a.
        [b.start, b.end].forEach(p => {
          if (p === a.start || p === a.end) return;
          const { t, off } = along(a, p);
          const len = Math.hypot(a.end.x - a.start.x, a.end.z - a.start.z);
          if (off < NEAR && t * len > NEAR && (1 - t) * len > NEAR) cuts.get(a).push({ t, p });
        });
        // AN X: the centrelines cross inside both. Once per pair.
        if (j < i) continue;
        const r = { x: a.end.x - a.start.x, z: a.end.z - a.start.z };
        const s = { x: b.end.x - b.start.x, z: b.end.z - b.start.z };
        const den = r.x * s.z - r.z * s.x;
        if (Math.abs(den) < EPS) continue;
        const qp = { x: b.start.x - a.start.x, z: b.start.z - a.start.z };
        const t = (qp.x * s.z - qp.z * s.x) / den;
        const u = (qp.x * r.z - qp.z * r.x) / den;
        const la = Math.hypot(r.x, r.z), lb = Math.hypot(s.x, s.z);
        if (t * la <= NEAR || (1 - t) * la <= NEAR || u * lb <= NEAR || (1 - u) * lb <= NEAR) continue;
        const p = sharedCross(a.start.x + r.x * t, a.start.z + r.z * t, a.start);
        cuts.get(a).push({ t, p });
        cuts.get(b).push({ t: u, p });
      }
    }
    const pieces = [];
    live.forEach(w => {
      const list = cuts.get(w).sort((m, n) => m.t - n.t)
        .filter((c, k, all) => k === 0 || c.t - all[k - 1].t > EPS);
      if (!list.length) { pieces.push(w); return; }
      let from = w.start;
      list.forEach(c => { pieces.push({ ...w, start: from, end: c.p, meldOf: w }); from = c.p; });
      pieces.push({ ...w, start: from, end: w.end, meldOf: w });
    });
    return pieces;
  }

  // THE OTHER HALF OF wallJoins, and the reason it could not mitre on the new
  // page. wallJoins keys endpoints by OBJECT IDENTITY; JSON restores values,
  // not references, so a drawing read back off disk has a separate point
  // object at every corner and the classifier finds nothing. This rebuilds the
  // identity, which is what MODEL.dc.html's load path calls "restoring
  // reference equality at shared corners instead of merely restoring values".
  //
  // THE KEY IS (levelId, viewId, body), NOT THE COORDINATE. Two walls may sit
  // on the same point and still be different buildings -- that is what keeps a
  // garage wall from splicing into a coincident house wall, and it is why the
  // body argument matters more than it looks. Pass the body through; do not
  // collapse it to a known set on the way in. An unrecognised body pools
  // separately, which is the safe direction: the walls stay butt-jointed
  // rather than joining something they are not part of.
  //
  // Lifted from MODEL.dc.html's _mergeVertex with two deliberate differences.
  // It builds a plain object rather than a THREE.Vector3, because nothing here
  // needs a vector and the new page loads no three.js; and it stores the body
  // on every vertex instead of only on non-house ones, because the original's
  // `(v._draftBody || 'house') === body` dance saves a field and costs a
  // reader. y is carried but not used by anything downstream -- wallJoins
  // reads x and z, and a plan projection drops y -- so it is not the pool's
  // job to know a level's elevation.
  function mergeVertex(pool, pt, levelId, viewId, body = 'house') {
    const THRESH = 0.001;   // snapped points are exact; this is for float dust
    for (const v of pool) {
      if (v._draftLevelId === levelId
        && v._draftViewId === viewId
        && v._draftBody === body
        && Math.abs(v.x - pt.x) < THRESH
        && Math.abs(v.z - pt.z) < THRESH) return v;
    }
    const v = {
      x: pt.x,
      y: Number.isFinite(pt.y) ? pt.y : 0,
      z: pt.z,
      _draftLevelId: levelId,
      _draftViewId: viewId,
      _draftBody: body,
    };
    pool.push(v);
    return v;
  }

  // THE THREE OUTLINE ACCESSORS, LIFTED VERBATIM FROM MODEL.dc.html.
  //
  // drawOutlines2D has been in render-2d.js since the painters moved, and no
  // page but MODEL.dc.html could call it -- not because of the painter, but
  // because three of its env keys resolved to `this._` methods on the model.
  // That is the distinction the tier spec draws: a painter that moved house
  // without changing address. These are the address.
  //
  // All three are pure -- no `this`, no module state, no canvas -- which is
  // why the lift is a copy rather than a rewrite. Nothing is "improved" on
  // the way across: a silent behaviour change here would show up as a
  // mis-drawn arc on one page and not the other, which is the most expensive
  // kind of difference to find. The names lose their underscore to match this
  // file; the bodies are byte-for-byte what MODEL.dc.html ran.
  //
  // geometry-2d.js rather than a new module on purpose: wall-joins-harness.js
  // source-loads this file and mutates it, so anything landing here is already
  // inside a mutation engine. A new file would be a new file with no coverage.

  // Outline segments are keyed to their starting point: points[index] carries
  // the bulge of the edge running to the next point (wrapping at the close).
  // An OPEN outline (attached garage) has no closing segment: the last point
  // has no outgoing edge, so it owns one fewer segment than it has points.
  function outlineSegment(outline, index) {
    const points = outline.points;
    const start = points[index];
    const end = outline.open === true ? (points[index + 1] || start) : points[(index + 1) % points.length];
    return { start, end, bulge: start.bulge || 0 };
  }

  function outlineSegmentCount(outline) {
    return outline.open === true ? outline.points.length - 1 : outline.points.length;
  }

  // Arc segments are quadratic curves: the control point sits at the segment
  // midpoint, offset along the left normal by the line's bulge (in feet).
  function lineControlPoint(seg) {
    const bulge = seg.bulge || 0;
    const dx = seg.end.x - seg.start.x, dz = seg.end.z - seg.start.z;
    const len = Math.hypot(dx, dz) || 1;
    return {
      x: (seg.start.x + seg.end.x) / 2 + (-dz / len) * bulge,
      y: ((seg.start.y || 0) + (seg.end.y || 0)) / 2,
      z: (seg.start.z + seg.end.z) / 2 + (dx / len) * bulge,
    };
  }

  // ─── A BULGED SEGMENT IS A CIRCULAR ARC (jb, 11 Nov: "so i could includ
  // and ARC in a series of lines") ───────────────────────────────────────
  //
  // THE SAME NUMBER, A TRUER CURVE. `bulge` has always put the segment's
  // middle at mid + leftNormal × bulge/2 (the quadratic's control point stood
  // twice that out, and a quadratic passes halfway to its control). That
  // middle is kept to the inch, and the curve through it is now the circle
  // through start, middle and end rather than a parabola. For the bends
  // drawn before today -- FILLET's rounded corners, a DXF's arcs cut into
  // pieces of 45° or less -- the two are the same to a hair; for a half
  // circle, which a parabola cannot be, this is the difference between a
  // circle and a bullet. So ONE field describes every bend, old and new, and
  // every reader below agrees on it.
  //
  // lineArc(seg) -> null for a straight segment, else the circle: centre
  // {x, z}, radius r, the arc's middle `mid`, the signed sweep in x/z
  // (negative when the bend is to the LEFT of travel -- the side a bulge > 0
  // names, which is a clockwise turn with z up), and the unit tangents at
  // each end, in the direction of travel.
  const ARC_MIN_SAGITTA_FT = 1e-6;
  function lineArc(seg) {
    const s = (seg.bulge || 0) / 2;
    if (Math.abs(s) < ARC_MIN_SAGITTA_FT) return null;
    const dx = seg.end.x - seg.start.x, dz = seg.end.z - seg.start.z;
    const L = Math.hypot(dx, dz);
    if (L < 1e-9) return null;
    const nx = -dz / L, nz = dx / L;
    const mx = (seg.start.x + seg.end.x) / 2, mz = (seg.start.z + seg.end.z) / 2;
    const r = (L * L / 4 + s * s) / (2 * Math.abs(s));
    const side = s > 0 ? 1 : -1;
    const cx = mx + nx * (s - side * r), cz = mz + nz * (s - side * r);
    // The sweep: twice the half-angle the chord subtends; past a half
    // circle (|s| > L/2) the arc is the long way round.
    const sweep = -side * 2 * Math.atan2(L / 2, r - Math.abs(s));
    const tangent = (px, pz) => {
      const vx = px - cx, vz = pz - cz, vl = Math.hypot(vx, vz) || 1;
      return side > 0 ? { x: vz / vl, z: -vx / vl } : { x: -vz / vl, z: vx / vl };
    };
    return {
      cx, cz, r, sweep, side,
      mid: { x: mx + nx * s, y: ((seg.start.y || 0) + (seg.end.y || 0)) / 2, z: mz + nz * s },
      tangentStart: tangent(seg.start.x, seg.start.z),
      tangentEnd: tangent(seg.end.x, seg.end.z),
      length: r * Math.abs(sweep),
    };
  }
  // THE BULGE THAT LEAVES `start` ALONG UNIT TANGENT `u` AND ARRIVES AT
  // `end`: the tangent-continuous arc a run draws after a straight piece
  // (AutoCAD's PLINE Arc). Pointing straight along the tangent is a straight
  // piece, so 0.
  function bulgeForTangent(start, end, u) {
    const cx = end.x - start.x, cz = end.z - start.z;
    const L = Math.hypot(cx, cz);
    if (L < 1e-9 || !u) return 0;
    const ul = Math.hypot(u.x, u.z) || 1;
    const ux = u.x / ul, uz = u.z / ul;
    const dot = Math.max(-1, Math.min(1, (ux * cx + uz * cz) / L));
    const phi = Math.acos(dot);
    if (phi < 1e-6) return 0;
    // The arc bends to the side the tangent leans to.
    const nDotU = (-cz * ux + cx * uz) / L;
    if (Math.abs(nDotU) < 1e-9) return 0;
    // Past 170° the chord-to-sagitta ratio runs away; the arc is held there.
    const half = Math.min(phi, Math.PI * 170 / 180) / 2;
    const s = (L / 2) * Math.tan(half);
    return 2 * s * (nDotU > 0 ? 1 : -1);
  }
  // THE BULGE OF THE ARC FROM `start` TO `end` THROUGH `p` (a 3-point arc):
  // the circle through the three, bending to p's side. Three in a line is a
  // straight piece, so 0.
  function bulgeThrough(start, end, p) {
    const ax = start.x, az = start.z, bx = end.x, bz = end.z, px = p.x, pz = p.z;
    const d = 2 * (ax * (bz - pz) + bx * (pz - az) + px * (az - bz));
    const cx0 = bx - ax, cz0 = bz - az, L = Math.hypot(cx0, cz0);
    if (L < 1e-9 || Math.abs(d) < 1e-9) return 0;
    const a2 = ax * ax + az * az, b2 = bx * bx + bz * bz, p2 = px * px + pz * pz;
    const ux = (a2 * (bz - pz) + b2 * (pz - az) + p2 * (az - bz)) / d;
    const uz = (a2 * (px - bx) + b2 * (ax - px) + p2 * (bx - ax)) / d;
    const r = Math.hypot(ux - ax, uz - az);
    const nx = -cz0 / L, nz = cx0 / L;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const side = (nx * (px - mx) + nz * (pz - mz)) > 0 ? 1 : -1;
    const dc = nx * (ux - mx) + nz * (uz - mz);
    return 2 * (dc + side * r);
  }
  // THE ARC IN SCREEN TERMS, for a canvas: centre, radius, the start and end
  // angles and which way round, worked out from the projected start, end,
  // middle and centre so a flipped or scaled view cannot turn it inside out.
  function screenArc(seg, toS) {
    const arc = lineArc(seg);
    if (!arc) return null;
    const a = toS(seg.start), b = toS(seg.end), m = toS(arc.mid), c = toS({ x: arc.cx, y: 0, z: arc.cz });
    const r = Math.hypot(a.x - c.x, a.y - c.y);
    const a0 = Math.atan2(a.y - c.y, a.x - c.x), a1 = Math.atan2(b.y - c.y, b.x - c.x);
    const am = Math.atan2(m.y - c.y, m.x - c.x);
    const TAU = Math.PI * 2;
    const cw = ((a1 - a0) % TAU + TAU) % TAU, midCw = ((am - a0) % TAU + TAU) % TAU;
    const anticlockwise = !(midCw <= cw + 1e-9);
    return { x: c.x, y: c.y, r, a0, a1, anticlockwise };
  }
  // A point on a segment at parameter t, straight or arced -- along the arc
  // by angle, so t = 0.5 is the arc's middle.
  function pointOnLineSeg(seg, t) {
    const arc = seg.bulge ? lineArc(seg) : null;
    if (!arc) {
      return {
        x: seg.start.x + (seg.end.x - seg.start.x) * t,
        y: ((seg.start.y || 0) + (seg.end.y || 0)) / 2,
        z: seg.start.z + (seg.end.z - seg.start.z) * t,
      };
    }
    const a0 = Math.atan2(seg.start.z - arc.cz, seg.start.x - arc.cx);
    const ang = a0 + arc.sweep * t;
    return { x: arc.cx + arc.r * Math.cos(ang), y: arc.mid.y, z: arc.cz + arc.r * Math.sin(ang) };
  }

  // ─── A CLOSED LOOP WITH ARCS (jb, 11 Nov 2026: "the AREA command doesn't
  // have CIRCLE, maybe these commands should be added to it") ──────────────
  //
  // A SHAPE's or FLOOR's corner may carry the outline's `bulge` -- the edge
  // LEAVING that corner bends, to the convention lineArc reads -- so the one
  // field that bends a line, an outline edge and a DXF arc bends a loop's
  // edge too. These helpers are what every reader of such a loop asks:
  // its edges as segments, a plain polygon standing in for it (for the
  // inside test, the box pick, the crossing test and the frame), its area
  // with the bowed parts counted, and an arc cut in two for the midpoint
  // handle.
  const loopSegmentCount = points => (Array.isArray(points) ? points.length : 0);
  function loopSegment(points, index) {
    const n = points.length;
    const start = points[index], end = points[(index + 1) % n];
    return { start, end, bulge: Number(start?.bulge) || 0 };
  }
  const loopHasArcs = points => Array.isArray(points) && points.some(pt => Math.abs(Number(pt?.bulge) || 0) >= 2 * ARC_MIN_SAGITTA_FT);
  // THE POLYGON THAT STANDS IN FOR THE LOOP: every corner, and along each
  // arc enough points that no sample is more than ~5° apart, never fewer
  // than four. A loop with no arcs comes back as its own corners (the
  // same objects), so a caller keeping identity keeps it.
  const ARC_FLATTEN_STEP = Math.PI / 36;
  function flattenLoop(points) {
    if (!loopHasArcs(points)) return points;
    const out = [];
    for (let i = 0; i < points.length; i += 1) {
      const seg = loopSegment(points, i);
      out.push(seg.start);
      const arc = seg.bulge ? lineArc(seg) : null;
      if (!arc) continue;
      const n = Math.max(4, Math.ceil(Math.abs(arc.sweep) / ARC_FLATTEN_STEP));
      for (let k = 1; k < n; k += 1) {
        const p = pointOnLineSeg(seg, k / n);
        out.push({ x: p.x, z: p.z });
      }
    }
    return out;
  }
  // THE AREA, BOWS COUNTED: the corners' shoelace, plus each arc's circular
  // segment. The loop's inside is on the LEFT of travel when the shoelace
  // sum is positive, so an arc whose middle turns RIGHT of its chord bows
  // outward and adds, and one turning left bows in and takes away; a loop
  // run the other way flips both signs together. A circle of four quarter
  // arcs reads pi r squared to the rounding.
  function loopAreaSqFt(points) {
    if (!Array.isArray(points) || points.length < 3) return 0;
    let doubled = 0;
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i], b = points[(i + 1) % points.length];
      doubled += a.x * b.z - b.x * a.z;
    }
    let bows = 0;
    for (let i = 0; i < points.length; i += 1) {
      const seg = loopSegment(points, i);
      const arc = seg.bulge ? lineArc(seg) : null;
      if (!arc) continue;
      const theta = Math.abs(arc.sweep);
      const segment = (arc.r * arc.r / 2) * (theta - Math.sin(theta));
      const turn = (seg.end.x - seg.start.x) * (arc.mid.z - seg.start.z) - (seg.end.z - seg.start.z) * (arc.mid.x - seg.start.x);
      bows -= Math.sign(turn) * segment;
    }
    return Math.abs(doubled / 2 + bows);
  }
  // THE BULGE OF A PIECE OF AN ARC: the same circle, `fraction` of the
  // sweep, bending the same way. 1 gives the arc's own bulge back.
  function bulgeOfArcPart(seg, fraction) {
    const arc = seg.bulge ? lineArc(seg) : null;
    if (!arc) return 0;
    const half = Math.abs(arc.sweep) * fraction / 2;
    return 2 * arc.r * (1 - Math.cos(half)) * Math.sign(seg.bulge);
  }
  // AN ARC CUT AT ITS MIDDLE: the middle point, and the bulge each half
  // takes. A straight edge gives its chord's midpoint and no bulge.
  function splitSegAtMid(seg) {
    const mid = pointOnLineSeg(seg, 0.5);
    return { mid: { x: mid.x, z: mid.z }, bulge: bulgeOfArcPart(seg, 0.5) };
  }
  // A CIRCLE AS A LOOP: four quarter arcs from the east point round, so
  // every loop rule that wants three corners is met and the quadrant
  // points are corners a hand can take. East, south, west, north: a
  // positive bulge bends to the LEFT of travel, which on that way round
  // is outward.
  function circleLoop(centre, r) {
    const bulge = 2 * r * (1 - Math.cos(Math.PI / 4));
    return [
      { x: centre.x + r, z: centre.z, bulge },
      { x: centre.x, z: centre.z - r, bulge },
      { x: centre.x - r, z: centre.z, bulge },
      { x: centre.x, z: centre.z + r, bulge },
    ];
  }

  // How far worldPt lies from a segment, straight or arced, and where along it
  // -> { d, t }. This is what answers "did the drafter click that wall": the
  // caller compares d against its own pixel threshold, converted to world
  // units at the current zoom. THE THRESHOLD IS DELIBERATELY NOT HERE -- the
  // old page uses eight different ones (30px down to 4px) for different
  // targets, so a number baked in here would be a ninth, wrong for seven
  // callers and invisible to all of them.
  //
  // EXTRACTED FROM MODEL.dc.html's _distToLineSeg, which is the spec: same
  // degenerate rule (a segment shorter than 0.01ft is Infinity away, not zero
  // -- a zero would make every click "hit" a collapsed wall), same 24-step
  // sampling on the arc branch, same {d, t} shape.
  //
  // WHY IT IS HERE AND NOT COMPOSED FROM paramAlongSegment: that function
  // already exports the clamped projection -- the whole t half of this sum --
  // and eleven places in this repo wrote the same arithmetic anyway, six of
  // them as named functions under six different names (distPtSeg, distToSeg,
  // distToSegment, pointToSegment, _distToLineSeg). It was not composed
  // because the halves were never named as halves. It cannot simply call
  // paramAlongSegment either: that returns 0 for a degenerate segment where
  // this must report Infinity, and quietly swapping one for the other would
  // change what a click on a zero-length wall does.
  // ── IS THIS EDGE ON THAT LOOP? ───────────────────────────────────────────
  //
  // WHAT AN ATTACHED GARAGE ASKS BEFORE IT RAISES A WALL. Movie, 18 Sep, with
  // the offending wall marked in green on a screenshot: "the garage has an
  // extra wall that is not needed. the garage walls should link into the house
  // (look at how the DC version did it)". The DC version is one line of
  // _buildGarageWalls -- `if (!open && !detached && house &&
  // this._edgeOnOutline(a, b, house)) continue;` -- and this is that test,
  // lifted here so the two pages cannot come to different answers about which
  // edges are shared.
  //
  // THE MIDPOINT IS THE WHOLE TEST. Both ENDS of an edge lying on the loop is
  // not enough and the difference is not academic: a garage tucked into an L
  // can have both its corners on the house and its wall crossing open air
  // between them -- a chord. Dropping that wall would leave the building open
  // to the weather. Three samples is still only three samples, which is honest
  // for the straight runs this is asked about; a shape that needed more would
  // be a shape whose "shared" edge was a curve, and the loop below already
  // follows one of those through pointToSegment.
  //
  // SEGMENTS, NOT POINTS, is why the old page can hand this its own outline
  // unchanged. pointToSegment FOLLOWS A BULGE (it samples the arc), so a
  // points-only version of this would quietly straighten every arc edge it was
  // asked about and answer a different question on exactly the drawings where
  // the answer is hard.
  function edgeOnLoop(a, b, segments, eps = 0.1) {
    // A body with no loop to compare against — a DETACHED garage — shares
    // nothing, and is told so rather than thrown at. An EMPTY list needs no
    // guard of its own: `some` on nothing is false, so the first sample
    // already answers. A `|| !segments.length` stood here and was removed
    // after a mutation that deleted it changed no answer at all — a line
    // that cannot be wrong is a line that cannot be right either.
    if (!Array.isArray(segments)) return false;
    const near = pt => segments.some(seg => pointToSegment(pt, seg).d <= eps);
    return near(a) && near(b)
      && near({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  }

  // The closed ring of segments a list of corners makes, in the shape
  // pointToSegment and edgeOnLoop read. Straight edges only: a caller holding
  // bulges builds its own segments and keeps them.
  function loopSegments(points) {
    const list = Array.isArray(points) ? points : [];
    return list.map((point, index) => ({
      start: point,
      end: list[(index + 1) % list.length],
      bulge: 0,
    }));
  }

  function pointToSegment(worldPt, seg) {
    if (!seg.bulge) {
      const ax = seg.start.x, az = seg.start.z;
      const dx = seg.end.x - ax, dz = seg.end.z - az;
      const len2 = dx * dx + dz * dz;
      if (len2 < 0.0001) return { d: Infinity, t: 0 };
      const t = Math.max(0, Math.min(1, ((worldPt.x - ax) * dx + (worldPt.z - az) * dz) / len2));
      return { d: Math.hypot(worldPt.x - ax - t * dx, worldPt.z - az - t * dz), t };
    }
    const arc = lineArc(seg);
    if (!arc) return pointToSegment(worldPt, { ...seg, bulge: 0 });
    // EXACT, NOT SAMPLED: inside the arc's sweep the distance is how far the
    // point stands off the circle; past either end it is the nearer end.
    // Twenty-four samples used to stand here, and on a long arc they left
    // gaps a close zoom could click through.
    const TAU = Math.PI * 2;
    const a0 = Math.atan2(seg.start.z - arc.cz, seg.start.x - arc.cx);
    const ap = Math.atan2(worldPt.z - arc.cz, worldPt.x - arc.cx);
    let along = ((ap - a0) % TAU + TAU) % TAU;
    if (arc.sweep < 0) along = along > 0 ? TAU - along : 0;
    const sweep = Math.abs(arc.sweep);
    if (along <= sweep + 1e-9) {
      // t to a picometre, so a click on the end reads 1 and the middle 0.5.
      const t = Math.max(0, Math.min(1, Math.round(along / sweep * 1e12) / 1e12));
      return { d: Math.abs(Math.hypot(worldPt.x - arc.cx, worldPt.z - arc.cz) - arc.r), t };
    }
    const dS = Math.hypot(worldPt.x - seg.start.x, worldPt.z - seg.start.z);
    const dE = Math.hypot(worldPt.x - seg.end.x, worldPt.z - seg.end.z);
    return dS <= dE ? { d: dS, t: 0 } : { d: dE, t: 1 };
  }

  // ─── AN OPENING ON ITS HOST WALL ─────────────────────────────────────────
  //
  // LIFTED OUT OF MODEL.dc.html, and the comments below the constants are
  // Movie's own reasoning carried across with them rather than mine.
  //
  // WHY IT MOVED. MODEL.html has to place doors and windows now, and the old
  // page has derived this since fenestration existed. A hand-rolled twin is
  // how #401 lost a shard, so the arithmetic lives here and both pages call
  // it. What each page does with the result stays its own business.
  //
  // EVERYTHING IS PASSED IN, including the wall list and a thickness lookup,
  // because this file holds no component state and must load under node. The
  // thickness lookup is a FUNCTION rather than a table: what a wall type is
  // belongs to wall-types.js, and a second copy of that lookup here is the
  // drift this extraction exists to prevent.

  // BEARING AT THE ENDS OF A LINTEL. NBC Table 9.23.12.3.-A note (4):
  // "provide minimum 38 mm bearing for lintel spans up to 3 m, or minimum
  // 76 mm bearing for lintel spans greater than 3 m". 38 mm is 1 1/2", 76 mm
  // is 3" -- and 3" is the figure Movie gave from the yard on 5 Sep before
  // either of us had opened the code book, which is a good sign for both.
  //
  // It is what an opening must keep back from the end of its wall, and before
  // #294 that was 0.01 ft -- an eighth of an inch, which is nothing. A window
  // could sit hard against a corner with no wood under the lintel to carry it.

  // A 6x6 post where no wall stands at the end of a run. Movie, 5 Sep: "if
  // nothing there use a 6x6 post". He first said 5.25" and corrected it to
  // 5.5" -- a dressed 6x6 is 5 1/2", the same dressing rule as his 2x8 at
  // 7 1/4". So a free end and a 2x6 corner reserve the same 8 1/2", which is
  // one number to remember rather than two that are nearly equal.
  const OPENING_FREE_END_POST_IN = 5.5;
  // SPAN-DEPENDENT, not a flat 3". A 3'-0" window and a 16'-0" garage door do
  // not need the same bearing, and rounding every opening up to the long-span
  // figure would refuse narrow walls that build perfectly well.
  const OPENING_BEARING_SHORT_IN = 1.5;
  const OPENING_BEARING_LONG_IN = 3;
  const OPENING_BEARING_SPAN_FT = 3 / 0.3048;   // the code's 3 m, 9'-10 1/8"

  // ── WHAT AN OPENING IS WHEN NOBODY HAS SAID ──────────────────────────────
  //
  // A door is 3'-0" wide and heads out at 6'-8"; a window is 4'-0" wide and
  // HEADS OUT AT 7'-0". Ordinary residential numbers, and none of them is a
  // geometry fact -- they are here because they were in THREE PLACES and
  // about to be in a fourth. MODEL.dc.html:2342-2345 held the originals;
  // premade-plans.js wrote its own DOOR_HEAD_FT and WINDOW_SILL_FT for the
  // bungalow; and MODEL.html was about to type a third set for its placing
  // gesture.
  //
  // THE WINDOW'S HEAD IS ITS OWN NUMBER NOW, and it used not to be -- both
  // kinds headed out at 6'-8" and premade-plans.js still calls the shared one
  // DOOR_HEAD_FT from when it answered for both. Movie, 21 Sep: *"on windows
  // the top of the window should be default located 7ft high from the current
  // level floor level (if the window changes size the bottom changes)"*, and
  // on 22 Sep, asked whether that was only the default or the rule: *"7' is
  // default window height, but use can change window height"*.
  //
  // SO THE HEAD IS THE DATUM AND THE SILL IS DERIVED. A window is described
  // by its head and its HEIGHT; `sill = head - height`. Today it is described
  // by sill and head with height falling out, which is the same three numbers
  // related the other way round and gives a different answer the moment a
  // window is resized. Heads line up across a wall and sills do not -- a row
  // of windows of different heights reads as a row when their tops agree and
  // as a mess when their bottoms do -- and it is how they are built: the
  // header is set by the framing and the opening grows downward from it.
  //
  // A DOOR IS UNTOUCHED. It stands on the floor, so its head IS its height,
  // and 6'-8" is the leaf the office orders.
  //
  // THE FAILURE THAT ENDS IS A QUIET ONE. Three copies of 6'-8" do not
  // disagree on the day they are written. They disagree the day someone raises
  // the head height for one page -- and the drawing then has two head heights
  // in it, the designed windows at one and the drafted ones at the other, with
  // nothing on the plan to say so. It is the DEFAULT_FLOOR_THICKNESS_IN
  // lesson, one module over.
  //
  // THEY LIVE BESIDE THE BEARING because this file already owns what an
  // opening must reserve and what shape it cuts; a default width is asked in
  // the same breath as "will it fit". Nothing here is a limit -- a drafter
  // types over any of them -- so they are named DEFAULT, not MIN or MAX.
  const DEFAULT_DOOR_WIDTH_FT = 3;
  const DEFAULT_WINDOW_WIDTH_FT = 4;
  const DEFAULT_WINDOW_SILL_FT = 2.5;
  const DEFAULT_OPENING_HEAD_FT = (6 * 12 + 8) / 12;
  const DEFAULT_WINDOW_HEAD_FT = 7;
  // THE HEIGHTS A WINDOW USED TO HEAD OUT AT, kept because a drawing made
  // before the ruling still carries one and drawing-format.js moves it. Two
  // of them: 6'-8" was the shared opening head this file has always named,
  // and 6'-6" was auto-windows.js's own catalogue, which put a 42" window on
  // a 3'-0" sill and a 24" one on a 4'-6" sill and headed both there.
  //
  // A HAND-SET HEAD IS NOT IN THIS LIST, which is the whole point of the
  // list existing rather than the migration moving every window it sees.
  // Movie asked for both -- "move to 7ft" and "use can change window
  // height" -- and those are only both true if what moves is what nobody
  // chose.
  const SUPERSEDED_WINDOW_HEADS_FT = Object.freeze([
    DEFAULT_OPENING_HEAD_FT,
    6.5,
  ]);

  // ── A WINDOW IS A SINGLE OR A DOUBLE CASEMENT, AND EACH COMES A SIZE ────
  //
  // Movie, 22 Sep, on the windows over the garage: *"lets make it a different
  // window TYPE in WINDOW PROPERTIES"*, *"it will be DOUBLE WINDOW"*, *"the
  // first one SINGLE CASEMENT, this one DOUBLE CASEMENT"* -- at *"36\" height"*
  // and *"66\" wide ... 1 window, with 2 window panes"*.
  //
  // A DEFAULT, NOT A RULE, and the distinction is his: *"no size should stay
  // the same (they can change it) ... ya lets make that size default for that
  // type"*. So a size here is what a window gets when it is PLACED as this
  // type. Switching an EXISTING window between the two changes how many panes
  // it wears and leaves every dimension alone -- which is the 7'-0" head
  // ruling a second time: what moves is what nobody chose.
  //
  // THE SINGLE'S SIZE IS DERIVED, NOT TYPED. It is what this file's own
  // defaults already made a window: 4'-0" wide, and 4'-2" tall because a 2'-6"
  // sill under the 6'-8" head that windows and doors used to share is a 4'-2"
  // window. Writing 4.167 here would be a third place to edit the day the
  // office changes it, and the two would disagree silently.
  const DEFAULT_WINDOW_HEIGHT_FT = DEFAULT_OPENING_HEAD_FT - DEFAULT_WINDOW_SILL_FT;
  // THE KEYS ARE THE VOCABULARY, which is why this is a table and not a list
  // beside one. drawing-format.js owns the vocabulary proper -- it validates
  // what a stored record may say, and it may not read anything off `window` --
  // so a second literal list here would be free to drift from it. Keyed like
  // this the two cannot disagree about WHICH casements exist without
  // proto/casement-harness.js going red, and there is no list to forget.
  const CASEMENT_SIZES_FT = Object.freeze({
    single: Object.freeze({
      widthFt: DEFAULT_WINDOW_WIDTH_FT,
      heightFt: DEFAULT_WINDOW_HEIGHT_FT,
    }),
    double: Object.freeze({ widthFt: 66 / 12, heightFt: 36 / 12 }),
    // THREE 24" PANES, 4'-0" TALL (jb, 27 Nov 2026), a stock triple, so it
    // sits on a 3'-0" sill under the 7'-0" head. A default like the others.
    triple: Object.freeze({ widthFt: 72 / 12, heightFt: 48 / 12 }),
  });
  // HOW MANY PANES EACH CASEMENT IS, and so how many mullions divide it
  // (panes - 1, at equal spacing). The plan and elevation painters keep
  // their own copy of this because each loads with nothing else.
  const CASEMENT_PANES = Object.freeze({ single: 1, double: 2, triple: 3 });
  // An unknown casement reads as a single rather than as nothing: this answers
  // the PLACER, and a placer with no size places no window at all.
  const casementSizeFt = kind => CASEMENT_SIZES_FT[kind] || CASEMENT_SIZES_FT.single;

  // ── EVERY DOOR THE DRAFTER CAN PICK, IN ONE LIST ─────────────────────────
  //
  // Movie, 1 Oct: TYPE, STYLE and SIZE -- and "they won't need seperate
  // categories when selecting the door, only for identifying them they can
  // all be on big list". So this is that list, in the order it is shown:
  // each entry is a type and a style together, the common sizes for it, and
  // the size it starts at. Sizes are WIDTHS in feet; a garage door's carry
  // its height too, because "8ftX8ft" is the size he named.
  //
  // drawing-format.js owns the words (DOOR_TYPES, DOOR_STYLES) and
  // proto/door-style-harness.js fails if a word here is not one of them.
  //
  // THE SIZE RULE IS HIS TOO: "if the STYLE changes the size should remain
  // the same, if the TYPE changes the size should go to default" -- which is
  // the placer's business, and `default` is what it goes to.
  //
  // MORE WILL COME ("later on i'm sure i will need to add alot more
  // properties for doors"), and an entry is where a new one goes.
  const inches = list => Object.freeze(list.map(n => n / 12));
  // The HALF GLASS doors come SLATE, frame and door (jb, 29 Nov 2026: "make
  // them SLATE trim and door material"): their own SPECIAL look, put on the
  // door when it is picked (drawing-format OPENING_COLOURS 'slate').
  const SLATE_DOOR_LOOK = Object.freeze({ frameColor: '#4a5058', slabColor: '#4a5058' });
  const DOOR_CATALOG = Object.freeze([
    { id: 'ext-single', type: 'ext', style: 'single', label: 'EXT – TYP.', sizes: inches([32, 34, 36]), defaultFt: 36 / 12 },
    // A HALF GLASS door (jb, 29 Nov 2026: "make the top panel glass bottom
    // solid", "2 panels side by side with middle stile", "i should make this
    // as a new door"): glass over a lock rail at the handle, two panels and
    // a centre stile under it. A leaf of its own (`leaf`), on a plain door or
    // a SIDELIGHT's; doorLeafPartsFt draws it for the elevations and 3D.
    { id: 'ext-halfglass', type: 'ext', style: 'single', leaf: 'halfglass', look: SLATE_DOOR_LOOK, label: 'EXT – HALF GLASS', sizes: inches([32, 34, 36]), defaultFt: 36 / 12 },
    { id: 'ext-slide', type: 'ext', style: 'slide', label: 'EXT – SLIDER', sizes: inches([60, 72, 96]), defaultFt: 60 / 12 },
    { id: 'ext-french', type: 'ext', style: 'french', label: 'EXT – FRENCH', sizes: inches([48, 60, 72]), defaultFt: 60 / 12 },
    { id: 'ext-garden', type: 'ext', style: 'garden', label: 'EXT – GARDEN', sizes: inches([60, 72]), defaultFt: 60 / 12 },
    // A DOOR WITH ITS SIDELIGHTS (Movie, 24 Oct): a 36" leaf and a 14" light
    // by default, one side or both.
    { id: 'ext-sidelight', type: 'ext', style: 'sidelight', label: 'EXT – SIDELIGHT', sizes: inches([50, 64]), defaultFt: 50 / 12 },
    { id: 'ext-sidelight-halfglass', type: 'ext', style: 'sidelight', leaf: 'halfglass', look: SLATE_DOOR_LOOK, label: 'EXT – SIDELIGHT HALF GLASS', sizes: inches([50, 64]), defaultFt: 50 / 12 },
    { id: 'int-single', type: 'int', style: 'single', label: 'INT – TYP.', sizes: inches([24, 28, 30, 32, 34, 36]), defaultFt: 30 / 12 },
    { id: 'int-pocket', type: 'int', style: 'pocket', label: 'INT – POCKET', sizes: inches([24, 28, 30, 32, 36]), defaultFt: 30 / 12 },
    { id: 'int-barn', type: 'int', style: 'barn', label: 'INT – BARN', sizes: inches([30, 36, 42]), defaultFt: 36 / 12 },
    { id: 'int-bypass', type: 'int', style: 'bypass', label: 'INT – BYPASS', sizes: inches([48, 60, 72]), defaultFt: 48 / 12 },
    { id: 'int-french', type: 'int', style: 'french', label: 'INT – FRENCH', sizes: inches([48, 60]), defaultFt: 48 / 12 },
    // A FRENCH PAIR WHOSE LEAVES SWING OPPOSITE WAYS (jb, 26 Dec 2026: "add
    // the opposite swing"), the DOUBLE EGRESS door of a care home corridor:
    // one frame, no post, each leaf away from you when it is on your right.
    // Still style 'french' (`oppositeSwing` beside it), so every reader that
    // knows a pair knows this one.
    { id: 'int-french-opposite', type: 'int', style: 'french', oppositeSwing: true, label: 'INT – FRENCH OPPOSITE SWING', sizes: inches([60, 64, 72]), defaultFt: 72 / 12 },
    // AN OPENING WITH NO DOOR IN IT (jb, 8 Dec 2026: "i need a DOOR that is
    // just an OPENING (no door) thats size can be adjusted", "SQUARE arch,
    // rounded arch"). A cased opening: no leaf, no swing, no threshold; its
    // head SQUARE or ROUNDED (`archHead`, openingArchProfileFt below).
    { id: 'int-opening', type: 'int', style: 'opening', label: 'INT – OPENING', sizes: inches([30, 36, 48, 60, 72]), defaultFt: 36 / 12 },
    { id: 'garage-overhead', type: 'garage', style: 'overhead', label: 'GARAGE – OVERHEAD',
      sizes: Object.freeze([[8, 7], [8, 8], [9, 7], [9, 8], [16, 7], [16, 8]].map(([w, h]) => Object.freeze({ widthFt: w, heightFt: h }))),
      defaultFt: 8, defaultHeightFt: 8 },
  ].map(entry => Object.freeze(entry)));
  // The entry a stored door belongs to. A door with no type (drawn before
  // types existed) is matched by style alone, so an old single still lights
  // TYP. -- the exterior one, as the first of its style in the list.
  const doorCatalogEntry = opening => {
    if (!opening || opening.type !== 'door') return null;
    if (opening.garage === true) return DOOR_CATALOG.find(e => e.type === 'garage');
    const style = opening.doorStyle || 'single';
    const leaf = doorLeafOf(opening);
    const opposite = style === 'french' && opening.oppositeSwing === true;
    const same = e => e.style === style && (e.leaf || 'panel') === leaf && (e.oppositeSwing === true) === opposite;
    return DOOR_CATALOG.find(e => same(e) && e.type === opening.doorType)
      || DOOR_CATALOG.find(same) || DOOR_CATALOG.find(e => e.style === style) || DOOR_CATALOG[0];
  };
  // ── AN OPENING'S HEAD: SQUARE OR ROUNDED ───────────────────────────────
  //
  // jb, 8 Dec 2026: "can we offer SQUARE arch, rounded arch". Stored on an
  // OPENING as `archHead: 'round'`; absent is SQUARE. A ROUNDED head is a
  // half round (a 36" opening's top 18" is the arch) when that leaves the
  // straight jambs at least two thirds of the height; a wider opening gets a
  // flatter segment of a circle, its rise held to a third of the height, so
  // a 6'-0" opening is not all arch. The set HEIGHT is always the crown.
  const OPENING_ARCH_HEADS = Object.freeze(['square', 'round']);
  const openingArchOf = opening => (opening && opening.type === 'door' && opening.garage !== true
    && opening.doorStyle === 'opening' && opening.archHead === 'round' ? 'round' : 'square');
  // The arch's rise (crown above the spring line), feet; 0 for a square head.
  const openingArchRiseFt = (widthFt, heightFt, arch = 'round') => {
    const w = Number(widthFt) || 0, h = Number(heightFt) || 0;
    if (arch !== 'round' || !(w > 0) || !(h > 0)) return 0;
    return Math.max(0, Math.min(w / 2, h / 3));
  };
  // How far the head comes down below the crown at `x` feet from the
  // opening's centre (0 at the crown, the rise at either jamb).
  const openingArchDropFt = (widthFt, heightFt, x, arch = 'round') => {
    const r = openingArchRiseFt(widthFt, heightFt, arch);
    if (!(r > 0)) return 0;
    const half = (Number(widthFt) || 0) / 2;
    const ax = Math.min(half, Math.abs(Number(x) || 0));
    const R = (half * half + r * r) / (2 * r);       // the circle through both springs and the crown
    return Math.max(0, Math.min(r, R - Math.sqrt(Math.max(0, R * R - ax * ax))));
  };
  // The head's outline from jamb to jamb, `steps` pieces: [{ x, y }] with x
  // from 0 (one jamb) to widthFt, y up from the opening's foot. A square
  // head is its two corners.
  const openingArchProfileFt = (widthFt, heightFt, arch = 'round', steps = 24) => {
    const w = Number(widthFt) || 0, h = Number(heightFt) || 0;
    if (!(openingArchRiseFt(w, h, arch) > 0)) return [{ x: 0, y: h }, { x: w, y: h }];
    const n = Math.max(2, Math.round(steps));
    return Array.from({ length: n + 1 }, (_, i) => {
      const x = w * i / n;
      return { x, y: h - openingArchDropFt(w, h, x - w / 2, arch) };
    });
  };
  // ── A WINDOW WITH A SLOPED TOP (jb, 11 Dec 2026) ───────────────────────
  //
  // "some windows that i can adjust the slope of the top of the window ...
  // the left and right 'shoulder' of window to have different heights",
  // the tall glass under a shed roof. Stored on a WINDOW:
  //   headHeight  the HIGH shoulder, so every reader that asks how tall the
  //               opening is (the hole, the header, a stacked piece) is
  //               answered as before -- the arch's crown rule;
  //   rakeLow     the LOW shoulder, feet off the floor (present = SLOPED;
  //               equal to headHeight is a sloped window set level);
  //   rakeLowEnd  which jamb is the low one, along the WALL: 'start' (the
  //               jamb nearer the wall's start) or 'end';
  //   rakeLock    true: OBJ / PROP holds the slope while a shoulder or the
  //               width is changed. Only the panel reads it.
  // The slope itself is never stored: it is the rise over the width.
  const WINDOW_RAKE_PITCHES = Object.freeze([2, 3, 4, 5, 6, 7, 8, 9, 10, 12]);
  const windowRakeOf = f => {
    if (!f || f.type !== 'window') return null;
    const raw = f.rakeLow;
    if (raw == null || raw === '') return null;
    const low = Number(raw), head = Number(f.headHeight);
    if (!Number.isFinite(low) || !(head > 0)) return null;
    const lowFt = Math.min(low, head);
    const w = Number(f.width) || 0;
    const riseFt = head - lowFt;
    return {
      lowFt, highFt: head, riseFt,
      lowEnd: f.rakeLowEnd === 'end' ? 'end' : 'start',
      pitch: w > 0 ? riseFt / w * 12 : 0,
      lock: f.rakeLock === true,
      sloped: riseFt > 1e-4,
    };
  };
  // How far the head comes down below headHeight at `x` feet along the wall
  // from the window's centre (0 at the high jamb, the rise at the low one).
  const windowHeadDropFt = (f, x) => {
    const r = windowRakeOf(f);
    const w = Number(f && f.width) || 0;
    if (!r || !r.sloped || !(w > 0)) return 0;
    const t = Math.max(0, Math.min(1, (Number(x) || 0) / w + 0.5));
    return r.riseFt * (r.lowEnd === 'start' ? 1 - t : t);
  };
  // The head at each jamb, feet off the floor: { start, end } along the wall.
  const windowShouldersFt = f => {
    const head = Number(f && f.headHeight) || 0;
    const r = windowRakeOf(f);
    if (!r) return { start: head, end: head };
    return r.lowEnd === 'start' ? { start: r.lowFt, end: head } : { start: head, end: r.lowFt };
  };
  // A slope (x/12) as said: whole numbers plain, else to two places.
  const pitchText = p => {
    const n = Math.round((Number(p) || 0) * 100) / 100;
    return `${Number.isInteger(n) ? n : n.toFixed(2).replace(/0$/, '')}/12`;
  };
  // ── A DOOR LEAF'S DESIGN, AS DATA ──────────────────────────────────────
  //
  // jb, 29 Nov 2026: "i will add more doors with 'special' designs and might
  // need to make something so users can make their own doors". So a leaf is
  // described, not drawn: a 4" stile-and-rail frame round the edge, the
  // RAILS across it (centred on the knob, or a fraction of the way up), and
  // each ROW between two rails, bottom first, split by stiles into its
  // panels, each 'panel' (solid) or 'glass'. A new design is a new entry
  // here; the elevations and the 3D viewer both read it.
  const DOOR_LEAF_DESIGNS = Object.freeze({
    // The leaf every door has had: one panel in the frame.
    panel: Object.freeze({ rails: [], rows: [['panel']] }),
    // HALF GLASS (jb: "add a stile at the midpoint where the door handle
    // is, and make the top panel glass bottom solid", "2 panels side by
    // side with middle stile").
    halfglass: Object.freeze({ rails: ['knob'], rows: [['panel', 'panel'], ['glass']] }),
  });
  // Which design a door wears: its own `doorLeaf` on a plain or SIDELIGHT
  // door, else 'panel' -- every door drawn before this.
  const DOOR_LEAVES = Object.freeze(Object.keys(DOOR_LEAF_DESIGNS));
  const DOOR_LEAF_STYLES = Object.freeze(['single', 'sidelight']);
  const doorLeafOf = opening => (opening && opening.garage !== true && opening.doorLeaf
    && opening.doorLeaf !== 'panel' && DOOR_LEAF_DESIGNS[opening.doorLeaf]
    && DOOR_LEAF_STYLES.includes(opening.doorStyle || 'single') ? opening.doorLeaf : 'panel');

  // ── A DOOR LEAF'S PANELS, STILES AND KNOB ──────────────────────────────
  //
  // jb, 29 Nov 2026: "on 2d the front door has a panel and handle but 3D
  // didn't notice those". One answer for both: the elevation draws these
  // lines, the 3D viewer builds these pieces, so the two cannot disagree.
  //
  // In the leaf's own feet: x from the HINGE edge (0) to the LATCH edge
  // (widthFt), y up from the leaf's foot (0) to its head (heightFt).
  //   leaf     a DOOR_LEAF_DESIGNS key
  //   framed   a plain 'panel' leaf wears its frame (a FRENCH, GARDEN or
  //            SIDELIGHT leaf, as the elevations always drew them); a plain
  //            slab has none. Any other design is always framed.
  //   knobFt   the knob's height up the leaf (3'-0" off the floor, or half
  //            way up a short leaf)
  // Returns { members: [rect], panels: [rect + glass], knob: { x, y, r } },
  // each rect { x0, x1, y0, y1 }: members the stiles and rails, panels what
  // they frame.
  const DOOR_STILE_FT = 4 / 12;
  const DOOR_LOCK_RAIL_FT = 6 / 12;
  const DOOR_KNOB_IN_FT = 2.5 / 12;     // knob centre in from the latch edge
  const DOOR_KNOB_R_FT = 1.25 / 12;
  const doorLeafPartsFt = (widthFt, heightFt, { leaf = 'panel', framed = false, knobFt = 3 } = {}) => {
    const w = Math.max(0, Number(widthFt) || 0), h = Math.max(0, Number(heightFt) || 0);
    const ky = Math.max(0, Math.min(knobFt, h / 2));
    const knob = { x: Math.max(w / 2, w - DOOR_KNOB_IN_FT), y: ky, r: DOOR_KNOB_R_FT };
    const design = DOOR_LEAF_DESIGNS[leaf] || DOOR_LEAF_DESIGNS.panel;
    const s = Math.min(DOOR_STILE_FT, w / 5, h / 5);
    if ((design === DOOR_LEAF_DESIGNS.panel && !framed) || !(s > 0)) return { members: [], panels: [], knob };
    const rect = (x0, x1, y0, y1, extra) => ({ x0, x1, y0, y1, ...(extra || {}) });
    const members = [
      rect(0, s, 0, h), rect(w - s, w, 0, h),          // hinge and latch stiles
      rect(s, w - s, h - s, h), rect(s, w - s, 0, s),  // top and bottom rails
    ];
    // The rails between the rows, each kept clear of its neighbours.
    const rh = Math.min(DOOR_LOCK_RAIL_FT, h / 8);
    let floorOf = s;
    const bands = [];
    design.rails.forEach((at, i) => {
      const centre = at === 'knob' ? ky : h * (Number(at) || 0.5);
      const left = design.rails.length - i;   // rails still to place above this one
      const r0 = Math.max(floorOf + s, Math.min(centre - rh / 2, h - s - left * (rh + s)));
      members.push(rect(s, w - s, r0, r0 + rh));
      bands.push([floorOf, r0]);
      floorOf = r0 + rh;
    });
    bands.push([floorOf, h - s]);
    const panels = [];
    design.rows.forEach((row, i) => {
      const band = bands[i];
      if (!band || !(band[1] - band[0] > 1e-6)) return;
      const n = Math.max(1, row.length);
      const each = (w - 2 * s - (n - 1) * s) / n;
      row.forEach((kind, k) => {
        const x0 = s + k * (each + s);
        if (k > 0) members.push(rect(x0 - s, x0, band[0], band[1]));   // a stile between
        panels.push(rect(x0, x0 + each, band[0], band[1], { glass: kind === 'glass' }));
      });
    });
    return { members, panels, knob };
  };

  // A GARDEN's leaf and window, from its total; the same fallback the reader
  // applies (half each) for a record that does not say or cannot be right.
  const gardenSplitFt = opening => {
    const total = Number(opening?.width) || 0;
    const stored = Number(opening?.gardenWindowWidth);
    const windowFt = Number.isFinite(stored) && stored > 0 && stored < total - 1 / 12 ? stored : total / 2;
    return { doorFt: total - windowFt, windowFt };
  };

  // A SIDELIGHT door's panels, along its run from the HINGE jamb: the leaf
  // and a fixed light at the latch side (the default), the hinge side, or
  // both. A light it cannot fit with a foot of leaf left reads 14", or a
  // quarter of the unit when even that will not go.
  const SIDELIGHT_DEFAULT_FT = 14 / 12;
  const SIDELIGHT_SIDES = Object.freeze(['latch', 'hinge', 'both']);
  const sidelightPanelsFt = opening => {
    const total = Number(opening?.width) || 0;
    const sides = SIDELIGHT_SIDES.includes(opening?.sidelightSides) ? opening.sidelightSides : 'latch';
    const n = sides === 'both' ? 2 : 1;
    const fits = l => l > 0 && total - n * l >= 1;
    const stored = Number(opening?.sidelightWidth);
    const lightFt = fits(stored) ? stored : fits(SIDELIGHT_DEFAULT_FT) ? SIDELIGHT_DEFAULT_FT : total / 4;
    const doorFt = total - n * lightFt;
    const panels = sides === 'latch' ? [['door', 0, doorFt], ['light', doorFt, total]]
      : sides === 'hinge' ? [['light', 0, lightFt], ['door', lightFt, total]]
        : [['light', 0, lightFt], ['door', lightFt, lightFt + doorFt], ['light', lightFt + doorFt, total]];
    return { sides, lightFt, doorFt, panels: panels.map(([kind, s0, s1]) => ({ kind, s0, s1 })) };
  };

  // The width an opening of this type takes when the drafter has not typed
  // one. A door and a window are the only two kinds this app cuts into a
  // wall, so anything that is not a window is a door -- the same fallback
  // every caller was already writing for itself.
  const defaultOpeningWidthFt = type => (type === 'window'
    ? DEFAULT_WINDOW_WIDTH_FT : DEFAULT_DOOR_WIDTH_FT);

  // What this opening must keep back from each end of its wall, so the lintel
  // has wood to bear on.
  const openingBearingFt = widthFt => (widthFt > OPENING_BEARING_SPAN_FT
    ? OPENING_BEARING_LONG_IN : OPENING_BEARING_SHORT_IN) / 12;

  // The wall meeting this one at `point`, if any. Matched on the endpoint
  // rather than through wallJoins on purpose: the clamp runs once per opening
  // per hit test, and building the join map in here would make that quadratic.
  // NOT ITSELF, BY ID AS WELL AS BY IDENTITY. The page this came from always
  // held the live wall object, so `other !== wall` was enough there. A module
  // is called by whoever has the numbers, and MODEL.html hands its painters
  // plain copies -- under identity alone a wall would find ITS OWN COPY
  // standing at its corner and take that as the carrier, reserving a whole
  // wall thickness that is not there. It renders perfectly and the lintel has
  // nowhere to bear.
  const wallMeetingAt = (wall, point, walls) => (walls || []).find(other => other !== wall
    && !(other.id !== undefined && wall.id !== undefined && String(other.id) === String(wall.id))
    && other.levelId === wall.levelId
    && (other.view || 'plan') === (wall.view || 'plan')
    && (distance(other.start, point) < 0.02 || distance(other.end, point) < 0.02));

  // WHAT ACTUALLY CARRIES THE END OF A LINTEL, and it is not the endpoint.
  // A wall's endpoint is a CENTRELINE intersection -- it sits INSIDE the wall
  // it runs into -- so reserving the bearing from it puts the opening that far
  // from a line in the middle of somebody else's studs, and counts those studs
  // as the bearing under the lintel.
  //
  // Movie, 5 Sep: the bearing is "measured from inside of exterior wall (5.5"
  // typ)". 5.5 + 3 = 8.5, which is his own older rule -- "make a wood wall max
  // to corner allowed 8.5"" -- arriving from the other direction.
  //
  // AND THERE IS NO FREE END. "If nothing there use a 6x6 post" -- something
  // always carries it, so the reserve is always (what is there) + bearing and
  // the rule has no undefined case. A rule with an "and otherwise, nothing" in
  // it is a bug with a delay on it.
  //
  // RIGHT TO THE FACE OF THE WALL IT MEETS (jb, 1 Dec 2026: "lets allow the
  // doors to slide right to the edge", windows "same", "the user can
  // adjust"). Where another wall meets this end, the opening may go right up
  // to that wall's face -- no carrier thickness, no bearing reserved: the
  // drafter places it where the framing allows. The reserve is how far the
  // face that looks down this wall stands off the end point, measured along
  // this wall; a wall going on in line (a joint, not a corner) reserves
  // nothing. A FREE END keeps the post and the bearing: nothing is there to
  // be the edge.
  // How far back from `point` the near face is of the wall this one runs into
  // partway along, or null when it runs into none. An end up to an inch short
  // of that face is butted against it all the same.
  const TEE_GAP_FT = 1 / 12;
  const teeReserveFt = (wall, point, { walls, thicknessFt }) => {
    const other = distance(wall.start, point) < distance(wall.end, point) ? wall.end : wall.start;
    const len = distance(point, other);
    if (!(len > 1e-9)) return null;
    const d = { x: (other.x - point.x) / len, z: (other.z - point.z) / len };
    const reach = [];
    (walls || []).forEach(w => {
      if (w === wall || (w.id !== undefined && wall.id !== undefined && String(w.id) === String(wall.id))
        || w.levelId !== wall.levelId || (w.view || 'plan') !== (wall.view || 'plan')) return;
      const wlen = distance(w.start, w.end);
      if (!(wlen > 1e-9)) return;
      const u = { x: (w.end.x - w.start.x) / wlen, z: (w.end.z - w.start.z) / wlen };
      const n = { x: -u.z, z: u.x };
      const c = d.x * n.x + d.z * n.z;
      if (Math.abs(c) < 0.2) return;                       // running along it, not into it
      const rx = point.x - w.start.x, rz = point.z - w.start.z;
      const along = rx * u.x + rz * u.z, across = rx * n.x + rz * n.z;
      // A CORNER IS SOLID OUT TO ITS OUTSIDE FACE: where another wall meets
      // this one's end, the body goes on past the stored end by as far as
      // that wall's faces stand off it (jb, 24 Dec 2026: "can't move it too
      // close to the upper wall", a closet's thin wall butted in there).
      const past = (end, sign) => {
        const m = wallMeetingAt(w, end, walls);
        const mlen = m ? distance(m.start, m.end) : 0;
        if (!(mlen > 1e-9)) return 0;
        const mn = { x: -(m.end.z - m.start.z) / mlen, z: (m.end.x - m.start.x) / mlen };
        const k = (mn.x * u.x + mn.z * u.z) * sign;
        if (Math.abs(k) < 0.2) return 0;                   // straight on, not a corner
        const f = wallFaceOffsets(m, thicknessFt(m));
        return Math.max(0, f.startOff / k, f.endOff / k);
      };
      if (along < -1e-6 && along < -past(w.start, -1) - 1e-6) return;
      if (along > wlen + 1e-6 && along > wlen + past(w.end, 1) + 1e-6) return;
      const { startOff, endOff } = wallFaceOffsets(w, thicknessFt(w));
      const lo = Math.min(startOff, endOff), hi = Math.max(startOff, endOff);
      const near = c > 0 ? hi : lo;
      const gap = (across - near) * Math.sign(c);          // past the face, toward the room
      if (gap > TEE_GAP_FT || gap < -(hi - lo) - 1e-6) return;
      reach.push(Math.max(0, (near - across) / c));
    });
    return reach.length ? Math.max(...reach) : null;
  };
  const openingEndReserveFt = (wall, point, bearingFt, { walls, thicknessFt }) => {
    const meeting = wallMeetingAt(wall, point, walls);
    if (!meeting) {
      // AN END BUTTED INTO THE SIDE OF ANOTHER WALL IS MET BY IT (jb, 24 Dec
      // 2026: "this door i'd like to push closer to the top / seperation wall.
      // but something is blocking it"). The two share no end point, so this
      // read as a free end and kept a post back. Never more than the post, so
      // nothing already drawn is moved by it.
      const post = OPENING_FREE_END_POST_IN / 12 + bearingFt;
      const tee = teeReserveFt(wall, point, { walls, thicknessFt });
      return tee == null ? post : Math.min(post, tee);
    }
    const other = distance(wall.start, point) < distance(wall.end, point) ? wall.end : wall.start;
    const len = distance(point, other);
    const mlen = distance(meeting.start, meeting.end);
    if (!(len > 1e-9) || !(mlen > 1e-9)) return 0;
    const d = { x: (other.x - point.x) / len, z: (other.z - point.z) / len };
    // The meeting wall's left normal, the side wallFaceOffsets measures to.
    const mu = { x: (meeting.end.x - meeting.start.x) / mlen, z: (meeting.end.z - meeting.start.z) / mlen };
    const n = { x: -mu.z, z: mu.x };
    const c = d.x * n.x + d.z * n.z;
    if (Math.abs(c) < 0.2) return 0;
    const { startOff, endOff } = wallFaceOffsets(meeting, thicknessFt(meeting));
    // Where the meeting wall's line runs through, relative to this end: the
    // end is on that line, so the face is its offset away along the normal.
    const face = c > 0 ? Math.max(startOff, endOff) : Math.min(startOff, endOff);
    return Math.max(0, face / c);
  };

  // Keep the whole opening on the wall, with its bearing left at each end.
  // Returns null when the wall is too short for the width plus both bearings.
  //
  // faceReferenced:false is the OLD bearing-from-the-endpoint rule, and it
  // exists for exactly one caller: restore. Widening a rule must not reach
  // backwards into drawings that were sound when they were saved -- an opening
  // inside the new margin would MOVE on load, and one on a wall shorter than
  // width + 2 x 8 1/2" would be DROPPED and counted into the load message's
  // "skipped". Load repairs damaged files; it does not re-rule sound ones.
  const clampOpeningToWall = (wall, offset, width, opts = {}) => {
    const { walls, thicknessFt, faceReferenced = true } = opts;
    if (faceReferenced && typeof thicknessFt !== 'function') {
      throw new Error('clampOpeningToWall needs thicknessFt to know what carries each end — '
        + 'without it every end would reserve the free-post figure and openings would '
        + 'sit closer to a corner than the wood allows');
    }
    const bearing = openingBearingFt(width);
    // Each end is measured against whatever stands at THAT end -- a 2x6
    // exterior and a 2x4 partition do not reserve the same, and one wall can
    // meet a different thing at each of its ends.
    const ends = { walls, thicknessFt };
    const atStart = faceReferenced ? openingEndReserveFt(wall, wall.start, bearing, ends) : bearing;
    const atEnd = faceReferenced ? openingEndReserveFt(wall, wall.end, bearing, ends) : bearing;
    const len = distance(wall.start, wall.end);
    if (!(width > 0) || len < width + atStart + atEnd) return null;
    const half = width / 2;
    return { offset: Math.min(Math.max(offset, half + atStart), len - half - atEnd) };
  };

  // World-space footprint of an opening on its host wall: the carved quad, the
  // two jamb caps, the glazing centreline and the centre grab/snap point.
  //
  // `padFt` is the zoom fact, not a geometry one: the wall boundary stroke is
  // centred on the face, so the gap fill must reach a little past each face to
  // fully interrupt it, and "a little" is a couple of SCREEN pixels. The
  // caller owns the camera, so the caller converts. Zero is the honest value
  // for anything not painting to a canvas.
  // ── WHERE A WALL'S TWO FACES SIT, RELATIVE TO ITS STORED LINE ───────────
  //
  // A wall record keeps ONE line plus a `refLine` saying what that line IS:
  // the wall's left face, its centre, or its right face (left and right read
  // along start -> end). Anything that needs a FACE -- an opening's jambs, a
  // dimension run to a wall face -- has to resolve it the same way, or the
  // two disagree by up to a whole wall thickness.
  //
  // EXTRACTED because a second caller arrived (auto-dims, stringing interior
  // wall faces) and the alternative was a second copy of a three-line
  // calculation whose failure mode is silent: a plan whose dimensions land
  // half a wall off the jambs drawn beside them.
  //
  // THE DEFAULT IS 'center', AND IT IS NOT THE ONLY ONE IN THE REPO.
  // drawing-format.js:663 normalises a missing refLine to 'left'. On a wall
  // that came through the format the difference cannot bite -- the format
  // always writes the key -- but on a raw wall it can, and "half a wall
  // thickness, no error" is the exact failure that file's own comment
  // records having shipped once. Said here so the next reader knows there are
  // two defaults and which one this is.
  const wallFaceOffsets = (wall, totalFt) => {
    const refLine = (wall && wall.refLine) || 'center';
    const startOff = (refLine === 'left' ? 0 : refLine === 'right' ? -totalFt : -totalFt / 2)
      + (typeof window !== 'undefined' && window.DraftWallTypes && window.DraftWallTypes.wallLineShiftFt
        ? window.DraftWallTypes.wallLineShiftFt(wall) : 0);
    return { startOff, endOff: startOff + totalFt };
  };

  // THE CORNERS OF A WALL'S FACES (Movie, 18 Oct: "can i make the EXT WALL
  // corner nodes (on the outline wall lines) ... so i can reference that
  // edge of wall when i draw or change things"). A free end gives its two
  // face ends; where walls meet, each face line of one is crossed with each
  // of the other's, and the crossings within the two walls' thickness of the
  // shared point are the outside and inside corners. Walls running straight
  // on give the face points at the joint. `thicknessFt` is the page's own.
  const wallFaceCorners = (walls, thicknessFt) => {
    const out = [];
    const add = p => {
      if (!out.some(o => Math.abs(o.x - p.x) < 1e-6 && Math.abs(o.z - p.z) < 1e-6)) out.push({ x: p.x, z: p.z });
    };
    const frames = (walls || []).filter(w => w && w.start && w.end).map(w => {
      const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, len = Math.hypot(dx, dz);
      if (len < 1e-6) return null;
      const u = { x: dx / len, z: dz / len }, n = { x: -u.z, z: u.x };
      const t = thicknessFt(w);
      const { startOff, endOff } = wallFaceOffsets(w, t);
      return { w, u, n, t, offs: [startOff, endOff] };
    }).filter(Boolean);
    const near = (p, q) => Math.abs(p.x - q.x) < 1e-3 && Math.abs(p.z - q.z) < 1e-3;
    // v stands within g's length and within its body (its faces, give or
    // take a hair), and f runs across it rather than along it.
    const teeInto = (f, v, g) => {
      if (Math.abs(f.u.x * g.u.z - f.u.z * g.u.x) < 1e-6) return false;
      const len = Math.hypot(g.w.end.x - g.w.start.x, g.w.end.z - g.w.start.z);
      const rx = v.x - g.w.start.x, rz = v.z - g.w.start.z;
      const along = rx * g.u.x + rz * g.u.z;
      if (along < -1e-3 || along > len + 1e-3) return false;
      const across = rx * g.n.x + rz * g.n.z;
      return across >= Math.min(...g.offs) - 1e-3 && across <= Math.max(...g.offs) + 1e-3;
    };
    // Where f's two faces meet the face of g on f's own side.
    const teeCorners = (f, v, g) => {
      const other = near(f.w.start, v) ? f.w.end : f.w.start;
      const side = (other.x - v.x) * g.n.x + (other.z - v.z) * g.n.z;
      const og = side >= 0 ? Math.max(...g.offs) : Math.min(...g.offs);
      const gx = g.w.start.x + g.n.x * og, gz = g.w.start.z + g.n.z * og;
      const cross = f.u.x * g.u.z - f.u.z * g.u.x;
      return f.offs.map(of => {
        const fx = v.x + f.n.x * of, fz = v.z + f.n.z * of;
        // fx + u_f*s on g's face line: (f0 - g0) x u_g + s (u_f x u_g) = 0
        const s = -((fx - gx) * g.u.z - (fz - gz) * g.u.x) / cross;
        return { x: fx + f.u.x * s, z: fz + f.u.z * s };
      });
    };
    frames.forEach(f => {
      [f.w.start, f.w.end].forEach(v => {
        const others = frames.filter(g => g !== f && (near(g.w.start, v) || near(g.w.end, v)));
        if (!others.length) {
          // A WALL RUN INTO ANOTHER'S SIDE -- a T (Movie, 28 Oct: "the inside
          // corner node where i want to attach the kitchen isn't node snapping
          // or showing the circle", a 2x6 run into the middle of an ICF wall).
          // Its end stands on or in the other wall's body, not on an end, so
          // no corner was made where its two faces meet that wall's near face.
          const tees = frames.filter(g => g !== f && teeInto(f, v, g));
          if (tees.length) { tees.forEach(g => teeCorners(f, v, g).forEach(add)); return; }
          f.offs.forEach(o => add({ x: v.x + f.n.x * o, z: v.z + f.n.z * o }));
          return;
        }
        others.forEach(g => {
          const cross = f.u.x * g.u.z - f.u.z * g.u.x;
          if (Math.abs(cross) < 1e-9) {
            f.offs.forEach(o => add({ x: v.x + f.n.x * o, z: v.z + f.n.z * o }));
            return;
          }
          f.offs.forEach(of => g.offs.forEach(og => {
            // f's face: v + n_f*of + u_f*s ; g's face: v + n_g*og + u_g*r.
            const px = f.n.x * of - g.n.x * og, pz = f.n.z * of - g.n.z * og;
            const s = (g.u.x * pz - g.u.z * px) / cross;
            const p = { x: v.x + f.n.x * of + f.u.x * s, z: v.z + f.n.z * of + f.u.z * s };
            // A wall set OFF its line (OFFSET) has faces further out than
            // its thickness, so the reach grows with its farthest face.
            const reachOf = w => Math.max(w.t, ...w.offs.map(Math.abs));
            if (Math.hypot(p.x - v.x, p.z - v.z) <= (reachOf(f) + reachOf(g)) * 1.5) add(p);
          }));
        });
      });
    });
    return out;
  };

  // AND THE FACE LINES THEMSELVES (Movie, 19 Oct, lining a 3 1/2" wall's
  // node up with the inside corner of a 5 1/2" one: "can these interior walls
  // be 'attracted' to SNAP to the INTERIOR CORNER and also to the INTERIOR
  // WALL LINE (but more pull from the inside/outside corners"). Each wall's
  // two faces, start to end, as segments; the corners above are where they
  // meet, and the page pulls harder to those.
  // A bulged wall's faces are arcs, not lines, and are left out.
  const wallFaceLines = (walls, thicknessFt) => (walls || [])
    .filter(w => w && w.start && w.end && !w.bulge)
    .flatMap(w => {
      const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, len = Math.hypot(dx, dz);
      if (len < 1e-6) return [];
      const n = { x: -dz / len, z: dx / len };
      const { startOff, endOff } = wallFaceOffsets(w, thicknessFt(w));
      return [startOff, endOff].map(o => ({
        wall: w,
        a: { x: w.start.x + n.x * o, z: w.start.z + n.z * o },
        b: { x: w.end.x + n.x * o, z: w.end.z + n.z * o },
      }));
    });

  // WHERE TWO RUNS CROSS WITH NO NODE THERE (Movie, 19 Oct: "all the ext
  // CORNERS become NODES, or to ACT like nodes"; a crossing of two walls'
  // or lines' centre lines is a corner a drafter aims at the way he aims at
  // a wall's end, so it acts like one). Only a crossing INSIDE both runs: one
  // on either run's end is that end, a node already. Each crossing once.
  const lineCrossings = segs => {
    const out = [];
    const runs = (segs || []).filter(s => s && s.start && s.end && !s.bulge);
    for (let i = 0; i < runs.length; i++) {
      for (let j = i + 1; j < runs.length; j++) {
        const hit = segmentIntersection(runs[i], runs[j]);
        if (!hit || hit.t < 0.001 || hit.t > 0.999 || hit.u < 0.001 || hit.u > 0.999) continue;
        if (!out.some(o => Math.abs(o.x - hit.x) < 1e-6 && Math.abs(o.z - hit.z) < 1e-6)) out.push({ x: hit.x, z: hit.z });
      }
    }
    return out;
  };

  const openingGeometry = (opening, wall, opts = {}) => {
    if (!wall || !opening) return null;
    const { walls, thicknessFt, padFt = 0, faceReferenced = true } = opts;
    const clamped = clampOpeningToWall(wall, opening.offset, opening.width,
      { walls, thicknessFt, faceReferenced });
    if (!clamped) return null;
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
    const len = Math.hypot(dx, dz);
    const ux = dx / len, uz = dz / len;
    const nx = -uz, nz = ux;
    const totalFt = thicknessFt(wall);
    const { startOff, endOff } = wallFaceOffsets(wall, totalFt);
    const midOff = (startOff + endOff) / 2;
    const half = opening.width / 2;
    const at = (along, across) => ({
      x: wall.start.x + ux * along + nx * across,
      y: wall.start.y || 0,
      z: wall.start.z + uz * along + nz * across,
    });
    return {
      wall,
      center: at(clamped.offset, midOff),
      corners: [
        at(clamped.offset - half, startOff - padFt),
        at(clamped.offset + half, startOff - padFt),
        at(clamped.offset + half, endOff + padFt),
        at(clamped.offset - half, endOff + padFt),
      ],
      jambs: [
        [at(clamped.offset - half, startOff - padFt), at(clamped.offset - half, endOff + padFt)],
        [at(clamped.offset + half, startOff - padFt), at(clamped.offset + half, endOff + padFt)],
      ],
      glazing: [at(clamped.offset - half, midOff), at(clamped.offset + half, midOff)],
      // THE WALL'S TWO FACES ACROSS THE OPENING, without the pad: where the
      // wall below a window sill (or under an outside door's threshold)
      // shows on the plan (jb, 12 Dec 2026).
      faces: [
        [at(clamped.offset - half, startOff), at(clamped.offset + half, startOff)],
        [at(clamped.offset - half, endOff), at(clamped.offset + half, endOff)],
      ],
    };
  };

  // ─── WHICH WAY A SECTION LOOKS ───────────────────────────────────────────
  //
  // A cut is a line plus a direction, and the direction is the half of it that
  // is easy to store backwards. The drafter draws the line and then presses
  // the side they want to SEE; what the file keeps is where the VIEWER
  // STANDS, which is the opposite perpendicular. MODEL.dc.html:22324 says so
  // in its own words -- "the clicked arrow is the way the view LOOKS; dirVec
  // records where the viewer STANDS" -- and a cut stored the wrong way round
  // draws an identical line on the plan and a mirrored section everywhere
  // else.
  //
  // Lifted here because MODEL.html has to cut sections now, and this is the
  // one piece of the gesture that cannot be checked by looking at the plan.

  // The two perpendiculars of a cut line, as unit vectors. Null when the line
  // has no length, because a cut with no direction is not a cut.
  const cutPerpendiculars = (start, end) => {
    const dx = end.x - start.x, dz = end.z - start.z;
    const len = Math.hypot(dx, dz);
    if (!(len > 0)) return null;
    const nx = dx / len, nz = dz / len;
    return { left: { x: -nz, z: nx }, right: { x: nz, z: -nx } };
  };

  // Which side of the cut line a point falls on: the 2D cross product, so
  // positive is one side and negative the other. Zero means ON the line, and
  // the caller decides what to do about a press that picks no side.
  const cutSide = (start, end, at) =>
    (end.x - start.x) * (at.z - start.z) - (end.z - start.z) * (at.x - start.x);

  // THE STORED DIRECTION for a press on one side, with the flip already in it.
  // Ported from the old page exactly: a positive side takes the RIGHT
  // perpendicular, and that is the answer whichever way it reads, because the
  // press is where the drafter looks FROM the other side.
  const cutDirVec = (start, end, at) => {
    const perps = cutPerpendiculars(start, end);
    if (!perps) return null;
    return cutSide(start, end, at) > 0 ? perps.right : perps.left;
  };


  // ── WHAT EACH ROOF STANDS ON, FOR THE ROOF PLAN ──────────────────────────
  //
  // Movie, 5 Oct, on the ROOF PLAN: "show the tops of the walls that the
  // roofs are sitting on (should be 5.5" walls on both levels)" -- "only the
  // exterior walls of main floor under main roof, and ... 2nd floor for 2nd
  // floor roof", and the main roof stops at the OUTSIDE face of the 2nd floor
  // walls: it "should not go to the inside of the ext walls".
  //
  // A roof raised off a storey of its own (`sourceLevelId`) stands on that
  // storey. The house roof stands on the highest storey (the levels list runs
  // top down) that has house walls and is not some other roof's own storey.
  // Garage roofs are left out: he named the two levels and not the garage.
  //
  // EXTERIOR = a house wall lying along that storey's outline; a storey with
  // no outline gives all its house walls. The walls a pushed-out roof hangs
  // (`hoodOf`) are cavity framing, not what the roof bears on, and stay out.
  //
  // `exclude`: where a roof on a storey of its own stands over the house
  // roof, the house roof stops at that storey's outline -- the outside face.
  const ROOF_PLAN_SKIP_LEVELS = new Set([6, 7, 8]); // CEILING, ROOF, SITE
  const roofBearing = ({ roofs = [], walls = [], outlines = [], levels = [] } = {}) => {
    const houseWalls = id => walls.filter(w => Number(w.levelId) === Number(id)
      && w.body !== 'garage' && !w.hoodOf && w.start && w.end);
    const outlineOf = id => outlines.find(o => Number(o.levelId) === Number(id) && !o.garage
      && Array.isArray(o.points) && o.points.length >= 3);
    const onLoop = (wall, loop) => {
      const pts = loop.points;
      return pts.some((a, i) => {
        const b = pts[(i + 1) % pts.length];
        const seg = { start: a, end: b };
        return pointToSegment(wall.start, seg).d < 0.05 && pointToSegment(wall.end, seg).d < 0.05;
      });
    };
    const exterior = id => {
      const loop = outlineOf(id);
      const list = houseWalls(id);
      return loop ? list.filter(w => onLoop(w, loop)) : list;
    };
    const own = roof => roof && !roof.garage && roof.sourceLevelId != null
      && !ROOF_PLAN_SKIP_LEVELS.has(Number(roof.sourceLevelId));
    // A ROOF DROPPED BELOW (`drawnOn`, SITS ON) stands UNDER the main roof,
    // not over it, so it never stops one (Movie, 28 Oct: "the ridge lines on
    // the main roof disappeared on that roof plan view" -- the bone's own
    // roof, with no storey of its own, was cut away inside MAIN FL's outline,
    // ridges and all, the moment a piece was dropped onto MAIN FL).
    const ownLevels = new Set(roofs.filter(r => own(r) && r.drawnOn == null).map(r => Number(r.sourceLevelId)));
    const houseLevel = (levels || []).map(l => Number(l && l.id))
      .find(id => Number.isFinite(id) && !ROOF_PLAN_SKIP_LEVELS.has(id)
        && !ownLevels.has(id) && houseWalls(id).length);
    return roofs.filter(r => r && !r.garage).map(roof => {
      const levelId = own(roof) ? Number(roof.sourceLevelId) : houseLevel;
      const exclude = own(roof) ? [] : [...ownLevels]
        .map(id => outlineOf(id)).filter(Boolean).map(o => o.points);
      return { roof, levelId: levelId ?? null, walls: levelId == null ? [] : exterior(levelId), exclude };
    });
  };

  // ── EVERY WALL TOP A ROOF RESTS ON ───────────────────────────────────────
  //
  // Movie, 7 Oct, on the roof plan: "the corners on the house interior lines
  // don't 'meld' ... also over the entry area, and over the garage they are
  // missing -- i would like to show all ext walls that meet at the roof
  // (where it is resting)". roofBearing named one storey per roof and left
  // the entry's and the garage's walls out.
  //
  // So: each storey's EXTERIOR walls -- house, entry or garage -- with the
  // stretches a HIGHER storey stands over cut away (that storey's own walls
  // carry the roof there). `levels` runs top down, as the drawing keeps it.
  //
  // A STOREY'S FOOTPRINT is its outlines, its floors and the rooms its own
  // walls close: the outline alone missed walls a storey grew past it (the
  // over-garage room reaching over the entry). A wall is EXTERIOR where one
  // of its faces looks out of that footprint.
  //
  // THE STAIR HOOD COUNTS (Movie, 10 Oct, the three walls round the box the
  // stair pushes out over the entry: "the walls for the balcony area should
  // over-ride the walls below to show them"). roofBearing leaves `hoodOf`
  // walls out -- the roof does not bear on them -- but on the plan they are
  // the storey's outside face there, so they close a room with the storey's
  // own walls, draw as tops, and hide the MAIN and ENTRY walls they stand
  // over. The room's wall between the two goes interior and drops out.
  const roofPlanWalls = ({ walls = [], outlines = [], floors = [], levels = [] } = {}) => {
    const onEdge = (pts, p) => pts.some((a, i) =>
      pointToSegment(p, { start: a, end: pts[(i + 1) % pts.length] }).d < 0.05);
    const inside = (pts, p) => {
      let hit = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
        const a = pts[i], b = pts[j];
        if ((a.z > p.z) !== (b.z > p.z)
          && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) hit = !hit;
      }
      return hit;
    };
    const storeys = (levels || []).map(l => Number(l && l.id))
      .filter(id => Number.isFinite(id) && !ROOF_PLAN_SKIP_LEVELS.has(id));
    const ownWalls = id => walls.filter(w => Number(w.levelId) === id
      && (w.view || 'plan') === 'plan' && w.start && w.end);
    const footprint = id => [
      ...outlines.filter(o => Number(o.levelId) === id).map(o => o.points),
      ...floors.filter(f => Number(f.levelId) === id && f.view !== 'foundation').map(f => f.points),
      ...roomLoops(ownWalls(id)).map(loop => loop.points),
    ].filter(pts => Array.isArray(pts) && pts.length >= 3);
    const prints = new Map(storeys.map(id => [id, footprint(id)]));
    // The stretches of a wall no polygon in `cover` stands over: split at
    // every crossing with a cover edge, each piece judged by its middle.
    const uncovered = (wall, cover) => {
      const a = wall.start, b = wall.end;
      const ts = [0, 1];
      cover.forEach(pts => pts.forEach((c, i) => {
        const d = pts[(i + 1) % pts.length];
        const den = (b.x - a.x) * (d.z - c.z) - (b.z - a.z) * (d.x - c.x);
        if (Math.abs(den) < 1e-9) {
          // Lying along a cover edge: its two ends are where cover starts.
          [c, d].forEach(q => {
            const t = paramAlongSegment({ start: a, end: b }, q);
            if (t > 0 && t < 1 && pointToSegment(q, { start: a, end: b }).d < 0.05) ts.push(t);
          });
          return;
        }
        const t = ((c.x - a.x) * (d.z - c.z) - (c.z - a.z) * (d.x - c.x)) / den;
        const u = ((c.x - a.x) * (b.z - a.z) - (c.z - a.z) * (b.x - a.x)) / den;
        if (t > 0 && t < 1 && u >= -1e-9 && u <= 1 + 1e-9) ts.push(t);
      }));
      ts.sort((x, y) => x - y);
      const at = t => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const kept = [];
      for (let i = 0; i < ts.length - 1; i += 1) {
        const t0 = ts[i], t1 = ts[i + 1];
        if ((t1 - t0) * len < 0.05) continue;
        const mid = at((t0 + t1) / 2);
        if (cover.some(pts => onEdge(pts, mid) || inside(pts, mid))) continue;
        const last = kept[kept.length - 1];
        if (last && Math.abs(last[1] - t0) < 1e-9) last[1] = t1; else kept.push([t0, t1]);
      }
      return kept.map(([t0, t1]) => (t0 === 0 && t1 === 1 ? wall
        : { ...wall, start: at(t0), end: at(t1) }));
    };
    const out = [];
    storeys.forEach((id, index) => {
      const own = prints.get(id);
      const cover = storeys.slice(0, index).flatMap(above => prints.get(above));
      ownWalls(id).forEach(wall => {
        const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
        const len = Math.hypot(dx, dz);
        if (!(len > 0.05)) return;
        const n = { x: -dz / len, z: dx / len };
        const looksOutAt = mid => [1, -1].some(side => {
          const p = { x: mid.x + n.x * side * 0.4, z: mid.z + n.z * side * 0.4 };
          return !own.some(pts => inside(pts, p));
        });
        // JUDGED STRETCH BY STRETCH, NOT BY ITS MIDDLE. Movie, 12 Oct, the
        // OVER GARAGE room's back wall on the roof plan: one wall runs both
        // behind the stair landing (inside on both faces) and along the main
        // roof (looking out), and judged at its middle -- which fell on the
        // landing -- its whole top went missing. Cut where the storey's own
        // footprint edges cross or meet it, and keep the stretches that look
        // out, run back together.
        const ts = [0, 1];
        own.forEach(pts => pts.forEach((c, i) => {
          const d = pts[(i + 1) % pts.length];
          [c, d].forEach(q => {
            const t = paramAlongSegment(wall, q);
            if (t > 0 && t < 1 && pointToSegment(q, wall).d < 0.05) ts.push(t);
          });
          const den = dx * (d.z - c.z) - dz * (d.x - c.x);
          if (Math.abs(den) < 1e-9) return;
          const t = ((c.x - wall.start.x) * (d.z - c.z) - (c.z - wall.start.z) * (d.x - c.x)) / den;
          const u = ((c.x - wall.start.x) * dz - (c.z - wall.start.z) * dx) / den;
          if (t > 0 && t < 1 && u >= -1e-9 && u <= 1 + 1e-9) ts.push(t);
        }));
        ts.sort((x, y) => x - y);
        const at = t => ({ x: wall.start.x + dx * t, z: wall.start.z + dz * t });
        const kept = [];
        for (let i = 0; i < ts.length - 1; i += 1) {
          const t0 = ts[i], t1 = ts[i + 1];
          if ((t1 - t0) * len < 0.05 || !looksOutAt(at((t0 + t1) / 2))) continue;
          const last = kept[kept.length - 1];
          if (last && Math.abs(last[1] - t0) < 1e-9) last[1] = t1; else kept.push([t0, t1]);
        }
        kept.forEach(([t0, t1]) => out.push(...uncovered(t0 === 0 && t1 === 1 ? wall
          : { ...wall, start: { ...wall.start, ...at(t0) }, end: { ...wall.end, ...at(t1) } }, cover)));
      });
    });
    return out;
  };

  // ── A DECK IS A FLOOR THAT STANDS OUT PAST THE HOUSE (jb, 19 Nov 2026) ──
  //
  // jb: "i'm drawing in decks but they aren't showing on the elevations" --
  // drawn with the FLOOR tool on the FLOOR LAYOUT, off the house's ends. The
  // model has no deck kind; a deck IS a floor, and what makes it one is that
  // it lies outside the walls of its own storey. So: a storey floor (not a
  // FOUNDATION slab, not a garage's) with a corner more than DECK_OUT_FT
  // clear of every room its level's walls enclose, and no room's middle on
  // it. The house's own floor sits on the wall line, a few inches out at
  // most, or carries the rooms when pushed out, and never counts. A level
  // with no closed walls has no house to stand out past, and answers none.
  const DECK_OUT_FT = 1;
  // ── AND A DECK IS ITS OWN FLOOR TYPE (jb, 20 Nov 2026) ─────────────────
  //
  // jb: "make a special floor type called DECK. make it default 9.25"
  // joists with 3/4" sheathing and make that floor light grey shading", and
  // "drop the top of the floor for the deck from the main floor so there
  // will be a slight drop from the threshold of the door" -- "2" approx".
  // So a deck is a 2x10 (dressed 9 1/4") under 3/4" of sheathing, its top
  // DECK.dropIn below its storey's floor. The drop is the deck's own
  // (`deckDropIn`, inches) and the FLOOR panel edits it.
  //
  // `floor.deck` says what the drafter chose: true is a DECK wherever it
  // sits, false is a plain floor even out past the walls, and unset leaves
  // it to where it is drawn -- out past the walls is a deck. That is how
  // every deck drawn before the type existed comes in as one.
  const DECK = Object.freeze({
    joistType: 'conv_2x10', joistLabel: '2x10', joistIn: 9 + 1 / 4, sheathingIn: 3 / 4, dropIn: 2,
  });
  const deckSpec = floor => {
    const drop = Number(floor && floor.deckDropIn);
    const dropIn = Number.isFinite(drop) && drop >= 0 ? drop : DECK.dropIn;
    return {
      joistType: DECK.joistType, joistLabel: DECK.joistLabel,
      joistIn: DECK.joistIn, sheathingIn: DECK.sheathingIn, dropIn,
      dropFt: dropIn / 12, thickFt: (DECK.joistIn + DECK.sheathingIn) / 12,
    };
  };
  const deckFloors = (floors, walls) => {
    const loopsBy = new Map();
    const loopsOf = id => {
      if (!loopsBy.has(id)) {
        const own = (walls || []).filter(w => w && Number(w.levelId) === id
          && (w.view || 'plan') === 'plan' && w.start && w.end);
        loopsBy.set(id, own.length ? roomLoops(own).map(loop => loop.points) : []);
      }
      return loopsBy.get(id);
    };
    const edgeDist = (p, pts) => pts.reduce((best, a, i) => {
      const b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
      const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
      return Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz)));
    }, Infinity);
    const clear = (p, loops) => loops.every(pts => !ringInside(p, pts) && edgeDist(p, pts) > DECK_OUT_FT);
    return (floors || []).filter(f => {
      if (!f || f.view === 'foundation' || f.garage === true) return false;
      const pts = Array.isArray(f.points) ? f.points : [];
      if (pts.length < 3) return false;
      if (f.deck === true) return true;
      if (f.deck === false) return false;
      const loops = loopsOf(Number(f.levelId));
      // AND IT IS NOT THE HOUSE'S OWN FLOOR PUSHED OUT. A storey floor
      // cantilevered past its walls still has the house's rooms on it; a
      // deck stands beside them. So a floor with a room's middle inside it
      // is the house's floor, however far it runs out.
      const middle = loop => ({ x: loop.reduce((a, q) => a + q.x, 0) / loop.length,
        z: loop.reduce((a, q) => a + q.z, 0) / loop.length });
      if (loops.some(loop => ringInside(middle(loop), pts))) return false;
      return loops.length > 0 && pts.some(p => clear(p, loops));
    });
  };
  const isDeckFloor = (floor, walls) => deckFloors([floor], walls).length > 0;

  // ── THE CEILING: TRAYS AND VAULTS (jb, 29 Nov 2026) ─────────────────────
  //
  // "FLAT, TRAYS, VAULTS". FLAT is the whole ceiling at the plate; a TRAY or
  // a VAULT is a SHAPE drawn on the CEILING plan (level 6) carrying a
  // `ceiling` record (drawing-format.js ceilingOf). Everything that draws a
  // ceiling -- the 3D, the sections, the dotted outlines on the plans --
  // reads it from here, as one OFFSET above the plate (feet, up positive):
  //   TRAY, RAISE        the area +riseIn
  //   TRAY, DROP EDGES   the band round the area -dropIn, the area itself
  //                      stays at the plate
  //   VAULT              rises from every edge at the vault's pitch, the
  //                      roof's hip skeleton solved on the shape (a scissor
  //                      truss at half the roof's pitch, or the roof's own)
  const CEILING_PLAN_ID = 6;
  // The pitch of the roof over a point, /12: the roof whose outline holds
  // it, else the steepest roof drawn, else the 4/12 a new roof gets.
  const ceilingRoofPitch = (p, roofs) => {
    const list = (roofs || []).filter(r => r && Array.isArray(r.points) && r.points.length >= 3);
    const over = list.find(r => ringInside(p, r.points.map(q => ({ x: q.x, z: q.z }))));
    const pitch = Number(over?.pitch) || Math.max(0, ...list.map(r => Number(r.pitch) || 0));
    return pitch > 0 ? pitch : 4;
  };
  const ringMiddle = ring => ({ x: ring.reduce((t, q) => t + q.x, 0) / ring.length,
    z: ring.reduce((t, q) => t + q.z, 0) / ring.length });
  // The trays and vaults of a drawing (its stored record or a page's live
  // one), each { id, ring, spec, band?, pitch?, faces? } with the ring flat.
  const ceilingShapes = (saved, roofs = saved?.roofs) => {
    const F = (typeof window !== 'undefined' && window.DraftDrawingFormat) || null;
    if (!F?.ceilingOf) return [];
    return (Array.isArray(saved?.shapes) ? saved.shapes : []).map(shape => {
      if (!shape || Number(shape.levelId) !== CEILING_PLAN_ID || !Array.isArray(shape.points) || shape.points.length < 3) return null;
      const spec = F.ceilingOf(shape.ceiling);
      if (!spec) return null;
      const ring = flattenLoop(shape.points).map(q => ({ x: Number(q.x), z: Number(q.z) }))
        .filter(q => Number.isFinite(q.x) && Number.isFinite(q.z));
      if (ring.length < 3 || Math.abs(loopAreaSqFt(ring)) < 1e-6) return null;
      const out = { id: String(shape.id ?? ''), ring, spec };
      if (spec.kind === 'tray' && spec.edges === 'drop') out.band = offsetOutline(ring, spec.bandIn / 12);
      if (spec.kind === 'vault') {
        const roofPitch = ceilingRoofPitch(ringMiddle(ring), roofs);
        out.roofPitch = roofPitch;
        out.pitch = spec.slope === 'follow' ? roofPitch : roofPitch / 2;
        const solid = { points: ring, pitch: out.pitch, edges: ring.map(() => ({ type: 'eave' })) };
        try { out.faces = roofFaces(solid, roofSkeleton(solid)) || []; } catch (e) { out.faces = []; }
      }
      return out;
    }).filter(Boolean);
  };
  // How far a vault has risen at p: the face holding it, else (a face the
  // solve could not close) its pitch over the distance to the nearest edge.
  const vaultRiseAt = (c, p) => {
    const face = (c.faces || []).find(f => f.points && f.points.length >= 3 && ringInside(p, f.points));
    if (face) return Math.max(0, roofFaceRise(face, p, c.pitch));
    let d = Infinity;
    c.ring.forEach((a, i) => { d = Math.min(d, pointToSegment(p, { start: a, end: c.ring[(i + 1) % c.ring.length], bulge: 0 }).d); });
    return Number.isFinite(d) ? d * c.pitch / 12 : 0;
  };
  // THE CEILING'S OFFSET at a plan point, feet above the plate. A raised
  // tray or a vault over the point wins (the highest); else a dropped band
  // round a tray holds it down; else 0, FLAT.
  const ceilingOffsetAt = (list, p) => {
    let up = null, down = 0;
    // A BULKHEAD holds the point down by its drop; a HOLE cut in one leaves
    // it at the plate.
    let dropped = 0, holed = false;
    (list || []).forEach(c => {
      const inRing = ringInside(p, c.ring);
      if (c.spec.kind === 'hole') { if (inRing) holed = true; return; }
      if (c.spec.kind === 'drop') { if (inRing) dropped = Math.min(dropped, -c.spec.dropIn / 12); return; }
      if (c.spec.kind === 'vault') { if (inRing) up = Math.max(up ?? 0, vaultRiseAt(c, p)); return; }
      if (c.spec.edges === 'raise') { if (inRing) up = Math.max(up ?? 0, c.spec.riseIn / 12); return; }
      if (!inRing && c.band && ringInside(p, c.band)) down = Math.min(down, -c.spec.dropIn / 12);
      if (inRing) up = Math.max(up ?? 0, 0);
    });
    if (up != null) return up;
    return holed ? down : Math.min(down, dropped);
  };
  // THE CEILING ALONG A CUT from a to b, as [{ t, off }] with t 0..1 along
  // the cut: straight between the breakpoints (every edge of a ring, a band
  // and a vault's faces the cut crosses), and a step drawn as two points at
  // one t. An empty list when no tray or vault is crossed.
  const ceilingProfile = (list, a, b) => {
    if (!list || !list.length) return [];
    const dx = b.x - a.x, dz = b.z - a.z;
    const ts = new Set([0, 1]);
    const crossRing = ring => ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const ex = q.x - p.x, ez = q.z - p.z;
      const den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-12) return;
      const t = ((p.x - a.x) * ez - (p.z - a.z) * ex) / den;
      const s = ((p.x - a.x) * dz - (p.z - a.z) * dx) / den;
      if (t > 0 && t < 1 && s >= -1e-9 && s <= 1 + 1e-9) ts.add(t);
    });
    list.forEach(c => {
      crossRing(c.ring);
      if (c.band) crossRing(c.band);
      (c.faces || []).forEach(f => f.points && crossRing(f.points));
    });
    const sorted = [...ts].sort((m, n) => m - n);
    const at = t => ({ x: a.x + dx * t, z: a.z + dz * t });
    const len = Math.hypot(dx, dz) || 1;
    const eps = Math.min(1e-4, 0.001 / len);
    const out = [];
    let touched = false;
    for (let k = 0; k + 1 < sorted.length; k += 1) {
      const t0 = sorted[k], t1 = sorted[k + 1];
      if (t1 - t0 < eps * 2) continue;
      const o0 = ceilingOffsetAt(list, at(t0 + eps)), o1 = ceilingOffsetAt(list, at(t1 - eps));
      if (Math.abs(o0) > 1e-9 || Math.abs(o1) > 1e-9) touched = true;
      const last = out[out.length - 1];
      if (!last || Math.abs(last.t - t0) > 1e-9 || Math.abs(last.off - o0) > 1e-9) out.push({ t: t0, off: o0 });
      out.push({ t: t1, off: o1 });
    }
    return touched ? out : [];
  };
  // THE PIECES 3D BUILDS A CEILING FROM, each in plan with its offset:
  //   holes   what comes out of the FLAT ceiling
  //   flats   [{ outers, holes, off }] level patches
  //   sides   [{ a, b, lo, hi, out: { x, z } }] plumb strips along an edge,
  //           seen from the side `out` points to
  //   slopes  [[{ x, z, off }...]] a vault's faces
  const ceilingPieces = list => {
    const holes = [], flats = [], sides = [], slopes = [];
    const inward = (ring, sign) => {
      const area = ring.reduce((t, p, i) => { const q = ring[(i + 1) % ring.length]; return t + p.x * q.z - q.x * p.z; }, 0);
      return ring.map((p, i) => {
        const q = ring[(i + 1) % ring.length];
        const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
        // For a positive-area ring in (x, z), inside is to the left of a->b.
        const k = (area > 0 ? 1 : -1) * sign;
        return { a: p, b: q, out: { x: -(q.z - p.z) / l * k, z: (q.x - p.x) / l * k } };
      });
    };
    const all = list || [];
    // A BULKHEAD: its underside at the drop, less every hole, tray and
    // vault drawn in it, a plumb strip down its outside edge, and one round
    // each hole and each raised piece inside it from the drop up to the
    // plate. A HOLE in no bulkhead is the FLAT ceiling.
    all.filter(c => c.spec.kind === 'drop').forEach(c => {
      const drop = -c.spec.dropIn / 12;
      const inside = all.filter(o => o !== c && o.spec.kind !== 'drop' && ringInsideRing(o.ring, c.ring));
      holes.push(c.ring);
      flats.push({ outers: [c.ring], holes: inside.map(o => o.band || o.ring), off: drop });
      inward(c.ring, -1).forEach(e => sides.push({ ...e, lo: drop, hi: 0 }));
      inside.forEach(o => {
        const edge = o.band || o.ring;
        if (o.spec.kind === 'hole') flats.push({ outers: [o.ring], holes: [], off: 0 });
        inward(edge, o.band ? -1 : 1).forEach(e => sides.push({ ...e, lo: drop, hi: 0 }));
      });
    });
    all.forEach(c => {
      if (c.spec.kind === 'drop' || c.spec.kind === 'hole') return;
      if (c.spec.kind === 'vault') {
        holes.push(c.ring);
        (c.faces || []).forEach(f => {
          if (!f.points || f.points.length < 3) return;
          slopes.push(f.points.map(p => ({ x: p.x, z: p.z, off: Math.max(0, roofFaceRise(f, p, c.pitch)) })));
        });
        return;
      }
      if (c.spec.edges === 'raise') {
        const rise = c.spec.riseIn / 12;
        holes.push(c.ring);
        flats.push({ outers: [c.ring], holes: [], off: rise });
        inward(c.ring, 1).forEach(e => sides.push({ ...e, lo: 0, hi: rise }));
        return;
      }
      const drop = -c.spec.dropIn / 12;
      holes.push(c.band);
      flats.push({ outers: [c.band], holes: [c.ring], off: drop });
      flats.push({ outers: [c.ring], holes: [], off: 0 });
      inward(c.ring, 1).forEach(e => sides.push({ ...e, lo: drop, hi: 0 }));
      inward(c.band, -1).forEach(e => sides.push({ ...e, lo: drop, hi: 0 }));
    });
    return { holes, flats, sides, slopes };
  };
  // THE TOP FLOOR the trays and vaults belong to (jb's ruling: top floor
  // only, for now): the highest floor level, 1 to 5, with walls drawn on its
  // FLOOR PLAN.
  const ceilingFloorLevelId = saved => {
    const built = (Array.isArray(saved?.walls) ? saved.walls : [])
      .filter(w => w && (w.view || 'plan') === 'plan').map(w => Number(w.levelId))
      .filter(id => id >= 1 && id <= 5);
    return built.length ? Math.max(...built) : null;
  };
  // WHAT A PLAN WRITES FOR EACH: the outline, the band of a dropped tray,
  // and the two lines of its tag -- dotted on the top floor plan and the
  // ROOF plan (jb: "show the dotted lines for 'tray ceilings' or 'vaulted
  // ceilings' on the roof plan and the 2nd floor plan"), solid on the
  // CEILING plan, where the shape is the thing being drawn.
  const ceilingInchText = inches => {
    const n = Math.round(Number(inches) || 0);
    return n >= 12 && n % 12 !== 0 ? `${Math.floor(n / 12)}'-${n % 12}"` : n >= 12 ? `${n / 12}'-0"` : `${n}"`;
  };
  const ceilingTagLines = c => {
    const s = c.spec;
    if (s.kind === 'drop') return ['BULKHEAD', `DOWN ${ceilingInchText(s.dropIn)}`];
    if (s.kind === 'hole') return ['FLAT CEILING', 'AT CEILING HEIGHT'];
    if (s.kind === 'vault') {
      const p = Math.round((c.pitch || 0) * 4) / 4;
      return ['VAULTED CEILING', s.slope === 'follow' ? `FOLLOWS ROOF ${p}/12` : `${p}/12 SCISSOR`];
    }
    return s.edges === 'drop'
      ? ['TRAY CEILING', `${ceilingInchText(s.bandIn)} BAND DROPPED ${ceilingInchText(s.dropIn)}`]
      : ['TRAY CEILING', `RAISED ${ceilingInchText(s.riseIn)}`];
  };
  const ceilingMarksFor = (saved, levelId, viewId = 'plan') => {
    const id = Number(levelId);
    const onCeiling = id === CEILING_PLAN_ID;
    const onRoof = id === 7;
    const onTop = id === ceilingFloorLevelId(saved) && (viewId == null || viewId === 'plan');
    if (!onCeiling && !onRoof && !onTop) return [];
    const list = ceilingShapes(saved);
    // A TRAY'S WORDS ONLY ON THE ROOF AND CEILING PLANS (jb, 14 Dec 2026:
    // "on tray ceilings only show the words on the roof and ceiling plan, on
    // the floor plans only show the dotted line (no text)"): on a floor plan
    // the tag sat on the room tag. Vaults and bulkheads keep theirs.
    const bare = c => !onCeiling && !onRoof && c.spec.kind === 'tray';
    return list.map(c => ({
      id: c.id, ring: c.ring, band: c.band || null, kind: c.spec.kind,
      dotted: !onCeiling, lines: bare(c) ? [] : ceilingTagLines(c), at: ceilingTagAt(c, list),
      size: Number(c.spec.tagSize) > 0 ? Number(c.spec.tagSize) : 1,
    }));
  };
  // WHERE A TAG SITS: the middle of the shape -- but a bulkhead's middle
  // is mostly a hole, so its tag moves in off its longest edge to the
  // first spot that is in the bulkhead itself.
  // MOVED BY HAND (drawing-format ceilingTagKeys): the drafter's tagX /
  // tagZ from the spot it picks by itself.
  const ceilingTagAt = (c, list) => {
    const p = ceilingTagHome(c, list);
    const dx = Number(c.spec.tagX) || 0, dz = Number(c.spec.tagZ) || 0;
    return dx || dz ? { x: p.x + dx, z: p.z + dz } : p;
  };
  const ceilingTagHome = (c, list) => {
    const mid = ringMiddle(c.ring);
    if (c.spec.kind !== 'drop') return mid;
    const inOther = p => list.some(o => o !== c && o.spec.kind !== 'drop' && ringInside(p, o.ring));
    if (ringInside(mid, c.ring) && !inOther(mid)) return mid;
    const area = c.ring.reduce((t, p, i) => { const q = c.ring[(i + 1) % c.ring.length]; return t + p.x * q.z - q.x * p.z; }, 0);
    const edges = c.ring.map((p, i) => ({ a: p, b: c.ring[(i + 1) % c.ring.length] }))
      .sort((m, n) => Math.hypot(n.b.x - n.a.x, n.b.z - n.a.z) - Math.hypot(m.b.x - m.a.x, m.b.z - m.a.z));
    for (const e of edges) {
      const l = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z) || 1;
      const k = area > 0 ? 1 : -1;
      const n = { x: -(e.b.z - e.a.z) / l * k, z: (e.b.x - e.a.x) / l * k };
      for (const d of [1.5, 1, 2.5, 0.6]) {
        const p = { x: (e.a.x + e.b.x) / 2 + n.x * d, z: (e.a.z + e.b.z) / 2 + n.z * d };
        if (ringInside(p, c.ring) && !inOther(p)) return p;
      }
    }
    return mid;
  };
  // THE CEILING FILLED IN, for BULKHEAD (jb, 30 Nov 2026: "fill the rest of
  // the ceiling with the dropped part to the edges of the ceiling (int of
  // ext wall)"): the top floor's rooms put together, their outside edge
  // taken in to the inside face of the exterior walls, one ring per
  // separate block of rooms. Corners where an interior wall only meets the
  // outside one go, so the ring is the drafter's to drag about.
  const ceilingFillRings = saved => {
    const levelId = ceilingFloorLevelId(saved);
    if (levelId == null) return [];
    const walls = (saved?.walls || []).filter(w => w && Number(w.levelId) === levelId
      && (w.view || 'plan') === 'plan' && w.start && w.end);
    const rooms = roomLoops(walls);
    const key = p => `${Math.round(p.x * 1000)},${Math.round(p.z * 1000)}`;
    const edges = new Map();
    rooms.forEach(r => r.points.forEach((p, i) => {
      const q = r.points[(i + 1) % r.points.length];
      edges.set(`${key(p)}|${key(q)}`, { a: p, b: q });
    }));
    const outer = [...edges.values()].filter(e => !edges.has(`${key(e.b)}|${key(e.a)}`));
    const from = new Map();
    outer.forEach(e => { const k = key(e.a); if (!from.has(k)) from.set(k, []); from.get(k).push(e); });
    const used = new Set(), rings = [];
    outer.forEach(e0 => {
      if (used.has(e0)) return;
      const ring = [];
      let e = e0, guard = outer.length + 2;
      while (e && !used.has(e) && guard-- > 0) {
        used.add(e);
        ring.push({ x: e.a.x, z: e.a.z });
        e = (from.get(key(e.b)) || []).find(x => !used.has(x));
      }
      const plain = ring.filter((p, i) => {
        const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length];
        return Math.abs((p.x - a.x) * (b.z - p.z) - (p.z - a.z) * (b.x - p.x)) > 1e-6;
      });
      if (plain.length >= 3 && Math.abs(loopAreaSqFt(plain)) > 4) rings.push(plain);
    });
    const WT = typeof window !== 'undefined' ? window.DraftWallTypes : null;
    const halfOf = (a, b) => {
      const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      let best = null, bd = Infinity;
      walls.forEach(w => {
        const d = pointToSegment(m, { start: w.start, end: w.end, bulge: 0 }).d;
        if (d < bd) { bd = d; best = w; }
      });
      const t = best && WT?.wallThicknessFt ? WT.wallThicknessFt(best) : (Number(best?.thickness) || 5.5) / 12;
      return (Number.isFinite(t) && t > 0 ? t : 5.5 / 12) / 2;
    };
    return rings
      .filter(r => !rings.some(o => o !== r && ringInsideRing(r, o)))
      .map(r => offsetOutlineVariable(r, r.map((p, i) => -halfOf(p, r[(i + 1) % r.length]))));
  };

  // ── A TALL WALL: NO FLOOR UNDER IT WHERE ITS FLOOR'S OPENING RUNS OUT
  //    THROUGH IT (jb, 1 Dec 2026) ─────────────────────────────────────────
  //
  // "i am going to need to remove the floor between the ext and the floor
  // opening in some areas (will be a tall wall)", and "will you be able to
  // fill in the missing floor with a wall that will extend through the floor
  // space even when a floor isn't there?". A storey's floor runs out under
  // its exterior walls to their outside face, so a hole cut only to a wall's
  // INSIDE face still leaves the strip the wall stands on -- jb wants that
  // strip kept (26 Nov, S2 beside the stair). Only where the opening is
  // carried right through the wall's body, out to the floor's edge, is there
  // no floor under the wall: there it is one tall wall through the floor
  // package, and every view draws it so.
  //
  // `holes` are rings of plan points. The answer is the stretches along the
  // wall's line, in feet from its start, where both inner quarter lines of
  // the wall's body lie inside a hole (the faces themselves sit ON the
  // hole's edge when it was snapped to the floor's edge, so they are not
  // asked). Stretches under an inch are dropped.
  const TALL_WALL_MIN_FT = 1 / 12;
  const segInsideRing = (a, b, ring) => {
    const dx = b.x - a.x, dz = b.z - a.z;
    const ts = [0, 1];
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const ex = q.x - p.x, ez = q.z - p.z;
      const den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-12) return;
      const t = ((p.x - a.x) * ez - (p.z - a.z) * ex) / den;
      const u = ((p.x - a.x) * dz - (p.z - a.z) * dx) / den;
      if (t > 0 && t < 1 && u >= -1e-9 && u <= 1 + 1e-9) ts.push(t);
    });
    ts.sort((m, n) => m - n);
    const out = [];
    for (let i = 0; i + 1 < ts.length; i += 1) {
      if (ts[i + 1] - ts[i] < 1e-9) continue;
      const m = (ts[i] + ts[i + 1]) / 2;
      if (!ringInside({ x: a.x + dx * m, z: a.z + dz * m }, ring)) continue;
      const last = out[out.length - 1];
      if (last && Math.abs(last.b - ts[i]) < 1e-9) last.b = ts[i + 1];
      else out.push({ a: ts[i], b: ts[i + 1] });
    }
    return out;
  };
  const unionSpans = spans => spans.slice().sort((m, n) => m.a - n.a).reduce((acc, s) => {
    const last = acc[acc.length - 1];
    if (last && s.a <= last.b + 1e-9) last.b = Math.max(last.b, s.b);
    else acc.push({ ...s });
    return acc;
  }, []);
  const intersectSpans = (xs, ys) => {
    const out = [];
    xs.forEach(x => ys.forEach(y => {
      const a = Math.max(x.a, y.a), b = Math.min(x.b, y.b);
      if (b > a) out.push({ a, b });
    }));
    return unionSpans(out);
  };
  const tallWallSpans = (wall, totalFt, holes) => {
    if (!wall || !wall.start || !wall.end || !Array.isArray(holes) || !holes.length) return [];
    if (Number(wall.bulge)) return [];
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
    const len = Math.hypot(dx, dz);
    const t = Number(totalFt);
    if (!(len > 1e-6) || !(t > 0)) return [];
    const n = { x: -dz / len, z: dx / len };
    const { startOff, endOff } = wallFaceOffsets(wall, t);
    const rings = holes.filter(r => Array.isArray(r) && r.length >= 3)
      .map(r => r.map(p => ({ x: Number(p.x), z: Number(p.z) })));
    if (!rings.length) return [];
    const along = k => {
      const off = startOff + (endOff - startOff) * k;
      const a = { x: wall.start.x + n.x * off, z: wall.start.z + n.z * off };
      const b = { x: wall.end.x + n.x * off, z: wall.end.z + n.z * off };
      return unionSpans(rings.flatMap(r => segInsideRing(a, b, r)));
    };
    return intersectSpans(along(0.25), along(0.75))
      .map(s => ({ a: s.a * len, b: s.b * len }))
      .filter(s => s.b - s.a >= TALL_WALL_MIN_FT);
  };
  // THE SAME, ASKED OF A DRAWING'S OWN LISTS: the framed floors of the
  // wall's storey (not a slab, a garage's or a deck) and the floor openings
  // cut in them. `thicknessOf` is the page's wall thickness in feet.
  const tallWallSpansOn = (wall, thicknessOf, floors, openings) => {
    if (!wall || (wall.view || 'plan') !== 'plan') return [];
    const ids = new Set((floors || []).filter(f => f && Number(f.levelId) === Number(wall.levelId)
      && (f.view || 'plan') !== 'foundation' && f.structure !== 'slab' && f.garage !== true)
      .map(f => String(f.id)));
    if (!ids.size) return [];
    const holes = (openings || []).filter(o => o && o.hostType === 'floor' && ids.has(String(o.hostId))
      && Array.isArray(o.points) && o.points.length >= 3).map(o => o.points);
    if (!holes.length) return [];
    let t = null;
    try { t = typeof thicknessOf === 'function' ? thicknessOf(wall) : null; } catch (e) { t = null; }
    if (!(Number(t) > 0)) {
      const WT = typeof window !== 'undefined' ? window.DraftWallTypes : null;
      t = WT && WT.wallThicknessFt ? WT.wallThicknessFt(wall) : 5.5 / 12;
    }
    // AN EXTERIOR WALL ONLY: off one face or the other, at the stretch's
    // middle, there is no floor of the storey (the outside). A partition
    // standing over a stairwell has floor beyond both faces, and stands on
    // its own floor as before.
    const rings = (floors || []).filter(f => ids.has(String(f.id)) && Array.isArray(f.points) && f.points.length >= 3)
      .map(f => f.points.map(p => ({ x: Number(p.x), z: Number(p.z) })));
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
    const len = Math.hypot(dx, dz);
    const n = { x: -dz / len, z: dx / len };
    const { startOff, endOff } = wallFaceOffsets(wall, t);
    const onFloor = q => rings.some(r => ringInside(q, r));
    return tallWallSpans(wall, t, holes).filter(sp => {
      const m = (sp.a + sp.b) / 2 / len;
      const at = off => ({ x: wall.start.x + dx * m + n.x * off, z: wall.start.z + dz * m + n.z * off });
      const lo = Math.min(startOff, endOff) - 0.25, hi = Math.max(startOff, endOff) + 0.25;
      return !onFloor(at(lo)) || !onFloor(at(hi));
    });
  };

  window.DraftGeometry2D = {
    distance,
    worldPerPixel,
    nearestVertex,
    midpoint,
    nearestMidpoint,
    projectOntoRay,
    lockAngleFor,
    angleDeg,
    paramAlongSegment,
    segmentIntersection,
    selfIntersects,
    splitCrossedLoop,
    ringInsideRing,
    uncoveredRegions,
    nearestIntersection,
    roomLoops,
    loopOnWalls,
    deckFloors,
    isDeckFloor,
    deckSpec,
    DECK,
    DECK_OUT_FT,
    offsetOutline,
    offsetOutlineVariable,
    gableOverhangFt,
    CRICKET_FT,
    cricketRing,
    loopWithoutSpikes,
    loopWithoutJogs,
    gableJogKinds,
    gableJogSplit,
    gableJogPieces,
    jogTailOf,
    refreshJogCuts,
    ROOF_GABLE_JOG_FT,
    ROOF_JOG_FT,
    ROOF_SEAM_JOG_FT,
    ROOF_SEAM_HOUSE_JOG_FT,
    roofSkeleton,
    mergeVertex,
    roofFaces,
    roofGableOpen,
    roofGableWallOf,
    roofEdgeWallLine,
    roofEaveWallOn,
    roofWallOnPlan,
    roofEaveWallBackFt,
    roofWallOvers,
    roofGableBottomFt,
    roofGableThickFt,
    roofGableWallBands,
    roofParapets,
    roofParapetIn,
    PARAPET_IN,
    PARAPET_MAX_IN,
    PARAPET_CAP_IN,
    roofSoffitLiftFt,
    cutRoofSegment,
    roofFaceRise,
    crossGableShapes,
    crossGableLines,
    roofWallLine,
    roofRiseAt,
    roofPieces,
    isSolidEdge,
    roofWeldSpans,
    roofWingKinds,
    roofWingsOf,
    roofEndAttachment,
    roofAgainstWall,
    offsetOutlineStepped,
    pointInLoop: (p, ring) => ringInside(p, (ring || []).map(pt => ({ x: pt.x, z: pt.z }))),
    roofHiddenSpans,
    gableWallOverSpans,
    SLIVER_FT,
    roofProfile,
    profileEnvelope,
    wallJoins,
    meldPieces,
    offsetApart,
    sharedEnds,
    outlineSegment,
    outlineSegmentCount,
    lineControlPoint,
    lineArc,
    screenArc,
    bulgeForTangent,
    bulgeThrough,
    pointOnLineSeg,
    loopSegment,
    loopSegmentCount,
    loopHasArcs,
    flattenLoop,
    loopAreaSqFt,
    bulgeOfArcPart,
    splitSegAtMid,
    circleLoop,
    pointToSegment,
    edgeOnLoop,
    loopSegments,
    DEFAULT_DOOR_WIDTH_FT,
    DEFAULT_WINDOW_WIDTH_FT,
    DEFAULT_WINDOW_SILL_FT,
    DEFAULT_WINDOW_HEAD_FT,
    SUPERSEDED_WINDOW_HEADS_FT,
    DEFAULT_WINDOW_HEIGHT_FT,
    CASEMENT_SIZES_FT,
    casementSizeFt,
    CASEMENT_PANES,
    DOOR_CATALOG,
    OPENING_ARCH_HEADS,
    openingArchOf,
    openingArchRiseFt,
    openingArchDropFt,
    openingArchProfileFt,
    WINDOW_RAKE_PITCHES,
    windowRakeOf,
    windowHeadDropFt,
    windowShouldersFt,
    pitchText,
    doorCatalogEntry,
    gardenSplitFt,
    sidelightPanelsFt,
    DOOR_LEAF_DESIGNS,
    DOOR_LEAVES,
    DOOR_LEAF_STYLES,
    doorLeafOf,
    doorLeafPartsFt,
    SIDELIGHT_SIDES,
    SIDELIGHT_DEFAULT_FT,
    DEFAULT_OPENING_HEAD_FT,
    defaultOpeningWidthFt,
    OPENING_FREE_END_POST_IN,
    OPENING_BEARING_SHORT_IN,
    OPENING_BEARING_LONG_IN,
    OPENING_BEARING_SPAN_FT,
    openingBearingFt,
    wallMeetingAt,
    openingEndReserveFt,
    clampOpeningToWall,
    openingGeometry,
    wallFaceOffsets,
    tallWallSpans,
    tallWallSpansOn,
    wallFaceCorners,
    wallFaceLines,
    lineCrossings,
    cleanRoofRing,
    squareRoofRing,
    cutPerpendiculars,
    cutSide,
    cutDirVec,
    roofBearing,
    roofPlanWalls,
    CEILING_PLAN_ID,
    ceilingShapes,
    ceilingOffsetAt,
    ceilingProfile,
    ceilingPieces,
    ceilingFloorLevelId,
    ceilingTagLines,
    ceilingMarksFor,
    ceilingFillRings,
  };
})();
}