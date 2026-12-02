// DECK SKIRT -- a flat wood board closing in the open underside of a deck.
//
// jb, 2 Dec 2026: "for the 'DECK FLOOR' in OBJ PROP can we have a cover
// peice for the underside of the deck (maybe 1/2" in at the underside of the
// deck to create a small shadow to identify underside and then a flat peice
// sam color as the deck that goes to 2" above grade" -- "ya deck skirt" --
// "make it 1.5" similar to the window well" -- mostly for a front deck, "to
// look nice from street".
//
// ITS RECORD is two words on the deck's own FLOOR (drawing.floors[]):
//
//   deckSkirt: true            -- the drafter's ON (OFF, unset, is no skirt)
//   deckSkirtGradeIn: inches   -- the ground under the skirt, from house
//                                 grade (MODEL fills it from the GROUND, as
//                                 a deck stair's pad; the lowest ground along
//                                 the skirt, so it never stands off the grass)
//
// WHERE IT RUNS: every OPEN edge of the deck -- the ones the railings call
// open: not against a wall of the house, and broken where a DECK STAIR leaves
// the edge (its stringers stand there). A railing along an edge does not
// matter here: the skirt is under the deck, the railing over it.
//
// ITS SHAPE: a 1 1/2" board (the window well's wood), its outside face 1/2"
// in from the deck's outside face, so the rim casts a small shadow line over
// it. From the underside of the deck's framing down to 2" over the ground.
// Two runs meeting at a deck corner are mitred, so the corner is closed.
//
// Loaded by MODEL.html (OBJ / PROP and the ground under it), the elevations
// and sections (cut-view.js deckSkirtBuilds) and the ROUGH 3D viewer, so all
// of them build the skirt from the same numbers.
if (!window.DraftDeckSkirt) {
(() => {
  const DEFAULTS = Object.freeze({
    // The shadow line: the board's face this far in from the deck's face.
    insetIn: 0.5,
    // jb: "make it 1.5" similar to the window well".
    thickIn: 1.5,
    // jb: "goes to 2" above grade".
    aboveGradeIn: 2,
  });
  const LIMITS = Object.freeze({ gradeIn: [-240, 240] });
  const num = v => (v === null || v === undefined || v === '' ? NaN : Number(v));

  const isOn = floor => Boolean(floor && floor.deckSkirt === true);
  const gradeInOf = floor => {
    const g = num(floor && floor.deckSkirtGradeIn);
    return Number.isFinite(g) ? Math.min(LIMITS.gradeIn[1], Math.max(LIMITS.gradeIn[0], g)) : 0;
  };

  // ── THE DECK'S EDGES ────────────────────────────────────────────────────
  const G = () => window.DraftGeometry2D;
  const ringOf = deck => {
    const pts = (G() && G().flattenLoop ? G().flattenLoop(deck.points || []) : (deck.points || []))
      .map(p => ({ x: Number(p.x), z: Number(p.z) }))
      .filter(p => Number.isFinite(p.x) && Number.isFinite(p.z));
    // Drop a closing point that repeats the first.
    if (pts.length > 1) {
      const a = pts[0], b = pts[pts.length - 1];
      if (Math.hypot(a.x - b.x, a.z - b.z) < 1e-6) pts.pop();
    }
    return pts;
  };
  const areaOf = ring => ring.reduce((s, p, i) => {
    const q = ring[(i + 1) % ring.length];
    return s + p.x * q.z - q.x * p.z;
  }, 0) / 2;
  const distSeg = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
  };
  const halfThickFt = w => {
    const WT = window.DraftWallTypes;
    let inches = 5.5;
    try { inches = Number(WT && WT.wallTypeOf ? WT.wallTypeOf(w).totalIn : 0) || 5.5; } catch (e) { inches = 5.5; }
    return inches / 24;
  };
  // AN EDGE THE HOUSE CLOSES, as the railings say it (model/25 edgeOnHouse):
  // its middle within a wall's half thickness and 9" of the wall's line.
  const onHouse = (walls, a, b) => {
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    return (walls || []).some(w => w && w.start && w.end && distSeg(mid, w.start, w.end) <= halfThickFt(w) + 0.75);
  };

  // THE RUNS: [{ edge, t0, t1, a, b }] along the deck's open edges, each a
  // stretch of edge `edge` from fraction t0 to t1. `walls` are the storey's
  // own walls (its plan set), `stairs` the deck stairs on that storey.
  const runs = (deck, { walls = [], stairs = [] } = {}) => {
    const ring = ringOf(deck);
    if (ring.length < 3) return [];
    const DS = window.DraftDeckStairs;
    const out = [];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (!(len > 0.25) || onHouse(walls, a, b)) return;
      const gaps = DS && DS.spanOn ? (stairs || []).filter(s => s && s.start && s.dir)
        .map(s => DS.spanOn(s, a, b)).filter(Boolean).sort((p, q) => p[0] - q[0]) : [];
      const at = t => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      let from = 0;
      gaps.forEach(([g0, g1]) => {
        if ((g0 - from) * len > 1 / 12) out.push({ edge: i, t0: from, t1: g0 });
        from = Math.max(from, g1);
      });
      if ((1 - from) * len > 1 / 12) out.push({ edge: i, t0: from, t1: 1 });
      out.forEach(r => { if (r.edge === i && !r.a) { r.a = at(r.t0); r.b = at(r.t1); } });
    });
    return out;
  };

  // ── THE BOARDS, in plan ─────────────────────────────────────────────────
  // Each run's board as a plan ring of four corners: its outside face on a
  // line `insetIn` in from the deck's edge, its inside face `thickIn` further
  // in. An end at a deck corner another run turns from is mitred (the two
  // boards' faces carried to where they cross); every other end is square.
  const boards = (deck, runList) => {
    const ring = ringOf(deck);
    const n = ring.length;
    if (n < 3 || !runList.length) return [];
    const sign = areaOf(ring) > 0 ? 1 : -1;
    const i0 = DEFAULTS.insetIn / 12, i1 = (DEFAULTS.insetIn + DEFAULTS.thickIn) / 12;
    const frameOf = k => {
      const a = ring[k], b = ring[(k + 1) % n];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const d = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
      // In: left of the edge for a positive-area ring (as house-mesh insetRing).
      const inn = { x: -d.z * sign, z: d.x * sign };
      return { a, b, d, inn, len };
    };
    // Where edge k's line moved in by `off` crosses edge j's line moved in by `off`.
    const cross = (k, j, off) => {
      const F = frameOf(k), H = frameOf(j);
      const p = { x: F.a.x + F.inn.x * off, z: F.a.z + F.inn.z * off };
      const q = { x: H.a.x + H.inn.x * off, z: H.a.z + H.inn.z * off };
      const den = F.d.x * H.d.z - F.d.z * H.d.x;
      if (Math.abs(den) < 1e-6) return null;
      const s = ((q.x - p.x) * H.d.z - (q.z - p.z) * H.d.x) / den;
      return { x: p.x + F.d.x * s, z: p.z + F.d.z * s };
    };
    const reaches = (k, t) => runList.some(r => r.edge === k && Math.abs((t === 0 ? r.t0 : r.t1) - t) < 1e-9);
    return runList.map(r => {
      const F = frameOf(r.edge);
      const pt = (t, off) => ({ x: F.a.x + F.d.x * F.len * t + F.inn.x * off, z: F.a.z + F.d.z * F.len * t + F.inn.z * off });
      const prev = (r.edge + n - 1) % n, next = (r.edge + 1) % n;
      const startMitre = r.t0 < 1e-9 && reaches(prev, 1);
      const endMitre = r.t1 > 1 - 1e-9 && reaches(next, 0);
      const s0 = (startMitre && cross(prev, r.edge, i0)) || pt(r.t0, i0);
      const s1 = (startMitre && cross(prev, r.edge, i1)) || pt(r.t0, i1);
      const e0 = (endMitre && cross(r.edge, next, i0)) || pt(r.t1, i0);
      const e1 = (endMitre && cross(r.edge, next, i1)) || pt(r.t1, i1);
      return { run: r, ring: [s0, e0, e1, s1], out: { x: -F.inn.x, z: -F.inn.z } };
    });
  };

  // ── THE HEIGHTS ─────────────────────────────────────────────────────────
  // `deckTopFt` the deck's top and `deckThickFt` its framing + sheathing
  // (geometry-2d deckSpec), `houseGradeFt` the house's grade, all in the
  // elevations' own feet (cut-view.js sectionLevelStack).
  const layout = (deck, { deckTopFt, deckThickFt, houseGradeFt = 0 }) => {
    const topFt = deckTopFt - deckThickFt;
    const groundFt = houseGradeFt + gradeInOf(deck) / 12;
    const bottomFt = groundFt + DEFAULTS.aboveGradeIn / 12;
    return { topFt, bottomFt, groundFt, shadowFt: DEFAULTS.insetIn / 12, tall: topFt - bottomFt > 1 / 24 };
  };

  // THE SOLIDS: one box per board, { part: 'skirt', type: 'box', ring, y0, y1 }.
  const solids = (deck, runList, lay) => {
    if (!lay || !lay.tall) return [];
    return boards(deck, runList).map(b => ({ part: 'skirt', type: 'box', ring: b.ring, out: b.out,
      y0: lay.bottomFt, y1: lay.topFt, run: b.run }));
  };

  // A plan ring crossed by the line o + s t: the s it is inside between
  // (the window well's own slicer, for a section's cut).
  const sliceRing = (ring, o, t) => {
    let s0 = -Infinity, s1 = Infinity;
    const n = ring.length;
    const sign = areaOf(ring) > 0 ? 1 : -1;
    for (let i = 0; i < n; i += 1) {
      const a = ring[i], b = ring[(i + 1) % n];
      const ex = b.x - a.x, ez = b.z - a.z;
      const f0 = sign * (ex * (o.z - a.z) - ez * (o.x - a.x));
      const df = sign * (ex * t.z - ez * t.x);
      if (Math.abs(df) < 1e-12) { if (f0 < -1e-9) return null; continue; }
      const sHit = -f0 / df;
      if (df > 0) s0 = Math.max(s0, sHit); else s1 = Math.min(s1, sHit);
    }
    return s1 - s0 > 1e-6 ? [s0, s1] : null;
  };

  // The ground points to sample under the skirt (MODEL asks the GROUND at
  // each and keeps the lowest): every run's ends and a point a foot apart.
  const samplePoints = runList => runList.flatMap(r => {
    const len = Math.hypot(r.b.x - r.a.x, r.b.z - r.a.z);
    const k = Math.max(1, Math.ceil(len));
    return Array.from({ length: k + 1 }, (_, i) => ({
      x: r.a.x + (r.b.x - r.a.x) * (i / k), z: r.a.z + (r.b.z - r.a.z) * (i / k) }));
  });

  window.DraftDeckSkirt = Object.freeze({
    DEFAULTS, LIMITS, isOn, gradeInOf, ringOf, runs, boards, layout, solids, sliceRing, samplePoints,
  });
})();
}
