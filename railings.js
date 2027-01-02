// RAILINGS — the deck guard, the stairwell guard and the stair handrail.
//
// jb, 30 Nov 2026: "i will need another - BUILD command - RAILING. on the
// deck the guardrails around any deck more than 2ft above grade needs a
// guardrail. the bottom rail will be 6" above the surface, and then the top
// rail 3'6 above the surface, and 1.5" x1.5" bullasters not more than 4"
// space between (so lets place them at 4" oc so if the user reduces the width
// of the ballusters we won't need to worry. allow the user to place 'POSTS'
// 3.5x3.5 or 5.5x5.5 7.25x7.25 etc or round too" -- and on stairs "the
// handrail ... will slope at rate which is 3ft above the stair nosings
// (rather than 3'6) the other properties should be the same" -- "these
// measurements work for the interior stair openings and handrails too. if
// there is a wall on each side you don't need the bullaster for a handrail
// (just a rail 3ft above the nosings)" -- "the interior we will use 1" dia
// black metal ... and a flat rail on top and bott maybe 2" wide" -- "use
// thicker steel for the posts maybe 2.5"".
//
// WHAT A RAILING IS: one straight run, `start` to `end`, on a level. A run
// drawn corner to corner is several of them, as a wall run is. Its record
// keeps only what the drafter chose; every number it does not carry is the
// STYLE's default below, so a default changed here reaches every railing
// drawn before it.
//
//   kind   'guard'    posts, a top rail, a bottom rail and balusters
//          'handrail' one rail 3'-0" over the nosings, no posts (on a wall)
//   style  'wood'     a deck's: 1 1/2" square balusters, 2x4 rails, 4x4 posts
//          'metal'    inside the house: 1" round black balusters, flat
//                     2" x 3/4" rails, 2 1/2" square steel posts
//   infill 'balusters' (the default, not stored) or 'glass' (jb, 5 Dec 2026:
//          "a 'glass' panel (instead of bullusters)" -- "keep bottom rail top
//          rail and posts just replace the bullasters with the glass
//          panels"): one clear panel between each pair of posts
//   color  '#rrggbb', the posts' and rails' (and balusters') paint; unset is
//          the style's own (deck wood, black steel), or black aluminium on a
//          GLASS railing. Shows in 3D; the elevations are ink.
//
// HEIGHTS are measured up from what the railing stands on: the deck or the
// floor, or -- beside a stair -- the line of its nosings. The TOP RAIL's top
// is 3'-6" over a floor and 3'-0" over the nosings; the BOTTOM RAIL's TOP is
// 6" up (jb's 6", read as the top of the rail so the gap under it stays under
// a 4" ball; it is a box in OBJ / PROP).
//
// PURE: plain data in, plain data out, no DOM. MODEL.html draws the plan and
// the panel from it, cut-view.js the elevations and sections, the viewer the
// 3D. What stands under a railing (a deck's top, a floor's, a stair's
// nosings) is the CALLER's to say -- this file knows railings, not levels --
// so `profile` takes two questions as functions.
if (!window.DraftRailings) {
(() => {
  const KINDS = Object.freeze(['guard', 'handrail']);
  const STYLES = Object.freeze(['wood', 'metal']);
  const SHAPES = Object.freeze(['square', 'round']);
  const INFILLS = Object.freeze(['balusters', 'glass', 'solid']);
  // A GLASS railing's frame unless a colour is picked: black aluminium.
  const GLASS_FRAME_COLOUR = '#2b2d30';
  // THE GLASS: 3/8" tempered, set 1" off each post's face, from the top of
  // the bottom rail to the underside of the top rail.
  const GLASS = Object.freeze({ thickIn: 0.375, postGapIn: 1 });
  const hexColour = v => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : null);

  // EVERY NUMBER IN ONE TABLE, so jb's tweaks are one edit. Inches unless
  // the name says feet.
  const COMMON = Object.freeze({
    heightIn: 42,          // top of the top rail over a deck or floor (3'-6")
    stairHeightIn: 36,     // top of the top rail over the nosings (3'-0")
    bottomRailIn: 6,       // top of the bottom rail over the surface
    balusterOcIn: 4,       // baluster centres: jb's 4" o.c.
    postMaxFt: 6,          // posts no farther apart than this
  });
  const STYLE_DEFAULTS = Object.freeze({
    wood: Object.freeze({
      balusterIn: 1.5, balusterShape: 'square',
      postIn: 3.5, postShape: 'square',
      railWIn: 3.5, railTIn: 1.5,           // a 2x4 laid flat
      handrailIn: 1.5,                       // a graspable 1 1/2" rail
    }),
    metal: Object.freeze({
      balusterIn: 1, balusterShape: 'round',
      postIn: 2.5, postShape: 'square',
      railWIn: 2, railTIn: 0.75,             // flat bar, 2" x 3/4"
      handrailIn: 1.5,
    }),
  });
  // THE CHIPS OBJ / PROP OFFERS, by style. A size outside them is typed.
  const POST_SIZES = Object.freeze({ wood: Object.freeze([3.5, 5.5, 7.25]), metal: Object.freeze([2, 2.5, 3]) });
  const BALUSTER_SIZES = Object.freeze({ wood: Object.freeze([1.5, 1.25]), metal: Object.freeze([1, 0.75, 0.5]) });
  // THE SPANS A TYPED NUMBER MAY TAKE. A value outside is refused, not
  // clamped: the panel says so and keeps the old one.
  const LIMITS = Object.freeze({
    heightIn: [24, 72], stairHeightIn: [24, 60], bottomRailIn: [1, 24],
    solidIn: [3.5, 16], balusterIn: [0.25, 4], balusterOcIn: [2, 12], postIn: [1, 16], postMaxFt: [2, 16],
    railWIn: [0.5, 8], railTIn: [0.25, 4], handrailIn: [0.75, 3],
  });
  // A SOLID WALL (jb, 2 Jan 2027, off the Fallingwater balconies): the guard
  // as one low wall, no posts, rails or balusters. `solidIn` thick, centred
  // on the run, wearing an exterior finish (`solidFinish`, wall-types.js) in
  // the railing's colour. On an edge it runs on down over the floor or deck
  // to its underside; beside a stair, SOLID_STAIR_FT under the nosings.
  const SOLID = Object.freeze({ thickIn: 5.5, finish: 'stucco', colour: '#e2dccd', stairUnderFt: 0.75 });
  const FIELDS = Object.freeze(Object.keys(LIMITS));
  // A DECK OVER THIS FAR ABOVE GRADE NEEDS A GUARD (jb: "more than 2ft").
  const GUARD_OVER_FT = 2;

  const num = v => (v === null || v === undefined || v === '' ? NaN : Number(v));
  const within = (key, v) => {
    const n = num(v);
    const [lo, hi] = LIMITS[key];
    return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
  };

  const isSolid = r => !!r && r.infill === 'solid' && r.kind !== 'handrail';
  const solidFinishId = id => {
    const WT = window.DraftWallTypes;
    if (typeof id !== 'string' || !id) return null;
    return !WT || !WT.finishById || WT.finishById(id).id === id ? id : null;
  };

  // THE WHOLE SPEC: the record's own choices over its style's defaults.
  const spec = railing => {
    const r = railing || {};
    const kind = KINDS.includes(r.kind) ? r.kind : 'guard';
    const style = STYLES.includes(r.style) ? r.style : 'wood';
    const out = { kind, style, ...COMMON, ...STYLE_DEFAULTS[style] };
    FIELDS.forEach(key => { const v = within(key, r[key]); if (v != null) out[key] = v; });
    if (SHAPES.includes(r.postShape)) out.postShape = r.postShape;
    if (SHAPES.includes(r.balusterShape)) out.balusterShape = r.balusterShape;
    out.infill = r.infill === 'glass' ? 'glass' : 'balusters';
    out.color = hexColour(r.color) || (out.infill === 'glass' ? GLASS_FRAME_COLOUR : null);
    if (isSolid(r)) {
      out.infill = 'solid';
      out.solidIn = within('solidIn', r.solidIn) ?? SOLID.thickIn;
      out.solidFinish = solidFinishId(r.solidFinish) || SOLID.finish;
      out.color = hexColour(r.color) || SOLID.colour;
    }
    // The bottom rail always sits under the top one, with room for a baluster.
    out.bottomRailIn = Math.min(out.bottomRailIn, Math.max(1, out.stairHeightIn - out.railTIn - 6));
    return out;
  };

  // ── ALONG THE RUN ──────────────────────────────────────────────────────
  const lengthOf = r => (r && r.start && r.end ? Math.hypot(r.end.x - r.start.x, r.end.z - r.start.z) : 0);
  const pointAt = (r, t) => {
    const len = lengthOf(r) || 1;
    const k = t / len;
    return { x: r.start.x + (r.end.x - r.start.x) * k, z: r.start.z + (r.end.z - r.start.z) * k };
  };
  // Distance along the run of the point nearest `p`, held to the run.
  const tOf = (r, p) => {
    const len = lengthOf(r);
    if (!(len > 0)) return 0;
    const ux = (r.end.x - r.start.x) / len, uz = (r.end.z - r.start.z) / len;
    return Math.max(0, Math.min(len, (p.x - r.start.x) * ux + (p.z - r.start.z) * uz));
  };
  const offRun = (r, p) => {
    const t = tOf(r, p);
    const q = pointAt(r, t);
    return Math.hypot(p.x - q.x, p.z - q.z);
  };

  // ── THE POSTS ──────────────────────────────────────────────────────────
  // AUTO: one at each end, and as few between as keep every gap at or under
  // POST MAX, evenly spaced. An end post stands CENTRED on the run's end
  // (jb, 1 Dec 2026: "place the corners in the middle of the post"), so
  // where two runs meet at a corner both end on the middle of one post. An
  // end against a wall (the caller's `endOnWall(0 | 1)`) has no post: the
  // rails fasten to the wall. A HANDRAIL has none at all.
  // HAND: `posts` on the record, distances along the run in feet, once the
  // drafter has added, moved or deleted one. Kept in order, inside the run.
  const autoPostStations = (r, { endOnWall = () => false } = {}) => {
    const s = spec(r);
    const len = lengthOf(r);
    if (s.kind === 'handrail' || !(len > 0)) return [];
    const n = Math.max(1, Math.ceil(len / s.postMaxFt - 1e-9));
    const out = [];
    for (let i = 0; i <= n; i += 1) out.push((len * i) / n);
    return out.filter((t, i) => !(i === 0 && endOnWall(0)) && !(i === n && endOnWall(1)));
  };
  // ONE POST AT A CORNER (jb, 1 Dec 2026: "at corner only need 1 post not
  // 2"): an end of `r` that meets an end of a guard earlier in `list`, on
  // the same storey, within `tolFt`, takes that guard's post. Its station
  // still spaces the balusters; it is just not stood up twice.
  const CORNER_FT = 0.25;
  const endSharedIn = (r, list, tolFt = CORNER_FT) => {
    const rails = (list || []).filter(Boolean);
    const at = rails.indexOf(r);
    const before = (at < 0 ? rails : rails.slice(0, at))
      .filter(o => o !== r && o.start && o.end && Number(o.levelId) === Number(r.levelId) && spec(o).kind !== 'handrail');
    return end => {
      const p = end ? r.end : r.start;
      return before.some(o => [o.start, o.end].some(q => Math.hypot(q.x - p.x, q.z - p.z) <= tolFt));
    };
  };
  // AN END AGAINST A WALL: within the wall's half thickness and `slackFt` of
  // its line. `halfThickFt(wall)` is the caller's (it knows the wall types).
  const distSeg = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
  };
  const endOnWallIn = (r, walls, halfThickFt = () => 5.5 / 24, slackFt = 2 / 12) => end => {
    const p = end ? r.end : r.start;
    return (walls || []).some(w => w && w.start && w.end && distSeg(p, w.start, w.end) <= halfThickFt(w) + slackFt);
  };
  // The stations stood up as posts: all of them less a corner another guard
  // already stands.
  const standingPosts = (r, stations, endShared) => {
    const len = lengthOf(r);
    if (typeof endShared !== 'function') return stations.slice();
    return stations.filter(t => !((t <= 1e-4 && endShared(0)) || (t >= len - 1e-4 && endShared(1))));
  };
  const postStations = (r, opts = {}) => {
    const len = lengthOf(r);
    if (spec(r).kind === 'handrail' || isSolid(r) || !(len > 0)) return [];
    if (Array.isArray(r.posts)) {
      return [...new Set(r.posts.map(Number).filter(t => Number.isFinite(t) && t >= -1e-6 && t <= len + 1e-6)
        .map(t => Math.round(Math.max(0, Math.min(len, t)) * 10000) / 10000))].sort((a, b) => a - b);
    }
    return autoPostStations(r, opts);
  };

  // ── THE BALUSTERS ──────────────────────────────────────────────────────
  // Between each pair of posts (and between an end and its nearest post),
  // at the o.c. spacing, CENTRED in the clear span so both ends come out
  // even -- and never with more clear space at an end than between two
  // balusters. A handrail has none.
  const balusterStations = (r, posts) => {
    const s = spec(r);
    const len = lengthOf(r);
    if (s.kind !== 'guard' || s.infill === 'solid' || !(len > 0)) return [];
    const half = s.postIn / 24;
    const b = s.balusterIn / 12, oc = s.balusterOcIn / 12;
    const gap = Math.max(0, oc - b);
    // The clear spans: from each post's face to the next, and from a run's
    // end to its first post where there is no post at the end.
    const stops = [];
    const sorted = (posts || []).slice().sort((p, q) => p - q);
    let from = 0;
    sorted.forEach(t => {
      stops.push([from, Math.max(from, t - half)]);
      from = Math.min(len, t + half);
    });
    stops.push([from, len]);
    const out = [];
    stops.forEach(([a, z]) => {
      const span = z - a;
      if (!(span > b + 1e-6)) return;
      const k = Math.max(1, Math.ceil((span - b - 2 * gap) / oc - 1e-9) + 1);
      const mid = (a + z) / 2;
      for (let i = 0; i < k; i += 1) {
        const t = mid + (i - (k - 1) / 2) * oc;
        if (t - b / 2 >= a - 1e-6 && t + b / 2 <= z + 1e-6) out.push(t);
      }
    });
    return out;
  };

  // ── THE GLASS PANELS ───────────────────────────────────────────────────
  // One per clear span -- post face to post face, or a run's end to its
  // first post where there is no post at the end -- each GLASS.postGapIn
  // short of the faces. [t0, t1] along the run.
  const panelSpans = (r, posts) => {
    const s = spec(r);
    const len = lengthOf(r);
    if (s.kind !== 'guard' || s.infill !== 'glass' || !(len > 0)) return [];
    const half = s.postIn / 24, gap = GLASS.postGapIn / 12;
    const sorted = (posts || []).slice().sort((p, q) => p - q);
    const spans = [];
    let from = 0, fromPost = false;
    sorted.forEach(t => {
      spans.push([from + (fromPost ? gap : 0), t - half - gap]);
      from = t + half; fromPost = true;
    });
    spans.push([from + (fromPost ? gap : 0), len]);
    return spans.map(([a, z]) => [Math.max(0, a), Math.min(len, z)]).filter(([a, z]) => z - a > 2 / 12);
  };

  // ── HOW HIGH, ALONG THE RUN ────────────────────────────────────────────
  // `base(t)`: what it stands on there -- the nosing line beside a stair, the
  // deck or floor elsewhere -- and whether that is a stair. The caller
  // answers with `surfaceFt(pt)` (feet, the same datum as everything else it
  // draws) and `nosingFt(pt)` (feet, or null off a stair).
  const SAMPLE_FT = 1 / 12;
  const dirOf = r => {
    const len = lengthOf(r) || 1;
    return { x: (r.end.x - r.start.x) / len, z: (r.end.z - r.start.z) / len };
  };
  const baseAt = (r, ask) => t => {
    const p = pointAt(r, t);
    const nose = typeof ask.nosingFt === 'function' ? ask.nosingFt(p, dirOf(r)) : null;
    if (Number.isFinite(nose)) return { ft: nose, stair: true };
    const ft = typeof ask.surfaceFt === 'function' ? ask.surfaceFt(p) : 0;
    return { ft: Number.isFinite(ft) ? ft : 0, stair: false };
  };
  // A polyline in (t, ft): sampled every inch, the bends kept and the
  // straight stretches between them dropped.
  const traceLine = (len, f) => {
    const n = Math.max(1, Math.ceil(len / SAMPLE_FT));
    const pts = [];
    for (let i = 0; i <= n; i += 1) { const t = (len * i) / n; pts.push({ t, ft: f(t) }); }
    return pts.filter((p, i) => {
      if (i === 0 || i === pts.length - 1) return true;
      const a = pts[i - 1], c = pts[i + 1];
      const want = a.ft + ((c.ft - a.ft) * (p.t - a.t)) / (c.t - a.t);
      return Math.abs(want - p.ft) > 1e-4;
    });
  };
  const profile = (r, ask = {}) => {
    const s = spec(r);
    const len = lengthOf(r);
    if (!(len > 0)) return null;
    const base = baseAt(r, ask);
    const topOf = t => { const b = base(t); return b.ft + (b.stair || s.kind === 'handrail' ? s.stairHeightIn : s.heightIn) / 12; };
    const bottomOf = t => base(t).ft + s.bottomRailIn / 12;
    const at = list => list.map(p => ({ ...p, ...pointAt(r, p.t) }));
    const topRail = at(traceLine(len, topOf));
    const stations = postStations(r, ask);
    const posts = standingPosts(r, stations, ask.endShared).map(t => ({ t, ...pointAt(r, t), sizeIn: s.postIn, shape: s.postShape,
      bottomFt: base(t).ft, topFt: topOf(t) }));
    if (s.kind === 'handrail') {
      return { spec: s, length: len, topRail, bottomRail: [], posts: [], balusters: [], panels: [] };
    }
    if (s.infill === 'solid') {
      // Its foot: down over the edge it stands on (the caller's `coverFt`).
      const cover = typeof ask.coverFt === 'function' ? Math.max(0, Number(ask.coverFt(pointAt(r, len / 2))) || 0) : 0;
      const footOf = t => { const b = base(t); return b.ft - (b.stair ? SOLID.stairUnderFt : cover); };
      const foot = traceLine(len, footOf);
      const ts = [...new Set([...topRail, ...foot].map(p => p.t))].sort((a, b) => a - b);
      const edge = ts.map(t => ({ t, ...pointAt(r, t), bottomFt: footOf(t), topFt: topOf(t) }));
      return { spec: s, length: len, topRail, bottomRail: [], posts: [], balusters: [], panels: [],
        solid: { thickIn: s.solidIn, finish: s.solidFinish, edge } };
    }
    const bottomRail = at(traceLine(len, bottomOf));
    const glass = s.infill === 'glass';
    const balusters = glass ? [] : balusterStations(r, stations).map(t => ({ t, ...pointAt(r, t),
      sizeIn: s.balusterIn, shape: s.balusterShape,
      bottomFt: bottomOf(t), topFt: topOf(t) - s.railTIn / 12 }));
    // A PANEL's edge as points along it (t, bottomFt, topFt): its two ends
    // and every bend of either rail between, so a panel beside a stair
    // slopes with the flight and one over a landing bends with it.
    const panels = !glass ? [] : panelSpans(r, stations).map(([t0, t1]) => {
      const ts = new Set([t0, t1]);
      [...topRail, ...bottomRail].forEach(p => { if (p.t > t0 + 1e-6 && p.t < t1 - 1e-6) ts.add(p.t); });
      const edge = [...ts].sort((a, b) => a - b).map(t => ({ t, ...pointAt(r, t),
        bottomFt: bottomOf(t), topFt: topOf(t) - s.railTIn / 12 }));
      return { t0, t1, thickIn: GLASS.thickIn, edge };
    });
    return { spec: s, length: len, topRail, bottomRail, posts, balusters, panels };
  };

  // ── A STAIR'S NOSING LINE ──────────────────────────────────────────────
  // From stair-geometry's plan parts and the heights at its two floors: each
  // flight a band on the plan, and along it the line through its nosings.
  // The first flight comes off the top floor (nosing at the top floor at its
  // head); the last lands one riser over the floor below at its foot; a
  // middle flight between, from the landing. A point within `reachFt` of a
  // flight's side -- a railing drawn along its stringer or the well's edge
  // -- takes the line's height where it stands along the flight.
  //
  // `layout`, when given, pins each flight's head to the flight the section
  // draws (DraftStairSection.stairFlights: its e0 under the top floor), so a
  // handrail here and the stair's own RAIL line are one line (jb, 2 Dec 2026:
  // "how come the HANDRAIL angle and the RAIL angle are different? both
  // should be 3' above the nosing line"). Without it the last flight's head
  // was worked back from its plan length, which a shifted or widened U flight
  // throws off. `landings` adds each landing as a level line at its own
  // height ("at the corner the handrail can adjust height up or down").
  const nosingLines = (parts, { topFt, bottomFt, riserFt, treadFt, layout = null, landings = false }) => {
    if (!parts || !Array.isArray(parts.runs) || !(riserFt > 0) || !(treadFt > 0)) return [];
    const slope = riserFt / treadFt;
    const runs = [...parts.runs];
    // A flight's own pitch where its risers are its own (a landing set to
    // its own height, jb 13 Dec 2026: stairFlightRisers).
    const line = (run, headFt, flight = null) => {
      const len = Number(run && run.lenFt) || 0;
      if (!(len > 0) || !run.dir || !Number.isFinite(headFt)) return null;
      const own = flight && Number.isFinite(flight.riserIn) ? flight.riserIn / 12 / treadFt : slope;
      return { start: run.start, dir: run.dir, lenFt: len, widthFt: Number(run.widthFt) || 3, headFt, slope: own };
    };
    const SS = typeof window !== 'undefined' ? window.DraftStairSection : null;
    let unfold = null;
    try { unfold = layout && SS && SS.stairFlights ? SS.stairFlights(layout, parts.split) : null; } catch (e) { unfold = null; }
    const flights = unfold && unfold.flights && unfold.flights.length ? unfold.flights : null;
    const out = [];
    if (flights && flights.length > 1) {
      // THE SECTION'S PAIRING: top run the first flight, bottom run the
      // last, a U's middle flight the one between its landings.
      out.push(line(runs[0], topFt + flights[0].e0, flights[0]));
      if (parts.middle && flights.length > 2) out.push(line(parts.middle, topFt + flights[1].e0, flights[1]));
      if (runs.length > 1) out.push(line(runs[runs.length - 1], topFt + flights[flights.length - 1].e0, flights[flights.length - 1]));
    } else {
      // One flight (straight, or turned on winders): the first run off the
      // top floor; a run after winders worked back from its foot.
      runs.forEach((run, i) => {
        const len = Number(run.lenFt) || 0;
        const last = i === runs.length - 1 && i > 0;
        out.push(line(run, last ? bottomFt + riserFt + len * slope : topFt));
      });
      if (parts.middle && runs.length) {
        const first = runs[0];
        const treads = Number.isFinite(Number(first.treads)) ? Number(first.treads)
          : Math.round((Number(first.lenFt) || 0) / treadFt);
        out.splice(1, 0, line(parts.middle, topFt - (treads + 1) * riserFt));
      }
    }
    // A LANDING: level, at its own height, whichever way along it.
    if (landings && unfold && Array.isArray(parts.landings)) {
      parts.landings.forEach(landing => {
        const flat = landing && landing.flatIndex != null ? (unfold.flats || [])[landing.flatIndex] : null;
        const poly = landing && Array.isArray(landing.poly) ? landing.poly : null;
        if (!flat || !poly || poly.length < 3) return;
        const a = poly[0], b = poly[1], c = poly[2];
        const len = Math.hypot(b.x - a.x, b.z - a.z), wid = Math.hypot(c.x - b.x, c.z - b.z);
        if (!(len > 0.01) || !(wid > 0.01)) return;
        const dir = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
        // nosingAt measures across from the line's centre: start it mid-width.
        const nx = (c.x - b.x) / wid, nz = (c.z - b.z) / wid;
        out.push({ start: { x: a.x + nx * wid / 2, z: a.z + nz * wid / 2 }, dir, lenFt: len, widthFt: wid,
          headFt: topFt + flat.e, slope: 0, landing: true });
      });
    }
    return out.filter(Boolean);
  };
  // `runDir`, when given, is the railing's own direction: only a run going
  // ALONG the flight takes its nosings. A guard ACROSS the stair's head --
  // the deck's edge the stair comes off -- stays level at its full height
  // (jb, 1 Dec 2026: "don't reduce the height a rail if it isn't the sloped
  // stair handrail").
  const ALONG_COS = Math.cos(30 * Math.PI / 180);
  const nosingAt = (lines, p, reachFt = 0.75, runDir = null) => {
    let best = null;
    (lines || []).forEach(line => {
      const d = line.dir;
      if (runDir && !line.landing && Math.abs(runDir.x * d.x + runDir.z * d.z) < ALONG_COS) return;
      const u = (p.x - line.start.x) * d.x + (p.z - line.start.z) * d.z;
      const v = (p.x - line.start.x) * -d.z + (p.z - line.start.z) * d.x;
      if (line.landing) {
        // A LANDING reaches out only across the run going by it, never
        // along it: a wall past the landing's end is beside the flight.
        const along = runDir ? Math.abs(runDir.x * d.x + runDir.z * d.z) : 1;
        const uReach = along >= Math.SQRT1_2 ? 0 : reachFt, vReach = along >= Math.SQRT1_2 ? reachFt : 0;
        if (u < -uReach - 1e-6 || u > line.lenFt + uReach + 1e-6) return;
        if (Math.abs(v) > line.widthFt / 2 + vReach) return;
        if (best == null || line.headFt > best) best = line.headFt;
        return;
      }
      // `footReachFt` (a deck stair's): past its foot, out over the pad, the
      // line runs on level at the last nosing's height.
      const past = Math.max(0, Number(line.footReachFt) || 0);
      if (u < -1e-6 || u > line.lenFt + past + 1e-6) return;
      if (Math.abs(v) > line.widthFt / 2 + reachFt) return;
      const ft = line.headFt - Math.min(u, line.lenFt) * line.slope;
      if (best == null || ft > best) best = ft;
    });
    return best;
  };

  // ── A RECORD AS THE FILE HOLDS IT ──────────────────────────────────────
  // drawing-format.js reads railings through this, so the page and the file
  // agree on what one is. Null for one that is not a railing.
  const clean = (raw, { levelIds = null } = {}) => {
    if (!raw || typeof raw !== 'object') return null;
    const pt = p => (p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.z))
      ? { x: Number(p.x), z: Number(p.z) } : null);
    const start = pt(raw.start), end = pt(raw.end);
    const levelId = Number(raw.levelId);
    if (!start || !end || !Number.isInteger(levelId)) return null;
    if (levelIds && !levelIds.has(levelId)) return null;
    if (Math.hypot(end.x - start.x, end.z - start.z) < 0.01) return null;
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 64)
      : Number.isSafeInteger(raw.id) ? `railing-${raw.id}` : null;
    if (!id) return null;
    const out = { id, levelId, view: ['plan', 'floor'].includes(raw.view) ? raw.view : 'floor', start, end };
    if (KINDS.includes(raw.kind)) out.kind = raw.kind;
    if (STYLES.includes(raw.style)) out.style = raw.style;
    FIELDS.forEach(key => { const v = within(key, raw[key]); if (v != null) out[key] = v; });
    if (SHAPES.includes(raw.postShape)) out.postShape = raw.postShape;
    if (SHAPES.includes(raw.balusterShape)) out.balusterShape = raw.balusterShape;
    if (raw.infill === 'glass' || raw.infill === 'solid') out.infill = raw.infill;
    if (solidFinishId(raw.solidFinish)) out.solidFinish = raw.solidFinish;
    if (hexColour(raw.color)) out.color = hexColour(raw.color);
    if (Array.isArray(raw.posts)) {
      const len = Math.hypot(end.x - start.x, end.z - start.z);
      out.posts = [...new Set(raw.posts.map(Number).filter(t => Number.isFinite(t) && t >= 0 && t <= len + 1e-6))]
        .sort((a, b) => a - b);
    }
    return out;
  };

  // ── ON A PLAN ───────────────────────────────────────────────────────────
  // The rail as two lines its width apart (a handrail its own 1 1/2"), the
  // posts solid. No balusters: at plan scale they are a smear, and the
  // elevations and sections draw every one.
  const MIN_RAIL_PX = 3;
  const frameOf = r => {
    const len = lengthOf(r) || 1;
    const ux = (r.end.x - r.start.x) / len, uz = (r.end.z - r.start.z) / len;
    return { len, ux, uz, nx: -uz, nz: ux };
  };
  // A SOLID WALL'S PLAN: [start left, end left, end right, start right], the
  // ends MITRED where another solid wall in `list` starts or stops there, so
  // two make one clean corner. Square ends otherwise.
  const solidRing = (r, list = []) => {
    const f = frameOf(r), h = spec(r).solidIn / 24;
    const meets = end => {
      const p = end ? r.end : r.start;
      const near = q => Math.hypot(q.x - p.x, q.z - p.z) <= CORNER_FT;
      const o = (list || []).find(w => w && w !== r && w.start && w.end && isSolid(w)
        && Number(w.levelId) === Number(r.levelId) && (near(w.start) || near(w.end)));
      if (!o) return 0;
      // The neighbour's direction, walked through the corner the way r is.
      const g = frameOf(o), on = (near(o.start) ? 1 : -1) * (end ? 1 : -1);
      const dot = (f.ux * g.ux + f.uz * g.uz) * on, cross = (f.ux * g.uz - f.uz * g.ux) * on;
      return dot > -0.8 ? -cross / (1 + dot) : 0;
    };
    const m0 = meets(0), m1 = meets(1);
    const at = (p, du, dv) => ({ x: p.x + f.ux * du + f.nx * dv, z: p.z + f.uz * du + f.nz * dv });
    return [at(r.start, m0 * h, h), at(r.end, m1 * h, h), at(r.end, -m1 * h, -h), at(r.start, -m0 * h, -h)];
  };
  // Drawn by MODEL (model/25) and by the sheets (plan-composition.js):
  // `standing` is where its posts stand, `inkScale` the sheet's paper scale.
  const paintPlan2D = (c, toS, r, { standing = [], ink = '#222', inkScale = 1, list = [] } = {}) => {
    const s = spec(r);
    const f = frameOf(r);
    const a = toS(r.start), b = toS(r.end);
    const pxPerFt = Math.hypot(b.x - a.x, b.y - a.y) / f.len;
    if (s.infill === 'solid') {
      c.save();
      c.setLineDash([]);
      c.lineWidth = inkScale;
      c.strokeStyle = ink;
      c.fillStyle = 'rgba(150, 150, 150, 0.35)';
      c.beginPath();
      solidRing(r, list).map(toS).forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
      return;
    }
    const halfFt = Math.max((s.kind === 'handrail' ? s.handrailIn : s.railWIn) / 24, (MIN_RAIL_PX * inkScale) / 2 / (pxPerFt || 1));
    const off = (p, k) => toS({ x: p.x + f.nx * k, z: p.z + f.nz * k });
    const corners = [off(r.start, halfFt), off(r.end, halfFt), off(r.end, -halfFt), off(r.start, -halfFt)];
    c.save();
    c.setLineDash([]);
    c.lineWidth = inkScale;
    c.strokeStyle = ink;
    c.fillStyle = s.style === 'metal' ? 'rgba(40, 40, 40, 0.28)' : 'rgba(196, 160, 108, 0.45)';
    c.beginPath();
    corners.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
    c.fill();
    c.stroke();
    // THE POSTS, solid, turned with the run.
    c.fillStyle = s.style === 'metal' ? '#1d1d1d' : ink;
    standing.forEach(t => {
      const p = pointAt(r, t);
      const half = s.postIn / 24;
      if (s.postShape === 'round') {
        const q = toS(p), rr = Math.max(2 * inkScale, half * pxPerFt);
        c.beginPath(); c.arc(q.x, q.y, rr, 0, Math.PI * 2); c.fill();
        return;
      }
      const at = (du, dv) => toS({ x: p.x + f.ux * du + f.nx * dv, z: p.z + f.uz * du + f.nz * dv });
      const pts = [at(-half, -half), at(half, -half), at(half, half), at(-half, half)];
      c.beginPath();
      pts.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
      c.closePath();
      c.fill();
    });
    c.restore();
  };

  window.DraftRailings = Object.freeze({
    KINDS, STYLES, SHAPES, INFILLS, GLASS, GLASS_FRAME_COLOUR, panelSpans, COMMON, STYLE_DEFAULTS, POST_SIZES, BALUSTER_SIZES, LIMITS, FIELDS, GUARD_OVER_FT,
    spec, within, lengthOf, pointAt, tOf, offRun,
    autoPostStations, postStations, balusterStations, profile, endSharedIn, endOnWallIn, standingPosts, CORNER_FT,
    nosingLines, nosingAt, clean, SOLID, isSolid, solidRing, frameOf, paintPlan2D,
  });
})();
}
