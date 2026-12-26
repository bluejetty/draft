// STAIR GEOMETRY — the riser math and the plan parts of a stair.
//
// Pulled out of MODEL.dc.html so both boards can draw a stair from ONE copy.
// render-2d.js's drawStairs2D asks its caller for two things it cannot work
// out itself: `layoutFor`, the risers and total run a stair descends through,
// and `partsFor`, the runs, landing, rails and walk line in world space. Both
// were methods on the Model Space component, so only that page could answer,
// and MODEL.html drew no stairs at all.
//
// THE CONSTANTS ARE RE-POINTED HERE, NOT COPIED. This differs from the two
// extractions before it and the difference is worth stating, because it looks
// like the weaker move and is not. cut-marks.js and fixture-geometry.js could
// take their constants outright -- nothing outside their closures used them,
// and MODEL.dc.html names CUT_BUBBLE_PUSH_FT zero times today. STAIR_TREAD_RUN_IN
// is named seventeen times and only six are in this closure: the STAIR SECTION
// drawing measures its own treads with it, and so do the auto-placer and the
// stair schedule. So the module owns the value and MODEL.dc.html binds a const
// to it. One source of truth either way; the seventeen uses do not change.
//
// WHAT IS DELIBERATELY NOT HERE: the level spine. `_stairDescent` needs the
// floor list, a level's assembly, its floor thickness and its wall top -- and
// those helpers are the app's, not the stair's. `_activeLevelId` has 66 uses,
// `_floorLevels` 21, `_levelAssembly` 17. Dragging them in to save one
// parameter would make the stair module the owner of the level model. So
// stairDescent takes a `levels` accessor instead and can be tested by handing
// it an object literal.
if (!window.DraftStairGeometry) {
(() => {
  // ── THE OFFICE'S STAIR NUMBERS (Movie, 25 Oct) ─────────────────────────
  //
  // "is stair limitations set up in STANDARDS, we should allow that to change
  // too in STANDARDS" -- MAX RISER 7 7/8" (200 mm, "use that measurement"),
  // MIN RISER 6" ("make min rise 6""), TREAD RUN 10", MIN WIDTH 36", MIN
  // HEADROOM 6'-10". These are the defaults; the STANDARDS package's
  // `stairStandards` overrides them, read once the first time a stair asks
  // (a STANDARDS change on its own page reaches a page when it next opens).
  // Each is clamped to a span a real stair keeps to, and the least riser
  // never above the most.
  const STAIR_STANDARD_DEFAULTS = Object.freeze({
    maxRiserIn: 7.875, minRiserIn: 6, treadRunIn: 10.5, minWidthIn: 36, headroomIn: 82,
  });
  // ── AND THE CODE'S (jb, 14 Dec 2026: "put that information into the
  // company standards for stairs so that we will comply with it") ─────────
  //
  // NBC 2020 Section 9.8, PRIVATE stairs (one dwelling, a house with a
  // secondary suite, their garage). Every office number is held inside the
  // code's span, so no STANDARDS package can lay a stair out of code:
  //   rise 125-200 mm (9.8.4.1.), run 255-355 mm (9.8.4.2.), width 860 mm
  //   (9.8.2.1.), headroom 1 950 mm (9.8.2.2.), handrail 865-1 070 mm
  //   (9.8.7.4.), guard 900 mm in a house or outside up to 1.8 m above grade,
  //   1 070 mm otherwise (9.8.8.3.), one flight no taller than 3.7 m
  //   (9.8.3.3.).
  // Millimetres turned to the 1/16" INSIDE the code: 125 mm is 4.92", held
  // at 4 15/16"; 1 070 mm is 42.13", held at 42 1/8". MIN RISER stays 6" by
  // default (jb, same day: "try to keep the stairs at 6" if possible but
  // allow less if needed"): a drafter may take it down to the code's 4 15/16".
  //
  // TREAD RUN's least is 10", a 1/16" under the code's 255 mm, until the
  // office default moves off 10" (the 10 1/2" run, its own change): a
  // package saved at 10" would otherwise move every stair drawn with it.
  const STAIR_RAIL_DEFAULTS = Object.freeze({
    handrailIn: 36, guardIn: 36, guardHighIn: 42.125, maxFlightIn: 145.625,
  });
  const STAIR_STANDARD_SPANS = Object.freeze({
    maxRiserIn: [4.9375, 7.875], minRiserIn: [4.9375, 7.875], treadRunIn: [10, 13.9375],
    minWidthIn: [34, 72], headroomIn: [72, 120],
    handrailIn: [34.0625, 42], guardIn: [35.4375, 48], guardHighIn: [42.125, 54], maxFlightIn: [60, 145.625],
  });
  // HEADROOM IS ALLOWED UNDER THE CODE (jb, 14 Dec 2026: 6'-10" is the aim,
  // "no just allow it ... the user will have to address it if it isn't
  // enough"): its box keeps the old 6'-0" floor and the page only warns
  // under the code's 1 950 mm.
  const STAIR_CODE_WARN_LEAST = Object.freeze({ headroomIn: 76.875 });
  const STAIR_CODE_REF = Object.freeze({
    maxRiserIn: '9.8.4.1.', minRiserIn: '9.8.4.1.', treadRunIn: '9.8.4.2.', nosingIn: '9.8.4.2.', minWidthIn: '9.8.2.1.', headroomIn: '9.8.2.2.',
    handrailIn: '9.8.7.4.', guardIn: '9.8.8.3.', guardHighIn: '9.8.8.3.', maxFlightIn: '9.8.3.3.',
  });
  // ── PUBLIC STAIRS HAVE NUMBERS OF THEIR OWN (jb, 26 Dec 2026: "in the
  // STANDARDS we should add PUBLIC and a PRIVATE stairs are and can be
  // different and user can just pick PRIVATE or PUBLIC") ─────────────────
  //
  // The code's PUBLIC stair is every one that is not a single dwelling's or
  // its garage's (Table 9.8.4.1. note 2): a care home, an apartment
  // building, an exit two suites share. Its own limits, same articles:
  //   rise 125-180 mm, run 280 mm and up, width 900 mm (9.8.2.1.), headroom
  //   2 050 mm (9.8.2.2.), guard 1 070 mm (9.8.8.3.).
  // Handrail and flight height are the same for both. MIN WIDTH starts at
  // 44", the office's number, over the code's 900 mm.
  //
  // A stair says which it is in `use`: 'public', or nothing for PRIVATE, so
  // every stair drawn before this is PRIVATE and lays out as it did.
  const PUBLIC_STAIR_DEFAULTS = Object.freeze({
    maxRiserIn: 7.0625, minRiserIn: 6, treadRunIn: 11.0625, minWidthIn: 44, headroomIn: 82,
    handrailIn: 36, guardIn: 42.125, guardHighIn: 42.125, maxFlightIn: 145.625,
  });
  const PUBLIC_STAIR_SPANS = Object.freeze({ ...STAIR_STANDARD_SPANS,
    maxRiserIn: [4.9375, 7.0625], minRiserIn: [4.9375, 7.0625], treadRunIn: [11.0625, 24],
    minWidthIn: [35.4375, 72], guardIn: [42.125, 54],
  });
  const PUBLIC_STAIR_WARN_LEAST = Object.freeze({ headroomIn: 80.75 });
  const stairUseOf = of => (of === 'public' || (of && of.use === 'public') ? 'public' : 'private');
  // ── THE NOSING IS A NUMBER TOO (jb, 26 Dec 2026: "why no nosing? don't
  // we need nosing") ─────────────────────────────────────────────────────
  //
  // Every tread was 11" deep, so its nosing was what the run left of it and
  // an 11 1/16" run left none. `nosingIn`, once typed, is the nosing and the
  // tread is run + nosing. Not typed: a PRIVATE tread stays 11" (or its run,
  // when that is more) and a PUBLIC one takes 15/16". The code's most is
  // 25 mm (9.8.4.2.(2)); PRIVATE's span goes to 1", which a 10" run in an
  // 11" tread has always drawn.
  const STAIR_NOSING_SPANS = Object.freeze({ private: [0, 1], public: [0, 0.9375] });
  const PUBLIC_NOSING_IN = 0.9375;
  const normaliseStairStandards = (raw, use = 'private') => {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = {};
    const isPublic = stairUseOf(use) === 'public';
    const defaults = isPublic ? PUBLIC_STAIR_DEFAULTS : { ...STAIR_STANDARD_DEFAULTS, ...STAIR_RAIL_DEFAULTS };
    const spans = isPublic ? PUBLIC_STAIR_SPANS : STAIR_STANDARD_SPANS;
    Object.keys(defaults).forEach(key => {
      const v = Number(src[key]);
      const [lo, hi] = spans[key];
      out[key] = Number.isFinite(v) && v > 0 ? Math.min(hi, Math.max(lo, v)) : defaults[key];
    });
    if (out.minRiserIn > out.maxRiserIn) out.minRiserIn = out.maxRiserIn;
    const nosing = src.nosingIn == null || src.nosingIn === '' ? NaN : Number(src.nosingIn);
    if (Number.isFinite(nosing) && nosing >= 0) {
      const [lo, hi] = STAIR_NOSING_SPANS[isPublic ? 'public' : 'private'];
      out.nosingIn = Math.min(hi, Math.max(lo, nosing));
    }
    return Object.freeze(out);
  };
  // THE WHOLE TREAD, nosing to riser face: its run and its nosing.
  const stairTreadDepthIn = (of, std = stairStandards(of)) => {
    if (Number.isFinite(std.nosingIn)) return std.treadRunIn + std.nosingIn;
    return stairUseOf(of) === 'public' ? std.treadRunIn + PUBLIC_NOSING_IN
      : Math.max(STAIR_RISER_FACE_IN, std.treadRunIn);
  };
  let standards = null;
  let publicStandards = null;
  // `of`: a stair, its layout, or 'public' / 'private'. Nothing is PRIVATE.
  const stairStandards = of => {
    if (stairUseOf(of) === 'public') {
      if (!publicStandards) {
        let raw = null;
        try { raw = window.DraftProfileManager?.getActive?.('standards')?.content?.model?.publicStairStandards; } catch { raw = null; }
        publicStandards = normaliseStairStandards(raw, 'public');
      }
      return publicStandards;
    }
    if (!standards) {
      let raw = null;
      try { raw = window.DraftProfileManager?.getActive?.('standards')?.content?.model?.stairStandards; } catch { raw = null; }
      standards = normaliseStairStandards(raw);
    }
    return standards;
  };
  // A PAGE OR A SPEC HANDING IT ITS OWN: the STANDARDS page as it edits, a
  // harness checking a non-default office.
  const useStairStandards = (raw, use = 'private') => {
    if (stairUseOf(use) === 'public') { publicStandards = normaliseStairStandards(raw, 'public'); return publicStandards; }
    standards = normaliseStairStandards(raw); return standards;
  };
  const STAIR_RISER_FACE_IN = 11;      // nosing to riser face, a PRIVATE tread's (stairTreadDepthIn has any stair's)
  const STAIR_LANDING_MIN_FT = 3;      // 36" x 36" minimum CLEAR landing
  const STAIR_LANDING_DRYWALL_IN = 0.5; // finish allowance at a walled landing edge
  const STAIR_U_GAP_IN = 4.5;          // between U runs, for the rail or wall
  // The most a drafter may open a U's flights apart (jb, 4 Dec 2026: "increase
  // the stairs from 176 to bigger so they will fit"): 20'-0", was 96".
  const STAIR_U_GAP_MAX_IN = 240;
  const STAIR_RAIL_INSET_FT = 0.25;    // bar 3" inside the stringer, 36" high throughout
  // Stair shapes: STRAIGHT is the default and the preferred stair -- the turned
  // shapes trade floor space for footprint. L turns 90 degrees over one landing
  // (minimum 36" x 36"); U switches back 180 degrees with the runs held 4.5"
  // apart for a handrail or wall between them.
  const STAIR_SHAPE_OPTIONS = Object.freeze([
    { id: 'straight', label: 'STRAIGHT', note: 'One straight run — the default and the preferred stair.' },
    { id: 'L',        label: 'L',        note: 'Two runs turning 90° over a landing (min 36" x 36").' },
    { id: 'U',        label: 'U',        note: 'Switchback: two runs 4.5" apart (rail or wall between) over one landing.' },
  ]);
  const STAIR_WINDER_OPTIONS = Object.freeze([0, 2, 3]); // flat landing, 2 winders, 3 winders

  // Even risers under the 7 7/8" maximum at a 10" tread run; one fewer
  // tread than risers because the upper floor itself is the top tread.
  // `count`, when given, is the drafter's own number of risers (the stair's
  // riserCount, set with OBJ / PROP's - / +); the rise is shared among them.
  // `of` is the stair (or 'public'): whose numbers it is laid out by. The
  // layout carries them on -- its tread run, its tread's whole depth, and
  // `use` when it is PUBLIC -- so whoever is handed the layout alone draws
  // the same stair.
  const stairLayout = (riseFt, count = null, of = null) => {
    const std = stairStandards(of);
    const riseIn = Math.max(0, (riseFt || 0) * 12);
    const risers = Number.isInteger(count) && count > 0 ? count
      : Math.max(1, Math.ceil(riseIn / std.maxRiserIn));
    const riserIn = riseIn / risers;
    const treads = Math.max(1, risers - 1);
    return { riseFt: riseIn / 12, risers, riserIn, treads, runFt: treads * std.treadRunIn / 12,
      treadRunIn: std.treadRunIn, treadDepthIn: stairTreadDepthIn(of),
      ...(stairUseOf(of) === 'public' ? { use: 'public' } : {}) };
  };

  // The 36" landing is CLEAR: measured to the nosing of the run above
  // (which projects ~1" over it) with 1/2" of drywall at a walled edge.
  const stairLandFt = (widthFt, of = null) => {
    const clearFt = STAIR_LANDING_MIN_FT
      + (stairTreadDepthIn(of) - stairStandards(of).treadRunIn + STAIR_LANDING_DRYWALL_IN) / 12;
    return Math.max(clearFt, widthFt);
  };

  // What a stair placed on this level's PLAN descends to. The stair runs
  // subfloor to subfloor: the rise to the floor below is that level's wall
  // height plus this level's floor assembly; the lowest floor descends past
  // the foundation wall onto the concrete slab instead.
  //
  // `levels` supplies what the component used to read off itself:
  //   floors        -- the floor levels in order, each { id, name }
  //   assemblyFor   -- id => { wallHeightFt, slabThicknessIn }
  //   floorFtFor    -- id => the floor assembly thickness in feet
  //   wallTopFtFor  -- (id, view) => the wall top height in feet
  //   storeyFtFor   -- optional, id => that storey's wall height off its walls
  const stairDescent = (levelId, levels) => {
    // A SPLIT'S LEVELS DO NOT STACK ONE ON THE NEXT, so a caller that knows
    // where its half-levels stand may answer for them. Absent, or with no
    // answer for this level, the rise is worked out below as it always was.
    const told = typeof levels.riseFtFor === 'function' ? levels.riseFtFor(levelId) : null;
    if (told && told.riseFt > 0) return told;
    const { floors, assemblyFor, floorFtFor, wallTopFtFor } = levels;
    const idx = floors.findIndex(level => level.id === levelId);
    if (idx < 0) return null;
    if (idx === 0) {
      const assembly = assemblyFor(1);
      const riseFt = floorFtFor(levelId)
        + wallTopFtFor(1, 'foundation')
        - assembly.slabThicknessIn / 12;
      return { riseFt, landing: 'the basement slab' };
    }
    const lower = floors[idx - 1];
    // THE STOREY BELOW IS AS TALL AS ITS WALLS (jb, 28 Nov 2026), when the
    // caller can say so -- the same number the section stacks with
    // (level-assembly.js storeyWallHeightFt). Without it, PROJECT's.
    const wallFt = typeof levels.storeyFtFor === 'function' ? levels.storeyFtFor(lower.id) : null;
    const riseFt = (Number.isFinite(wallFt) && wallFt > 0 ? wallFt : assemblyFor(lower.id).wallHeightFt)
      + floorFtFor(levelId);
    return { riseFt, landing: `the ${lower.name} subfloor` };
  };

  // A stair keeps following the level heights after it is placed: edit a wall
  // height or joist depth and the risers and total run re-derive, falling
  // back to the rise captured at placement if its level goes away.
  const stairCurrentLayout = (stair, levels) => {
    const descent = stairDescent(stair.levelId, levels);
    const riseFt = descent && descent.riseFt > 0 ? descent.riseFt : stair.riseFt;
    // THE DRAFTER'S COUNT HOLDS while it keeps every riser inside the limits;
    // a floor height changed under it so far that it would not falls back to
    // the fewest that fit, rather than drawing a stair no code allows.
    const range = stairRiserRange(riseFt, stair);
    const count = Number.isInteger(stair.riserCount) && range
      && stair.riserCount >= range.fewest && stair.riserCount <= range.most ? stair.riserCount : null;
    const layout = stairLayout(riseFt, count, stair);
    // A SET LANDING NEVER LEAVES A FLIGHT OVER THE MOST (jb, 14 Dec 2026, his
    // TIMBER basement stair: landing 14" down, the 12 risers under it at
    // 7 15/16": "please add a step to the bottom 2 flights"). OBJ/PROP adds
    // the riser when the landing is typed; a floor height changed after, or
    // a file saved before, gets it here: one riser more (two at most) into
    // the stretch below, as long as the even share stays inside the limits.
    if (!stair.landDropIn || !range) return layout;
    const maxIn = stairStandards(stair).maxRiserIn + 1e-6;
    const over = lay => {
      const split = stairShapeSplit(stair, lay);
      const per = split ? stairFlightRisers(split, lay) : null;
      return !!per && per.riserIn.some(r => r > maxIn);
    };
    let best = layout;
    for (let more = 1; more <= 2 && over(best); more++) {
      if (layout.risers + more > range.most) break;
      best = stairLayout(riseFt, layout.risers + more, stair);
    }
    return best;
  };
  // HOW MANY RISERS A RISE MAY TAKE: the fewest that keep each under the
  // maximum, the most that keep each over the minimum. Null with no rise.
  // `of` is the stair whose limits they are, or { maxIn, minIn } outright.
  const stairRiserRange = (riseFt, of = null) => {
    const std = stairStandards(of);
    const maxIn = of && Number.isFinite(of.maxIn) ? of.maxIn : std.maxRiserIn;
    const minIn = of && Number.isFinite(of.minIn) ? of.minIn : std.minRiserIn;
    const riseIn = (riseFt || 0) * 12;
    if (!(riseIn > 0)) return null;
    const fewest = Math.max(1, Math.ceil(riseIn / maxIn - 1e-9));
    const most = Math.max(fewest, Math.floor(riseIn / minIn + 1e-9));
    return { fewest, most };
  };

  // How a turned shape spends its treads. The landing (flat, or 2-3
  // winders) sits near the middle of the descent and the straight treads
  // split as evenly as possible around it; too few treads to turn falls back
  // to a straight run.
  //
  // A U HAS TWO LANDINGS (jb, 14 Nov 2026: "on U shaped the wide landing
  // should be considered 2 landings (put them level at first and then they
  // can add a step by increasing the upper landing"; "on the U we should also
  // allow stairs between the upper and lower landings too"). The UPPER
  // landing is the first turn walking down (the record's `winders`), the
  // LOWER the second (`lowerWinders`); each is FLAT or 2 or 3 winders.
  // `midRisers` is how many risers part them: 0 is one level landing drawn
  // as two squares (the stair as it always was), 1 is a single step between
  // them, more is a short middle flight of midRisers - 1 treads across.
  // An L has ONE landing (jb, same day: "l only has one landing it only has 2
  // lengths of stairs").
  //
  // THE TREAD SLOTS THE TURN EATS (`landSlots`): a flat landing is one slot
  // (it is a tread, a deep one), each winder a slot, each middle tread a
  // slot. Two level flat landings are ONE slot between them.
  const STAIR_LANDING_EXTRA_IN = 3;
  const stairLandExtraIn = v => {
    const n = Number(v);
    return v != null && Number.isFinite(n) && n >= 0 && n <= 48 ? n : STAIR_LANDING_EXTRA_IN;
  };
  // ── EACH FLIGHT ITS OWN WIDTH (jb, 1 Dec 2026) ─────────────────────────
  //
  // "when i change middle landing width the bottom changes, should stay as
  // is". `widthFt` is the TOP flight's width; `flightWidthIn` holds a later
  // flight's own, numbered as `legWiden` (an L's second flight at 1; a U's
  // middle flight -- its landings' depth -- at 1 and its return flight at
  // 2). Absent, a flight is `widthFt` wide, as before. The widening beside
  // an exterior wall (legWiden) still goes on top.
  const stairFlightWidthFt = (stair, i) => {
    const w = Number(stair?.widthFt) || 3;
    if (!i) return w;
    const own = Number(Array.isArray(stair?.flightWidthIn) ? stair.flightWidthIn[i] : NaN);
    return Number.isFinite(own) && own >= 24 && own <= 120 ? own / 12 : w;
  };
  const stairLandDropFt = stair => {
    const own = stair && stair.landDropIn;
    if (!own || typeof own !== 'object') return null;
    const out = {};
    ['upper', 'lower'].forEach(k => {
      const v = Number(own[k]);
      if (own[k] != null && Number.isFinite(v) && v > 0) out[k] = v / 12;
    });
    return Object.keys(out).length ? out : null;
  };
  const stairShapeSplit = (stair, layout) => {
    const shape = STAIR_SHAPE_OPTIONS.some(option => option.id === stair.shape) ? stair.shape : 'straight';
    if (shape === 'straight' || layout.treads < 3) return null;
    const pick = n => (STAIR_WINDER_OPTIONS.includes(Number(n)) ? Number(n) : 0);
    const winders = pick(stair.winders);
    const lowerWinders = shape === 'U' ? pick(stair.lowerWinders) : 0;
    const wantMid = shape === 'U' && Number.isInteger(stair.midRisers) && stair.midRisers > 0 ? stair.midRisers : 0;
    const slotsFor = mid => {
      if (shape === 'L') return winders || 1;
      if (!winders && !lowerWinders && mid === 0) return 1;
      return (winders || 1) + (lowerWinders || 1) + Math.max(0, mid - 1);
    };
    // Both flights keep a tread: a middle flight the rise cannot afford is
    // shortened, never a flight taken to nothing.
    let midRisers = wantMid;
    while (midRisers > 0 && layout.treads - slotsFor(midRisers) < 2) midRisers -= 1;
    let landTreads = slotsFor(midRisers);
    // Winders the rise cannot afford fall back to the even turn the old page
    // had: a flight too short for them still turns.
    const fits = layout.treads - landTreads >= 2;
    const w1 = fits ? winders : 0, w2 = fits ? lowerWinders : 0;
    if (!fits) { midRisers = 0; landTreads = 1; }
    const merged = shape === 'U' && !w1 && !w2 && midRisers === 0;
    const midTreads = shape === 'U' && !merged ? Math.max(0, midRisers - 1) : 0;
    // Board #260: splitTreads overrides the even split with the TOP leg's
    // tread count -- the entry L's short flight (2-3 down to the front-wall
    // landing), or its stacked mirror (treads - 2..3). OBJ / PROP's FLIGHTS
    // row writes the same field (jb, 14 Nov 2026: "add more stairs to the
    // upper portion (delete from lower) or vice versa"). Clamped so both legs
    // keep at least one tread; absent = the even split, unchanged.
    const avail = layout.treads - landTreads;
    // UPPER 1 IS ONE RISER (jb, 1 Dec 2026: "i asked for 1 rise which
    // should only be 1 step ... but it shows the entire top tread"): 0 is a
    // top flight of no treads at all -- the floor's nosing, then the landing
    // one rise down.
    const override = Number.isInteger(stair.splitTreads) && stair.splitTreads >= 0
      ? Math.min(stair.splitTreads, avail - 1)
      : null;
    const t1 = override != null ? Math.max(0, override)
      : Math.max(1, Math.floor(avail / 2));
    const t2 = Math.max(1, avail - t1);
    const runStep = stairStandards(stair).treadRunIn / 12;
    // THE SPACE BETWEEN A U'S FLIGHTS: the 4.5" for the rail or wall, or the
    // drafter's own (`uGapIn`, written by the U landing's WIDTH box), or the
    // middle flight's run where that is more.
    const gapIn = Number(stair.uGapIn);
    const gapFt = (Number.isFinite(gapIn) && gapIn >= 0 && gapIn <= STAIR_U_GAP_MAX_IN ? gapIn : STAIR_U_GAP_IN) / 12;
    const widthFt = Number(stair.widthFt) || 3;
    const sepFt = shape === 'U' ? Math.max(gapFt, midTreads * runStep) : 0;
    // THE LANDING, the stair's width and a little more (jb, 24 Nov 2026: "can
    // we make the landing 3\" wider than the stairs ... allow the user to
    // change 3\" ... so the stair landing could be longer in one of the
    // directions"): `landExtraU` past the flights along the first flight's
    // run (an L's or a U's landing length), `landExtraV` past the first
    // flight's side toward the turn (an L only). 3" each when not set.
    // A U's landing runs as deep as its middle flight is wide, and that
    // flight may have a width of its own (stairFlightWidthFt).
    const landFt = (shape === 'U' ? stairFlightWidthFt(stair, 1) : widthFt) + stairLandExtraIn(stair.landExtraU) / 12;
    const landSideFt = stairLandExtraIn(stair.landExtraV) / 12;
    // A LANDING SET TO ITS OWN HEIGHT (jb, 13 Dec 2026: "need in the stair
    // ob prop to change the landing heights up and down slightly"): inches
    // below the top floor, per landing (`landDropIn` { upper, lower }); the
    // risers share out around it (stairFlightRisers).
    const landDropFt = stairLandDropFt(stair);
    return { shape, winders: w1, lowerWinders: w2, midRisers: shape === 'U' ? midRisers : 0, midTreads, merged,
      landTreads, t1, t2, landFt, landSideFt, turn: stair.turn === 'left' ? 'left' : 'right',
      sepFt, gapFt, offFt: shape === 'U' ? widthFt + sepFt : 0,
      ...(landDropFt ? { landDropFt } : {}) };
  };

  // ── A LEG WIDER ON ONE SIDE (jb, 23 Nov 2026) ─────────────────────────
  //
  // "if its a u or an L, should also have a 2nd for the 2nd leg ... and 3rd
  // leg (for U only) and allow the user to switch sides left or right". A
  // flight over a basement flight that runs beside the exterior wall is wider
  // by the 9" the basement lost to its foundation wall -- ON THE WALL SIDE,
  // so its other edge stays over the basement flight's. `legWiden` holds one
  // entry per leg, top to bottom (an L's two flights; a U's first flight, its
  // landing end, its return flight), each `{ in, side }` with LEFT / RIGHT
  // read WALKING DOWN that leg. Absent, every leg is `widthFt` wide, as before.
  const stairLegWiden = stair => [0, 1, 2].map(i => {
    const e = Array.isArray(stair?.legWiden) ? stair.legWiden[i] : null;
    const inch = Number(e?.in);
    return inch > 0 && (e.side === 'left' || e.side === 'right') ? { ft: inch / 12, side: e.side } : null;
  });
  // EACH LEG'S EDGES in the stair's frame: u along the first flight from the
  // top nosing, v across it toward the turn (a straight flight: toward its
  // right hand walking down). Leg 1 spans v lo1..hi1. An L's landing reaches
  // v1 and u run1+landU, its second flight spans u run1+u2lo..run1+u2hi; a
  // U's landing end is landU deep and its return flight spans v lo3..hi3.
  // A side that would run into the stair itself pushes the next part over:
  // leg 1 wider toward the turn deepens the landing; a U's return flight
  // wider toward the first moves out. A U's landing end grows only away from
  // the flights -- its other side IS them.
  // A BASEMENT FLIGHT'S OWN LEG 2 SWITCH (extLegs, its width unchanged) says
  // where the wall is too: on the turn's inside, the flight keeps that side.
  const stairLegWallNear = (stair, s) => {
    const e = Array.isArray(stair?.extLegs) ? stair.extLegs[1] : null;
    if (!e || (e.side !== 'left' && e.side !== 'right')) return false;
    return (s > 0 ? 'right' : 'left') === e.side;
  };
  // ── EACH FLIGHT SLID SIDEWAYS (jb, 29 Nov 2026) ──────────────────────
  //
  // "maybe have an adjustment for each stair to right and to left and i can
  // adjust on site as needed" ... "might need it for each flight". A flight
  // over one of a different width lines up on one edge only; the drafter
  // slides it the odd inch to the edge that matters. `flightShift` holds one
  // entry per leg, numbered as `legWiden` (an L's two flights; a U's first
  // flight, its middle flight between the landings, its return flight), each
  // in inches, PLUS TO THE RIGHT LOOKING UP THAT FLIGHT. Only the flight
  // moves, and a flight slid into the next part pushes that part along.
  // THE STAIR'S OUTSIDE EDGE GOES WITH IT (jb, 30 Nov 2026: "the stair on
  // the end of the u should align on the outside edge of the u not
  // inside"): the landing's edge on a flight's outer side stays flush with
  // that flight, in or out; on its inner side the landing stretches. A U's
  // middle flight goes out from the flights only, and its return flight no
  // closer in than the middle flight's foot (or, with no middle flight, the
  // first flight's edge).
  const STAIR_FLIGHT_SHIFT_MAX_IN = 24;
  const stairFlightShiftIn = (stair, i) => {
    const v = Number(Array.isArray(stair?.flightShift) ? stair.flightShift[i] : 0);
    return Number.isFinite(v) ? Math.max(-STAIR_FLIGHT_SHIFT_MAX_IN, Math.min(STAIR_FLIGHT_SHIFT_MAX_IN, v)) : 0;
  };
  // ── WHICH EDGE A FLIGHT HOLDS WHEN ITS WIDTH CHANGES (jb, 20 Dec 2026) ─
  //
  // "want to fix the side by the WALL so that the inner edge will move, but
  // sometimes the edge may need to move on other side, so i'd like to be
  // able to pick which side". `flightFix` holds one entry per leg, numbered
  // as `flightShift`. On an L or a U: 'wall' (the stair's outside edge --
  // the first flight's side away from the turn, a U's return flight's side
  // away from the first, an L's second flight's or a U's middle flight's
  // far end) or 'well' (the inside edge, toward the turn). WALL unless set
  // (jb chose it as the default). A straight flight: 'left' / 'right'
  // looking up it, or 'auto' (unset) -- a side on a wall's face holds,
  // else it grows both ways.
  const stairFlightFix = (stair, i, straight) => {
    const v = Array.isArray(stair?.flightFix) ? stair.flightFix[i] : null;
    if (straight) return v === 'left' || v === 'right' ? v : 'auto';
    return v === 'well' ? 'well' : 'wall';
  };
  // The upper landing's share of the spare, in inches: half unless set.
  const stairUpperLandExtraIn = (stair, spareIn) => {
    const v = Number(stair?.upperLandExtraIn);
    const want = stair?.upperLandExtraIn != null && Number.isFinite(v) ? v : spareIn / 2;
    return Math.max(0, Math.min(spareIn, want));
  };
  const stairLegFrame = (stair, split) => {
    const base = stairLegFrameBase(stair, split);
    if (!split) {
      // A straight flight walks down +u; right looking up is -v.
      const a = -stairFlightShiftIn(stair, 0) / 12;
      return { ...base, lo1: base.lo1 + a, hi1: base.hi1 + a, landLo: base.lo1 + a };
    }
    const s = base.s;
    // Right looking up: flight 1 (down +u) is -s along v; an L's second
    // flight and a U's middle (down +v) +s along u; a U's return (down -u)
    // +s along v.
    const a = -s * stairFlightShiftIn(stair, 0) / 12;
    const b = s * stairFlightShiftIn(stair, 1) / 12;
    const c = s * stairFlightShiftIn(stair, 2) / 12;
    const lo1 = base.lo1 + a, hi1 = base.hi1 + a;
    const landLo = lo1;
    if (split.shape === 'L') {
      const v1 = Math.max(base.v1, hi1);
      const u2lo = base.u2lo + b, u2hi = base.u2hi + b;
      return { ...base, lo1, hi1, landLo, v1, u2lo, u2hi,
        landU: base.landU + b, notchU: u2lo, notchV: v1 - hi1 };
    }
    const mid = split.midTreads > 0;
    const push = Math.max(0, a);
    const bm = Math.max(0, b);
    // THE LANDINGS SHARE WHAT THE MIDDLE FLIGHT DOES NOT TAKE (jb, 1 Dec
    // 2026: "i expanded the stairs and extra should go to the top and bottom
    // landings even it out or allow the user to adjust that"): a U wider
    // between its flights than its middle flight is long gives half the
    // spare to each landing, or `upperLandExtraIn` to the upper and the rest
    // to the lower. The middle flight starts where the upper landing ends
    // and the lower landing starts at its foot -- no gap either end.
    const spareIn = mid ? Math.max(0, (split.sepFt - split.midTreads * stairStandards(stair).treadRunIn / 12) * 12) : 0;
    const upX = stairUpperLandExtraIn(stair, spareIn) / 12;
    const midV0 = base.hi1 + push + upX;
    const floor3 = mid ? base.lo3 + push : hi1;
    const lo3 = Math.max(floor3, base.lo3 + push + c);
    const hi3 = lo3 + (base.hi3 - base.lo3);
    const upTop0 = mid ? midV0 : base.hi1 + split.sepFt / 2 + push;
    const upTop = mid ? upTop0 : Math.max(hi1, Math.min(upTop0, lo3));
    const lowBot = mid ? midV0 + split.midTreads * stairStandards(stair).treadRunIn / 12 : upTop;
    return { ...base, lo1, hi1, landLo, lo3, hi3, landU: base.landU + bm,
      upTop, lowBot, landHi: hi3, spareIn, upperExtraIn: upX * 12,
      midU0: bm, midW: base.landU, midV0 };
  };
  const stairLegFrameBase = (stair, split) => {
    const w = Number(stair.widthFt) || 3;
    const s = split && split.turn === 'left' ? -1 : 1;
    const ex = e => ({ L: e && e.side === 'left' ? e.ft : 0, R: e && e.side === 'right' ? e.ft : 0 });
    const [e1, e2, e3] = stairLegWiden(stair).map(ex);
    const hi1 = w / 2 + (s > 0 ? e1.R : e1.L);
    const lo1 = -w / 2 - (s > 0 ? e1.L : e1.R);
    if (!split) return { w, s, lo1, hi1 };
    const L0 = split.landFt;
    // Walking the second leg (along +v) the right hand is back toward the
    // first flight's top when the stair turns right.
    const near2 = s > 0 ? e2.R : e2.L, far2 = s > 0 ? e2.L : e2.R;
    if (split.shape === 'L') {
      // THE SECOND FLIGHT RUNS FLUSH TO THE LANDING'S FAR EDGE (jb, 24 Nov
      // 2026: "how come the bottom stairs don't go to the int side of the
      // ext wall (small gap)" ... "the extra gap can be added to opposite
      // side"), and the landing's extra (landExtraU) is on the inside of
      // the turn. A flight widened on the turn's inside (its wall there)
      // keeps that side flush instead, and the extra goes out.
      //
      // THE INSIDE CORNER IS NOTCHED (jb: "don't 'poke' into the corner ...
      // a little square 3\"x3\" taken out of the corner of the landing on
      // int. side"): where the landing runs past both flights, that square
      // -- landExtraU by landExtraV -- is not landing.
      const wallNear = near2 > 0 && !(far2 > 0)
        || (!(near2 > 0) && !(far2 > 0) && stairLegWallNear(stair, s));
      const w2 = stairFlightWidthFt(stair, 1) + near2 + far2;
      const exU = L0 - w;
      const landU = w2 + exU;
      const u2lo = wallNear ? 0 : exU;
      const v1 = hi1 + split.landSideFt;
      return { w, s, lo1, hi1, v1, landU, u2lo, u2hi: u2lo + w2,
        notchU: wallNear ? 0 : exU, notchV: split.landSideFt };
    }
    const landU = L0 + far2;
    // Walking the return flight (along -u) the right hand is toward the first
    // flight when the stair turns right.
    const in3 = s > 0 ? e3.R : e3.L, out3 = s > 0 ? e3.L : e3.R;
    const lo3 = hi1 + split.sepFt;
    return { w, s, lo1, hi1, landU, lo3, hi3: lo3 + stairFlightWidthFt(stair, 2) + in3 + out3 };
  };

  // THE DESCENT UNFOLDED along the walk line, top to bottom: `{ treads }` for
  // a stretch of treads (winders and a middle flight count as treads), `{ flatFt }`
  // for a flat landing that deep. The section draws its flights from it.
  const stairSequence = split => {
    if (!split) return null;
    const seq = [{ treads: split.t1 }];
    // A flat says which landing it is (`which`), for a height of its own.
    const landing = (n, which) => seq.push(n ? { treads: n } : { flatFt: split.landFt, which });
    if (split.shape === 'L' || split.merged) landing(split.winders, 'upper');
    else {
      landing(split.winders, 'upper');
      if (split.midTreads) seq.push({ treads: split.midTreads });
      landing(split.lowerWinders, 'lower');
    }
    seq.push({ treads: split.t2 });
    return seq;
  };

  // THE RISERS, FLIGHT BY FLIGHT (jb, 13 Dec 2026). A flight here is what
  // runs from one flat landing (or the top floor) to the next flat landing
  // (or the floor below): its treads, winders among them, and the riser down
  // off its end. Every riser is the stair's even one until a landing is set
  // to a height of its own (split.landDropFt): then that landing holds, and
  // the risers between each two fixed heights (top floor, set landings, the
  // floor below) share their rise evenly -- "one flight might have different
  // heights, try to keep 2 flights the same if you can, but top one will
  // need to be different". A landing set where its risers would come out
  // under the minimum is not held. Returns { riserIn: [per flight], risers:
  // [per flight], fixed: [the landing name a flight ends on, if held] }.
  const stairFlightRisers = (split, layout) => {
    const seq = stairSequence(split);
    const even = layout.riserIn;
    if (!seq || !seq.some(item => item.flatFt)) return { riserIn: [even], risers: [layout.risers], fixed: [null] };
    const counts = [], ends = [];
    let open = 0;
    seq.forEach(item => {
      if (item.flatFt == null) { open += item.treads || 0; return; }
      counts.push(open + 1); ends.push(item.which || null);
      open = 0;
    });
    counts.push(open + 1); ends.push(null);
    const totalFt = layout.riseFt;
    const want = split.landDropFt || {};
    const minFt = stairStandards(layout).minRiserIn / 12;
    const after = i => counts.slice(i + 1).reduce((a, b) => a + b, 0);
    const anchors = [{ at: 0, drop: 0 }];
    const fixed = counts.map(() => null);
    counts.forEach((n, i) => {
      const d = ends[i] ? want[ends[i]] : null;
      if (!(d > 0)) return;
      const prev = anchors[anchors.length - 1];
      const between = counts.slice(prev.at, i + 1).reduce((a, b) => a + b, 0);
      if (d - prev.drop < between * minFt - 1e-9 || totalFt - d < after(i) * minFt - 1e-9) return;
      anchors.push({ at: i + 1, drop: d });
      fixed[i] = ends[i];
    });
    anchors.push({ at: counts.length, drop: totalFt });
    const riserIn = counts.map(() => even);
    for (let a = 0; a + 1 < anchors.length; a++) {
      const lo = anchors[a], hi = anchors[a + 1];
      const n = counts.slice(lo.at, hi.at).reduce((x, y) => x + y, 0);
      if (!n) continue;
      for (let i = lo.at; i < hi.at; i++) riserIn[i] = (hi.drop - lo.drop) * 12 / n;
    }
    return { riserIn, risers: counts, fixed };
  };

  // Fan lines across a landing square from the inside corner of its turn:
  // 45 degrees (2 winders) or 30 / 60 (3 winders). `pivot` is that corner,
  // `a` the way the flight came in, `b` the way the next goes out; the lines
  // run until they meet the square's far sides (`aLen` along a, `bLen` along b).
  const winderFan = (count, pivot, a, b, aLen, bLen) => {
    const angles = count === 2 ? [45] : count === 3 ? [30, 60] : [];
    return angles.map(deg => {
      const rad = deg * Math.PI / 180;
      const ra = Math.sin(rad), rb = Math.cos(rad);
      const t = Math.min(ra > 0 ? aLen / ra : Infinity, rb > 0 ? bLen / rb : Infinity);
      return [pivot, { x: pivot.x + a.x * ra * t + b.x * rb * t, z: pivot.z + a.z * ra * t + b.z * rb * t }];
    });
  };

  // The stair's plan parts in world space: one straight run, or two runs
  // joined by the landing square -- L turns 90 degrees (min 36" clear each
  // way, winder division lines fanning from the inside corner of the turn);
  // U switches back 180 degrees over TWO landing squares, the runs held 4.5"
  // apart for a rail or wall -- or further, with a middle flight between the
  // squares. The walk polyline traces the descent for the DN arrow.
  //
  // `landing` is the turn's whole landing (both of a U's squares and what
  // lies between, as one ring) for whoever wants the area; `landings` the
  // squares one by one, each with its winder lines and `flatIndex` (which
  // flat of the descent it is, for its elevation, or null for winders);
  // `middle` the run between a U's squares, or null.
  const stairPlanParts = (stair, layout) => {
    const split = stairShapeSplit(stair, layout);
    const dx = stair.end.x - stair.start.x, dz = stair.end.z - stair.start.z;
    const len = Math.hypot(dx, dz) || 1;
    const d = { x: dx / len, z: dz / len };
    const runStep = stairStandards(stair).treadRunIn / 12;
    const S = { x: stair.start.x, z: stair.start.z };
    // Rail bars sit STAIR_RAIL_INSET_FT inside the stringer on the picked
    // side(s), and stay continuous through a turn: on the run edges they
    // follow the flights, and across the landing they run level along the
    // landing edge to meet the next flight's bar.
    const railSides = stair.rail === 'both' ? [-1, 1]
      : stair.rail === 'none' || !stair.rail ? []
      : [stair.rail === 'right' ? 1 : -1];
    const I = STAIR_RAIL_INSET_FT;
    // EACH LEG ITS OWN WIDTH (stairLegFrame): a run's `start` is its centre
    // line and `widthFt` its own width.
    const F = stairLegFrame(stair, split);
    const c1 = (F.lo1 + F.hi1) / 2, w1 = F.hi1 - F.lo1;
    // A bar on hand h (1 right, -1 left walking down) of leg 1, in v.
    const rail1 = h => (h * F.s > 0 ? F.hi1 - I : F.lo1 + I);
    if (!split) {
      const rp = { x: -d.z, z: d.x }; // right side walking down
      const S1 = { x: S.x + rp.x * c1, z: S.z + rp.z * c1 };
      const end = { x: S1.x + d.x * layout.runFt, z: S1.z + d.z * layout.runFt };
      return { shape: 'straight', split: null, landing: null, landings: [], middle: null, gap: null,
        runs: [{ start: S1, dir: d, treads: layout.treads, lenFt: layout.runFt, widthFt: w1 }],
        rails: railSides.map(side => [
          { x: S.x + rp.x * rail1(side), z: S.z + rp.z * rail1(side) },
          { x: S.x + d.x * layout.runFt + rp.x * rail1(side), z: S.z + d.z * layout.runFt + rp.z * rail1(side) },
        ]),
        walk: [S1, end] };
    }
    const s = split.turn === 'right' ? 1 : -1;
    const perp = { x: -d.z * s, z: d.x * s }; // toward the turn side, walking down
    const at = (u, v) => ({ x: S.x + d.x * u + perp.x * v, z: S.z + d.z * u + perp.z * v });
    const w = F.w;
    const run1Len = split.t1 * runStep;
    const run2Len = split.t2 * runStep;
    const L = F.landU;
    const S1 = at(0, c1);
    // The landing's outer edge on flight 1's far side: past the flight when
    // it was slid toward the turn (flightShift).
    const v0 = F.landLo;
    if (split.shape === 'L') {
      // Landing square: spans the first run's width and grows toward the
      // turn side; the second run comes off its far edge.
      const v1 = F.v1;
      const c2 = run1Len + (F.u2lo + F.u2hi) / 2, w2 = F.u2hi - F.u2lo;
      const run2Start = at(c2, v1);
      const run2End = { x: run2Start.x + perp.x * run2Len, z: run2Start.z + perp.z * run2Len };
      // Winder treads pivot the inside corner of the turn -- the corner the
      // entry face and the exit face share.
      const pivot = at(run1Len, v1);
      const winderLines = winderFan(split.winders, pivot, d, { x: -perp.x, z: -perp.z }, L, v1 - v0);
      // A rail on one hand stays on that hand through the turn: the bar runs
      // the first flight, corners over the landing, and carries down the
      // second flight on the same hand.
      const lRails = railSides.map(side => {
        const v = rail1(side);
        const u = run1Len + (-side * s > 0 ? F.u2hi - I : F.u2lo + I);
        return [at(0, v), at(u, v), at(u, v1 + run2Len)];
      });
      // The notch: the landing between flight 1's edge and flight 2's head
      // starts at flight 2's near edge -- a slid flight 2 can put that edge
      // back beside flight 1 (nu < 0), the landing following it there.
      const nu = F.notchU, nv = F.notchV;
      const landing = { poly: Math.abs(nu) > 1e-6 && nv > 1e-6
        ? [at(run1Len, v0), at(run1Len + L, v0), at(run1Len + L, v1), at(run1Len + nu, v1),
          at(run1Len + nu, F.hi1), at(run1Len, F.hi1)]
        : [at(run1Len, v0), at(run1Len + L, v0), at(run1Len + L, v1), at(run1Len, v1)],
      winderLines, flatIndex: split.winders ? null : 0 };
      return { shape: 'L', split, gap: null, middle: null,
        runs: [
          { start: S1, dir: d, treads: split.t1, lenFt: run1Len, widthFt: w1 },
          { start: run2Start, dir: perp, treads: split.t2, lenFt: run2Len, widthFt: w2 },
        ],
        landing, landings: [landing],
        rails: lRails,
        walk: [S1, at(c2, c1), run2Start, run2End] };
    }
    // U: switchback over two landing squares. Run 2 stands across from run
    // 1, the space between them a rail's 4.5" or a middle flight's run.
    const gapFt = STAIR_U_GAP_IN / 12;
    const c3 = (F.lo3 + F.hi3) / 2, w3 = F.hi3 - F.lo3;
    const back = { x: -d.x, z: -d.z };
    const run2Start = at(run1Len, c3);
    const run2End = { x: run2Start.x + back.x * run2Len, z: run2Start.z + back.z * run2Len };
    // Where the upper square stops and the lower begins: level squares meet
    // in the middle of the 4.5"; a middle flight stands between them.
    const mid = split.midTreads > 0;
    const upTop = F.upTop, lowBot = F.lowBot;
    const vTopLand = F.landHi;
    const upFlat = split.winders ? null : 0;
    const lowFlat = split.lowerWinders ? null : split.merged ? 0 : (upFlat == null ? 0 : 1);
    // Upper square: in along +u, out along +v; its inside corner is on the
    // run-1 side of the turn. Lower square: in along +v, out along -u.
    const upper = { poly: [at(run1Len, v0), at(run1Len + L, v0), at(run1Len + L, upTop), at(run1Len, upTop)],
      winderLines: winderFan(split.winders, at(run1Len, F.hi1), d, { x: -perp.x, z: -perp.z }, L, w1),
      flatIndex: upFlat };
    const lower = { poly: [at(run1Len, lowBot), at(run1Len + L, lowBot), at(run1Len + L, vTopLand), at(run1Len, vTopLand)],
      winderLines: winderFan(split.lowerWinders, at(run1Len, F.lo3), d, perp, L, w3),
      flatIndex: lowFlat };
    const middle = mid
      ? { start: at(run1Len + F.midU0 + F.midW / 2, F.midV0), dir: perp, treads: split.midTreads,
        lenFt: split.midTreads * runStep, widthFt: F.midW }
      : null;
    // The two flights are antiparallel, so a rail on one hand can't corner
    // straight across: it runs out to the far landing edge, turns level along
    // it, and comes back on the same hand of the second flight.
    const uRails = railSides.map(side => {
      const v = rail1(side);
      const v2 = -side * s > 0 ? F.hi3 - I : F.lo3 + I;
      const uEdge = run1Len + L - I;
      return [at(0, v), at(uEdge, v), at(uEdge, v2), at(run1Len - run2Len, v2)];
    });
    const gapV = (F.hi1 + F.lo3) / 2;
    return { shape: 'U', split,
      runs: [
        { start: S1, dir: d, treads: split.t1, lenFt: run1Len, widthFt: w1 },
        { start: run2Start, dir: back, treads: split.t2, lenFt: run2Len, widthFt: w3 },
      ],
      landing: { poly: [at(run1Len, v0), at(run1Len + L, v0), at(run1Len + L, vTopLand), at(run1Len, vTopLand)],
        winderLines: [...upper.winderLines, ...lower.winderLines], flatIndex: upFlat },
      landings: [upper, lower],
      middle,
      rails: uRails,
      // The rail or wall between the flights, down the middle of the space
      // between them, from the landing to the shorter flight's end. Only
      // when the flights stand side by side: with a middle flight they are
      // feet apart and the mark would float alone in the middle of the
      // stair (jb, 11 Dec 2026, the short tick on his 2ND FL U).
      gap: mid ? null : [at(run1Len, gapV), at(Math.max(0, run1Len - run2Len), gapV)],
      gapFt,
      walk: [S1, at(run1Len + L / 2, c1), at(run1Len + L / 2, c3), run2End] };
  };

  // Where a flight ends in world space: along the drawn direction, for the run
  // the layout works out -- the first leg's length on a shaped stair, the whole
  // run on a straight one.
  //
  // Returns a plain {x, y, z}. MODEL.dc.html built a THREE.Vector3 here, but its
  // one caller is the serializer, which reads x/y/z and nothing else -- the
  // vector was constructed and immediately taken apart. Keeping THREE out is
  // what lets this file stay dependency-free, which is the property that makes
  // it answerable from any board.
  const stairEndFor = (stair, layout) => {
    const split = stairShapeSplit(stair, layout);
    const lenFt = split ? split.t1 * stairStandards(stair).treadRunIn / 12 : layout.runFt;
    const dx = stair.end.x - stair.start.x, dz = stair.end.z - stair.start.z;
    const len = Math.hypot(dx, dz) || 1;
    return {
      x: stair.start.x + (dx / len) * lenFt,
      y: stair.start.y || 0,
      z: stair.start.z + (dz / len) * lenFt,
    };
  };

  // ── WHICH STAIRS A PLAN SHOWS, AND HOW (Movie, 16 Oct) ─────────────────
  //
  // "BASEMENT shows main->basement only; MAIN shows main->2nd and any
  // main->basement; 2ND FL shows main->2nd normal weight and main->basement
  // lighter." Generalised: a floor shows the stairs that START on it (going
  // DN) and the stairs that LAND on it (going UP) at normal weight, a stair
  // entirely below it lighter, and never one above it. UP / DN and the riser
  // tag only on the floors a stair serves.
  //
  // NOT ANY MORE BELOW (jb, 4 Dec 2026: "the basement stairs are showing on
  // the 2nd floor but we don't need to see that"): a floor shows only the
  // stairs it serves -- its own going DN and the ones landing on it going
  // UP. A stair wholly under it is not drawn at all. The half-level ghost
  // (model/01-skin-view.js halfLevelPartner) still shows a split's other
  // half-floor, stairs and all, which is a different rule.
  //
  // A stair is filed on the floor it descends FROM (stairDescent above), and
  // lands on the floor under that in the ladder -- the lowest floor's lands
  // on the basement plan (level 1), which is not a floor of the ladder but
  // is a plan a drafter looks at.
  const BASEMENT_PLAN_ID = 1;
  const stairLandingLevelId = (levelId, floors) => {
    const idx = (floors || []).findIndex(level => Number(level.id) === Number(levelId));
    if (idx < 0) return null;
    return idx === 0 ? BASEMENT_PLAN_ID : Number(floors[idx - 1].id);
  };
  const stairRoleOn = (stair, levelId, floors) => {
    if (!stair) return null;
    if (Number(stair.levelId) === Number(levelId)) return 'own';
    const landing = stairLandingLevelId(stair.levelId, floors);
    if (landing != null && landing === Number(levelId)) return 'lands';
    return null;
  };
  const stairsShownOn = (levelId, stairs, floors) => (Array.isArray(stairs) ? stairs : [])
    .map(stair => ({ stair, role: stairRoleOn(stair, levelId, floors) }))
    .filter(entry => entry.role);

  // ── THE BREAK LINE WHERE A STAIR DOWN AND A STAIR UP STACK (jb, 16 Nov) ─
  //
  // "on the main floor where the downstairs and 2nd floor stairs both show we
  // should only show the TOP section of the basement stairs and the BOTTOM of
  // the upstairs flight, and seperate them [with] a Z". The drafting
  // convention: a floor between two stacked flights shows the flight going
  // DN from it only from its top to a break line, and the flight coming UP to
  // it only from its foot to that same line -- the Z-jogged diagonal across
  // the treads where the plan's cut plane slices the flight above.
  //
  // A PAIR IS AN 'own' STAIR (DN from here) AND A 'lands' STAIR (UP from
  // here) WHOSE PLAN FOOTPRINTS OVERLAP -- the stack lock's test. A stair with
  // no partner draws whole, as it always has.
  //
  // THE BREAK SITS ACROSS THE MIDDLE OF THE DN FLIGHT'S LONGEST RUN, and the
  // UP flight takes the same spot when its own run crosses it and the two
  // lines are one (stacked flights share one line); otherwise its own Z
  // halfway along the whole flight, and the DN one 1'-0" back from it along
  // the DN flight (dnUpPairAlong) -- or, where that doesn't fit, the DN Z
  // stays mid-run and the UP one goes 1'-6" past it (upBreakAlong).
  // The Z is point-symmetric about its centre, so a flight running the other
  // way over the same spot draws the very same line.
  const STAIR_BREAK_PAD_FT = 0.15;   // past the stringer, inside the U's 4.5"
  const STAIR_BREAK_END_PAD_FT = 0.5; // past a run's ends, for its last tread
  const stairRunFrame = (run, stair) => {
    const d = run.dir;
    const p = { x: -d.z, z: d.x };
    const w = Number(run.widthFt) || stair.widthFt;
    const at = (u, v) => ({ x: run.start.x + d.x * u + p.x * v, z: run.start.z + d.z * u + p.z * v });
    const local = q => ({
      u: (q.x - run.start.x) * d.x + (q.z - run.start.z) * d.z,
      v: (q.x - run.start.x) * p.x + (q.z - run.start.z) * p.z,
    });
    return { d, p, w, at, local };
  };
  const stairFootprintRings = (parts, stair) => {
    const rings = [];
    [...parts.runs, ...(parts.middle ? [parts.middle] : [])].forEach(run => {
      const { w, at } = stairRunFrame(run, stair);
      if (!(run.lenFt > 0)) return;
      rings.push([at(0, -w / 2), at(run.lenFt, -w / 2), at(run.lenFt, w / 2), at(0, w / 2)]);
    });
    const landings = parts.landings && parts.landings.length ? parts.landings : parts.landing ? [parts.landing] : [];
    landings.forEach(landing => { if (landing.poly && landing.poly.length >= 3) rings.push(landing.poly); });
    return rings;
  };
  const ringsOverlap = (a, b) => {
    // Separating axes, as the stack lock asks it: rings that only touch are
    // two flights end to end, not a stack.
    const EPS = 1e-4;
    for (const ring of [a, b]) {
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i], q = ring[(i + 1) % ring.length];
        const nx = -(q.z - p.z), nz = q.x - p.x;
        const len = Math.hypot(nx, nz);
        if (len < 1e-9) continue;
        const proj = r => r.map(v => (v.x * nx + v.z * nz) / len);
        const pa = proj(a), pb = proj(b);
        if (Math.max(...pa) <= Math.min(...pb) + EPS || Math.max(...pb) <= Math.min(...pa) + EPS) return false;
      }
    }
    return true;
  };
  const longestRunIndex = parts => parts.runs.reduce((best, run, i) =>
    (run.lenFt > parts.runs[best].lenFt + 1e-9 ? i : best), 0);
  // A walk line measured along its length: each point's distance from the
  // top, and any point's nearest spot on it (distance along, distance off).
  const walkAlong = walk => {
    const dist = [0];
    for (let i = 1; i < walk.length; i++) {
      dist.push(dist[i - 1] + Math.hypot(walk[i].x - walk[i - 1].x, walk[i].z - walk[i - 1].z));
    }
    const project = q => {
      let best = { s: 0, off: Infinity };
      for (let i = 1; i < walk.length; i++) {
        const a = walk[i - 1], b = walk[i];
        const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
        const t = L2 > 1e-12 ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / L2)) : 0;
        const off = Math.hypot(q.x - (a.x + dx * t), q.z - (a.z + dz * t));
        if (off < best.off - 1e-9) best = { s: dist[i - 1] + Math.sqrt(L2) * t, off };
      }
      return best;
    };
    return { dist, total: dist[dist.length - 1] || 0, project };
  };
  // One stair's break: which run, where, the Z, the side kept, the walk line
  // cut short at the break. `keep` 'top' is the start side (the flight's top
  // walking down), 'bottom' the far side.
  const stairBreakFor = (stair, parts, runIndex, centreU, keep, middleRun = null) => {
    const runs = parts.runs;
    const run = middleRun || runs[runIndex];
    const { w, at } = stairRunFrame(run, stair);
    const len = run.lenFt;
    const c = Math.max(0, Math.min(len, centreU));
    const W = w / 2 + STAIR_BREAK_PAD_FT;
    // The slant: the Z's ends stand 0.6 of the half width up and down the
    // run from its centre -- kept inside the run on a short one.
    const k = Math.max(0, Math.min(W * 0.6, c * 0.8, (len - c) * 0.8));
    const j = 0.35;   // the jog, as a share of the slant
    const P0 = at(c + k, -W), A = at(c - k * j, -W * 0.1), B = at(c + k * j, W * 0.1), P3 = at(c - k, W);
    const u0 = -STAIR_BREAK_END_PAD_FT, u1 = len + STAIR_BREAK_END_PAD_FT;
    const top = [at(u0, -W), P0, A, B, P3, at(u0, W)];
    const bottom = [P0, at(u1, -W), at(u1, W), P3, B, A];
    const last = runs.length - 1;
    // THE REGION IS ONE SIMPLE POLYGON, kept inside or kept outside: the run
    // cut is the first or the last, so one side of the Z holds that run's
    // piece and nothing else of the stair.
    let region, invert;
    if (middleRun) {
      // A U's MIDDLE FLIGHT: its two flights stand off to one side, the
      // first beside its start landing, the return beside its far one, so
      // the side of the Z toward the start reaches out sideways far enough
      // to take the first flight and its landing as well.
      const V = W + 50, U = u0 - 50, U1 = u1 + 50;
      region = keep === 'top'
        ? [P0, at(c + k, -V), at(U1, -V), at(U1, V), at(c - k, V), P3, B, A]
        : [at(U, -V), at(c + k, -V), P0, A, B, P3, at(c - k, V), at(U, V)];
      invert = true;
    } else if (keep === 'top') { if (runIndex === 0) { region = top; invert = false; } else { region = bottom; invert = true; } }
    else if (runIndex === last) { region = bottom; invert = false; } else { region = top; invert = true; }
    // The walk line stops short of the jog, on its own side.
    const walk = parts.walk || [];
    let cutWalk;
    if (middleRun) {
      // Cut by distance along the walk line: the points on the kept side.
      const along = walkAlong(walk);
      if (keep === 'top') {
        const stop = at(Math.max(Math.min(c, 0.25), c - k * j - 0.35), 0);
        const sStop = along.project(stop).s;
        cutWalk = [...walk.filter((q, i) => along.dist[i] < sStop - 1e-6), stop];
      } else {
        const from = at(Math.min(Math.max(c, len - 0.25), c + k * j + 0.35), 0);
        const sFrom = along.project(from).s;
        cutWalk = [from, ...walk.filter((q, i) => along.dist[i] > sFrom + 1e-6)];
      }
    } else if (keep === 'top') {
      const stop = at(Math.max(Math.min(c, 0.25), c - k * j - 0.35), 0);
      cutWalk = runIndex === 0 ? [walk[0], stop] : [...walk.slice(0, -1), stop];
    } else {
      const from = at(Math.min(Math.max(c, len - 0.25), c + k * j + 0.35), 0);
      cutWalk = runIndex === last ? [from, walk[walk.length - 1]] : [from, ...walk.slice(1)];
    }
    // A break on a U's middle flight leaves the rail or wall between its
    // two flights off: it stands beside the flight, cut on neither side.
    return { keep, runIndex, centre: at(c, 0), region, invert, line: [P0, A, B, P3], walk: cutWalk, drawLine: true,
      hideGap: !!middleRun };
  };
  // THE UP FLIGHT'S OWN Z, when it is not one line with the DN flight's
  // (jb, 30 Nov 2026: "the stairs going up the cut line is too close to the
  // bottom, should be closer to the middle ... maybe 1-2 ft from that
  // basement stair cutline"). Halfway down the whole flight, measured along
  // its walk line through every flight and landing -- and, where the
  // basement stair's Z lies under this flight, at least STAIR_BREAK_GAP_FT
  // past it toward the foot, so the two Zs stand apart and the treads each
  // flight keeps never draw over each other. A spot on a landing moves on to
  // the next flight; past the last flight it stays on the last.
  const STAIR_BREAK_GAP_FT = 1.5;
  // The flights of a stair in walking order, each with where it starts and
  // ends along its walk line.
  const walkPieces = (stair, parts, along) => {
    const runs = parts.runs;
    const pieces = [{ run: runs[0], index: 0 }];
    if (parts.middle) pieces.push({ run: parts.middle, index: -1 });
    runs.slice(1).forEach((run, i) => pieces.push({ run, index: i + 1 }));
    pieces.forEach(piece => {
      const fr = stairRunFrame(piece.run, stair);
      piece.s0 = along.project(fr.at(0, 0)).s;
      piece.s1 = piece.s0 + piece.run.lenFt;
    });
    return pieces;
  };
  // A break `target` ft along the walk line. A spot on a landing moves on to
  // the next flight (`onLanding` 'next') or back onto the end of the one
  // before it ('back'); past the last flight it stays on the last.
  const breakAlongWalk = (stair, parts, along, target, keep, onLanding = 'next') => {
    const pieces = walkPieces(stair, parts, along);
    let pick = pieces.find(piece => target >= piece.s0 && target <= piece.s1);
    let centreU;
    if (pick) centreU = target - pick.s0;
    else if (onLanding === 'back' && target > pieces[0].s0) {
      pick = [...pieces].reverse().find(piece => piece.s1 < target && piece.run.lenFt > 0) || pieces[0];
      centreU = Math.max(pick.run.lenFt / 2, pick.run.lenFt - 1);
    } else {
      pick = pieces.find(piece => piece.s0 > target) || pieces[pieces.length - 1];
      const u = Math.max(0, Math.min(pick.run.lenFt, target - pick.s0));
      centreU = pick.run.lenFt > 0 && u === 0 && target < pick.s0 ? Math.min(pick.run.lenFt / 2, 1) : u;
    }
    return pick.index < 0
      ? stairBreakFor(stair, parts, -1, centreU, keep, pick.run)
      : stairBreakFor(stair, parts, pick.index, centreU, keep);
  };
  const widestHalf = (stair, parts) => Math.max(...[...parts.runs, ...(parts.middle ? [parts.middle] : [])]
    .map(run => Number(run.widthFt) || stair.widthFt)) / 2 + 0.5;
  const upBreakAlong = (up, upParts, dnCentre) => {
    const walk = upParts.walk || [];
    const along = walkAlong(walk);
    if (walk.length < 2 || !(along.total > 0)) {
      const idx = longestRunIndex(upParts);
      return stairBreakFor(up, upParts, idx, upParts.runs[idx].lenFt / 2, 'bottom');
    }
    let target = along.total / 2;
    const dn = dnCentre ? along.project(dnCentre) : null;
    if (dn && dn.off <= widestHalf(up, upParts)) target = Math.max(target, dn.s + STAIR_BREAK_GAP_FT);
    return breakAlongWalk(up, upParts, along, target, 'bottom');
  };
  // THE DN FLIGHT CARRIED ON TO 1'-0" SHORT OF THE UP FLIGHT'S Z (jb, 2 Dec
  // 2026: "make the TOP stairs going down ... cut closer to the upper flight
  // stairs (maybe 1ft cut from the other thunderbolt cut)" ... "show the
  // landing and few steps down in the middle flight"). On TIMBER the basement
  // U's longest flight was its one-tread top flight, so the DN Z sat a few
  // inches from the top and the landing and middle flight were blank beside
  // the UP flight's Z. Now, where the UP flight has its own Z lying over the
  // DN stair and both walk down the same way there, the UP Z sits halfway
  // along its flight and the DN Z STAIR_BREAK_DN_GAP_FT back from it along
  // the DN walk line -- through landings and flights alike -- so the two Zs
  // stand side by side, each flight shown up to its own. A spot on a landing
  // goes back onto the end of the flight before it, so the DN never reaches
  // past the gap. null when the rule doesn't fit (the old placement stands).
  const STAIR_BREAK_DN_GAP_FT = 1.0;
  const dnUpPairAlong = (dn, dnParts, up, upParts) => {
    const dnWalk = dnParts.walk || [], upWalk = upParts.walk || [];
    if (dnWalk.length < 2 || upWalk.length < 2) return null;
    const dnAlong = walkAlong(dnWalk), upAlong = walkAlong(upWalk);
    if (!(dnAlong.total > 0) || !(upAlong.total > 0)) return null;
    const upBreak = breakAlongWalk(up, upParts, upAlong, upAlong.total / 2, 'bottom');
    const at = dnAlong.project(upBreak.centre);
    if (at.off > widestHalf(dn, dnParts)) return null;
    // Both walking down the same way at the UP Z: the DN keeps the side
    // before it, the UP the side after it, so the two never overlap.
    const dirAt = (walk, along, s) => {
      for (let i = 1; i < walk.length; i++) {
        if (s <= along.dist[i] + 1e-9 || i === walk.length - 1) {
          const dx = walk[i].x - walk[i - 1].x, dz = walk[i].z - walk[i - 1].z, L = Math.hypot(dx, dz) || 1;
          return { x: dx / L, z: dz / L };
        }
      }
      return null;
    };
    const dDn = dirAt(dnWalk, dnAlong, at.s);
    const dUp = dirAt(upWalk, upAlong, upAlong.project(upBreak.centre).s);
    if (!dDn || !dUp || dDn.x * dUp.x + dDn.z * dUp.z < 0.7) return null;
    const target = at.s - STAIR_BREAK_DN_GAP_FT;
    if (target < 0.5) return null;
    return { dnBreak: breakAlongWalk(dn, dnParts, dnAlong, target, 'top', 'back'), upBreak };
  };
  // Every break on a plan: a Map from stair to its break, for the stairs
  // stairsShownOn gave this level.
  const stairBreaksOn = (shown, levels) => {
    const out = new Map();
    const entries = (Array.isArray(shown) ? shown : []).filter(e => e && e.stair && e.stair.start && e.stair.end);
    const partsOf = new Map();
    const parts = stair => {
      if (!partsOf.has(stair)) {
        let got = null;
        try { got = stairPlanParts(stair, stairCurrentLayout(stair, levels)); } catch (_) { got = null; }
        partsOf.set(stair, got && got.runs && got.runs.length ? got : null);
      }
      return partsOf.get(stair);
    };
    const downs = entries.filter(e => e.role === 'own');
    const ups = entries.filter(e => e.role === 'lands');
    downs.forEach(({ stair: dn }) => {
      const dnParts = parts(dn);
      if (!dnParts || out.has(dn)) return;
      const dnRings = stairFootprintRings(dnParts, dn);
      const mate = ups.find(({ stair: up }) => !out.has(up) && parts(up)
        && dnRings.some(ra => stairFootprintRings(parts(up), up).some(rb => ringsOverlap(ra, rb))));
      if (!mate) return;
      const up = mate.stair;
      const upParts = parts(up);
      const dnIdx = longestRunIndex(dnParts);
      const dnBreak = stairBreakFor(dn, dnParts, dnIdx, dnParts.runs[dnIdx].lenFt / 2, 'top');
      // The UP flight takes the DN flight's spot when one of its runs, square
      // to the same line, crosses it.
      const dnDir = dnParts.runs[dnIdx].dir;
      let upIdx = -1, upU = 0;
      upParts.runs.forEach((run, i) => {
        if (upIdx >= 0) return;
        const frame = stairRunFrame(run, up);
        const q = frame.local(dnBreak.centre);
        const square = Math.abs(run.dir.x * dnDir.x + run.dir.z * dnDir.z) > 0.99;
        if (square && q.u > 0 && q.u < run.lenFt && Math.abs(q.v) <= frame.w / 2 + 1e-6) { upIdx = i; upU = q.u; }
      });
      const shared = upIdx >= 0;
      let upBreak = shared ? stairBreakFor(up, upParts, upIdx, upU, 'bottom') : null;
      // One Z on the paper when the two lines are one.
      const same = shared && upBreak.line.every((p, i) =>
        Math.hypot(p.x - dnBreak.line[i].x, p.z - dnBreak.line[i].z) < 0.05
        || Math.hypot(p.x - dnBreak.line[3 - i].x, p.z - dnBreak.line[3 - i].z) < 0.05);
      let dnOut = dnBreak;
      if (same) upBreak.drawLine = false;
      else {
        const pair = dnUpPairAlong(dn, dnParts, up, upParts);
        if (pair) { dnOut = pair.dnBreak; upBreak = pair.upBreak; }
        else upBreak = upBreakAlong(up, upParts, dnBreak.centre);
      }
      out.set(dn, dnOut);
      out.set(up, upBreak);
    });
    return out;
  };

  // ── THE FLOOR OVER A STAIR HIDES IT (jb, 1 Dec 2026) ──────────────────
  //
  // "i need to cut off showing the bottom of the upper flight under the 2nd
  // floor (where the bedroom is) ... maybe use the FLOOR LAYOUT to make the
  // cut". Looking down at a level's plan, the stair going DN from it -- and
  // any stair wholly under it -- is seen only through the hole in that
  // level's floor. Where a flight runs on under the floor itself (a U's
  // foot under the bedroom over it) it is hidden.
  //
  // THE CUT IS THE FLOOR LAYOUT: the level's floors (not its foundation or
  // garage slab) and the openings cut in them. A line is kept where it is
  // off every floor, or in an opening; it is hidden where it is on a floor
  // and in no opening. The stair coming UP to the level stands on it and is
  // never cut.
  //
  // ONLY A STAIR AN OPENING REACHES IS CUT: a level whose floor has no hole
  // over the stair at all (a floor laid with no well yet) draws it whole, as
  // before, rather than making it vanish.
  const STAIR_COVER_ROLES = new Set(['own', 'below']);
  const ringBox = ring => ring.reduce((box, p) => ({
    x0: Math.min(box.x0, p.x), x1: Math.max(box.x1, p.x),
    z0: Math.min(box.z0, p.z), z1: Math.max(box.z1, p.z),
  }), { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity });
  const boxesOverlap = (a, b) => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6
    && a.z0 < b.z1 - 1e-6 && b.z0 < a.z1 - 1e-6;
  const ringOf = points => (Array.isArray(points) ? points : [])
    .filter(p => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.z)))
    .map(p => ({ x: Number(p.x), z: Number(p.z) }));
  // The level's floor layout as rings: { floors, holes }, or null when it has
  // no floor. `floors` and `openings` are the drawing's own lists.
  const levelFloorCover = (levelId, floors, openings) => {
    const here = (Array.isArray(floors) ? floors : []).filter(floor => floor
      && Number(floor.levelId) === Number(levelId) && !floor.garage
      && (floor.view || 'floor') !== 'foundation' && (floor.points || []).length >= 3);
    if (!here.length) return null;
    const ids = new Set(here.map(floor => String(floor.id)));
    const holes = (Array.isArray(openings) ? openings : []).filter(o => o
      && o.hostType === 'floor' && ids.has(String(o.hostId)) && (o.points || []).length >= 3)
      .map(o => ringOf(o.points)).filter(ring => ring.length >= 3);
    return { floors: here.map(floor => ringOf(floor.points)).filter(ring => ring.length >= 3), holes };
  };
  // Every cover on a plan: a Map from stair to { floors, holes } for the
  // stairs stairsShownOn gave this level that its floor layout cuts.
  const stairCoversOn = (shown, levels, levelId, floors, openings) => {
    const out = new Map();
    const cover = levelFloorCover(levelId, floors, openings);
    if (!cover || !cover.holes.length) return out;
    const holeBoxes = cover.holes.map(ringBox);
    (Array.isArray(shown) ? shown : []).forEach(entry => {
      if (!entry || !entry.stair || !STAIR_COVER_ROLES.has(entry.role)) return;
      let parts = null;
      try { parts = stairPlanParts(entry.stair, stairCurrentLayout(entry.stair, levels)); } catch (_) { parts = null; }
      if (!parts || !parts.runs || !parts.runs.length) return;
      const boxes = stairFootprintRings(parts, entry.stair).map(ringBox);
      if (!boxes.some(b => holeBoxes.some(hb => boxesOverlap(b, hb)))) return;
      out.set(entry.stair, cover);
    });
    return out;
  };

  // ── A LANDING THAT RUNS TO THE WALL (jb, 4 Dec 2026, TIMBER's entry) ──
  //
  // "on the entry where the door is can you cut off the rail L shape in
  // front of and behind the door. just leave the one going down and the
  // short one for the 2 treads up" ... "take out the purple floor line and
  // on the top tread going down bring the purple line of the top tread so
  // the landing looks like it goes to the edge where the door is" ... "the
  // sheathing of that landing will overlap the sill plate on the
  // foundation". A landing edge with a wall alongside it, a little way off,
  // is not an edge at all: the landing's floor runs out to the wall face.
  // So that edge draws no floor line, the edges meeting it run on to the
  // wall, and no handrail runs level along it -- the wall is the guard, and
  // a handrail stops at a landing. Only the flights keep their rails.
  //
  // ONLY A LANDING WITH A DOOR ON IT (jb's pick, 4 Dec 2026): a door in a
  // wall alongside one of its edges. Any other landing keeps its outline and
  // its level rail as before.
  //
  // WHICH WALLS: a landing high in the descent stands in the stair's own
  // storey, among its walls; one low in it stands in the storey below,
  // among that level's (a basement's furring and foundation walls), whose
  // faces sit further in.
  const STAIR_LANDING_WALL_REACH_FT = 1.25;
  // A foundation wall under the landing's wall counts as part of it while
  // its outside face stands no further than this past that wall's own.
  const STAIR_LANDING_FAR_PAST_FT = 0.75;
  const stairLandingWallSets = (stair, levels, walls, belowLevelId) => {
    const floors = (levels && levels.floors) || [];
    const idx = floors.findIndex(level => Number(level.id) === Number(stair.levelId));
    const belowId = belowLevelId != null ? belowLevelId : idx > 0 ? floors[idx - 1].id : 1;
    const on = id => (walls || []).filter(w => w && w.start && w.end && !w.bulge && Number(w.levelId) === Number(id));
    return { own: on(stair.levelId).filter(w => (w.view || 'plan') === 'plan'), below: on(belowId) };
  };
  const landingWallThicknessFt = wall => {
    try {
      const WT = typeof window !== 'undefined' ? window.DraftWallTypes : null;
      const t = WT && WT.wallThicknessFt ? Number(WT.wallThicknessFt(wall)) : NaN;
      return t > 0 ? t : 5.5 / 12;
    } catch (e) { return 5.5 / 12; }
  };
  const landingWallFaces = walls => {
    const G = typeof window !== 'undefined' ? window.DraftGeometry2D : null;
    if (G && typeof G.wallFaceLines === 'function') return G.wallFaceLines(walls, landingWallThicknessFt);
    return walls.flatMap(w => {
      const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, len = Math.hypot(dx, dz);
      if (len < 1e-6) return [];
      const n = { x: -dz / len, z: dx / len }, h = landingWallThicknessFt(w) / 2;
      return [-h, h].map(o => ({ wall: w, a: { x: w.start.x + n.x * o, z: w.start.z + n.z * o },
        b: { x: w.end.x + n.x * o, z: w.end.z + n.z * o } }));
    });
  };
  const pointInPoly = (poly, p) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) hit = !hit;
    }
    return hit;
  };
  // Each landing's edges with a wall face alongside: `{ i, a, b, out, gapFt }`
  // -- edge i runs a -> b, `out` its outward normal, `gapFt` how far off the
  // wall face stands. `walls` is stairLandingWallSets' answer, `doors` the
  // drawing's fenestrations: a landing with no door alongside gets none.
  const stairLandingWallEdges = (stair, parts, walls, doors) => {
    const landings = parts && parts.landings && parts.landings.length ? parts.landings
      : parts && parts.landing ? [parts.landing] : [];
    if (!landings.length || !walls) return [];
    const split = parts.split || {};
    const total = (split.t1 || 0) + (split.midTreads || 0) + (split.t2 || 0);
    const before = [split.t1 || 0, (split.t1 || 0) + (split.midTreads || 0)];
    const faces = { own: null, below: null };
    // A flight comes onto the landing over some edge: that edge is the
    // flight's, never a wall's, whatever stands past the flight.
    const runRects = [...(parts.runs || []), ...(parts.middle ? [parts.middle] : [])].map(run => {
      const half = (Number(run.widthFt) || 3) / 2, d = run.dir, r = { x: -d.z, z: d.x };
      const at = (u, v) => ({ x: run.start.x + d.x * u + r.x * v, z: run.start.z + d.z * u + r.z * v });
      return [at(0, -half), at(run.lenFt, -half), at(run.lenFt, half), at(0, half)];
    });
    const facesOf = which => faces[which] || (faces[which] = landingWallFaces(walls[which] || []));
    return landings.map((landing, k) => {
      const poly = landing && Array.isArray(landing.poly) ? landing.poly : [];
      if (poly.length < 3 || landing.flatIndex == null) return [];
      const which = (before[Math.min(k, 1)] * 2 <= total) ? 'own' : 'below';
      const fs = facesOf(which);
      const out = [];
      poly.forEach((a, i) => {
        const b = poly[(i + 1) % poly.length];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 0.5) return;
        const d = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
        let n = { x: -d.z, z: d.x };
        const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        if (pointInPoly(poly, { x: mid.x + n.x * 0.05, z: mid.z + n.z * 0.05 })) n = { x: -n.x, z: -n.z };
        const past = { x: mid.x + n.x * 0.1, z: mid.z + n.z * 0.1 };
        if (runRects.some(rect => pointInPoly(rect, past))) return;
        let gap = null;
        const by = [];
        fs.forEach(f => {
          const fx = f.b.x - f.a.x, fz = f.b.z - f.a.z, fl = Math.hypot(fx, fz);
          if (fl < 1e-6 || Math.abs((fx * d.z - fz * d.x) / fl) > 0.09) return;
          const g = (f.a.x - a.x) * n.x + (f.a.z - a.z) * n.z;
          if (g < -0.05 || g > STAIR_LANDING_WALL_REACH_FT) return;
          // Alongside: the face covers most of the edge.
          const t0 = (f.a.x - a.x) * d.x + (f.a.z - a.z) * d.z, t1 = (f.b.x - a.x) * d.x + (f.b.z - a.z) * d.z;
          const lap = Math.min(len, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1));
          if (lap < len * 0.5) return;
          if (gap == null || g < gap) gap = g;
          if (f.wall && !by.includes(f.wall)) by.push(f.wall);
        });
        if (gap == null) return;
        // THE WALL'S OUTSIDE EDGE (jb, 21 Dec 2026): how far off the far
        // face of that wall stands, or of the foundation wall under it when
        // that reaches further -- where the landing's sheathing ends.
        const farOf = (list, keep) => list.reduce((m, f) => {
          if (!keep(f)) return m;
          const fx = f.b.x - f.a.x, fz = f.b.z - f.a.z, fl = Math.hypot(fx, fz);
          if (fl < 1e-6 || Math.abs((fx * d.z - fz * d.x) / fl) > 0.09) return m;
          const g = (f.a.x - a.x) * n.x + (f.a.z - a.z) * n.z;
          const t0 = (f.a.x - a.x) * d.x + (f.a.z - a.z) * d.z, t1 = (f.b.x - a.x) * d.x + (f.b.z - a.z) * d.z;
          const lap = Math.min(len, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1));
          return lap >= len * 0.5 && g > m ? g : m;
        }, gap);
        const ownFar = farOf(fs, f => by.includes(f.wall));
        const below = facesOf('below');
        const farFt = Math.max(ownFar, farOf(below, f => {
          const g = (f.a.x - a.x) * n.x + (f.a.z - a.z) * n.z;
          return g >= gap - 0.05 && g <= ownFar + STAIR_LANDING_FAR_PAST_FT;
        }));
        out.push({ i, a, b, out: n, gapFt: Math.max(0, gap), farFt: Math.max(0, farFt), walls: by });
      });
      // A door in one of those walls, its opening along that edge.
      const doorOn = e => (doors || []).some(f => {
        if (!f || f.type !== 'door' || !(f.width > 0)) return false;
        const wall = e.walls.find(w => w.id === f.wallId);
        if (!wall) return false;
        const wl = Math.hypot(wall.end.x - wall.start.x, wall.end.z - wall.start.z);
        if (!(wl > 1e-6)) return false;
        const off = Number(f.offset) || 0;
        const c = { x: wall.start.x + (wall.end.x - wall.start.x) / wl * off, z: wall.start.z + (wall.end.z - wall.start.z) / wl * off };
        const el = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z);
        const t = ((c.x - e.a.x) * (e.b.x - e.a.x) + (c.z - e.a.z) * (e.b.z - e.a.z)) / el;
        return t > -f.width / 2 && t < el + f.width / 2;
      });
      if (!out.some(doorOn)) return [];
      // Only the wall with the door is crossed to its outside edge: a wall
      // of the stair's own beside the landing stays a face to stop at.
      return out.map(e => (doorOn(e) ? e : { ...e, farFt: e.gapFt }));
    });
  };
  // The landing's outline as the plan draws it: its edges against a wall
  // left out, and every edge meeting one run on to the wall face. A list of
  // segments [a, b].
  //
  // ACROSS THE WALL TO ITS OUTSIDE EDGE (jb, 21 Dec 2026, TIMBER's entry on
  // the BASEMENT (WALLS) plan): "when the landing sheathing overlaps the ext
  // foundation wall (for the door access) can we show the purple line on
  // each side of the landing extend all the way to the edge of the wall on
  // both sides of the landing". With `toOutside` the edges meeting the wall
  // run on to its far face instead, and a side of the landing that stands
  // against a wall of its own (so draws no line along it) still gets the
  // stretch from the landing's corner out across that wall.
  const stairLandingOutline = (poly, wallEdges, toOutside) => {
    const against = new Map((wallEdges || []).map(e => [e.i, e]));
    const n = poly.length;
    const segs = [];
    poly.forEach((a, i) => {
      if (against.has(i)) return;
      let p = a, q = poly[(i + 1) % n];
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      if (len < 1e-9) return;
      const d = { x: (q.x - p.x) / len, z: (q.z - p.z) / len };
      // The edge before ends at p, the edge after starts at q.
      const prev = against.get((i - 1 + n) % n), next = against.get((i + 1) % n);
      const reach = (e, sign) => {
        const along = (d.x * e.out.x + d.z * e.out.z) * sign;
        return along > 0.5 ? (toOutside ? e.farFt : e.gapFt) / along : 0;
      };
      if (prev) { const r = reach(prev, -1); p = { x: p.x - d.x * r, z: p.z - d.z * r }; }
      if (next) { const r = reach(next, 1); q = { x: q.x + d.x * r, z: q.z + d.z * r }; }
      segs.push([p, q]);
    });
    if (toOutside) {
      // A side against a wall of its own, at a corner with an edge against
      // the outside wall: from the corner, along that wall's face, across.
      poly.forEach((a, i) => {
        const own = against.get(i);
        if (!own) return;
        const b = poly[(i + 1) % n];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 1e-9) return;
        const d = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
        const face = { x: own.out.x * own.gapFt, z: own.out.z * own.gapFt };
        [[a, against.get((i - 1 + n) % n), -1], [b, against.get((i + 1) % n), 1]].forEach(([c, e, sign]) => {
          if (!e) return;
          const along = (d.x * e.out.x + d.z * e.out.z) * sign;
          if (!(along > 0.5) || !(e.farFt > e.gapFt + 1e-3)) return;
          const r = e.farFt / along;
          const p = { x: c.x + face.x, z: c.z + face.z };
          segs.push([p, { x: p.x + d.x * r * sign, z: p.z + d.z * r * sign }]);
        });
      });
    }
    return segs;
  };
  // The rails as drawn: each bar with the pieces over a landing that run
  // along a landing edge against a wall taken out. A list of polylines.
  const stairRailsOffWalls = (parts, wallEdges) => {
    const rails = (parts && parts.rails) || [];
    const landings = parts && parts.landings && parts.landings.length ? parts.landings
      : parts && parts.landing ? [parts.landing] : [];
    const edges = [];
    (wallEdges || []).forEach((list, k) => (list || []).forEach(e => edges.push({ ...e, poly: landings[k].poly })));
    if (!edges.length) return rails.map(r => r.slice());
    const reach = STAIR_RAIL_INSET_FT + 0.1;
    // Does a short stretch c -> e of a bar lie over a landing, along one of
    // its edges against a wall?
    const along = (c, e) => {
      const m = { x: (c.x + e.x) / 2, z: (c.z + e.z) / 2 };
      const len = Math.hypot(e.x - c.x, e.z - c.z);
      if (len < 1e-9) return false;
      const d = { x: (e.x - c.x) / len, z: (e.z - c.z) / len };
      return edges.some(w => {
        const wl = Math.hypot(w.b.x - w.a.x, w.b.z - w.a.z);
        const wd = { x: (w.b.x - w.a.x) / wl, z: (w.b.z - w.a.z) / wl };
        if (Math.abs(d.x * wd.z - d.z * wd.x) > 0.09) return false;
        const off = (w.a.x - m.x) * w.out.x + (w.a.z - m.z) * w.out.z;   // inward of the edge
        const t = (m.x - w.a.x) * wd.x + (m.z - w.a.z) * wd.z;
        if (off < -0.02 || off > reach || t < -reach || t > wl + reach) return false;
        // Over the landing itself: the bar stands its inset inside the edge.
        return pointInPoly(w.poly, m);
      });
    };
    const out = [];
    rails.forEach(rail => {
      let cur = null;
      for (let i = 0; i + 1 < rail.length; i += 1) {
        const a = rail[i], b = rail[i + 1];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 1e-9) continue;
        // Cut where the landings' edges cross the bar, then keep by stretch.
        const ts = [0, 1];
        landings.forEach(l => (l.poly || []).forEach((p, j) => {
          const q = l.poly[(j + 1) % l.poly.length];
          const ex = q.x - p.x, ez = q.z - p.z, dx = b.x - a.x, dz = b.z - a.z;
          const den = dx * ez - dz * ex;
          if (Math.abs(den) < 1e-12) return;
          const t = ((p.x - a.x) * ez - (p.z - a.z) * ex) / den;
          const u = ((p.x - a.x) * dz - (p.z - a.z) * dx) / den;
          if (t > 1e-6 && t < 1 - 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) ts.push(t);
        }));
        ts.sort((m, n) => m - n);
        for (let j = 0; j + 1 < ts.length; j += 1) {
          if (ts[j + 1] - ts[j] < 1e-9) continue;
          const c = { x: a.x + (b.x - a.x) * ts[j], z: a.z + (b.z - a.z) * ts[j] };
          const e = { x: a.x + (b.x - a.x) * ts[j + 1], z: a.z + (b.z - a.z) * ts[j + 1] };
          if (along(c, e)) { if (cur && cur.length > 1) out.push(cur); cur = null; continue; }
          if (!cur) cur = [c];
          const last = cur[cur.length - 1];
          if (Math.hypot(last.x - c.x, last.z - c.z) > 1e-6) cur.push(c);
          cur.push(e);
        }
      }
      if (cur && cur.length > 1) out.push(cur);
    });
    // Collinear points left by the cuts are dropped.
    return out.map(line => line.filter((p, i) => {
      if (i === 0 || i === line.length - 1) return true;
      const a = line[i - 1], b = line[i + 1];
      return Math.abs((p.x - a.x) * (b.z - a.z) - (p.z - a.z) * (b.x - a.x)) > 1e-9;
    }));
  };

  // The whole answer a plan paints from: the rails as drawn and each
  // landing's outline (null for a landing with no wall alongside).
  const stairPlanWallFit = (stair, parts, levels, walls, belowLevelId, doors) => {
    const edges = stairLandingWallEdges(stair, parts, stairLandingWallSets(stair, levels, walls, belowLevelId), doors);
    const landings = parts && parts.landings && parts.landings.length ? parts.landings
      : parts && parts.landing ? [parts.landing] : [];
    return {
      edges,
      rails: stairRailsOffWalls(parts, edges),
      outlines: landings.map((l, k) => (edges[k] && edges[k].length ? stairLandingOutline(l.poly, edges[k]) : null)),
      // The same, run across the wall to its outside edge: what the floor
      // below draws, where the landing's sheathing lies over the foundation.
      outlinesOut: landings.map((l, k) => (edges[k] && edges[k].length ? stairLandingOutline(l.poly, edges[k], true) : null)),
    };
  };

  window.DraftStairGeometry = Object.freeze({
    stairBreaksOn,
    stairCoversOn,
    levelFloorCover,
    stairBreakFor,
    stairFootprintRings,
    stairLandingLevelId,
    stairRoleOn,
    stairsShownOn,
    stairLayout,
    stairLandFt,
    stairDescent,
    stairCurrentLayout,
    stairFlightRisers,
    stairLandDropFt,
    stairRiserRange,
    stairShapeSplit,
    stairSequence,
    stairEndFor,
    stairPlanParts,
    stairLegWiden,
    stairLegFrame,
    stairFlightWidthFt,
    stairUpperLandExtraIn,
    stairFlightShiftIn,
    stairFlightFix,
    STAIR_FLIGHT_SHIFT_MAX_IN,
    stairLandExtraIn,
    STAIR_LANDING_EXTRA_IN,
    // READ LIVE, so every painter and every page follows the office's numbers
    // without holding a copy of its own.
    get STAIR_MAX_RISER_IN() { return stairStandards().maxRiserIn; },
    get STAIR_MIN_RISER_IN() { return stairStandards().minRiserIn; },
    get STAIR_TREAD_RUN_IN() { return stairStandards().treadRunIn; },
    get STAIR_MIN_WIDTH_IN() { return stairStandards().minWidthIn; },
    get STAIR_HEADROOM_IN() { return stairStandards().headroomIn; },
    STAIR_CODE_WARN_LEAST,
    get STAIR_HANDRAIL_IN() { return stairStandards().handrailIn; },
    get STAIR_GUARD_IN() { return stairStandards().guardIn; },
    get STAIR_GUARD_HIGH_IN() { return stairStandards().guardHighIn; },
    get STAIR_MAX_FLIGHT_IN() { return stairStandards().maxFlightIn; },
    STAIR_STANDARD_DEFAULTS,
    STAIR_RAIL_DEFAULTS,
    STAIR_STANDARD_SPANS,
    STAIR_CODE_REF,
    normaliseStairStandards,
    stairStandards,
    stairUseOf,
    stairTreadDepthIn,
    PUBLIC_STAIR_SPANS,
    PUBLIC_STAIR_WARN_LEAST,
    STAIR_NOSING_SPANS,
    useStairStandards,
    STAIR_RISER_FACE_IN,
    STAIR_LANDING_MIN_FT,
    STAIR_LANDING_DRYWALL_IN,
    STAIR_U_GAP_IN,
    STAIR_U_GAP_MAX_IN,
    STAIR_RAIL_INSET_FT,
    STAIR_LANDING_WALL_REACH_FT,
    STAIR_LANDING_FAR_PAST_FT,
    stairLandingWallSets,
    stairLandingWallEdges,
    stairLandingOutline,
    stairRailsOffWalls,
    stairPlanWallFit,
    STAIR_SHAPE_OPTIONS,
    STAIR_WINDER_OPTIONS,
  });
})();
}
