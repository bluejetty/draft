// ROOF VENTS — 1'-0" square vents laid along a roof's ridge, one row each side.
//
// jb, 12 Dec 2026: "i would like to add a BUILD feature that will be used on
// the roofs only when in use when the user clicks on a roof peak, will
// distibute 1ft square roof vents along the ridge on either side to be
// positioned 6-10 feet apart (spaced evenly) positioned 1 ft from the ridge
// and min 1ft from the ext wall (int. line) and allow the user to delete and
// move them afterwards" -- "i drew them unevenly but they should be spaced
// evenly". Shown the plan: "only show 1ft square (not the inner square)",
// "dont show dimensions of the roof vents", "on the hip can you move the
// outside vents in a bit so 1ft from the end of the ridge", and "can make
// the vents 5-10 feet apart".
//
// THE RULES, as built:
//   - each vent's near edge 1'-0" off the ridge, a row on each side;
//   - the end vents' outer edge at least 1'-0" in from the INSIDE face of the
//     exterior wall the row runs to, and at least 1'-0" in from either end
//     of the ridge (a hip's end, or where the roof is cut against another);
//   - centre to centre all equal, the FEWEST vents that keep the spacing
//     10'-0" or less. That never comes under 5'-0" (L / ceil(L / 10) > 5
//     for any L over 10); a run under 5'-0" takes one vent, centred.
//
// ITS RECORD (drawing.roofVents[]):
//
//   { id: 'roofvent-N', levelId: 7,  -- the ROOF plan, where it is shown
//     point: { x, z },                -- its centre, plan feet
//     rot,                            -- its square's turn (radians), the ridge's
//     roofId, ridge }                 -- the roof and ridge it was laid along
//                                        ('ax,az,bx,bz'): a second click on the
//                                        same ridge lays that ridge's set fresh
//
// Pure: no DOM, node-loadable. MODEL.html's model/34-roof-vents.js is the
// tool, the plan and the drag.
if (!window.DraftRoofVents) {
(() => {
  const SIZE_FT = 1;
  const OFF_RIDGE_FT = 1;     // near edge to the ridge
  const OFF_WALL_FT = 1;      // outer edge to the wall's inside face
  const OFF_RIDGE_END_FT = 1; // outer edge to a hip's end of the ridge
  const MIN_GAP_FT = 5;
  const MAX_GAP_FT = 10;
  const HALF = SIZE_FT / 2;
  const ROW_OFF = OFF_RIDGE_FT + HALF;

  const num = v => (v === null || v === undefined || v === '' ? NaN : Number(v));
  const r16 = v => Math.round(v * 192) / 192;

  // ── ROOF DRAINS AND SCUPPERS (jb, 2 Jan 2027) ────────────────────────
  // "oh ya parapets and drains also a good idea". On the ROOF plan of a low
  // roof: a DRAIN is a round drain anywhere on it; a SCUPPER is the opening
  // through the wall at a roof edge, as deep as the parapet there. Both ride
  // in drawing.roofVents, so they pick, drag, copy, save and print as vents
  // do. `kind` says which, `sizeIn` the drain's diameter or the scupper's
  // width, `overflow` the second one that only runs when the first is
  // plugged. A record with no `kind` is a vent.
  const DRAIN_IN = 12, WALL_IN = 5.5, SIZE_MIN_IN = 2, SIZE_MAX_IN = 60;
  const sizeOk = v => {
    const n = num(v);
    return Number.isFinite(n) && n > 0 ? Math.max(SIZE_MIN_IN, Math.min(SIZE_MAX_IN, n)) : DRAIN_IN;
  };
  const kindOfItem = v => (v && (v.kind === 'drain' || v.kind === 'scupper') ? v.kind : 'vent');
  const WORDS = { vent: 'ROOF VENT', drain: 'ROOF DRAIN', scupper: 'SCUPPER' };
  const halfOf = v => {
    const kind = kindOfItem(v);
    if (kind === 'vent') return { u: HALF, v: HALF };
    const u = sizeOk(v.sizeIn) / 24;
    return { u, v: kind === 'scupper' ? (Number(v.deepIn) || WALL_IN) / 24 : u };
  };
  const tagOf = v => (kindOfItem(v) === 'drain' ? (v.overflow ? 'O/F DRAIN' : 'RD')
    : kindOfItem(v) === 'scupper' ? (v.overflow ? 'O/F SCUPPER' : 'SCUPPER') : '');

  const clean = (raw, { levelIds } = {}) => {
    if (!raw || typeof raw !== 'object') return null;
    if (typeof raw.id !== 'string' || !raw.id) return null;
    const x = num(raw.point && raw.point.x), z = num(raw.point && raw.point.z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const levelId = Number.isFinite(num(raw.levelId)) ? num(raw.levelId) : 7;
    if (levelIds && typeof levelIds.has === 'function' && levelIds.size && !levelIds.has(levelId)) return null;
    const rot = num(raw.rot);
    const out = { id: raw.id, levelId, point: { x, z }, rot: Number.isFinite(rot) ? rot : 0 };
    if (raw.roofId != null && raw.roofId !== '') out.roofId = String(raw.roofId);
    if (typeof raw.ridge === 'string' && raw.ridge) out.ridge = raw.ridge;
    // A DRAIN OR A SCUPPER (jb, 2 Jan 2027), in the same list: see below.
    if (raw.kind === 'drain' || raw.kind === 'scupper') {
      out.kind = raw.kind;
      out.sizeIn = sizeOk(raw.sizeIn);
      if (raw.kind === 'scupper') {
        const deep = num(raw.deepIn);
        out.deepIn = Number.isFinite(deep) ? Math.max(1, Math.min(36, deep)) : WALL_IN;
      }
      if (raw.overflow === true) out.overflow = true;
    }
    return out;
  };
  const cleanList = (list, opts) => {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).map(r => clean(r, opts))
      .filter(r => r && !seen.has(r.id) && seen.add(r.id));
  };

  // ── THE RIDGES OF A ROOF ──────────────────────────────────────────────────
  // `arcs` is the roof's skeleton (geometry-2d roofSkeleton): ridges, hips and
  // valleys, untagged. A RIDGE is the level one: it runs parallel to an EAVE
  // of the roof and does not lie on the roof's own edge. Hips and valleys
  // climb from a corner and run across every eave. Pieces of one ridge the
  // trace broke at a node are run back together.
  const nearSeg = (a, b, p, tol) => {
    const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
    if (L2 < 1e-12) return Math.hypot(p.x - a.x, p.z - a.z) < tol;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2));
    return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t)) < tol;
  };
  // `skip(i)`: edges not counted as the roof's edge (a busted piece's JOINT).
  const onRing = (pts, p, skip = () => false, tol = 0.05) => pts.some((a, i) =>
    !skip(i) && nearSeg(a, pts[(i + 1) % pts.length], p, tol));
  // `kindOf(i)`: 'eave', 'gable' or 'joint' for edge i. A JOINT edge of a
  // busted piece that runs level (parallel to the piece's eave) is a ridge
  // too: the piece on its other side holds the other row.
  const ridgesOf = (roof, arcs, kindOf = () => 'eave') => {
    const pts = (roof && roof.points) || [];
    if (pts.length < 3 || !Array.isArray(arcs)) return [];
    const isJoint = i => kindOf(i) === 'joint';
    const dirOf = (a, b) => {
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      return len > 1e-6 ? { x: (b.x - a.x) / len, z: (b.z - a.z) / len } : null;
    };
    const eaveDirs = pts.map((a, i) => (kindOf(i) === 'eave' ? dirOf(a, pts[(i + 1) % pts.length]) : null)).filter(Boolean);
    const parallel = u => eaveDirs.some(d => Math.abs(d.x * u.z - d.z * u.x) < 0.01);
    const level = arcs.map(arc => {
      const u = dirOf(arc.a, arc.b);
      if (!u || Math.hypot(arc.b.x - arc.a.x, arc.b.z - arc.a.z) < 0.05 || !parallel(u)) return null;
      const mid = { x: (arc.a.x + arc.b.x) / 2, z: (arc.a.z + arc.b.z) / 2 };
      if (onRing(pts, mid)) return null;
      return { a: { x: arc.a.x, z: arc.a.z }, b: { x: arc.b.x, z: arc.b.z } };
    }).filter(Boolean);
    pts.forEach((a, i) => {
      if (!isJoint(i)) return;
      const b = pts[(i + 1) % pts.length], u = dirOf(a, b);
      if (u && parallel(u)) level.push({ a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, joint: true });
    });
    // Run collinear pieces that touch back into one.
    const out = [];
    level.forEach(seg => {
      const join = out.find(o => {
        const dx = o.b.x - o.a.x, dz = o.b.z - o.a.z, len = Math.hypot(dx, dz);
        const off = p => Math.abs((p.x - o.a.x) * dz - (p.z - o.a.z) * dx) / len;
        if (off(seg.a) > 0.02 || off(seg.b) > 0.02) return false;
        return [o.a, o.b].some(p => [seg.a, seg.b].some(q => Math.hypot(p.x - q.x, p.z - q.z) < 0.02));
      });
      if (!join) { out.push({ ...seg }); return; }
      const dx = join.b.x - join.a.x, dz = join.b.z - join.a.z;
      const all = [join.a, join.b, seg.a, seg.b];
      const t = p => (p.x - join.a.x) * dx + (p.z - join.a.z) * dz;
      all.sort((p, q) => t(p) - t(q));
      join.a = all[0]; join.b = all[3];
    });
    return out.filter(s => Math.hypot(s.b.x - s.a.x, s.b.z - s.a.z) > 0.5)
      .map(s => {
        // Always a -> b the same way (left to right, then top down), so one
        // ridge reads as one key whichever piece found it.
        const flip = s.b.x < s.a.x - 1e-6 || (Math.abs(s.b.x - s.a.x) <= 1e-6 && s.b.z < s.a.z);
        const a = flip ? s.b : s.a, b = flip ? s.a : s.b;
        return { a, b, aOnEdge: onRing(pts, a, isJoint), bOnEdge: onRing(pts, b, isJoint) };
      });
  };
  const ridgeKey = r => [r.a.x, r.a.z, r.b.x, r.b.z].map(v => Math.round(v * 100) / 100).join(',');
  const distToRidge = (r, p) => {
    const dx = r.b.x - r.a.x, dz = r.b.z - r.a.z, L2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((p.x - r.a.x) * dx + (p.z - r.a.z) * dz) / L2));
    return Math.hypot(p.x - (r.a.x + dx * t), p.z - (r.a.z + dz * t));
  };

  // ── THE EVEN SPACING ──────────────────────────────────────────────────────
  // Centres along a run from lo to hi (the end vents' centres at their
  // limits): the fewest vents with every gap 10'-0" or less.
  const spacing = (lo, hi) => {
    const L = hi - lo;
    if (!(L > -1e-9)) return [];
    if (L < MIN_GAP_FT) return [(lo + hi) / 2];
    const n = Math.max(1, Math.ceil(L / MAX_GAP_FT - 1e-9));
    const gap = L / n;
    return Array.from({ length: n + 1 }, (_, i) => lo + gap * i);
  };

  // ── THE LAYOUT ALONG ONE RIDGE ────────────────────────────────────────────
  // `faces`: the inside AND outside faces of the exterior walls the roof
  // stands on, as { a, b } segments. A row runs out from the ridge's middle
  // each way to the first face it meets, which is the wall's inside face.
  // `outline`: the roof's edge, for a row that meets no wall (its line then
  // stops `fallbackInFt` inside the roof's edge).
  const crossT = (o, u, a, b) => {
    const ex = b.x - a.x, ez = b.z - a.z;
    const den = u.x * ez - u.z * ex;
    if (Math.abs(den) < 1e-9) return null;
    const wx = a.x - o.x, wz = a.z - o.z;
    const t = (wx * ez - wz * ex) / den;
    const s = (wx * u.z - wz * u.x) / den;
    return s >= -1e-6 && s <= 1 + 1e-6 ? t : null;
  };
  const layout = (ridge, { faces = [], outline = [], fallbackInFt = 2.5 } = {}) => {
    const dx = ridge.b.x - ridge.a.x, dz = ridge.b.z - ridge.a.z, len = Math.hypot(dx, dz);
    if (!(len > 1e-6)) return [];
    const u = { x: dx / len, z: dz / len }, n = { x: -u.z, z: u.x };
    const rot = Math.atan2(u.z, u.x);
    const midT = len / 2;
    const out = [];
    [1, -1].forEach(side => {
      const o = { x: ridge.a.x + n.x * ROW_OFF * side, z: ridge.a.z + n.z * ROW_OFF * side };
      const hits = faces.map(f => crossT(o, u, f.a, f.b)).filter(t => t != null);
      const below = hits.filter(t => t < midT), above = hits.filter(t => t > midT);
      const ring = outline.map((a, i) => crossT(o, u, a, outline[(i + 1) % outline.length])).filter(t => t != null);
      let lo = below.length ? Math.max(...below) + OFF_WALL_FT + HALF
        : (ring.filter(t => t < midT).length ? Math.max(...ring.filter(t => t < midT)) + fallbackInFt + HALF : -Infinity);
      let hi = above.length ? Math.min(...above) - OFF_WALL_FT - HALF
        : (ring.filter(t => t > midT).length ? Math.min(...ring.filter(t => t > midT)) - fallbackInFt - HALF : Infinity);
      // NEVER WITHIN 1'-0" OF THE RIDGE'S OWN ENDS: a hip's end, and an end
      // where the roof was cut against another. A gable's end is out on the
      // overhang, so there the wall above has already stopped the row.
      lo = Math.max(lo, OFF_RIDGE_END_FT + HALF);
      hi = Math.min(hi, len - OFF_RIDGE_END_FT - HALF);
      spacing(lo, hi).forEach(t => out.push({
        point: { x: r16(o.x + u.x * t), z: r16(o.z + u.z * t) }, rot, side,
      }));
    });
    return out;
  };

  // The vent's square on the plan, its four corners.
  const corners = vent => {
    const c = vent.point, a = Number(vent.rot) || 0, h = halfOf(vent);
    const u = { x: Math.cos(a) * h.u, z: Math.sin(a) * h.u }, v = { x: -Math.sin(a) * h.v, z: Math.cos(a) * h.v };
    return [
      { x: c.x - u.x - v.x, z: c.z - u.z - v.z }, { x: c.x + u.x - v.x, z: c.z + u.z - v.z },
      { x: c.x + u.x + v.x, z: c.z + u.z + v.z }, { x: c.x - u.x + v.x, z: c.z - u.z + v.z },
    ];
  };

  const inRing = (pts, p) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  // WHERE A SCUPPER SITS: through the wall at the nearest roof edge, its
  // `rot` along the edge turned so its v axis looks IN over the roof.
  // `deepInOf(roof, i)` is the wall's thickness there, inches.
  const scupperSeat = (roofs, p, sizeIn = DRAIN_IN, deepInOf = () => WALL_IN) => {
    let best = null;
    roofs.forEach(roof => {
      const pts = roof.points || [], n = pts.length;
      if (n < 3) return;
      const area = pts.reduce((sum, q, i) => sum + q.x * pts[(i + 1) % n].z - pts[(i + 1) % n].x * q.z, 0);
      const sign = area > 0 ? 1 : -1;
      pts.forEach((a, i) => {
        if (['joint', 'flush'].includes((roof.edges || [])[i])) return;
        const b = pts[(i + 1) % n], len = Math.hypot(b.x - a.x, b.z - a.z), half = sizeIn / 24;
        if (len < half * 2) return;
        const e = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
        const t = Math.max(half, Math.min(len - half, (p.x - a.x) * e.x + (p.z - a.z) * e.z));
        const on = { x: a.x + e.x * t, z: a.z + e.z * t };
        const d = Math.hypot(p.x - on.x, p.z - on.z);
        if (best && d >= best.d) return;
        const inward = { x: -e.z * sign, z: e.x * sign }, deepIn = deepInOf(roof, i);
        best = { d, roof, index: i, deepIn, rot: Math.atan2(e.z * sign, e.x * sign),
          point: { x: r16(on.x + inward.x * deepIn / 24), z: r16(on.z + inward.z * deepIn / 24) } };
      });
    });
    return best;
  };

  // ── THE SLOPE ARROWS ─────────────────────────────────────────────────
  // `roof.slopeArrows`: 'off', 'roof' (one down each slope, with its pitch)
  // or 'drains' (in to every drain and scupper on the roof). Not set, a roof
  // with a drain or scupper on it points at them, and any other has none.
  const edgeGap = (pts, p) => Math.min(...pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2));
    return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
  }));
  const drainsOn = (roof, list) => (list || []).filter(v => kindOfItem(v) !== 'vent' && v.point
    && (inRing(roof.points, v.point) || (kindOfItem(v) === 'scupper' && edgeGap(roof.points, v.point) < 0.05)));
  const arrowsMode = (roof, list) => (['off', 'roof', 'drains'].includes(roof.slopeArrows) ? roof.slopeArrows
    : drainsOn(roof, list).length ? 'drains' : 'off');
  const pitchWord = p => {
    const whole = Math.floor(p + 1e-9), part = Math.round((p - whole) * 16);
    if (Math.abs((p - whole) * 16 - part) > 0.02) return `${Number(p.toFixed(2))}:12`;
    if (!part) return `${whole}:12`;
    let a = part, b = 16;
    while (a % 2 === 0) { a /= 2; b /= 2; }
    return `${whole ? `${whole} ` : ''}${a}/${b}:12`;
  };
  const ARROW_FT = 4;
  const arrows = (roof, faces, list) => {
    const mode = arrowsMode(roof, list);
    if (mode === 'off') return [];
    if (mode === 'roof') {
      return (faces || []).map(face => {
        const pts = face.points || [], n = pts.length, e = face.eave;
        const pitch = Number(face.pitch ?? roof.pitch);
        if (n < 3 || !e || !(pitch > 0)) return null;
        let area = 0, cx = 0, cz = 0;
        pts.forEach((p, i) => {
          const q = pts[(i + 1) % n], k = p.x * q.z - q.x * p.z;
          area += k; cx += (p.x + q.x) * k; cz += (p.z + q.z) * k;
        });
        if (Math.abs(area) < 8) return null;
        const c = { x: cx / (3 * area), z: cz / (3 * area) };
        const len = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z) || 1;
        let d = { x: -(e.b.z - e.a.z) / len, z: (e.b.x - e.a.x) / len };
        const off = (c.x - e.a.x) * d.x + (c.z - e.a.z) * d.z;
        if (off > 0) d = { x: -d.x, z: -d.z };
        const half = Math.min(ARROW_FT, Math.abs(off)) / 2;
        return { a: { x: c.x - d.x * half, z: c.z - d.z * half }, b: { x: c.x + d.x * half, z: c.z + d.z * half },
          label: `SLOPE ${pitchWord(pitch)}` };
      }).filter(Boolean);
    }
    return drainsOn(roof, list).flatMap(v => {
      const a = Number(v.rot) || 0, h = halfOf(v);
      const u = { x: Math.cos(a), z: Math.sin(a) }, w = { x: -u.z, z: u.x };
      const ways = kindOfItem(v) === 'scupper' ? [w] : [u, w, { x: -u.x, z: -u.z }, { x: -w.x, z: -w.z }];
      const from = (kindOfItem(v) === 'scupper' ? h.v : h.u) + 0.5;
      return ways.map(d => {
        const at = t => ({ x: v.point.x + d.x * t, z: v.point.z + d.z * t });
        // Held inside the roof, a foot clear of its edge.
        let far = from + ARROW_FT;
        while (far > from + 1 && (!inRing(roof.points, at(far)) || edgeGap(roof.points, at(far)) < 1)) far -= 0.5;
        return far > from + 1 && inRing(roof.points, at(far)) ? { a: at(far), b: at(from) } : null;
      }).filter(Boolean);
    });
  };

  // ── DRAWN, one painter for MODEL's ROOF plan and the printed sheet ───
  const path = (c, toS, ring, shut = true) => {
    c.beginPath();
    ring.forEach((p, i) => { const q = toS({ x: p.x, y: 0, z: p.z }); if (i) c.lineTo(q.x, q.y); else c.moveTo(q.x, q.y); });
    if (shut) c.closePath();
  };
  // Outline of one: a round drain as a 24 sided ring, the others square.
  const ringOf = (v, scale = 1) => {
    if (kindOfItem(v) !== 'drain') return corners(v);
    const r = halfOf(v).u * scale;
    return Array.from({ length: 24 }, (_, i) => ({ x: v.point.x + Math.cos(i * Math.PI / 12) * r, z: v.point.z + Math.sin(i * Math.PI / 12) * r }));
  };
  const words = (c, text, x, y, { ink, paper, font, align = 'left' }) => {
    c.font = font;
    c.textAlign = align; c.textBaseline = 'middle';
    if (paper) { c.strokeStyle = paper; c.lineWidth = 3; c.lineJoin = 'round'; c.strokeText?.(text, x, y); }
    c.fillStyle = ink;
    c.fillText(text, x, y);
  };
  const drawItem = (c, toS, v, { ink, paper, scale = 1, font }) => {
    c.save();
    c.fillStyle = paper;
    c.strokeStyle = ink;
    c.lineWidth = 1.25 * scale;
    path(c, toS, ringOf(v)); c.fill(); c.stroke();
    if (kindOfItem(v) === 'drain') { path(c, toS, ringOf(v, 0.45)); c.stroke(); }
    const tag = tagOf(v);
    if (tag && font) {
      // Off its corner, on the roof side of a scupper, clear of the arrows.
      const a = Number(v.rot) || 0, h = halfOf(v), up = kindOfItem(v) === 'scupper' ? 1 : -1;
      const q = toS({ x: v.point.x + Math.cos(a) * (h.u + 0.35) - Math.sin(a) * (h.v + 0.6) * up, y: 0,
        z: v.point.z + Math.sin(a) * (h.u + 0.35) + Math.cos(a) * (h.v + 0.6) * up });
      const o = toS({ x: v.point.x, y: 0, z: v.point.z });
      words(c, tag, q.x, q.y, { ink, paper, font, align: q.x < o.x - 1 ? 'right' : 'left' });
    }
    c.restore();
  };
  const drawArrows = (c, toS, list, { ink, paper, scale = 1, font }) => {
    list.forEach(({ a, b, label }) => {
      const p = toS({ x: a.x, y: 0, z: a.z }), q = toS({ x: b.x, y: 0, z: b.z });
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len < 6) return;
      const d = { x: (q.x - p.x) / len, y: (q.y - p.y) / len }, head = Math.min(9 * scale, len / 2);
      c.save();
      c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 1 * scale;
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x - d.x * head, q.y - d.y * head); c.stroke();
      c.beginPath();
      c.moveTo(q.x, q.y);
      c.lineTo(q.x - d.x * head - d.y * head * 0.35, q.y - d.y * head + d.x * head * 0.35);
      c.lineTo(q.x - d.x * head + d.y * head * 0.35, q.y - d.y * head - d.x * head * 0.35);
      c.closePath(); c.fill();
      if (label && font) {
        const flat = Math.abs(d.x) > Math.abs(d.y);
        words(c, label, (p.x + q.x) / 2 + (flat ? 0 : 7 * scale), (p.y + q.y) / 2 - (flat ? 9 * scale : 0), { ink, paper, font, align: flat ? 'center' : 'left' });
      }
      c.restore();
    });
  };
  // THE ROOFING'S HATCH ON THE PLAN (`roof.planHatch`), each slope's courses
  // along its own eave: roof-patterns.js, as the elevations draw it. Off to
  // start, so a roof plan drawn before is the plan it was.
  const drawHatch = (c, toS, roof, faces, { ink, minSpacingPx }) => {
    const RP = window.DraftRoofPatterns, RT = window.DraftRoofTypes;
    if (roof.planHatch !== true || !RP || !RT) return 0;
    const o = toS({ x: 0, y: 0, z: 0 }), one = toS({ x: 1, y: 0, z: 0 });
    const pxPerFt = Math.hypot(one.x - o.x, one.y - o.y);
    let drawn = 0;
    (faces || []).forEach(face => {
      if (!face.eave || (face.points || []).length < 3) return;
      const S = p => toS({ x: p.x, y: 0, z: p.z });
      const frame = RP.frameFor(face.points.map(S), S(face.eave.a), S(face.eave.b), pxPerFt);
      if (!frame) return;
      c.save();
      path(c, toS, face.points);
      c.clip();
      if (RP.drawRoofing(c, frame, RT.roofingById(roof.roofing), { hatch: ink, minSpacingPx })) drawn += 1;
      c.restore();
    });
    return drawn;
  };

  window.DraftRoofVents = Object.freeze({
    DRAIN_IN, SIZE_MIN_IN, SIZE_MAX_IN, WORDS, kindOfItem, halfOf, tagOf, inRing, scupperSeat, drainsOn, arrowsMode,
    arrows, pitchWord, drawItem, drawArrows, drawHatch,
    SIZE_FT, OFF_RIDGE_FT, OFF_WALL_FT, OFF_RIDGE_END_FT, MIN_GAP_FT, MAX_GAP_FT,
    clean, cleanList, ridgesOf, ridgeKey, distToRidge, spacing, layout, corners,
  });
})();
}
