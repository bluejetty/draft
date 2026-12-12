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
    const c = vent.point, a = Number(vent.rot) || 0;
    const u = { x: Math.cos(a) * HALF, z: Math.sin(a) * HALF }, v = { x: -u.z, z: u.x };
    return [
      { x: c.x - u.x - v.x, z: c.z - u.z - v.z }, { x: c.x + u.x - v.x, z: c.z + u.z - v.z },
      { x: c.x + u.x + v.x, z: c.z + u.z + v.z }, { x: c.x - u.x + v.x, z: c.z - u.z + v.z },
    ];
  };

  window.DraftRoofVents = Object.freeze({
    SIZE_FT, OFF_RIDGE_FT, OFF_WALL_FT, OFF_RIDGE_END_FT, MIN_GAP_FT, MAX_GAP_FT,
    clean, cleanList, ridgesOf, ridgeKey, distToRidge, spacing, layout, corners,
  });
})();
}
