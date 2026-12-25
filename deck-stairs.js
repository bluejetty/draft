// DECK STAIRS — an outside stair off the edge of a deck, down to a concrete
// pad on the ground.
//
// jb, 30 Nov 2026: "i'm going to need a 'special' set of stairs for the
// exterior that i can put on the edge of the deck, can we make it default
// 42" wide and on the 'ground' place a 4x4 conc pad that sits 1" above grade
// that the edge of the stair stringers can rest and the owner can step onto
// the concrete slab at bottom. the steps should be 6" min to 7.5" max rise.
// run same as int stairs. make the material default the deck wood colour" --
// "just straight one for now" -- "length will depend on height from top of
// deck to grade level (top of placed conc pad)".
//
// ONE STRAIGHT FLIGHT. Its record (drawing.deckStairs[]):
//
//   { id: 'deckstair-N', levelId, deckId,   -- the storey and the deck floor
//     start: {x, z},                       -- the middle of its top, on the
//                                             deck's edge
//     dir: {x, z},                         -- the way it runs down, square
//                                             off that edge, a unit vector
//     widthIn: 42,
//     riserCount,                          -- the drafter's own count (+/-),
//                                             absent = the fewest that fit
//     risers: 'open' | 'closed',           -- absent = open
//     padWidthFt: 4, padLengthFt: 4, padThickIn: 4,
//     gradeIn,                             -- the ground at the pad, inches
//                                             from house grade (MODEL fills
//                                             it in from the GROUND)
//   }
//
// THE RISE is from the top of the deck down to the top of the pad, which
// stands 1" above the ground at the pad. Every riser between 6" and 7 1/2";
// the fewest that keep under 7 1/2" unless the drafter asked for more. The
// deck is the top step, so there is one tread fewer than risers. Treads are
// the office's interior TREAD RUN (stair-geometry.js, 10" unless STANDARDS
// says otherwise) plus a 1" nosing: two 5/4 x 6 deck boards.
//
// THE PAD sits under the stringers' heel, so the whole level cut of every
// stringer bears on concrete, and runs out past the bottom step to make
// the landing; 4'-0" x 4'-0" x 4" thick, as wide as the stair at least.
//
// Loaded by MODEL.html (the tool and the plan), the elevations and sections
// (cut-view.js) and the ROUGH 3D viewer, so all of them build the stair from
// the same numbers.
if (!window.DraftDeckStairs) {
(() => {
  const DEFAULTS = Object.freeze({
    widthIn: 42,
    minRiserIn: 6,
    maxRiserIn: 7.5,
    // THE CODE'S LEAST (NBC 2020 9.8.4.1., 125 mm): 6" is kept where a count
    // of risers allows it, and a rise no count keeps at 6" or more may go
    // down to this before it is said to be short (jb, 14 Dec 2026: "try to
    // keep the stairs at 6" if possible but allow less if needed").
    codeMinRiserIn: 4.9375,
    padWidthFt: 4,
    padLengthFt: 4,
    padThickIn: 4,
    padAboveGradeIn: 1,
    padHatch: 'conc',
    padHatchColor: '#a8a8a8',
  });
  const LIMITS = Object.freeze({
    widthIn: [30, 120],
    padWidthFt: [2, 20],
    padLengthFt: [2, 20],
    padThickIn: [3, 12],
    gradeIn: [-240, 240],
  });
  // As built (the interior stair's own numbers, viewer/house-mesh.js
  // buildStair): 2x12 stringers notched to the steps, no more than 16"
  // apart; treads two 5/4 x 6 boards (1" x 5 1/2") with a 1" nosing; a
  // closed riser is a 3/4" board.
  const BOARD_IN = 1;
  const BOARD_WIDE_IN = 5.5;
  const NOSE_IN = 1;
  const STRINGER_THICK_IN = 1.5;
  const STRINGER_DEEP_IN = 11.25;
  const STRINGER_MAX_OC_IN = 16;
  const RISER_BOARD_IN = 0.75;
  // AT THE TOP (jb, 1 Dec 2026: "at the top we should put in 1.5" backer and
  // then a 0.5" nosing ... riser edge will be 1.5" from deck edge ... the
  // edge of step will be 2" from the deck edge"): a 1 1/2" backer board on
  // the deck's face that the stringers hang from, so the top riser stands
  // 1 1/2" out; a top board at the deck's level 2" out over it.
  const BACKER_IN = 1.5;
  const TOP_NOSE_IN = 0.5;

  const num = v => (v === null || v === undefined || v === '' ? NaN : Number(v));
  const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
  const isPt = p => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.z));

  // The office's interior tread run ("run same as int stairs").
  const treadRunIn = () => {
    const SG = window.DraftStairGeometry;
    const run = SG && SG.stairStandards ? Number(SG.stairStandards().treadRunIn) : NaN;
    return Number.isFinite(run) && run > 0 ? run : 10;
  };

  // ── THE RECORD ──────────────────────────────────────────────────────────
  // What a file may hold, read back; null for a record that cannot be a
  // stair. Fields left at their default are left out, so an untouched stair
  // saves small.
  const clean = (raw, { levelIds } = {}) => {
    if (!raw || typeof raw !== 'object' || !isPt(raw.start) || !isPt(raw.dir)) return null;
    const levelId = Number(raw.levelId);
    if (!Number.isFinite(levelId)) return null;
    if (levelIds && typeof levelIds.has === 'function' && levelIds.size && !levelIds.has(levelId)) return null;
    const dx = Number(raw.dir.x), dz = Number(raw.dir.z), len = Math.hypot(dx, dz);
    if (!(len > 1e-9)) return null;
    const out = {
      id: typeof raw.id === 'string' && raw.id ? raw.id : null,
      levelId,
      deckId: raw.deckId ?? null,
      start: { x: Number(raw.start.x), z: Number(raw.start.z) },
      dir: { x: dx / len, z: dz / len },
    };
    if (!out.id) return null;
    const w = num(raw.widthIn);
    if (Number.isFinite(w)) out.widthIn = clamp(w, LIMITS.widthIn);
    if (Number.isInteger(Number(raw.riserCount)) && Number(raw.riserCount) > 0) out.riserCount = Number(raw.riserCount);
    if (raw.risers === 'closed') out.risers = 'closed';
    ['padWidthFt', 'padLengthFt', 'padThickIn'].forEach(key => {
      const v = num(raw[key]);
      if (Number.isFinite(v)) out[key] = clamp(v, LIMITS[key]);
    });
    const g = num(raw.gradeIn);
    if (Number.isFinite(g)) out.gradeIn = clamp(g, LIMITS.gradeIn);
    if (raw.gradeHand === true) out.gradeHand = true;
    // THE PAD'S HATCH AND ITS MARKS' COLOUR (jb, 20 Dec 2026: "i can also
    // adjust that hatch myself"): a SHAPE hatch id or 'none', and a #rrggbb.
    // Absent is CONC in light grey.
    if (typeof raw.padHatch === 'string' && /^[a-z_]{1,24}$/.test(raw.padHatch)) out.padHatch = raw.padHatch;
    if (/^#[0-9a-f]{6}$/i.test(String(raw.padHatchColor ?? ''))) out.padHatchColor = String(raw.padHatchColor).toLowerCase();
    // ITS HATCH SCALE (jb, 20 Dec 2026), 0.1 to 20; absent is 1.
    const hs = num(raw.padHatchScale);
    if (Number.isFinite(hs) && hs > 0 && hs !== 1) out.padHatchScale = Math.max(0.1, Math.min(20, hs));
    return out;
  };
  const cleanList = (list, opts) => {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).map(r => clean(r, opts))
      .filter(r => r && !seen.has(r.id) && seen.add(r.id));
  };

  const widthFt = stair => (Number.isFinite(num(stair.widthIn)) ? num(stair.widthIn) : DEFAULTS.widthIn) / 12;
  const padOf = stair => {
    const w = Number.isFinite(num(stair.padWidthFt)) ? num(stair.padWidthFt) : DEFAULTS.padWidthFt;
    const l = Number.isFinite(num(stair.padLengthFt)) ? num(stair.padLengthFt) : DEFAULTS.padLengthFt;
    const t = Number.isFinite(num(stair.padThickIn)) ? num(stair.padThickIn) : DEFAULTS.padThickIn;
    return { widthFt: Math.max(w, widthFt(stair)), lengthFt: l, thickFt: t / 12, setWidthFt: w };
  };
  const gradeInOf = stair => (Number.isFinite(num(stair.gradeIn)) ? num(stair.gradeIn) : 0);

  // ── THE RISERS ──────────────────────────────────────────────────────────
  // The fewest risers that keep each at or under 7 1/2", the most that keep
  // each at or over 6". A rise under 6" is one riser, short (warned).
  const riserRange = riseIn => {
    if (!(riseIn > 0)) return { fewest: 1, most: 1 };
    const fewest = Math.max(1, Math.ceil(riseIn / DEFAULTS.maxRiserIn - 1e-9));
    const most = Math.max(fewest, Math.floor(riseIn / DEFAULTS.minRiserIn + 1e-9));
    return { fewest, most };
  };
  // `deckTopFt` and `houseGradeFt` in the elevations' own feet (cut-view.js
  // sectionLevelStack: a level's floorTop, the foundation's grade).
  const layout = (stair, { deckTopFt, houseGradeFt = 0 }) => {
    const padTopFt = houseGradeFt + (gradeInOf(stair) + DEFAULTS.padAboveGradeIn) / 12;
    const riseFt = Math.max(0, deckTopFt - padTopFt);
    const riseIn = riseFt * 12;
    const range = riserRange(riseIn);
    const asked = Number(stair.riserCount);
    const risers = Number.isInteger(asked) && asked >= range.fewest && asked <= range.most ? asked : range.fewest;
    const riserIn = risers ? riseIn / risers : 0;
    const treads = Math.max(0, risers - 1);
    const stepFt = treadRunIn() / 12;
    const runFt = treads * stepFt;
    let warn = null;
    // TOO LOW FOR A STEP (under 6" all told), or a rise no count of risers
    // keeps between 6" and 7 1/2" (13" to 15" and 6" to 7 1/2" are the only
    // gaps): the 7 1/2" maximum wins and the riser is said to be short.
    if (riseIn < DEFAULTS.minRiserIn - 1e-6) warn = 'low';
    else if (riserIn < DEFAULTS.codeMinRiserIn - 1e-6) warn = 'short';
    else if (riserIn > DEFAULTS.maxRiserIn + 1e-6) warn = 'high';
    return { deckTopFt, padTopFt, gradeFt: padTopFt - DEFAULTS.padAboveGradeIn / 12, riseFt, riseIn, risers, riserIn,
      treads, stepFt, runFt, noseFt: NOSE_IN / 12, range, warn };
  };

  // ── THE FRAME ───────────────────────────────────────────────────────────
  // u down the flight from its top riser, v across it (to the right looking
  // down the flight), in plan feet. The top riser is the backer's face,
  // 1 1/2" out from the deck's edge (`stair.start`), so the deck edge is at
  // u = -BACKER_IN.
  const frame = stair => {
    const d = stair.dir, B0 = BACKER_IN / 12;
    const o = { x: stair.start.x + d.x * B0, z: stair.start.z + d.z * B0 };
    const s = { x: -d.z, z: d.x };
    const at = (u, v) => ({ x: o.x + d.x * u + s.x * v, z: o.z + d.z * u + s.z * v });
    const local = p => ({ u: (p.x - o.x) * d.x + (p.z - o.z) * d.z, v: (p.x - o.x) * s.x + (p.z - o.z) * s.z });
    return { o, d, s, at, local };
  };

  // The saw-tooth of one stringer in (u, y): notched under every tread, its
  // back edge 11 1/4" square off the line of the notch corners, its foot a
  // level cut on the pad (as buildStair in viewer/house-mesh.js).
  const stringerProfile = lay => {
    const n = lay.treads;
    if (n < 1) return null;
    const step = lay.stepFt, riser = lay.riserIn / 12, T = BOARD_IN / 12;
    const tops = [];
    for (let k = 0; k < n; k += 1) tops.push(lay.deckTopFt - (k + 1) * riser);
    const yFoot = lay.padTopFt;
    const runEnd = n * step;
    const teeth = [];
    tops.forEach((t, k) => { teeth.push([k * step, t - T], [(k + 1) * step, t - T]); });
    const m = -riser / step;
    const drop = (STRINGER_DEEP_IN / 12) * Math.sqrt(1 + m * m);
    const back = u => (tops[0] - T) + m * (u - step) - drop;
    const uFoot = (yFoot - (tops[0] - T) + drop) / m + step;
    if (back(0) <= yFoot || uFoot <= 0) return { prof: [[0, yFoot], ...teeth, [runEnd, yFoot]], heelU: 0, tops };
    return { prof: [[0, back(0)], ...teeth, [runEnd, yFoot], [Math.min(runEnd, uFoot), yFoot]], heelU: Math.min(runEnd, uFoot), tops };
  };

  // Where the pad's back edge falls: just behind the stringers' heel (1"),
  // so the whole foot bears; right at the deck when there are no treads.
  const padSpan = (stair, lay) => {
    const pad = padOf(stair);
    const str = stringerProfile(lay);
    const u0 = str ? Math.max(0, str.heelU - 1 / 12) : 0;
    return { u0, u1: u0 + pad.lengthFt, half: pad.widthFt / 2, ...pad };
  };

  // The stringers' places across the flight: the two outside ones at its
  // edges, the rest evenly between, no more than 16" apart.
  const stringerStations = stair => {
    const W = widthFt(stair), t = STRINGER_THICK_IN / 12;
    const span = Math.max(0, W - t);
    const n = Math.max(2, Math.ceil(span / (STRINGER_MAX_OC_IN / 12) - 1e-6) + 1);
    return Array.from({ length: n }, (_, i) => -W / 2 + t / 2 + (n > 1 ? span * i / (n - 1) : 0));
  };

  // ── THE PLAN ────────────────────────────────────────────────────────────
  // World-space pieces for the floor layout: the outline, a line at every
  // riser, the board joint on each tread, the stringers (hidden, under),
  // the pad and the DN arrow.
  const planParts = (stair, lay) => {
    const F = frame(stair), W = widthFt(stair), h = W / 2;
    const end = lay.runFt + (lay.treads ? lay.noseFt : 0);
    const rect = (u0, u1, v0, v1) => [F.at(u0, v0), F.at(u1, v0), F.at(u1, v1), F.at(u0, v1)];
    const risers = [];
    for (let k = 1; k <= lay.treads; k += 1) {
      const u = k * lay.stepFt;
      risers.push([F.at(u, -h), F.at(u, h)]);
    }
    const joints = [];
    for (let k = 0; k < lay.treads; k += 1) {
      const u = k * lay.stepFt + BOARD_WIDE_IN / 12;
      joints.push([F.at(u, -h), F.at(u, h)]);
    }
    const pad = padSpan(stair, lay);
    const B0 = BACKER_IN / 12, N0 = TOP_NOSE_IN / 12;
    // The top board's edge, 2" out from the deck's.
    if (lay.treads) risers.unshift([F.at(N0, -h), F.at(N0, h)]);
    return {
      outline: lay.treads ? rect(-B0, end, -h, h) : null,
      risers,
      joints,
      stringers: lay.treads ? stringerStations(stair).map(v => [F.at(0, v), F.at(lay.runFt, v)]) : [],
      pad: rect(pad.u0, pad.u1, -pad.half, pad.half),
      arrow: { from: F.at(0.5, 0), to: F.at(Math.max(0.6, end + 0.5 * (pad.u1 - end)), 0) },
      footprint: rect(lay.treads ? -B0 : 0, Math.max(end, pad.u1), -Math.max(h, pad.half), Math.max(h, pad.half)),
      endFt: end,
    };
  };

  // ── THE SOLIDS ──────────────────────────────────────────────────────────
  // What the 3D, the elevations and the sections all draw. Two kinds:
  //   { type: 'box', part, ring: [4 plan points], y0, y1 }
  //   { type: 'profile', part, prof: [[u, y]...], v0, v1 }   -- a (u, y)
  //     outline across the flight from v0 to v1 (a stringer).
  // `part`: 'tread' | 'stringer' | 'riser' | 'pad'.
  const solids = (stair, lay) => {
    const F = frame(stair), W = widthFt(stair), h = W / 2;
    const rect = (u0, u1, v0, v1) => [F.at(u0, v0), F.at(u1, v0), F.at(u1, v1), F.at(u0, v1)];
    const out = [];
    const str = stringerProfile(lay);
    const step = lay.stepFt, T = BOARD_IN / 12, B = BOARD_WIDE_IN / 12, N = NOSE_IN / 12;
    if (str) {
      str.tops.forEach((t, k) => {
        const a = k * step, b = (k + 1) * step + N;
        // Two boards, a hair apart.
        out.push({ type: 'box', part: 'tread', ring: rect(a, Math.min(a + B, b) - 1 / 96, -h, h), y0: t - T, y1: t });
        out.push({ type: 'box', part: 'tread', ring: rect(Math.max(a, b - B), b, -h, h), y0: t - T, y1: t });
      });
      if (stair.risers === 'closed') {
        const R = RISER_BOARD_IN / 12;
        str.tops.forEach((t, k) => {
          const lo = k + 1 < str.tops.length ? str.tops[k + 1] : lay.padTopFt;
          const hi = t - T;
          if (hi - lo > 1e-4) out.push({ type: 'box', part: 'riser', ring: rect((k + 1) * step, (k + 1) * step + R, -h, h), y0: lo, y1: hi });
        });
      }
      // THE TOP: the backer on the deck's face, from under the top board
      // down to the stringers' back edge where they hang on it; the top
      // board over it at the deck's level, 1/2" past it.
      const B0 = BACKER_IN / 12, N0 = TOP_NOSE_IN / 12;
      const hang = str.prof[0][0] === 0 ? Math.min(str.prof[0][1], str.tops[0] - T) : str.tops[0] - T;
      out.push({ type: 'box', part: 'backer', ring: rect(-B0, 0, -h, h), y0: Math.max(lay.padTopFt, hang), y1: lay.deckTopFt - T });
      out.push({ type: 'box', part: 'nose', ring: rect(-B0, N0, -h, h), y0: lay.deckTopFt - T, y1: lay.deckTopFt });
      const t2 = STRINGER_THICK_IN / 24;
      stringerStations(stair).forEach(v => out.push({ type: 'profile', part: 'stringer', prof: str.prof, v0: v - t2, v1: v + t2 }));
    }
    const pad = padSpan(stair, lay);
    // The pad goes down its thickness from its top; set in the ground below
    // the 1" it stands up.
    out.push({ type: 'box', part: 'pad', ring: rect(pad.u0, pad.u1, -pad.half, pad.half), y0: lay.padTopFt - pad.thickFt, y1: lay.padTopFt });
    return out;
  };

  // A (u, y) stringer profile's points in the world, at v across.
  const profilePoint = (stair, u, v, y) => {
    const p = frame(stair).at(u, v);
    return { x: p.x, y, z: p.z };
  };

  // Every corner of a solid in the world (for a projection's outline).
  const corners = (stair, solid) => {
    if (solid.type === 'box') return solid.ring.flatMap(p => [{ x: p.x, y: solid.y0, z: p.z }, { x: p.x, y: solid.y1, z: p.z }]);
    return solid.prof.flatMap(([u, y]) => [profilePoint(stair, u, solid.v0, y), profilePoint(stair, u, solid.v1, y)]);
  };

  // ── ON AN ELEVATION OR A SECTION ────────────────────────────────────────
  // Each solid as the polygons it shows seen square on: a box its outline
  // (the hull of its corners), a stringer its saw-tooth when seen from the
  // side, a strip when seen end on, and its faces in between. `proj(p)`
  // gives { u, d } (across the sheet, toward the viewer); `y` is the
  // height. Returns [{ polys: [[{u, y}...]], depth, part }], far first.
  const hull = pts => {
    const P = pts.slice().sort((a, b) => a.u - b.u || a.y - b.y);
    if (P.length < 3) return P;
    const cross = (o, a, b) => (a.u - o.u) * (b.y - o.y) - (a.y - o.y) * (b.u - o.u);
    const lower = [], upper = [];
    P.forEach(p => { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); });
    P.slice().reverse().forEach(p => { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); });
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  };
  // A stringer seen down the flight (head on, as from the front of the
  // stair) sorts at its far end, just in front of the deck face, so the
  // treads and CLOSED riser boards in front of it paint over it (jb, 2 Dec
  // 2026, TIMBER E1: "turn on the front 'riser board' to cover the
  // stringers from front view"). By its nearest point it came after every
  // riser board and showed through them as ticks. Seen from the side it
  // keeps its nearest point, so the near stringer laps the tread ends.
  const seen = (stair, solidList, proj) => {
    const F = frame(stair);
    const o = proj({ x: F.at(0, 0).x, y: 0, z: F.at(0, 0).z }).d;
    const du = Math.abs(proj({ x: F.at(1, 0).x, y: 0, z: F.at(1, 0).z }).d - o);
    const dv = Math.abs(proj({ x: F.at(0, 1).x, y: 0, z: F.at(0, 1).z }).d - o);
    const headOn = du > dv;
    return seenBy(stair, solidList, proj, headOn);
  };
  const seenBy = (stair, solidList, proj, headOn) => solidList.map(solid => {
    const cs = corners(stair, solid);
    const ds = cs.map(p => proj(p).d);
    const depth = headOn && solid.part === 'stringer' ? Math.min(...ds) + 0.01 : Math.max(...ds);
    let polys;
    if (solid.type === 'box') {
      polys = [hull(cs.map(p => ({ u: proj(p).u, y: p.y })))];
    } else {
      const side = (v) => solid.prof.map(([u, y]) => ({ u: proj(profilePoint(stair, u, v, y)).u, y }));
      const a = side(solid.v0), b = side(solid.v1);
      const strips = a.map((p, i) => {
        const j = (i + 1) % a.length;
        return [p, a[j], b[j], b[i]];
      }).filter(q => Math.abs((q[1].u - q[0].u) * (q[3].y - q[0].y) - (q[1].y - q[0].y) * (q[3].u - q[0].u)) > 1e-9
        || Math.abs(q[3].u - q[0].u) > 1e-6);
      // The near side last, so its outline is the one on top.
      const nearV = proj(profilePoint(stair, 0, solid.v1, 0)).d > proj(profilePoint(stair, 0, solid.v0, 0)).d ? b : a;
      polys = [...strips, nearV];
    }
    return { polys, depth, part: solid.part, solid };
  }).sort((p, q) => p.depth - q.depth);

  // ── CUT BY A SECTION ────────────────────────────────────────────────────
  // Where a vertical plane (a line on plan: point `o`, unit `t` along it)
  // slices a solid: the (s, y) outline in the plane, s along `t` from `o`.
  // null when it misses.
  const sliceSolid = (stair, solid, o, t) => {
    const F = frame(stair);
    // The plane's line in the stair's own (u, v).
    const lo = F.local(o);
    const tu = t.x * F.d.x + t.z * F.d.z, tv = t.x * F.s.x + t.z * F.s.z;
    // Parametrise the line s -> (u, v) = lo + s * (tu, tv); clip to the
    // solid's plan box in (u, v).
    let uMin, uMax, vMin, vMax;
    if (solid.type === 'box') {
      const ls = solid.ring.map(p => F.local(p));
      uMin = Math.min(...ls.map(p => p.u)); uMax = Math.max(...ls.map(p => p.u));
      vMin = Math.min(...ls.map(p => p.v)); vMax = Math.max(...ls.map(p => p.v));
    } else {
      uMin = Math.min(...solid.prof.map(p => p[0])); uMax = Math.max(...solid.prof.map(p => p[0]));
      vMin = solid.v0; vMax = solid.v1;
    }
    let s0 = -Infinity, s1 = Infinity;
    const clip = (p0, dp, a, b) => {
      if (Math.abs(dp) < 1e-12) return p0 >= a - 1e-9 && p0 <= b + 1e-9;
      let ta = (a - p0) / dp, tb = (b - p0) / dp;
      if (ta > tb) [ta, tb] = [tb, ta];
      s0 = Math.max(s0, ta); s1 = Math.min(s1, tb);
      return true;
    };
    if (!clip(lo.u, tu, uMin, uMax) || !clip(lo.v, tv, vMin, vMax) || !(s1 - s0 > 1e-6)) return null;
    if (solid.type === 'box') {
      return [{ s: s0, y: solid.y0 }, { s: s1, y: solid.y0 }, { s: s1, y: solid.y1 }, { s: s0, y: solid.y1 }];
    }
    // A stringer: its height span at each u it is cut at, top and bottom.
    const span = u => {
      const ys = [];
      const P = solid.prof;
      for (let i = 0; i < P.length; i += 1) {
        const [ua, ya] = P[i], [ub, yb] = P[(i + 1) % P.length];
        if ((ua - u) * (ub - u) > 0) continue;
        if (Math.abs(ub - ua) < 1e-9) { ys.push(ya, yb); continue; }
        ys.push(ya + (yb - ya) * (u - ua) / (ub - ua));
      }
      return ys.length ? [Math.min(...ys), Math.max(...ys)] : null;
    };
    // Top and bottom run straight between the saw-tooth's corners, so the
    // two ends of the cut and every corner inside it say the whole outline.
    const n = Math.abs(tu) < 1e-6 ? 1 : 2;
    const top = [], bot = [];
    // Along the flight: every corner of the saw-tooth inside the cut too.
    const ss = new Set();
    for (let i = 0; i < n; i += 1) ss.add(n === 1 ? s0 : s0 + (s1 - s0) * i / (n - 1));
    if (Math.abs(tu) > 1e-6) solid.prof.forEach(([u]) => {
      const s = (u - lo.u) / tu;
      if (s > s0 && s < s1) { ss.add(s - 1e-7); ss.add(s + 1e-7); }
    });
    const list = [...ss].sort((a, b) => a - b);
    if (n === 1) list.push(s1);
    list.forEach(s => {
      const u = Math.abs(tu) < 1e-6 ? lo.u : lo.u + s * tu;
      const sp = span(Math.min(uMax, Math.max(uMin, u)));
      if (!sp) return;
      bot.push({ s, y: sp[0] }); top.push({ s, y: sp[1] });
    });
    if (top.length < 2) return null;
    return [...bot, ...top.reverse()];
  };

  // ── PLACING ─────────────────────────────────────────────────────────────
  // The nearest edge of a deck to a click, and where on it the stair's top
  // goes: square off the edge, out away from the deck, its middle at the
  // click but kept in from the edge's ends by half its width.
  const loopEdges = pts => pts.map((a, i) => [a, pts[(i + 1) % pts.length]])
    .filter(([a, b]) => Math.hypot(b.x - a.x, b.z - a.z) > 0.25);
  const signedArea = pts => pts.reduce((s, a, i) => {
    const b = pts[(i + 1) % pts.length];
    return s + a.x * b.z - b.x * a.z;
  }, 0) / 2;
  const onEdge = (deckPts, p, wFt, reachFt = Infinity) => {
    if (!Array.isArray(deckPts) || deckPts.length < 3) return null;
    const area = signedArea(deckPts);
    let best = null;
    loopEdges(deckPts).forEach(([a, b]) => {
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
      const t = (p.x - a.x) * ux + (p.z - a.z) * uz;
      const tc = Math.max(0, Math.min(len, t));
      const dist = Math.hypot(p.x - (a.x + ux * tc), p.z - (a.z + uz * tc));
      if (dist > reachFt || (best && dist >= best.dist)) return;
      // Outward: for a loop going counter-clockwise in (x, z) (positive
      // signed area) the outside of an edge is on its right.
      const out = area > 0 ? { x: uz, z: -ux } : { x: -uz, z: ux };
      const half = Math.min(wFt / 2, len / 2);
      const tt = Math.max(half, Math.min(len - half, t));
      best = { dist, a, b, start: { x: a.x + ux * tt, z: a.z + uz * tt }, dir: out, alongT: tt, len };
    });
    return best;
  };

  // THE NOSING LINE a railing down the stair's side follows (railings.js
  // nosingLines' shape): the deck edge at the deck's top, falling one riser
  // a tread out to the last nosing, one riser over the pad.
  // It starts at the deck's edge, 1 1/2" back of the top riser.
  // PAST THE FOOT (jb, 4 Dec 2026: the bottom post "too high up for some
  // reason"): a rail drawn on out over the pad -- to its far edge, or a
  // little past it -- holds the last nosing's height (`footReachFt`), so
  // its end post stands 3'-0" over the last nosing, not 3'-6" over the
  // house floor.
  const FOOT_SLACK_FT = 2;
  const nosingLine = (stair, lay) => {
    if (!lay || !(lay.treads > 0)) return null;
    const slope = (lay.riserIn / 12) / lay.stepFt, B0 = BACKER_IN / 12;
    return { start: { x: stair.start.x, z: stair.start.z }, dir: { x: stair.dir.x, z: stair.dir.z },
      lenFt: lay.runFt + B0, widthFt: widthFt(stair), headFt: lay.deckTopFt + B0 * slope, slope,
      footReachFt: padOf(stair).lengthFt + FOOT_SLACK_FT };
  };

  // WHERE THE STAIR MEETS ITS DECK EDGE a to b: the stretch of the edge
  // (as 0..1 along it) the stair's width takes, or null if it is not on it.
  const spanOn = (stair, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    if (!(len > 1e-6) || !stair.start || !stair.dir) return null;
    const ux = dx / len, uz = dz / len;
    const off = Math.abs((stair.start.x - a.x) * -uz + (stair.start.z - a.z) * ux);
    if (off > 0.1) return null;
    if (Math.abs(stair.dir.x * ux + stair.dir.z * uz) > 0.1) return null;
    const t = (stair.start.x - a.x) * ux + (stair.start.z - a.z) * uz;
    const half = widthFt(stair) / 2;
    const t0 = Math.max(0, t - half), t1 = Math.min(len, t + half);
    return t1 - t0 > 1e-6 ? [t0 / len, t1 / len] : null;
  };

  // ── DRAWN ON A PLAN ─────────────────────────────────────────────────────
  // By MODEL (model/26) and by the sheets (plan-composition.js). `mode`:
  // 'full' on a FLOOR LAYOUT, 'thin' on a walls plan and SITE, 'ghost' the
  // one following the cursor. `inkScale` is the sheet's paper scale.
  const paintPlan2D = (c, toS, stair, lay, { mode = 'full', ink = '#222', page = '#ffffff', ghostInk = '#d4500a', inkScale: k = 1 } = {}) => {
    const pathOf = (cx, pts) => {
      cx.beginPath();
      pts.map(toS).forEach((q, i) => (i ? cx.lineTo(q.x, q.y) : cx.moveTo(q.x, q.y)));
      cx.closePath();
    };
    const oneLine = (cx, from, to) => {
      const q = toS(from), w = toS(to);
      cx.beginPath(); cx.moveTo(q.x, q.y); cx.lineTo(w.x, w.y); cx.stroke();
    };
    const parts = planParts(stair, lay);
    const full = mode === 'full', ghost = mode === 'ghost';
    const colour = ghost ? ghostInk : ink;
    c.save();
    c.setLineDash(ghost ? [6, 4] : []);
    // THE PAD: the SHAPE's CONC hatch -- dots and small open triangles --
    // on no fill, the marks light grey (jb, 20 Dec 2026: "make the conc pad
    // for the deck stairs to have the conc hatch" -- "transparent with the
    // hatch marks light grey"). The outline keeps the stair's own ink.
    pathOf(c, parts.pad);
    if (ghost) {
      c.fillStyle = 'rgba(212,80,10,0.08)';
      c.fill();
    }
    c.strokeStyle = colour;
    c.lineWidth = (full ? 1.25 : 1) * k;
    c.stroke();
    // PAD HATCH / PAD HATCH COLOUR on OBJ / PROP change it; NONE leaves
    // the outline alone.
    const R2 = window.DraftRender2D;
    const padHatch = stair.padHatch || DEFAULTS.padHatch;
    if (!ghost && padHatch !== 'none' && R2 && typeof R2.shapeHatchFill2D === 'function') {
      c.save();
      pathOf(c, parts.pad);
      R2.shapeHatchFill2D(c, toS, parts.pad.map(toS), padHatch, stair.padHatchColor || DEFAULTS.padHatchColor,
        stair.padHatchScale);
      c.restore();
      pathOf(c, parts.pad);
      c.setLineDash([]);
      c.strokeStyle = colour;
      c.lineWidth = (full ? 1.25 : 1) * k;
      c.stroke();
    }
    // THE FLIGHT: its outline, a line at every riser.
    if (parts.outline) {
      pathOf(c, parts.outline);
      c.fillStyle = ghost ? 'rgba(212,80,10,0.06)' : page;
      c.fill();
      c.strokeStyle = colour;
      c.lineWidth = (full ? 1.5 : 1) * k;
      c.stroke();
      c.lineWidth = (full ? 1 : 0.75) * k;
      parts.risers.forEach(([a, b]) => oneLine(c, a, b));
      if (full) {
        // The board joint on each tread, faint.
        c.lineWidth = 0.5 * k;
        c.globalAlpha = 0.5;
        parts.joints.forEach(([a, b]) => oneLine(c, a, b));
        c.globalAlpha = 1;
      }
    }
    // DN, down the middle to the pad.
    if (full || ghost) {
      const a = toS(parts.arrow.from), b = toS(parts.arrow.to);
      c.setLineDash([]);
      c.strokeStyle = colour;
      c.lineWidth = 1 * k;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      const ang = Math.atan2(b.y - a.y, b.x - a.x), hd = 7 * k;
      c.beginPath();
      c.moveTo(b.x, b.y);
      c.lineTo(b.x - hd * Math.cos(ang - 0.4), b.y - hd * Math.sin(ang - 0.4));
      c.moveTo(b.x, b.y);
      c.lineTo(b.x - hd * Math.cos(ang + 0.4), b.y - hd * Math.sin(ang + 0.4));
      c.stroke();
      c.fillStyle = colour;
      c.font = `700 ${10 * k}px system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const label = lay.warn === 'low' ? 'NO STEP' : `DN ${lay.risers}R`;
      const lx = a.x + (b.x - a.x) * 0.25, ly = a.y + (b.y - a.y) * 0.25;
      c.lineWidth = 3 * k;
      c.strokeStyle = page;
      c.strokeText(label, lx, ly);
      c.fillText(label, lx, ly);
    }
    // A RISER NO COUNT KEEPS IN 6" TO 7 1/2": said in red beside it.
    if (full && (lay.warn === 'short' || lay.warn === 'high')) {
      const p = toS(frame(stair).at(0.4, widthFt(stair) / 2 + 0.6));
      c.fillStyle = '#d0281e';
      c.font = `700 ${10 * k}px system-ui, sans-serif`;
      c.textAlign = 'left';
      c.fillText(`RISER ${window.DraftFormatters.formatInchesOnly(Math.round(lay.riserIn * 16) / 16)}`, p.x, p.y);
    }
    c.restore();
  };

  window.DraftDeckStairs = Object.freeze({
    DEFAULTS, LIMITS, BACKER_IN, TOP_NOSE_IN, BOARD_IN, BOARD_WIDE_IN, NOSE_IN, STRINGER_THICK_IN, STRINGER_DEEP_IN, RISER_BOARD_IN,
    clean, cleanList, widthFt, padOf, gradeInOf, treadRunIn, riserRange, layout, frame,
    stringerProfile, padSpan, stringerStations, planParts, solids, corners, seen, sliceSolid, onEdge,
    nosingLine, spanOn, paintPlan2D,
  });
})();
}
