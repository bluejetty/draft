// PONY WALLS -- a half wall whose top a stair sets.
//
// jb, 2 Dec 2026, of the wall beside the stair on TIMBER: "i'm trying to
// think of a way i could cut it so that the height if the wall is determined
// based on the stair slope (like the railing with 3' above the nosings at the
// end and then at top flat at 3'6 for the OPENING" -- "call it PONY WALL" --
// "it could be a 2nd button when you scroll over WALL" -- "base the
// GUARDRAIL (3'6) flat PONYWALL at openings and anhwere there aren't stairs.
// and beside the stiars switch to copy the slope and go to 3ft for
// HANDRAILS" -- "also alow the user to make a 'non-auto handrail where they
// can pick the slope and height etc, but what we discussed as default" --
// "anlso Non auto GUARDrail" -- the GUARDRAIL part "stand on the floor
// level", the HANDRAIL part "will be on both levels" -- and on the plan "a
// more gray line slightly grey and maybe thinner line too", changing colour
// "at the point where it passes the 'FLOOR LEVEL'".
//
// WHAT ONE IS: a WALL (drawing.walls) carrying `pony`. Drawn, snapped,
// pushed, typed and moved as every wall is; its `topHeight` is 3'-6" so a
// reader that knows nothing of pony walls still sees a guard-high wall.
// Everything below is how the ones that do know draw its top.
//
//   pony.top   'auto'    (default) HANDRAIL: the stair beside it sets the
//                        top: along a flight, `stairIn` (3'-0") over the
//                        nosings; anywhere else, `guardIn` (3'-6") over
//                        its own floor, level.
//              'guard'   GUARDRAIL: `guardIn` (3'-6") over its own floor,
//                        level all along, stair or no stair.
//              'pony'    PONY WALL: a short wall anywhere, `ponyIn` (3'-0")
//                        over its own floor, level.
//              'manual'  the drafter's: `startIn` at its start, `endIn` at
//                        its end, straight between (heights over its own
//                        floor; under the floor is negative).
//
// WHERE IT STANDS: on its own floor, except BESIDE A FLIGHT GOING DOWN from
// that floor, where it stands on the floor the flight lands on and climbs
// with the stair -- one wall on two levels, drawn once on the upper one (jb's
// pick, 2 Dec 2026) -- unless a flight comes UP to its floor there too, which
// it follows instead, standing on its own floor. A GUARDRAIL or a PONY WALL stands on its own floor
// always (jb, 2 Dec 2026: "should we have GUARDRAIL and HANDRAIL options for
// walls (as well as PONY WALLS which could be just a short wall they can place
// anywhere"). A flight coming UP to its floor from below leaves it on
// its own floor, its top following the nosings above it.
//
// PURE: plain data in, plain data out. What a stair's nosings are and where
// the floors stand is the caller's to say (cut-view.js ponyWallProfiles
// asks railings.js the same way the railings do).
if (!window.DraftPonyWalls) {
(() => {
  const DEFAULTS = Object.freeze({ stairIn: 36, guardIn: 42, ponyIn: 36, typeId: 'stud_2x4' });
  // THE SPANS A TYPED NUMBER MAY TAKE, inches. A manual height may run down
  // under the floor (the part beside the flight below) to a storey and more.
  const LIMITS = Object.freeze({ stairIn: [12, 96], guardIn: [12, 96], ponyIn: [6, 96], startIn: [-240, 240], endIn: [-240, 240] });
  const TOPS = Object.freeze(['auto', 'guard', 'pony', 'manual']);
  // What each is called on the page.
  const NAMES = Object.freeze({ auto: 'HANDRAIL', guard: 'GUARDRAIL', pony: 'PONY WALL', manual: 'MANUAL' });
  const GUARD_FT = DEFAULTS.guardIn / 12;
  // How far off a flight's side its run still counts as beside it: a wall's
  // centre line sits half its own thickness and a little off the stringer.
  const REACH_FT = 1;
  const SAMPLE_FT = 1 / 12;

  const num = v => (v === null || v === undefined || v === '' ? NaN : Number(v));
  const within = (key, v) => {
    const n = num(v);
    const [lo, hi] = LIMITS[key];
    return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
  };
  const isPony = wall => !!(wall && wall.pony && typeof wall.pony === 'object');

  // THE RECORD AS THE FILE HOLDS IT: what was chosen and nothing else.
  const clean = raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out = {};
    if (TOPS.includes(raw.top) && raw.top !== 'auto') out.top = raw.top;
    Object.keys(LIMITS).forEach(key => { const v = within(key, raw[key]); if (v != null) out[key] = v; });
    return out;
  };
  // THE WHOLE SPEC: the record's choices over the defaults.
  const spec = wall => {
    const p = (wall && wall.pony) || {};
    const out = { top: TOPS.includes(p.top) ? p.top : 'auto', stairIn: DEFAULTS.stairIn, guardIn: DEFAULTS.guardIn,
      ponyIn: DEFAULTS.ponyIn, startIn: DEFAULTS.guardIn, endIn: DEFAULTS.guardIn };
    Object.keys(LIMITS).forEach(key => { const v = within(key, p[key]); if (v != null) out[key] = v; });
    return out;
  };

  const lengthOf = w => (w && w.start && w.end ? Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z) : 0);
  const pointAt = (w, t) => {
    const len = lengthOf(w) || 1;
    return { x: w.start.x + ((w.end.x - w.start.x) * t) / len, z: w.start.z + ((w.end.z - w.start.z) * t) / len };
  };
  const dirOf = w => {
    const len = lengthOf(w) || 1;
    return { x: (w.end.x - w.start.x) / len, z: (w.end.z - w.start.z) / len };
  };

  // AT ONE POINT ALONG IT: { top, base } in feet, the caller's datum.
  //   ask.floorFt              its own floor
  //   ask.belowFt              the floor a flight going down from it lands on
  //   ask.downNosingFt(p, dir) the nosing line of a flight going DOWN from
  //                            its floor beside p, or null
  //   ask.upNosingFt(p, dir)   of a flight coming UP to its floor, or null
  const heightsAt = (w, s, ask, t) => {
    // GUARDRAIL and PONY WALL: level on its own floor, no stair asked.
    if (s.top === 'guard' || s.top === 'pony') {
      const floorFt = Number(ask.floorFt) || 0;
      return { top: floorFt + (s.top === 'guard' ? s.guardIn : s.ponyIn) / 12, base: floorFt, stair: false };
    }
    const p = pointAt(w, t);
    const dir = dirOf(w);
    const floorFt = Number(ask.floorFt) || 0;
    const belowFt = Number.isFinite(Number(ask.belowFt)) ? Number(ask.belowFt) : floorFt;
    // A FLIGHT COMING UP TO ITS FLOOR FIRST (jb, 2 Dec 2026: "when i draw the
    // HANDRAIL on the MAIN FLOOR can you start it on the main floor"): where
    // stairs stack, the one drawn on MAIN FL follows the flight up from it and
    // stands on MAIN FL; the flight down to the basement has its own, drawn
    // on the basement. Only with no flight up beside it does it follow one
    // going down and stand on the floor below.
    const up = typeof ask.upNosingFt === 'function' ? ask.upNosingFt(p, dir) : null;
    const down = Number.isFinite(up) || typeof ask.downNosingFt !== 'function' ? null : ask.downNosingFt(p, dir);
    if (s.top === 'manual') {
      const len = lengthOf(w) || 1;
      const top = floorFt + (s.startIn + ((s.endIn - s.startIn) * t) / len) / 12;
      // Beside a flight going down, or cut under its own floor: it stands
      // on the floor below.
      const base = Number.isFinite(down) || top < floorFt + 1 / 12 ? belowFt : floorFt;
      return { top: Math.max(top, base + 1 / 12), base, stair: Number.isFinite(down) || Number.isFinite(up) };
    }
    if (Number.isFinite(down)) return { top: down + s.stairIn / 12, base: belowFt, stair: true };
    if (Number.isFinite(up)) return { top: up + s.stairIn / 12, base: floorFt, stair: true };
    return { top: floorFt + s.guardIn / 12, base: floorFt, stair: false };
  };

  // ALONG THE WHOLE RUN: sampled every inch, a jump (the top stepping from
  // 3'-0" over the last nosing to 3'-6" over the floor, the base stepping
  // from the floor below to its own) found to a hair, and the straight
  // stretches between bends dropped. Each point { t, top, base, x, z }.
  const profile = (w, ask = {}) => {
    const len = lengthOf(w);
    if (!(len > 0)) return null;
    const s = spec(w);
    const at = t => ({ t, ...heightsAt(w, s, ask, t) });
    const n = Math.max(1, Math.ceil(len / SAMPLE_FT));
    const raw = [];
    for (let i = 0; i <= n; i += 1) raw.push(at((len * i) / n));
    // A JUMP between two samples is pinned by halving.
    const jumped = (a, b) => Math.abs(b.top - a.top) > 0.2 || Math.abs(b.base - a.base) > 1e-6
      || a.stair !== b.stair;
    const pts = [raw[0]];
    for (let i = 1; i < raw.length; i += 1) {
      let a = raw[i - 1], b = raw[i];
      if (jumped(a, b)) {
        for (let k = 0; k < 16; k += 1) {
          const m = at((a.t + b.t) / 2);
          if (jumped(a, m)) b = m; else a = m;
        }
        pts.push(a, b);
      }
      pts.push(raw[i]);
    }
    // Drop a point the straight line through its neighbours already gives.
    const kept = pts.filter((p, i) => {
      if (i === 0 || i === pts.length - 1) return true;
      const a = pts[i - 1], c = pts[i + 1];
      if (c.t - a.t < 1e-9) return true;
      const k = (p.t - a.t) / (c.t - a.t);
      return Math.abs(a.top + (c.top - a.top) * k - p.top) > 1e-4
        || Math.abs(a.base + (c.base - a.base) * k - p.base) > 1e-4;
    }).map(p => ({ t: p.t, top: p.top, base: p.base, stair: p.stair, ...pointAt(w, p.t) }));
    return { spec: s, length: len, points: kept,
      minBase: Math.min(...kept.map(p => p.base)), maxTop: Math.max(...kept.map(p => p.top)) };
  };

  // Height of the top (or base) at `t`, between the profile's points.
  const along = (points, t, key) => {
    if (!points.length) return null;
    for (let i = 0; i + 1 < points.length; i += 1) {
      const p = points[i], q = points[i + 1];
      if (t >= p.t - 1e-9 && t <= q.t + 1e-9) {
        if (q.t - p.t < 1e-9) return q[key];
        return p[key] + ((q[key] - p[key]) * (t - p.t)) / (q.t - p.t);
      }
    }
    return points[points.length - 1][key];
  };

  // ON A PLAN: the stretches of it a level's plan shows, each `grey` (its
  // top within that storey, from the floor up to the floor above) or `blue`
  // (past the floor line: under this floor, or up through the one above).
  // A stretch is shown where the wall stands on or under that floor. `own`
  // is the wall's own level: always shown; another level only where the
  // wall passes up through its floor.
  const planPieces = (prof, { floorFt, aboveFt = Infinity, own = true } = {}) => {
    if (!prof || !prof.points.length) return [];
    const eps = 0.01;
    // The t's to split at: every point, and wherever the top crosses either
    // floor line between two.
    const ts = new Set(prof.points.map(p => p.t));
    for (let i = 0; i + 1 < prof.points.length; i += 1) {
      const p = prof.points[i], q = prof.points[i + 1];
      [floorFt, aboveFt].filter(Number.isFinite).forEach(f => {
        if ((p.top - f) * (q.top - f) < 0) ts.add(p.t + ((q.t - p.t) * (f - p.top)) / (q.top - p.top));
      });
    }
    const cuts = [...ts].sort((a, b) => a - b);
    const out = [];
    let passes = false;
    for (let i = 0; i + 1 < cuts.length; i += 1) {
      const t0 = cuts[i], t1 = cuts[i + 1];
      if (t1 - t0 < 1e-6) continue;
      const tm = (t0 + t1) / 2;
      const base = along(prof.points, tm, 'base'), top = along(prof.points, tm, 'top');
      if (base > floorFt + eps) continue;
      if (top > floorFt + eps) passes = true;
      const blue = top < floorFt - eps || top > aboveFt + eps;
      const last = out[out.length - 1];
      if (last && last.blue === blue && Math.abs(last.t1 - t0) < 1e-6) last.t1 = t1;
      else out.push({ t0, t1, blue });
    }
    return own || passes ? out : [];
  };

  // THE `topHeight` A READER THAT KNOWS NOTHING OF PONY WALLS SEES, feet.
  const plainTopFt = wall => {
    const s = spec(wall);
    if (s.top === 'pony') return s.ponyIn / 12;
    if (s.top === 'manual') return Math.max(s.startIn, s.endIn, 1) / 12;
    return s.guardIn / 12;
  };

  window.DraftPonyWalls = Object.freeze({
    DEFAULTS, LIMITS, TOPS, NAMES, GUARD_FT, REACH_FT, plainTopFt,
    isPony, clean, spec, lengthOf, pointAt, dirOf, heightsAt, profile, along, planPieces,
  });
})();
}
