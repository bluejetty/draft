// THE FIXTURES IN 3D (jb, 1 Dec 2026: "start the 3D cabinets toilet etc").
//
// Every fixture on the plan stood up as simple solids at its real size, on
// its own floor, placed and turned exactly as the plan has it -- the same
// rectangle fixture-geometry.js gives the plan, the sections and OBJ / PROP,
// so the three can never disagree about where a cabinet is. Recognisable,
// not detailed: a cabinet is a box on a toe kick with a counter slab on top
// and its doors standing a hair proud; a sink is a hole in that counter with
// a bowl under it; a toilet is a bowl and a tank.
//
//   base cabinets   CABINET runs, DRAWERS, DOOR BASE, CORNER, SINK CABINET,
//                   SINK APRON, DW, ISLAND: 34 1/2" box on a 4" toe kick, a
//                   1 1/2" counter to 36", 1/2" over the front
//   uppers          wherever the plan dashes them (fixture-kinds hasUppers),
//                   12" deep (18" over a fridge), 54" up to 84"; 66" over a
//                   stove (room for a hood), 72" over a fridge
//   appliances      STOVE, FRIDGE, FRIDGE 30, DW, WASHER, DRYER
//   bath            TOILET, TUB (and its deck strips), SHOWER, STALL, VANITY,
//                   VANITY DRAWERS, PEDESTAL 24 / 30
//   laundry         SINK LAUNDRY on legs, SINK MOP on the floor
//   built-ins       PANTRY / CLOSET SHELF, SIDE PANEL, ROD (fixture-geometry
//                   builtInParts: the plan's own heights), the old CLOSET's
//                   shelf and rod
//   FULL HT CAB, PANTRY (its two walls, angled door and shelves), FIREPLACE
//
// Every face is kind 'fixture' (shower glass is 'glass'), filed under its
// level's chip. Not on a PRINT MODEL: house-mesh.js does not call this then.
// WALK walks through them: none is a floor or a wall to it (walk.js kinds).
(function () {
  'use strict';
  if (window.DraftFixtures3D) return;

  const IN = 1 / 12;
  const COLOURS = Object.freeze({
    cabinet: [244, 243, 238],
    front: [234, 233, 227],
    counter: [88, 90, 94],
    kick: [70, 70, 72],
    steel: [196, 199, 202],
    black: [32, 33, 36],
    porcelain: [250, 250, 248],
    wood: [214, 182, 134],
    rod: [196, 200, 204],
    surround: [104, 106, 110],
    fireGlass: [20, 22, 26],
    hearth: [150, 146, 138],
    porthole: [72, 78, 88],
    drywall: [238, 236, 230],
    door: [246, 246, 243],
    glass: [118, 168, 212],
  });

  // Heights, in feet off the finished floor.
  const KICK_H = 4 * IN, KICK_BACK = 3 * IN;
  const COUNTER_TOP = 36 * IN, COUNTER_T = 1.5 * IN;
  const BODY_TOP = COUNTER_TOP - COUNTER_T;
  const OVERHANG = 0.5 * IN;
  const UPPER_TOP = 84 * IN, UPPER_LOW = 54 * IN, UPPER_OVER_STOVE = 66 * IN, UPPER_OVER_FRIDGE = 72 * IN;
  const PROUD = 0.75 * IN, REVEAL = 0.125 * IN;
  // DRYWALL OFF THE FLOOR (jb, 6 Dec 2026): a wall's drywall stops this far
  // above the finished floor, no base trim; the bottom plate shows in the
  // gap painted the toe-kick colour and the flooring runs into it. jb is
  // still checking the figure (1/2" to 1"): change it here.
  const DRYWALL_FLOOR_GAP = 0.5 * IN, DRYWALL_T = 0.5 * IN;
  const FRIDGE_H = { fridge: 66 * IN, fridge30: 66 * IN };   // fixture-profiles.js stands both at 66"
  const STOVE_H = 35.6 * IN;
  const TALL_H = 82.75 * IN;
  const LAUNDRY_H = 38 * IN;
  const TUB_H = 20 * IN;
  const SINK_DEEP = 8 * IN;
  const SINK_RIM_D = 22 * IN, SINK_RIM_DOUBLE = 33 * IN, SINK_RIM_SINGLE = 25 * IN, SINK_END = 3 * IN, SINK_LIP = 1.5 * IN;

  // The floor the fixture being built stands on, for the helpers that lift
  // their own points (disc, rodAlong).
  const floorOf = { current: 0 };

  const sameHost = (a, b) => (a.wallId != null ? String(a.wallId) === String(b.wallId)
    : (a.host && b.host && String(a.host.id) === String(b.host.id)));
  const sameRun = (o, f) => sameHost(o, f) && String(o.levelId) === String(f.levelId)
    && (o.side === -1 ? -1 : 1) === (f.side === -1 ? -1 : 1)
    && Math.abs((Number(o.standoff) || 0) - (Number(f.standoff) || 0)) < 0.01;
  // [a0, a1] less every span in `cuts`, each piece longer than a quarter inch.
  const without = (a0, a1, cuts) => {
    let spans = [[a0, a1]];
    cuts.forEach(([c0, c1]) => {
      spans = spans.flatMap(([s0, s1]) => {
        if (c1 <= s0 || c0 >= s1) return [[s0, s1]];
        return [[s0, Math.max(s0, c0)], [Math.min(s1, c1), s1]];
      });
    });
    return spans.filter(([s0, s1]) => s1 - s0 > 0.25 * IN);
  };
  const ellipse = (cx, cz, rx, rz, u, n, sides = 20) => Array.from({ length: sides }, (_, i) => {
    const t = (i / sides) * Math.PI * 2, a = Math.cos(t) * rx, c = Math.sin(t) * rz;
    return { x: cx + u.x * a + n.x * c, z: cz + u.z * a + n.z * c };
  });

  function build({ saved, env, levelById, out, prism, holedSlab, facing, counts }) {
    const FG = window.DraftFixtureGeometry;
    const KINDS = window.DraftFixtureKinds;
    if (!FG || !env || typeof env.fixtures !== 'function') return;
    const fixtures = (env.fixtures() || []).filter(fx => fx && fx.kind);
    if (!fixtures.length) return;
    const walls = env.walls() || [];
    const geoOf = new Map();
    fixtures.forEach(fx => {
      let g = null;
      try { g = FG.fixtureGeometry(walls, fx); } catch (e) { g = null; }
      if (g && g.frame) geoOf.set(fx, g);
    });
    counts.fixtures = 0;

    fixtures.forEach(fx => {
      const wallGeo = geoOf.get(fx);
      const level = levelById[Number(fx.levelId)];
      if (!wallGeo || !level) return;
      const n0 = out.length;
      floorOf.current = level.floorTop;
      try { one(fx, wallGeo, level); } catch (e) { out.length = n0; return; }
      for (let i = n0; i < out.length; i += 1) out[i].group = level.group || `L${level.id}`;
      if (out.length > n0) counts.fixtures += 1;
    });

    function one(fx, wallGeo, level) {
      const kind = fx.kind;
      const floor = level.floorTop;
      // By the piece's own axes (a piece on its side: fixture-geometry's
      // `piece`), `a` along its width, `t` out from its back.
      const geo = wallGeo.piece ? { ...wallGeo, ...wallGeo.piece } : wallGeo;
      const F = geo.frame;
      const dir = geo.frontOff >= geo.backOff ? 1 : -1;
      const a0 = geo.tub ? geo.tubAlongStart : geo.alongStart;
      const a1 = geo.tub ? geo.tubAlongEnd : geo.alongEnd;
      const D = Math.abs(geo.frontOff - geo.backOff);
      const P = (a, t) => { const p = F.at(a, geo.backOff + dir * t); return { x: p.x, z: p.z }; };
      const U = { x: F.ux, z: F.uz }, N = { x: F.nx * dir, z: F.nz * dir };
      const ring = (b0, b1, t0, t1) => [P(b0, t0), P(b1, t0), P(b1, t1), P(b0, t1)];
      const box = (b0, b1, t0, t1, y0, y1, colour, kindOf = 'fixture') => {
        if (!(b1 - b0 > 1e-4) || !(Math.abs(t1 - t0) > 1e-4)) return;
        const from = out.length;
        prism(ring(b0, b1, Math.min(t0, t1), Math.max(t0, t1)), floor + y0, floor + y1, kindOf, colour, out);
        if (kindOf === 'glass') for (let i = from; i < out.length; i += 1) out[i].twoSided = true;
      };
      // A bowl: its walls round `rim` from `y0` to `y1` (open at the top,
      // seen from inside and out) and its bottom.
      const bowl = (rimRing, y0, y1, colour) => {
        rimRing.forEach((p, i) => {
          const q = rimRing[(i + 1) % rimRing.length];
          out.push({ pts: [{ x: p.x, y: floor + y0, z: p.z }, { x: q.x, y: floor + y0, z: q.z },
            { x: q.x, y: floor + y1, z: q.z }, { x: p.x, y: floor + y1, z: p.z }], kind: 'fixture', colour, twoSided: true });
        });
        prism(rimRing, floor + y0 - 0.5 * IN, floor + y0, 'fixture', colour, out);
      };
      const slabWithHoles = (outer, holes, y0, y1, colour) => holedSlab(outer, holes, floor + y0, floor + y1, 'fixture', colour, out, colour);
      // A row of door / drawer fronts across a face, `rows` [[y0, y1], ...]
      // in each bay, `bays` [[b0, b1], ...] along it.
      const fronts = (bays, rows, colour = COLOURS.front, at = D) => bays.forEach(([b0, b1]) => rows.forEach(([y0, y1]) => {
        box(b0 + REVEAL, b1 - REVEAL, at, at + PROUD, y0 + REVEAL, y1 - REVEAL, colour);
      }));
      const baysOf = (b0, b1, most = 2) => {
        const n = Math.max(1, Math.round((b1 - b0) / most));
        return Array.from({ length: n }, (_, i) => [b0 + (b1 - b0) * i / n, b0 + (b1 - b0) * (i + 1) / n]);
      };
      // Who else stands in this run, and whether an island holds this piece.
      const mates = fixtures.filter(o => o !== fx && o.kind !== 'island' && geoOf.has(o) && sameRun(o, fx) && !geoOf.get(o).piece);
      const spansOf = list => list.map(o => [geoOf.get(o).alongStart, geoOf.get(o).alongEnd]);
      const island = FG.islandHolding ? FG.islandHolding(fixtures, fx) : null;
      if (island && geoOf.has(island)) { heldBy(fx, geo, P, box, bowl); return; }

      // ── BASE CABINETS AND WHAT STANDS IN THEIR RUN ─────────────────────
      const baseBody = (spans, opts = {}) => spans.forEach(([b0, b1]) => {
        box(b0, b1, 0, D - KICK_BACK, 0, KICK_H, COLOURS.kick);
        box(b0, b1, 0, D, KICK_H, BODY_TOP, opts.colour || COLOURS.cabinet);
      });
      const counter = (spans, holes = []) => spans.forEach(([b0, b1]) => {
        const outer = ring(b0, b1, 0, D + OVERHANG);
        const inside = holes.filter(h => h.every(p => {
          const t = (p.x - P(0, 0).x) * N.x + (p.z - P(0, 0).z) * N.z;
          const a = (p.x - P(0, 0).x) * U.x + (p.z - P(0, 0).z) * U.z;
          return a > b0 && a < b1 && t > 0 && t < D + OVERHANG;
        }));
        slabWithHoles(outer, inside, BODY_TOP, COUNTER_TOP, COLOURS.counter);
      });
      // A drop-in sink in [b0, b1]: its bowls' rings, each a hole in the
      // counter with a steel bowl under it.
      // `rimIn` a SINK SIZE set by hand (fixture-kinds sinkSizeIn).
      const sinkBowls = (b0, b1, bowls, deepT = D, rimIn = null) => {
        const mid = (b0 + b1) / 2;
        const rimW = Math.max(0.5, Math.min(rimIn ? rimIn * IN : (bowls === 'single' ? SINK_RIM_SINGLE : SINK_RIM_DOUBLE), (b1 - b0) - 2 * SINK_END));
        const lo = mid - rimW / 2 + SINK_LIP, hi = mid + rimW / 2 - SINK_LIP, w = hi - lo;
        const rimD = Math.max(0.3, Math.min(SINK_RIM_D, deepT - 2 * IN));
        const c0 = deepT / 2 - rimD / 2 + SINK_LIP, c1 = deepT / 2 + rimD / 2 - SINK_LIP;
        let spans = [[lo, hi]];
        if (bowls !== 'single') {
          const gap = Math.min(2 * IN, w / 6) / 2, cut = lo + w * (bowls === 'right' ? 0.4 : bowls === 'left' ? 0.6 : 0.5);
          spans = [[lo, cut - gap], [cut + gap, hi]];
        }
        return spans.map(([s0, s1]) => ring(s0, s1, c0, c1));
      };
      const sinkSet = rings => rings.forEach(r => bowl(r, COUNTER_TOP - SINK_DEEP, COUNTER_TOP - 0.05 * IN, COLOURS.steel));
      const sinkSizeOf = f => (window.DraftFixtureKinds?.sinkSizeIn ? window.DraftFixtureKinds.sinkSizeIn(f) : null);
      const bowlsOf = f => (window.DraftRender2D && window.DraftRender2D.sinkBowlsOf ? window.DraftRender2D.sinkBowlsOf(f) : 'double');

      if (kind === 'cabinet') {
        // The run less every piece standing in it: each draws its own.
        const spans = without(a0, a1, spansOf(mates));
        baseBody(spans);
        spans.forEach(([b0, b1]) => fronts(baysOf(b0, b1), [[BODY_TOP - 6 * IN, BODY_TOP], [KICK_H, BODY_TOP - 6 * IN]]));
        counter(spans);
      } else if (kind === 'drawerbase') {
        baseBody([[a0, a1]]);
        const h = (BODY_TOP - KICK_H) / 4;
        fronts([[a0, a1]], [0, 1, 2, 3].map(i => [KICK_H + h * i, KICK_H + h * (i + 1)]));
        counter([[a0, a1]]);
      } else if (kind === 'doorbase' || kind === 'cornerbase') {
        baseBody([[a0, a1]]);
        let doorSpan = [a0, a1];
        if (kind === 'cornerbase' && wallGeo.decks) {
          // The other leg: body and counter, the fronts on this leg clear of
          // the dead corner.
          wallGeo.decks.forEach(r => {
            prism(r, floor + KICK_H, floor + BODY_TOP, 'fixture', COLOURS.cabinet, out);
            prism(r, floor + BODY_TOP, floor + COUNTER_TOP, 'fixture', COLOURS.counter, out);
          });
          const c = wallGeo.cornerAlong > wallGeo.legAlong ? 1 : -1;
          doorSpan = c > 0 ? [a0, Math.min(a1, wallGeo.legAlong)] : [Math.max(a0, wallGeo.legAlong), a1];
        }
        fronts([doorSpan], [[BODY_TOP - 6 * IN, BODY_TOP], [KICK_H, BODY_TOP - 6 * IN]]);
        counter([[a0, a1]]);
      } else if (kind === 'sinkbase' || kind === 'sink') {
        const apron = kind === 'sink';
        baseBody([[a0, a1]]);
        const rings = sinkBowls(a0, a1, apron ? 'single' : bowlsOf(fx), D, sinkSizeOf(fx));
        if (apron) {
          box(a0 + 1 * IN, a1 - 1 * IN, D, D + PROUD, BODY_TOP - 9 * IN, BODY_TOP, COLOURS.porcelain);
          fronts(baysOf(a0, a1, 1.5), [[KICK_H, BODY_TOP - 9 * IN]]);
        } else {
          fronts([[a0, a1]], [[BODY_TOP - 6 * IN, BODY_TOP]]);
          fronts(baysOf(a0, a1, 1.5).length > 1 ? baysOf(a0, a1, 1.5) : [[a0, (a0 + a1) / 2], [(a0 + a1) / 2, a1]], [[KICK_H, BODY_TOP - 6 * IN]]);
        }
        counter([[a0, a1]], rings);
        sinkSet(rings);
      } else if (kind === 'dish') {
        box(a0, a1, 0, D - KICK_BACK, 0, KICK_H, COLOURS.kick);
        box(a0, a1, 0, D, KICK_H, BODY_TOP, COLOURS.steel);
        box(a0 + REVEAL, a1 - REVEAL, D, D + PROUD, BODY_TOP - 4 * IN, BODY_TOP - REVEAL, COLOURS.black);
        counter([[a0, a1]]);
      } else if (kind === 'island') {
        // ITS TOE KICK a plain rectangle under the cabinet box, set back
        // from its doors (its back, t = 0) and tight to the pony wall or
        // the far face -- no gap between cabinet and pony wall (jb, 6 Dec
        // 2026: "no gap between the cabinet and the pony wall for extra
        // support").
        // An island with no pony wall (old files) is set back both sides.
        const wallFt = FG.islandReach ? FG.islandReach(fx, geo).wall : 0;
        box(a0, a1, KICK_BACK, wallFt > 0 ? D : D - KICK_BACK, 0, KICK_H, COLOURS.kick);
        box(a0, a1, 0, D, KICK_H, BODY_TOP, COLOURS.cabinet);
        // Its doors face the counter it stands off (its back), its pieces
        // cut through its top.
        const held = fixtures.filter(o => o !== fx && geoOf.has(o) && FG.islandHolding(fixtures, o) === fx);
        const holes = [];
        held.forEach(o => {
          const g = geoOf.get(o);
          if (o.kind === 'sinkbase' || o.kind === 'sink') {
            const rings = sinkBowls(g.alongStart, g.alongEnd, o.kind === 'sink' ? 'single' : bowlsOf(o), D, sinkSizeOf(o));
            holes.push(...rings);
            sinkSet(rings);
          }
        });
        // ITS OWN SINK (jb, 1 Dec 2026): a double drop-in centred on it, or
        // slid over beside a DW (jb, 2 Dec 2026: sinkShift).
        if (FG.islandSinkOf && FG.islandSinkOf(fx)) {
          const shift = FG.islandSinkShift ? FG.islandSinkShift(fx) : 0;
          const rings = sinkBowls(a0 + shift, a1 + shift, 'double', D, FG.islandSinkSizeIn ? FG.islandSinkSizeIn(fx) : null);
          holes.push(...rings);
          sinkSet(rings);
        }
        // ITS DOORS, less the bays a DW it holds stands in (heldBy draws
        // that door).
        const dishSpans = held.filter(o => o.kind === 'dish').map(o => [geoOf.get(o).alongStart, geoOf.get(o).alongEnd]);
        // A PENINSULA'S CORNER (jb, 8 Dec 2026): dead space, no doors, its
        // 4" deck proud of the door side, cabinet-faced like the CORNER's.
        const pen = geo.peninsula;
        if (pen) {
          const c0 = Math.min(pen.cornerAlong, pen.innerAlong), c1 = Math.max(pen.cornerAlong, pen.innerAlong);
          dishSpans.push([c0, c1]);
          const deckT = FG.PENINSULA_DECK_FT || 4 * IN;
          box(c0, c1, -deckT, 0, KICK_H, BODY_TOP, COLOURS.cabinet);
          box(c0, c1, -deckT + KICK_BACK, 0, 0, KICK_H, COLOURS.kick);
          box(c0 + REVEAL, c1 - REVEAL, -deckT - PROUD, -deckT, KICK_H + REVEAL, BODY_TOP - REVEAL, COLOURS.front);
        }
        without(a0, a1, dishSpans).forEach(([s0, s1]) => baysOf(s0, s1)
          .forEach(([b0, b1]) => box(b0 + REVEAL, b1 - REVEAL, -PROUD, 0, KICK_H + REVEAL, BODY_TOP - REVEAL, COLOURS.front)));
        // ITS OWN OVERHANG EACH SIDE, and the 2x4 PONY WALL against the
        // cabinet's front, floor to counter (jb, 1 Dec 2026).
        const r = FG.islandReach ? FG.islandReach(fx, geo) : { lo: OVERHANG, hi: OVERHANG, back: OVERHANG, front: OVERHANG, wall: 0 };
        // The pony wall: drywall from the floor gap up, the plate inside its
        // drywall painted the kick colour in the gap (jb, 6 Dec 2026).
        if (r.wall > 0) {
          const g = Math.min(DRYWALL_FLOOR_GAP, BODY_TOP / 2), t = Math.min(DRYWALL_T, r.wall / 3);
          box(a0, a1, D, D + r.wall, g, BODY_TOP, COLOURS.drywall);
          box(a0 + t, a1 - t, D, D + r.wall - t, 0, g, COLOURS.kick);
        }
        const top = pen && FG.islandCounterRing ? FG.islandCounterRing(fx, geo).map(p => ({ x: p.x, z: p.z })) : null;
        slabWithHoles(top || ring(a0 - r.lo, a1 + r.hi, -r.back, D + r.front), holes, BODY_TOP, COUNTER_TOP, COLOURS.counter);
      } else if (kind === 'stove') {
        box(a0, a1, 0, D, 0, STOVE_H - 0.5 * IN, COLOURS.steel);
        box(a0, a1, 0, D, STOVE_H - 0.5 * IN, STOVE_H, COLOURS.black);
        box(a0, a1, 0, 3 * IN, STOVE_H, STOVE_H + 4 * IN, COLOURS.steel);
        // The oven door's glass, and four burners.
        box(a0 + 3 * IN, a1 - 3 * IN, D, D + 0.25 * IN, 8 * IN, 26 * IN, COLOURS.black);
        const w = a1 - a0, mid = (a0 + a1) / 2;
        [[-1, 0.38], [1, 0.38], [-1, 0.72], [1, 0.72]].forEach(([s, f]) => {
          const c = P(mid + s * w / 4, D * f);
          prism(ellipse(c.x, c.z, 3.5 * IN, 3.5 * IN, U, N, 12), floor + STOVE_H, floor + STOVE_H + 0.25 * IN, 'fixture', COLOURS.surround, out);
        });
      } else if (kind === 'fridge' || kind === 'fridge30') {
        const H = FRIDGE_H[kind];
        box(a0, a1, 0, D, 0, H, COLOURS.steel);
        if (kind === 'fridge') {
          const mid = (a0 + a1) / 2;
          fronts([[a0, mid], [mid, a1]], [[4 * IN, H]], COLOURS.steel);
        } else fronts([[a0, a1]], [[48.2 * IN, H], [4 * IN, 48.2 * IN]], COLOURS.steel);
      } else if (kind === 'tallcab') {
        box(a0, a1, 0, D - KICK_BACK, 0, KICK_H, COLOURS.kick);
        box(a0, a1, 0, D, KICK_H, TALL_H, COLOURS.cabinet);
        fronts([[a0, a1]], [[KICK_H, 58 * IN], [58 * IN, TALL_H]]);
      } else if (kind === 'pantry') {
        pantry(fx, wallGeo, level, { a0, a1, D, P, box, dir });
      } else if (kind === 'washer' || kind === 'dryer') {
        box(a0, a1, 0, D, 0, LAUNDRY_H, COLOURS.porcelain);
        box(a0, a1, 0, 4 * IN, LAUNDRY_H, LAUNDRY_H + 4 * IN, COLOURS.porcelain);
        // A round door on the front, a hair proud.
        const c = (a0 + a1) / 2;
        const ringV = Array.from({ length: 20 }, (_, i) => {
          const t = (i / 20) * Math.PI * 2;
          return { a: c + Math.cos(t) * 7.5 * IN, y: 20 * IN + Math.sin(t) * 7.5 * IN };
        });
        disc(ringV, D, D + 1 * IN, COLOURS.porthole, P);
      } else if (kind === 'toilet') {
        const mid = (a0 + a1) / 2;
        const half = Math.min(10 * IN, (a1 - a0) / 2);
        box(mid - half, mid + half, 2 * IN, 9.5 * IN, 14.7 * IN, 28.5 * IN, COLOURS.porcelain);
        const bc = P(mid, 18 * IN);
        prism(ellipse(bc.x, bc.z, 5 * IN, 7 * IN, U, N), floor, floor + 9 * IN, 'fixture', COLOURS.porcelain, out);
        const bowlC = P(mid, 18.5 * IN);
        prism(ellipse(bowlC.x, bowlC.z, 7.2 * IN, 9.8 * IN, U, N), floor + 9 * IN, floor + 15 * IN, 'fixture', COLOURS.porcelain, out);
        prism(ellipse(bowlC.x, bowlC.z, 7.4 * IN, 10 * IN, U, N), floor + 15 * IN, floor + 16 * IN, 'fixture', COLOURS.porcelain, out);
      } else if (kind === 'tub') {
        const ends = 4 * IN, sides = 3 * IN;
        slabWithHoles(ring(a0, a1, 0, D), [ring(a0 + ends, a1 - ends, sides, D - sides)], 0, TUB_H, COLOURS.porcelain);
        box(a0 + ends, a1 - ends, sides, D - sides, 0, 4 * IN, COLOURS.porcelain);
        (wallGeo.decks || []).forEach(r => prism(r, floor, floor + TUB_H, 'fixture', COLOURS.porcelain, out));
      } else if (kind === 'shower' || kind === 'stall') {
        const curb = 4 * IN, wall = 2.5 * IN;
        slabWithHoles(ring(a0, a1, 0, D), [ring(a0 + wall, a1 - wall, wall, D - wall)], 0, curb, COLOURS.porcelain);
        box(a0 + wall, a1 - wall, wall, D - wall, 0, 1 * IN, COLOURS.porcelain);
        // Glass across the front, and down each end no wall closes.
        const G = 0.375 * IN, top = 78 * IN;
        box(a0, a1, D - wall / 2 - G / 2, D - wall / 2 + G / 2, curb, top, COLOURS.glass, 'glass');
        if (!wallGeo.piece) {
          const faces = FG.crossFaces ? FG.crossFaces(walls, wallGeo.wall, wallGeo.side) : [];
          const closed = along => faces.some(([f0, f1]) => along > f0 - 3 * IN && along < f1 + 3 * IN);
          if (!closed(a0)) box(a0 + wall / 2 - G / 2, a0 + wall / 2 + G / 2, 0, D - wall / 2 - G / 2, curb, top, COLOURS.glass, 'glass');
          if (!closed(a1)) box(a1 - wall / 2 - G / 2, a1 - wall / 2 + G / 2, 0, D - wall / 2 - G / 2, curb, top, COLOURS.glass, 'glass');
        }
      } else if (kind === 'vanity' || kind === 'vanitydrawers') {
        // THE VANITY, doors or four drawers, its sink on or off (jb, 1 Dec
        // 2026), the backsplash along the wall either way.
        const spans = kind === 'vanity' ? without(a0, a1, spansOf(mates)) : [[a0, a1]];
        baseBody(spans);
        if (kind === 'vanity') {
          spans.forEach(([b0, b1]) => fronts(baysOf(b0, b1, 1.5), [[KICK_H, BODY_TOP - 2 * IN]]));
        } else {
          const h = (BODY_TOP - KICK_H) / 4;
          fronts([[a0, a1]], [0, 1, 2, 3].map(i => [KICK_H + h * i, KICK_H + h * (i + 1)]));
        }
        const sink = KINDS && KINDS.vanityHasSink ? KINDS.vanityHasSink(fx) : kind === 'vanity';
        if (sink) {
          // One basin, centred on the piece, as the plan draws it.
          const mid = (a0 + a1) / 2;
          const rx = Math.max(1 * IN, Math.min(8.5 * IN, (a1 - a0) / 2 - 2 * IN)), rz = Math.min(7 * IN, D / 2 - 2 * IN);
          const c = P(mid, D / 2 + 1 * IN);
          const basin = ellipse(c.x, c.z, rx, rz, U, N);
          counter(spans, [basin]);
          bowl(basin, COUNTER_TOP - 6 * IN, COUNTER_TOP - 0.05 * IN, COLOURS.porcelain);
        } else {
          counter(spans);
        }
        box(a0, a1, 0, 0.75 * IN, COUNTER_TOP, COUNTER_TOP + 3.5 * IN, COLOURS.counter);
      } else if (kind === 'pedestal' || kind === 'pedestal30') {
        const mid = (a0 + a1) / 2;
        const c = P(mid, D / 2), col = P(mid, D / 2 - 1 * IN);
        prism(ellipse(col.x, col.z, 3.5 * IN, 3 * IN, U, N), floor, floor + 30 * IN, 'fixture', COLOURS.porcelain, out);
        const outer = ellipse(c.x, c.z, (a1 - a0) / 2, D / 2, U, N, 24);
        const inner = ellipse(c.x, c.z + 0, (a1 - a0) / 2 - 2.5 * IN, D / 2 - 3 * IN, U, N, 24);
        slabWithHoles(outer, [inner], 30 * IN, 34 * IN, COLOURS.porcelain);
        bowl(inner, 29 * IN, 34 * IN - 0.05 * IN, COLOURS.porcelain);
      } else if (kind === 'laundrysink') {
        const legs = 1.5 * IN, low = 20 * IN, top = 34 * IN;
        [[a0, 0], [a1 - legs, 0], [a0, D - legs], [a1 - legs, D - legs]].forEach(([a, t]) => box(a + 1 * IN * (a === a0 ? 1 : -1), a + legs + 1 * IN * (a === a0 ? 1 : -1), t + (t ? -1 * IN : 1 * IN), t + legs + (t ? -1 * IN : 1 * IN), 0, low, COLOURS.porcelain));
        slabWithHoles(ring(a0, a1, 0, D), [ring(a0 + 1 * IN, a1 - 1 * IN, 1 * IN, D - 1 * IN)], low, top, COLOURS.porcelain);
        box(a0 + 1 * IN, a1 - 1 * IN, 1 * IN, D - 1 * IN, low, low + 1 * IN, COLOURS.porcelain);
      } else if (kind === 'mopsink') {
        slabWithHoles(ring(a0, a1, 0, D), [ring(a0 + 2 * IN, a1 - 2 * IN, 2 * IN, D - 2 * IN)], 0, 10 * IN, COLOURS.porcelain);
        box(a0 + 2 * IN, a1 - 2 * IN, 2 * IN, D - 2 * IN, 0, 1 * IN, COLOURS.porcelain);
      } else if (FG.isBuiltIn && FG.isBuiltIn(fx)) {
        builtIn(fx, { a0, a1, box, P });
      } else if (kind === 'closet') {
        // The old CLOSET (no longer offered): its shelf and rod.
        box(a0, a1, 0, 1.25, 6 - 0.75 * IN, 6, COLOURS.wood);
        rodAlong(a0, a1, 1, 5.5, P);
      } else if (kind === 'fireplace') {
        fireplace(fx, wallGeo, { a0, a1, D, box });
      } else return;

      // ── THE UPPERS OVER IT ───────────────────────────────────────────
      if (KINDS && KINDS.hasUppers && KINDS.hasUppers(fx) && !wallGeo.piece) {
        const spans = kind === 'cabinet'
          ? without(a0, a1, spansOf(mates.filter(o => o.kind !== 'cabinet')))
          : [[a0, a1]];
        const deep = Math.min(kind === 'fridge' || kind === 'fridge30' ? 18 * IN : 12 * IN, D);
        const low = kind === 'stove' ? UPPER_OVER_STOVE : (kind === 'fridge' || kind === 'fridge30') ? UPPER_OVER_FRIDGE : UPPER_LOW;
        spans.forEach(([b0, b1]) => {
          box(b0, b1, 0, deep, low, UPPER_TOP, COLOURS.cabinet);
          baysOf(b0, b1, 1.5).forEach(([c0, c1]) => box(c0 + REVEAL, c1 - REVEAL, deep, deep + PROUD, low + REVEAL, UPPER_TOP - REVEAL, COLOURS.front));
        });
      }
    }

    // A flat shape stood upright on the piece's front (or back) plane, made
    // `t0..t1` thick out from the piece's back: [{ a, y }] round it.
    function disc(ringV, t0, t1, colour, P) {
      const at = (v, t) => { const p = P(v.a, t); return { x: p.x, y: 0, z: p.z }; };
      // As a prism on its side: build the cap faces and the sides by hand.
      const lift = (v, t) => { const p = at(v, t); return { x: p.x, y: v.y + floorOf.current, z: p.z }; };
      const front = ringV.map(v => lift(v, t1)), back = ringV.map(v => lift(v, t0));
      const o = front[0], ref = lift(ringV[0], t1 + 1);
      const outward = { x: ref.x - o.x, y: 0, z: ref.z - o.z };
      facing(front, outward, 'fixture', colour, null, out);
      facing(back, { x: -outward.x, y: 0, z: -outward.z }, 'fixture', colour, null, out);
      front.forEach((p, i) => {
        const j = (i + 1) % front.length;
        const mid = { x: (p.x + front[j].x) / 2, y: (p.y + front[j].y) / 2, z: (p.z + front[j].z) / 2 };
        const cy = ringV.reduce((s, v) => s + v.y, 0) / ringV.length + floorOf.current;
        const ca = ringV.reduce((s, v) => s + v.a, 0) / ringV.length;
        const centre = lift({ a: ca, y: cy - floorOf.current }, t1);
        facing([back[i], back[j], front[j], p], { x: mid.x - centre.x, y: mid.y - centre.y, z: mid.z - centre.z }, 'fixture', colour, null, out);
      });
    }
    // A round rod along the piece from a0 to a1, `off` out from its back,
    // its centre `h` off the floor.
    function rodAlong(b0, b1, off, h, P, dia = 1.25 * IN) {
      const sides = 10;
      const ringV = Array.from({ length: sides }, (_, i) => {
        const t = (i / sides) * Math.PI * 2;
        return { t: off + Math.cos(t) * dia / 2, y: h + Math.sin(t) * dia / 2 };
      });
      const pt = (a, v) => { const p = P(a, v.t); return { x: p.x, y: floorOf.current + v.y, z: p.z }; };
      const axis = (() => { const p = P(b0, off), q = P(b1, off); const L = Math.hypot(q.x - p.x, q.z - p.z) || 1; return { x: (q.x - p.x) / L, y: 0, z: (q.z - p.z) / L }; })();
      ringV.forEach((v, i) => {
        const w = ringV[(i + 1) % sides];
        const p = pt(b0, v), q = pt(b0, w), mid = pt((b0 + b1) / 2, { t: (v.t + w.t) / 2, y: (v.y + w.y) / 2 });
        const centre = pt((b0 + b1) / 2, { t: off, y: h });
        facing([p, q, pt(b1, w), pt(b1, v)], { x: mid.x - centre.x, y: mid.y - centre.y, z: mid.z - centre.z }, 'fixture', COLOURS.rod, null, out);
      });
      facing(ringV.map(v => pt(b0, v)), { x: -axis.x, y: 0, z: -axis.z }, 'fixture', COLOURS.rod, null, out);
      facing(ringV.map(v => pt(b1, v)), axis, 'fixture', COLOURS.rod, null, out);
    }

    // ── THE BUILT-INS: the plan's own shelves, panels and rod ────────────
    function builtIn(fx, { a0, a1, box, P }) {
      const parts = FG.builtInParts(fx);
      if (!parts) return;
      const t = parts.thick;
      const ends = FG.builtInPanelEnds ? FG.builtInPanelEnds(fx) : { lo: false, hi: false };
      const inLo = ends.lo ? t : 0, inHi = ends.hi ? t : 0;
      if (ends.lo) box(a0, a0 + t, 0, parts.depth, 0, parts.endH, COLOURS.wood);
      if (ends.hi) box(a1 - t, a1, 0, parts.depth, 0, parts.endH, COLOURS.wood);
      // Its middle supports, the shelves cut into bays between them.
      const n = parts.mids || 0;
      const spans = FG.builtInMiddleSpans ? FG.builtInMiddleSpans(a0, a1, t, inLo, inHi, n) : [];
      spans.forEach(([b0, b1]) => box(b0, b1, 0, parts.depth, 0, parts.endH, COLOURS.wood));
      const bays = spans.length ? FG.builtInBays(a0, a1, t, inLo, inHi, n) : [[a0 + inLo, a1 - inHi]];
      parts.shelves.forEach(sh => bays.forEach(([s0, s1]) => box(s0, s1, 0, sh.d, sh.h - t, sh.h, COLOURS.wood)));
      if (parts.kind === 'sidepanel') box(a0, a1, 0, parts.depth, 0, parts.panelH, COLOURS.wood);
      if (parts.rod) rodAlong(a0 + inLo + 0.5 * IN, a1 - inHi - 0.5 * IN, parts.rod.off, parts.rod.h, P);
    }

    // ── THE PANTRY: a 4' x 4' walk-in in a corner ───────────────────────
    // As the plan draws it (render-2d.js): the corner closed by the crossing
    // wall at one end, a 45-degree door across the other front corner, its
    // shelves along the back. Two short 2x4 walls to the storey's wall top,
    // the door a white slab to 6'-8".
    function pantry(fx, wallGeo, level, { a0, a1, D, P, box }) {
      const faces = FG.crossFaces ? FG.crossFaces(walls, wallGeo.wall) : [];
      const near = along => faces.some(([f0, f1]) => along > f0 - 0.35 && along < f1 + 0.35);
      const openAtHi = near(a0) || !near(a1);
      const cut = Math.min(2.5, (a1 - a0) * 0.6);
      const T = 3.5 * IN;
      const H = Number.isFinite(level.wallTop) && level.wallTop > level.floorTop + 7 ? Math.min(level.wallTop - level.floorTop, 9) : 8;
      const doorH = 80 * IN;
      // Front wall from the closed end to the door, side wall from the back
      // to the door's other jamb.
      if (openAtHi) {
        box(a0, a1 - cut, D - T, D, 0, H, COLOURS.drywall);
        box(a1 - T, a1, 0, D - cut, 0, H, COLOURS.drywall);
      } else {
        box(a0 + cut, a1, D - T, D, 0, H, COLOURS.drywall);
        box(a0, a0 + T, 0, D - cut, 0, H, COLOURS.drywall);
      }
      // The angled door and the wall over it.
      const p = openAtHi ? P(a1 - cut, D - T / 2) : P(a0 + cut, D - T / 2);
      const q = openAtHi ? P(a1 - T / 2, D - cut) : P(a0 + T / 2, D - cut);
      const L = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      const ux = (q.x - p.x) / L, uz = (q.z - p.z) / L, nx = -uz, nz = ux;
      const slab = (h0, h1, th, colour) => prism([
        { x: p.x + nx * th, z: p.z + nz * th }, { x: q.x + nx * th, z: q.z + nz * th },
        { x: q.x - nx * th, z: q.z - nz * th }, { x: p.x - nx * th, z: p.z - nz * th }], level.floorTop + h0, level.floorTop + h1, 'fixture', colour, out);
      slab(0, doorH, 0.875 * IN, COLOURS.door);
      slab(doorH, H, T / 2, COLOURS.drywall);
      // Shelves along the back, a foot deep.
      [3, 4.5, 6].forEach(h => box(a0 + (openAtHi ? 0 : T), a1 - (openAtHi ? T : 0), 0, 1, h - 0.75 * IN, h, COLOURS.wood));
    }

    // ── THE FIREPLACE: its face at the wall, the hearth in front ─────────
    // fixture-geometry fireplaceParts: the frame round the OPENING, the
    // frame's 2" proud of the wall, the hearth (THRESHOLD) out from it. The
    // body is in the wall: what shows is the surround, the dark glass in the
    // opening, and the stone hearth.
    function fireplace(fx, wallGeo, { a0, a1, D, box }) {
      const fp = FG.fireplaceParts(fx);
      const face = D - fp.frameDepth;     // the wall's room face
      const mid = (a0 + a1) / 2;
      const glassLow = 12 * IN, glassHigh = glassLow + 22 * IN, top = glassHigh + fp.frame;
      const o0 = mid - fp.opening / 2, o1 = mid + fp.opening / 2;
      // The surround round the opening.
      box(a0, o0, face, D, 0, top, COLOURS.surround);
      box(o1, a1, face, D, 0, top, COLOURS.surround);
      box(o0, o1, face, D, glassHigh, top, COLOURS.surround);
      box(o0, o1, face, D, 0, glassLow, COLOURS.surround);
      // The glass, set back in the opening.
      box(o0, o1, face, D - 0.5 * IN, glassLow, glassHigh, COLOURS.fireGlass);
      if (fp.hearth > 0) {
        const hw = fp.hearthWidth / 2;
        box(mid - hw, mid + hw, D, D + fp.hearth, 0, 1.5 * IN, COLOURS.hearth);
      }
    }

    // A piece an ISLAND holds: the island is its body and top; a stove's
    // cooktop sits on that top, a DW shows its steel door. A sink cuts the
    // island's top (built with the island).
    function heldBy(fx, geo, P, box) {
      const a0 = geo.alongStart, a1 = geo.alongEnd;
      const D = Math.abs(geo.frontOff - geo.backOff);
      if (fx.kind === 'stove') box(a0 + 2 * IN, a1 - 2 * IN, 2 * IN, D - 2 * IN, COUNTER_TOP, COUNTER_TOP + 0.25 * IN, COLOURS.black);
      // A DW's door on the island's door side -- its back, toward the
      // counter it stands off -- under the island's top (jb, 2 Dec 2026),
      // not out on the seating side behind the pony wall.
      if (fx.kind === 'dish') {
        box(a0 + REVEAL, a1 - REVEAL, -PROUD, 0, KICK_H + REVEAL, BODY_TOP - 4 * IN, COLOURS.steel);
        box(a0 + REVEAL, a1 - REVEAL, -PROUD, 0, BODY_TOP - 4 * IN, BODY_TOP - REVEAL, COLOURS.black);
      }
    }
  }
  window.DraftFixtures3D = Object.freeze({ build, COLOURS });
})();
