#!/usr/bin/env node
// NOTHING STANDS JUST INSIDE THE END OF A FASCIA BAND.
//
// Movie, 21 Sep 2026, on a roof in his own drawing:
//
//   "also notice on the roof there is usually always an extra line where the
//    fascia is on one side about 1.5" inwards that should NOT be showing"
//
// He was right about all three things, including the one that sounded like an
// estimate. Measured across four elevations of repro-2storey-garage, the spare
// vertical stood 1.8", 2.1", 3.0", 3.3" and 3.6" inside the band's end -- one
// sampling step, every time -- and on ONE end of a run, because the other end
// happened to land on a sample.
//
// WHAT IT WAS. cut-view.js grows each fascia run out to the eave's true end
// (extendRunsToEaves, and the reason is written at its head) but it did that
// AFTER drawing the silhouette. So the band reached the roof's real corner
// while the outline's end riser still stood at the last sample, leaving a
// vertical stranded inboard with the band running on past it.
//
// AND A SECOND ONE UNDERNEATH. E3 and E4 look back along their axis, so u
// DESCENDS as the silhouette is sampled and a run came out of that loop with
// its ends reversed -- `u0 22, u1 -47.708` on repro-bungalow-garage-roofs E4.
// Every test downstream reads them as an interval, so an inverted run
// overlapped no eave, grew by nothing, and was then thrown away by
// `u1 - u0 > 0.5` before it could be banded. The band still appeared, because
// the face-edge pass draws it exactly and had nothing of the silhouette's to
// subtract. That is why this hid: the only visible symptom was the stranded
// riser, and the silhouette's own band was simply missing.
//
// ONE CHECK CATCHES BOTH, which is why they are pinned together here: with the
// ordering fixed and the inversion left in, the two descending elevations
// still strand a riser and this harness still goes red.
//
// THE THRESHOLD IS NOT A ROUND NUMBER PICKED FOR COMFORT. Artifacts measured
// 1.8"-3.6"; the nearest LEGITIMATE vertical in the same band was 19.2" away
// and 7.35 ft tall -- a roof-takeover edge where a garage roof dies into the
// house wall, which is not a fascia end at all. Six inches sits in the middle
// of a gap of more than an order of magnitude.
//
//   node proto/fascia-end-harness.js [file.draft ...]
const fs = require('fs');
const path = require('path');
const H = require('./elevation-harness.js');

const ROOT = path.join(__dirname, '..');
const FASCIA_FT = 5.5 / 12;
const SILHOUETTE_W = 1.5;   // cut-view.js draws the roof outline at this width
const BAND_W = 2.25;        // ...and the fascia's shadow, one per eave run
const INSIDE_IN = 6;        // how far in from an end still counts as "at" it

let passed = 0;
const failures = [];
const check = (name, condition, detail) => {
  if (condition) { passed += 1; return; }
  failures.push(detail ? `${name}\n      ${detail}` : name);
};

// Every straight vertical segment in the painted view, in model space.
const verticalsOf = view => {
  const out = [];
  view.strokes.forEach(s => {
    for (let i = 1; i < s.pts.length; i++) {
      const a = s.pts[i - 1], b = s.pts[i];
      if (b.move) continue;
      if (Math.abs(a.u - b.u) > 0.004) continue;
      if (Math.abs(a.e - b.e) < 0.01) continue;
      out.push({ u: (a.u + b.u) / 2, eLo: Math.min(a.e, b.e), eHi: Math.max(a.e, b.e), w: s.w });
    }
  });
  return out;
};

// A band's ink sits at the fascia's BOTTOM; its top is 5.5" above.
const bandsOf = view => view.strokes
  .filter(s => Math.abs(s.w - BAND_W) < 1e-9)
  .map(s => {
    const us = s.pts.map(p => p.u);
    return { u0: Math.min(...us), u1: Math.max(...us), base: s.pts[0].e };
  });

// THE FLAG IS ANSWERED, NOT FILTERED OUT. This line read
// `.filter(a => !a.startsWith('-'))`, so `--mutate` was dropped on the floor
// and the harness printed its ordinary green as though it had checked its own
// checks. Silence is the worst answer of the three: a refusal is honest and a
// table is useful, but a clean run against an unbent painter says nothing and
// looks like everything.
//
// IT IS THE SHARED GUARD THAT ANSWERS IT. This file takes drawings as well as
// the flag, which is why the split lived here at all; it lives in
// proto/harness-args.js now, as mutationModeWithFiles(). Two reasons. The
// hand-rolled version refused `--coverage`, the second spelling of this one
// mode. And CI derives its engine list from a call into that file, so a
// harness reading its own argv keeps a mutation table that CI never runs.
const { mutate: MUTATE, files } = require('./harness-args.js').mutationModeWithFiles();
const drawings = files.length ? files : [
  'repro-2storey-garage.draft',
  'repro-bungalow-garage-roofs.draft',
  'repro-garage-house.draft',
  'repro-L-house.draft',
  // THE ONE WITH A SHEET CARRIED ON BY A SECOND POLYGON: the tie's gable
  // stub laps the house past the garage roof's own corner, so one straight
  // eave is banded in two pieces. The seam check below is about that, and
  // no other fixture here has it.
  'repro-tie-gable.draft',
  // ── AND THE ONE THE PAGE BUILT ITSELF ─────────────────────────────────
  //
  // Every other .draft here was saved before the attached garage's default
  // moved to a GRADE BEAM ON PILES (Movie, 24 Sep: "please make the DEFAULT
  // attached garages GRADE BEAM and PILES (not frost wall)"), so all of them
  // carry frost walls -- `base 0`, a strip footing, a profile the office no
  // longer builds. Three defects reported on 25-26 Sep lived in exactly the
  // arrangement none of them had.
  //
  // SO THIS ONE WAS NOT WRITTEN, IT WAS CAPTURED. Drive-thru, bungalow
  // family, `twoStorey-garage`, press the bone, SAVE, and read the store
  // back -- so every number in it is MODEL.html's own. It came out at
  // `garage base 5.3333 top 8`, which is raiseGarageConcrete's arithmetic to
  // the digit (8.125 bearing, less the 1 1/2" plate, less 32" of pour), and
  // that agreement is worth more than the file: it says the builder and this
  // harness are reading the same design.
  //
  // (To remake it: seed the store with an empty drawing FIRST. openModel
  // clears the store once per session, and a build with nothing to save into
  // leaves #save disabled reading UNSAVED -- which looks exactly like a
  // build that did not happen.)
  'repro-2storey-garage-beam.draft',
  // ── AND THE ONE WITH TWO ROOFS ON ONE PLATE ───────────────────────────
  //
  // Movie, 29 Sep, on E2 of his own save: a line leaves the top of the
  // little lean-to, runs across the house face climbing slightly, and stops
  // in mid-wall meeting nothing at either end.
  //
  // BILEVEL + ATTACHED ROOM-OVER GARAGE, which no other fixture here is,
  // and the arrangement is the whole point: the lean-to tying the garage to
  // the house and the garage roof bear on ONE plate, and the house roof
  // stands in front of both. The house roof takes the silhouette over four
  // feet in, so the lean-to's run ends at an INTERSECTION -- while the
  // garage's far eave, at that same plate, runs the full depth of the
  // garage. Same band and overlapping, so extendRunsToEaves grew a
  // four-foot run to twenty-eight.
  //
  // The step it drew measured u -3.17..21.00, 24.17 ft at a slope of 0.054 --
  // caught by the long-outline-step check below, which is why this file is a
  // fixture rather than a new check.
  'repro-bilevel-roomover-garage.draft',
].map(name => path.join(ROOT, 'proto', name));

// ── THE MUTANTS ───────────────────────────────────────────────────────────
//
// Each row bends ONE line of cut-view.js back to the state a check here was
// written against, and every one of them has to make this file go red. Two
// of the seven are the defects in the header restored (the ordering and the
// inverted run); the rest are the two limits on what a run may be grown to
// -- its own band, and no further than the sampling could have missed, that
// one bent at both the arithmetic and the call -- the facing rule and the
// corner lift.
//
// A MUTANT RUNS AS ITS OWN PROCESS. The checks below paint seven drawings at
// module load through a sandbox built once, so there is no re-entry to hand a
// second cut-view.js to; the parent writes the bent source out and the child
// loads it through DRAFT_HARNESS_SOURCE_OVERRIDES (see harness-env.js).
const MUTATIONS = [
  ['an elevation stops at its mark\u2019s ends, as it did under a 4 ft overhang', 'cut-view.js',
    c => c.replace('    const forward = uB >= uA;\n', '    if (cut) return cut;\n    const forward = uB >= uA;\n')],

  ['the silhouette is drawn before the runs are grown, as it was', 'cut-view.js',
    c => c.replace('        u0 = Math.min(u0, Math.max(eave.u0, run.u0 - reach));\n'
      + '        u1 = Math.max(u1, Math.min(eave.u1, run.u1 + reach));',
    '        u0 = run.u0;\n        u1 = run.u1;')],

  ['a descending walk keeps its run ends the wrong way round', 'cut-view.js',
    c => c.replace('if (r.u0 <= r.u1) return;', 'if (true) return;')],

  ['a run grows to any eave at any height, not one in its own band', 'cut-view.js',
    c => c.replace('if (Math.abs(eave.top - run.top) > eps) return;', '')],

  // TWO ROWS ARE NOT HERE, AND THEY WERE TRIED FIRST -- both survived, and
  // measurement says they are equivalent rather than uncaught:
  //
  //   `const rake = !eave && onGable(a, b) && Math.abs(eb - ea) > 0.05;`
  //      with the slope test dropped
  //   `s.toward > 0.01` opened to `s.toward > -1`
  //
  // Each raises the count of edges called a rake (38 -> 43 and 38 -> 110
  // over these six drawings), and neither changes ONE STROKE: every extra
  // rake is either hidden behind something or filtered again downstream --
  // the band branch carries its own run-level slope test, and a gable facing
  // away has no shown station to hang a board on. Hashing the whole tape,
  // every stroke of every elevation of all seven fixtures, both mutants are
  // identical to the unbent painter.
  //
  // ── AND A FIXTURE WAS TRIED FOR THEM, 29 Sep, WHEN THE SIXTH ROW IN
  // foundation-face's TABLE STOPPED BEING A PARAGRAPH THE SAME WAY ────────
  //
  // Re-run over ALL SIXTEEN .draft fixtures in proto/, not the six here,
  // both mutants still hash identical on every one. What the sweep added is
  // WHY, which the paragraph above could only assert:
  //
  // THE SLOPE TEST. A level edge that is not an eave and lies on a gable
  // plan edge exists on seven of the sixteen and nowhere else -- one
  // apiece, and every one of them with ZERO SHOWN RUNS:
  //
  //     repro-movie-garage-2storey  u -4..-12  e 11.885  drawn 0
  //     repro-movie-bands           u -4..-12  e 11.885  drawn 0
  //     repro-2storey-over-beam     u -4..-12  e 11.885  drawn 0
  //     repro-movie-2storey-garage  u  11..3   e 11.885  drawn 0
  //     repro-2storey-garage-beam   u  20..17  e 10.552  drawn 0
  //     repro-movie-3roof-garage    u  20..17  e 10.552  drawn 0
  //     repro-tie-gable             u  20..17  e 10.552  drawn 0
  //
  // THAT ZERO IS STRUCTURAL, NOT LUCK. The edge is level exactly where two
  // roofs of equal height meet over a gable plan edge -- that meeting is
  // what makes it level -- and the near sheet covers it for its whole
  // length. With no shown run the band branch never opens, and the soffit
  // return sixty lines down asks `drawn.length` before anything else.
  //
  // IT IS REACHABLE, THOUGH, AND THAT IS WORTH MORE THAN "BELT AND BRACES".
  // Stretching roof-69's gable edge on repro-movie-garage-2storey out past
  // the house it meets gave `drawn 1` and put the soffit return one test
  // from drawing: it fell at `shown=false`, because the return is struck at
  // the edge's LOW end and on a level edge that end is whichever the
  // polygon happens to name first -- here the buried one. Stretched the
  // other way the low end DID stand clear and failed `inRange` instead,
  // being past the elevation's own extents with no wall out there.
  //
  // So what the fixture needs is not a roof edge but a MASSING: a wing whose
  // ridge meets a taller roof and then carries on past it, body and all, so
  // the level stretch has a shown run at the end the return is struck from.
  // None of the sixteen is that building and none of them is a few numbers
  // away from being it, which is why this is still a paragraph. The bar is
  // the one Devin set and the row above cleared: the mutant has to change
  // the tape on a fixture, or it is not a row.
  //
  // `s.toward` IS NARROWER STILL. Widening it calls 110 edges rakes against
  // 38, and a gable facing away from the cut is behind the building by
  // construction -- there is no station of it to show and so nothing to hang
  // a board on, whatever the massing. The inverted form is the direction
  // that does change the drawing, and it is the row below.
  //
  // So the two lines are belt-and-braces on this fixture set, and the
  // honest record of that is this paragraph rather than a row that can only
  // ever print SURVIVED. The one direction that DOES change the drawing is
  // below, and it is caught.

  // THE BOUND THE ROOM-OVER GARAGE ADDED, taken back out two ways: the reach
  // ignored at the arithmetic, and the caller handing down no reach at all.
  ['a run grows the whole length of any eave in its band', 'cut-view.js',
    c => c.replace('        u0 = Math.min(u0, Math.max(eave.u0, run.u0 - reach));\n'
      + '        u1 = Math.max(u1, Math.min(eave.u1, run.u1 + reach));',
    '        u0 = Math.min(u0, eave.u0);\n        u1 = Math.max(u1, eave.u1);')],

  // AND THE SECOND OF THOSE TWO IS NOW A PARAGRAPH, not a row, because the
  // takeover fix below took its subject away. Handing the call site no reach
  // at all -- `eaveSpans)` -- was a row until the run ending at a takeover
  // stopped drawing its grown end, and the growth that ran twenty-four feet
  // was that end. MEASURED with the mutant applied: the tape is byte-identical
  // over all sixteen fixtures and every standard elevation, 3467 lines either
  // way. A row that cannot change one stroke in the set is not a row.
  //
  // The arithmetic the caller feeds still has two rows of its own (above, and
  // the two reach checks further down), so what is uncovered is only the
  // CALLER's choice of bound -- and it would become real the moment a fixture
  // has a run ending against open sky more than two samples short of its own
  // eave, with another roof's eave at the same height beyond it. No massing in
  // the set does that: the only same-height pairs in it are the attached
  // garage cases, where the roof in front is what ends the run.

  ['the facing test is inverted, and every rake in the drawing goes', 'cut-view.js',
    c => c.replace('const onGable = (p, q) => gableSegs.some(s => s.toward > 0.01',
      'const onGable = (p, q) => gableSegs.some(s => s.toward < 0.01')],

  ['a wall corner is left standing on the floor under a roof sheet', 'cut-view.js',
    c => c.replace('if (floor >= lo - ROOF_COVER_EPS && floor < hi - ROOF_COVER_EPS) {',
      'if (false) {')],

  // THE TWO HALVES OF THE SECOND REPORT ON THE SAME SAVE, 29 Sep.
  ['a run ending where another roof takes over is still creased with a board',
    'cut-view.js', c => c.replace('if (pen && pen.base !== s.base) closePen(false);',
      'if (pen && pen.base !== s.base) closePen();')],

  ['a point exactly on a roof-s outline counts as off the roof', 'cut-view.js',
    c => c.replace('        if (geo().pointToSegment(pt, { start: a, end: b }).d > SAME_POINT_FT) continue;',
      '        continue;')],
];

if (MUTATE) {
  const all = require('./mutant-subprocess.js').runMutations('fascia-end-harness',
    MUTATIONS, { root: ROOT, harness: __filename, args: files });
  process.exit(all ? 0 : 1);
}

const win = H.loadDraftModules();
let bandsSeen = 0;
let seamsSeen = 0;

drawings.forEach(file => {
  const label = path.basename(file);
  if (!fs.existsSync(file)) { failures.push(`${label} is missing`); return; }
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  const env = H.buildEnv(win, saved);
  const stack = win.DraftCutView.sectionLevelStack(env);
  H.standardElevationCuts(env).forEach(cut => {
    const view = H.paintElevation(win, env, cut, { pxPerFt: 40 });
    const bands = bandsOf(view);
    bandsSeen += bands.length;
    const verticals = verticalsOf(view);
    const strays = [];
    bands.forEach(band => {
      const lo = band.base - 0.02, hi = band.base + FASCIA_FT + 0.02;
      verticals.forEach(v => {
        if (Math.abs(v.w - SILHOUETTE_W) > 1e-9) return;      // not the outline
        if (v.eHi < lo + 0.02 || v.eLo > hi - 0.02) return;   // misses the band
        if (v.u <= band.u0 + 1e-6 || v.u >= band.u1 - 1e-6) return;  // outside, or exactly at an end
        const dIn = Math.min(v.u - band.u0, band.u1 - v.u) * 12;
        if (dIn > INSIDE_IN) return;                          // far from either end
        strays.push(`u ${v.u.toFixed(3)} is ${dIn.toFixed(2)}" inside band `
          + `${band.u0.toFixed(2)}..${band.u1.toFixed(2)}`);
      });
    });
    check(`${label} ${cut.id}: no outline riser stranded inside a fascia band`,
      strays.length === 0, strays.join('\n      '));

    // ── AND NO OUTLINE STEP LIES ON NO ROOF AT ALL ─────────────────────
    //
    // WHAT THE STRAY-RISER CHECK ABOVE CANNOT SEE. extendRunsToEaves only
    // grows a run to an eave IN ITS OWN BAND -- `Math.abs(eave.top -
    // run.top) > eps` -- and with that one line taken out the check above
    // stays green, because the band and the riser move together: they are
    // both grown, so the riser still stands at an end.
    //
    // What moves instead is the SILHOUETTE, and it moves somewhere no roof
    // is. Measured on repro-2storey-garage E1 with the guard removed, the
    // house's outline steps straight off its own eave onto the garage's:
    //
    //     u 17.83  e 17.78   ->   u 22.00  e 17.70
    //
    // Four feet of level ink at the house eave height, running out over the
    // garage, with the end riser then standing at u 22 instead of u 18.
    //
    // THE RULE IS THE OUTLINE'S OWN VOCABULARY, not a tolerance. Every long
    // step in a roof silhouette is one of three things: an eave or a ridge,
    // which is LEVEL; a rake or a hip, which lies on a roof PLANE and so
    // falls at the pitch, and the format's shallowest is 2:12; or a riser,
    // which is vertical. A step of four feet at a slope of 0.018 is none of
    // them -- it is a sampled point joined to an end belonging to another
    // roof, and the slope is only the gap between the two eave heights.
    //
    // 1:12 is the floor, half the shallowest pitch the format offers, so a
    // legitimate rake clears it by a factor of two and the artifacts
    // measured here (0.018 and 0.004) miss it by five.
    const offRoof = [];
    view.strokes.forEach(s => {
      if (Math.abs(s.w - SILHOUETTE_W) > 1e-9) return;
      for (let i = 1; i < s.pts.length; i++) {
        const a = s.pts[i - 1], b = s.pts[i];
        if (b.move) continue;
        const du = Math.abs(b.u - a.u), de = Math.abs(b.e - a.e);
        if (du < 0.5 || de < 0.005) continue;          // short, or level
        if (de / du >= 1 / 12) continue;               // on a roof plane
        offRoof.push(`u ${a.u.toFixed(2)}..${b.u.toFixed(2)} `
          + `e ${a.e.toFixed(2)}..${b.e.toFixed(2)} at slope ${(de / du).toFixed(3)}`);
      }
    });
    check(`${label} ${cut.id}: every long outline step is level, or on a roof plane`,
      offRoof.length === 0, offRoof.join('\n      '));

    // ── AND A BOARD IS ONLY STRUCK WHERE THE SHEET ENDS ────────────────
    //
    // Movie, 29 Sep, on the same save once the long step was gone: "some odd
    // lines on the garage have shown up" -- two short strokes hanging off the
    // underside of the lean-to, dying in mid-air.
    //
    // A RUN OF THE SILHOUETTE ENDS FOR TWO DIFFERENT REASONS. Either the roof
    // ends -- open sky past it, and the outline closes down its fascia board,
    // which is what the risers above are -- or another roof TAKES THE FRONT
    // OVER, the house's own sheet standing in front of a lean-to that carries
    // on behind it. The second is not an edge of anything: the surface goes
    // on, hidden, and a board struck there stands in the middle of a roof.
    // The START of such a run has never drawn one (the outline moves to the
    // surface); its END drew one every time.
    //
    // MEASURED IN PLAN, NOT IN THE PAINTER'S OWN TERMS. A fascia riser is a
    // vertical exactly one board tall; the roof it belongs to is the one
    // whose eave it stands at; and "the sheet carries on" is that roof's
    // PLAN span running past the riser on both sides. A quarter of a foot
    // keeps a corner that a sample stepped over out of it. Over all sixteen
    // fixtures this flags nothing but the two strokes Movie marked.
    const buried = [];
    verticals.forEach(v => {
      if (Math.abs(v.w - SILHOUETTE_W) > 1e-9) return;
      if (Math.abs((v.eHi - v.eLo) - FASCIA_FT) > 0.02) return;   // not a board
      env.roofs().forEach(roof => {
        if (Math.abs(win.DraftCutView.roofEaveElev(roof, stack, env) - v.eHi) > 0.05) return;
        const us = (roof.points || []).map(p => p.x * view.axis.x + p.z * view.axis.z);
        if (!us.length) return;
        if (v.u <= Math.min(...us) + 0.25 || v.u >= Math.max(...us) - 0.25) return;
        buried.push(`u ${v.u.toFixed(2)} e ${v.eLo.toFixed(2)}..${v.eHi.toFixed(2)} `
          + `inside ${roof.id} ${Math.min(...us).toFixed(2)}..${Math.max(...us).toFixed(2)}`);
      });
    });
    check(`${label} ${cut.id}: no fascia board is struck where the sheet carries on`,
      buried.length === 0, buried.join('\n      '));

    // ── AND NOTHING CROSSES THE BAND WHERE THE EAVE CARRIES ON ──────────
    //
    // Movie, 25 Sep, on E4 of a 2 STOREY + GARAGE, twice: "the exterior
    // front house line is showing through in the roof and at main floor
    // level", then "the line still visible through the roof on the 2 storey
    // with garage".
    //
    // IT IS NOT A WALL LINE, which is why it took two reports to place. Read
    // off the tape at the house's front wall line, u -20 on repro-tie-gable
    // E4, before the fix:
    //
    //     the garage band   u -48.00..-20.00   e 8.10..8.55
    //     the stub's band   u -20.00..-17.00   e 8.10..8.55
    //     a riser           u -20.00           e 8.10..8.55
    //     the same riser again
    //
    // One straight eave, banded in two pieces because two roof POLYGONS
    // carry it, and each polygon creased its own end. Drawn twice, at 1.25
    // against the band's own 1, so it reads heavier than the board it
    // crosses -- and it lands exactly on the house's front wall line, which
    // is what made it look like the wall showing through.
    //
    // AND "TWO BANDS AT ONE HEIGHT THAT TOUCH" IS NOT THE RULE. That was the
    // first draft and two fixtures refused it, correctly:
    //
    //   bungalow-garage-roofs E3   u -18.00   house eave at depth 22 ending
    //                                         where the garage's begins at
    //                                         depth -17 -- two boards, a real
    //                                         corner between them
    //   L-house E1                 u -22.18   ONE roof's own eave turning the
    //                                         L, twice (both wings' bands)
    //
    // In elevation a turned eave and a carried-on one land on the same u at
    // the same height, and what separates them -- whether the two boards are
    // COLLINEAR IN PLAN -- is not in the ink. A harness that re-derived it
    // would be a mirror of the fix rather than a check on it.
    //
    // SO THIS IS A MEASUREMENT OF THE DEFECT MOVIE REPORTED, on the drawing
    // that has it, which is the shape foundation-face-harness settled on for
    // the same reason. The fixture's low eave is ONE board carried by two
    // polygons; the claim is that it wears no crease between its ends, and
    // the half below -- its own two ends still creasing -- is what stops
    // "draw no creases" from passing.
    if (label === 'repro-tie-gable.draft') {
      const low = bands.filter(b => Math.abs(b.base - bands
        .reduce((m, x) => Math.min(m, x.base), Infinity)) < 0.02);
      if (low.length > 1) {
        const u0 = Math.min(...low.map(b => b.u0));
        const u1 = Math.max(...low.map(b => b.u1));
        const onBand = v => Math.abs(v.eLo - low[0].base) < 0.05
          && Math.abs(v.eHi - (low[0].base + FASCIA_FT)) < 0.05;
        const inner = verticals.filter(v => onBand(v)
          && v.u > u0 + 0.05 && v.u < u1 - 0.05);
        const ends = verticals.filter(v => onBand(v)
          && (Math.abs(v.u - u0) < 0.05 || Math.abs(v.u - u1) < 0.05));
        seamsSeen += 1;
        check(`${label} ${cut.id}: the eave banded in two pieces wears no crease between its ends`,
          inner.length === 0,
          `band ${u0.toFixed(2)}..${u1.toFixed(2)} at ${low[0].base.toFixed(3)}: `
          + inner.map(v => `u ${v.u.toFixed(2)}`).join(', '));
        check(`${label} ${cut.id}: and that band's own two ends still crease`,
          ends.length > 0, `${ends.length} crease(s) at ${u0.toFixed(2)} / ${u1.toFixed(2)}`);
      }
    }
  });
});

// A CHECK THAT MEASURED NOTHING PASSES, and this one reads bands that a
// refactor could stop emitting at this width. Then every assertion above is
// vacuously true and the harness is green having looked at nothing.
check('the drawings actually painted fascia bands to check',
  bandsSeen > 0, `${bandsSeen} bands found at lineWidth ${BAND_W}`);
// AND THE SEAM CHECK IS A FILTER OVER A LIST TOO. With no drawing whose eave
// is banded in two pieces, every one of those assertions is vacuous.
check('and the two-piece eave was actually reached',
  seamsSeen > 0, `${seamsSeen} elevation(s) with the low eave banded in two`);

// ── THE TWO LIMITS ON GROWTH, IN ARITHMETIC ─────────────────────────────
//
// THE BAND GUARD USED TO BE CAUGHT BY THE OFF-ROOF CHECK ABOVE, and the
// reach bound the room-over garage added is why it no longer is: with the
// guard taken out the house's outline still steps onto the garage's eave,
// but it can only travel two samples doing it -- half a foot on these
// drawings -- and that check's floor is half a foot of run. The mutant is
// not equivalent, it is SMALLER THAN THE INK the drawing checks can see, so
// the claim is made where it is exact instead.
//
// Both are stated with the reach the painter itself hands down, so neither
// is a rule the drawing does not use.
{
  const CV = win.DraftCutView;
  const TOP = 8.55;
  const REACH = 0.5;
  const run = (u0, u1) => ({ u0, u1, top: TOP, base: TOP - 0.45 });

  const other = CV.extendRunsToEaves([run(0, 10)],
    [{ u0: 5, u1: 40, top: TOP - 9 }], 0.05, REACH);
  check('an eave at another height does not extend a run that is not its own',
    other[0].u1 === 10, `u1 ${other[0].u1}`);

  // WHAT MOVIE'S E2 WAS, in its own numbers: a four-foot run of the lean-to
  // and the garage's twenty-eight-foot eave, same plate, overlapping.
  const far = CV.extendRunsToEaves([run(-7, -3.17)],
    [{ u0: -7, u1: 21, top: TOP }], 0.05, REACH);
  check('an eave carrying on far past the run-s end grows it by the reach only',
    Math.abs(far[0].u1 - (-3.17 + REACH)) < 1e-9, `u1 ${far[0].u1}`);

  // AND THE CORNER THE PROBES STEPPED OVER IS STILL SNAPPED TO EXACTLY --
  // the bound is a limit on how far, not a replacement for the eave's end.
  const near = CV.extendRunsToEaves([run(0, 10)],
    [{ u0: 0, u1: 10.3, top: TOP }], 0.05, REACH);
  check('a run inside the reach of its eave-s end is grown to the end itself',
    Math.abs(near[0].u1 - 10.3) < 1e-9, `u1 ${near[0].u1}`);

  // ── AND THE EDGE OF A SHEET IS PART OF THE SHEET ────────────────────────
  //
  // The other half of Movie's 29 Sep pair. A wall that dies into a roof gets
  // its top from `sectionRoofHeightAt`, which finds the face the point stands
  // on by a crossing count -- and a crossing count is HALF-OPEN by
  // construction: a point exactly on the boundary falls outside. Where a wall
  // meets the house it stands exactly on the roof polygon's own line, every
  // time, because both are the same wall line; so the last station of the
  // climb read "no roof here" and the wall dropped to its plate for one
  // sample, leaving the stub Movie marked.
  //
  // The roof HAS a height on its edge -- that is where the two faces meet --
  // so the statement is a continuity one: approaching the boundary from
  // inside and standing on it must agree, not differ by the whole climb.
  const sheet = { points: [{ x: 0, z: 0 }, { x: 0, z: 10 }, { x: 12, z: 10 }, { x: 12, z: 0 }],
    pitch: 6, edges: ['gable', 'eave', 'gable', 'eave'] };
  // THE FAR SIDE OF EACH AXIS is the one a crossing count drops -- the test
  // is `pi.z > pt.z` against `pj.z > pt.z`, so an edge is counted at its low
  // end and not at its high one. x 0 reads as on the sheet by luck of that
  // asymmetry; x 12 is the side that answered "no roof" and is the side a
  // garage stub dying east into a house stands on.
  const onEdge = CV.sectionRoofHeightAt({ x: 12, z: 5 }, sheet);
  const justIn = CV.sectionRoofHeightAt({ x: 11.999, z: 5 }, sheet);
  check('a point on a roof-s own outline is on the roof, not off it',
    onEdge !== null && justIn !== null, `edge ${onEdge}, inside ${justIn}`);
  check('the rise on the edge is the rise a hair inside it',
    onEdge !== null && justIn !== null && Math.abs(onEdge - justIn) < 0.01,
    `edge ${onEdge}, inside ${justIn}`);
}

// ── AND THE SAME PAIR READ OFF MOVIE'S OWN SAVE ──────────────────────────
//
// The arithmetic above says the edge of a sheet has a height; this says the
// garage wall USES it. On E2 of Movie's bilevel the stub wall runs u -5..-1
// under the lean-to and dies into the house at u -1, which is the lean-to
// polygon's own line. Its climb is sampled, so the last sample is the one
// that landed on the boundary: before the fix it read 8.10, the plate, a foot
// and a half under the roof it is holding up, and the drop between the two
// last samples was the stroke Movie marked at the wall.
//
// THE ROOF'S HEIGHT THERE IS COMPUTED, not typed: the wall must arrive within
// an inch of where the lean-to's underside actually is.
const BILEVEL = path.join(ROOT, 'proto', 'repro-bilevel-roomover-garage.draft');
if (!fs.existsSync(BILEVEL)) {
  failures.push('proto/repro-bilevel-roomover-garage.draft is missing');
} else {
  const CV = win.DraftCutView;
  const saved = JSON.parse(fs.readFileSync(BILEVEL, 'utf8'));
  const env = H.buildEnv(win, saved);
  const cut = H.standardElevationCuts(env).find(c => c.id === 'E2');
  const view = H.paintElevation(win, env, cut, { pxPerFt: 40 });
  // The stub's own stroke, found by the span it occupies rather than by
  // index: the only wall ink living wholly between the garage's west face
  // and the house wall.
  const stub = view.strokes.filter(s => Math.abs(s.w - 1.25) < 1e-9
    && s.pts.every(p => p.u > -5.02 && p.u < -0.98) && s.pts.length > 4);
  check('Movie\u2019s bilevel still paints the stub wall under the lean-to on E2',
    stub.length === 1, `${stub.length} strokes`);
  if (stub.length === 1) {
    const at = stub[0].pts.filter(p => Math.abs(p.u - (-1)) < 0.01)
      .map(p => p.e).sort((a, b) => a - b);
    // The lean-to is found by what covers the wall's end, not by id: the
    // lowest roof with a surface over the junction point is the one the
    // stub holds up.
    const stackOf = CV.sectionLevelStack(env);
    // READ A HAIR INSIDE THE JUNCTION, not on it: the height the wall should
    // arrive at has to be a fact about the roof, not an answer from the very
    // call under test -- otherwise breaking the boundary case would move the
    // target along with the wall and the check would hold either way.
    const under = env.roofs().map(r => {
      const rise = CV.sectionRoofHeightAt({ x: 8, z: -1.02 }, r);
      return rise == null ? null : CV.roofBaseElev(r, stackOf, env) + rise;
    }).filter(e => e != null).sort((a, b) => a - b)[0];
    check('the stub wall meets the lean-to at the house, not its own plate',
      at.length > 0 && under != null && Math.abs(at[at.length - 1] - under) < 1 / 12,
      `wall tops at u -1: ${at.map(n => n.toFixed(2)).join(', ')}; roof underside ${
        under == null ? 'n/a' : under.toFixed(2)}`);
  }
}

// ── TWO MORE OF MOVIE'S 21 SEP REPORTS, on his own drawing ────────────────
//
// Both are about the garage roof on E1 FRONT and both are pinned here rather
// than in a spec, because what makes them checkable is a MEASUREMENT of the
// ink rather than anything a page does.
const MOVIE = path.join(ROOT, 'proto', 'repro-movie-garage-2storey.draft');
if (!fs.existsSync(MOVIE)) {
  failures.push('proto/repro-movie-garage-2storey.draft is missing');
} else {
  const saved = JSON.parse(fs.readFileSync(MOVIE, 'utf8'));
  const env = H.buildEnv(win, saved);
  const cut = H.standardElevationCuts(env).find(c => c.id === 'E1');
  const view = H.paintElevation(win, env, cut, { pxPerFt: 40 });

  // THE GARAGE ROOF IS THE LOW ONE, found by its band's base rather than by
  // id -- an id would pin the fixture, and this is about the drawing's shape.
  const garage = bandsOf(view).sort((a, b) => a.base - b.base)[0];
  check('Movie\u2019s drawing still paints a low garage fascia band on E1',
    Boolean(garage), 'no band found');

  if (garage) {
    // 1. THE ROOF IS NOT TRANSPARENT. The house's 2nd-floor rim band had its
    //    vertical edges drawn straight through the garage roof, at the
    //    garage's own exterior walls -- one overhang in from each roof edge.
    //    Movie: "i could see the sidewalls through the roof", "transparent".
    //
    //    The wall positions are DERIVED from the roof and its overhang, not
    //    typed in: a hardcoded u would pin this fixture's dimensions instead
    //    of the rule.
    const roof = (saved.roofs || []).slice()
      .sort((a, b) => Math.min(...(a.points || []).map(p => p.z))
        - Math.min(...(b.points || []).map(p => p.z))).pop();
    const over = Number(roof.overhang) || 0;
    const xs = (roof.points || []).map(p => p.x);
    const walls = [Math.min(...xs) + over, Math.max(...xs) - over];
    // BOUNDED ABOVE BY THE ROOF'S OWN RIDGE, because the roof can only hide
    // what is inside it. Without that bound this caught the HOUSE's
    // second-storey wall corner running up to the house eave at 17.252,
    // which is legitimately visible above the garage roof.
    const ridge = Math.max(...view.strokes.flatMap(st => st.pts.map(pt => pt.e))
      .filter(e => e < garage.base + 6));
    // AND THE TEST IS "REACHES INTO THE ROOF", NOT "LIES INSIDE IT". The
    // first version demanded the vertical START above the eave, and was
    // MUTATION-RUN AGAINST THE FIX REVERTED AND PASSED -- because the thing
    // it exists to catch begins 0.3" BELOW the eave (the rim band spans
    // 8.077..9.177 against an eave at 8.102), so its own precondition threw
    // it out. A guard that excludes its subject is worse than none: it
    // reports the fix is held when nothing is holding it.
    //
    // So: the TOP must be inside the roof. A vertical whose top pokes out
    // above the ridge is partly in open air and belongs on the drawing; one
    // whose top is under the ridge and above the eave is wholly covered.
    const strays = [];
    verticalsOf(view).forEach(v => {
      if (Math.abs(v.w - 1.25) > 1e-9) return;              // wall / band ink
      if (!walls.some(wu => Math.abs(v.u - wu) < 0.1)) return;
      if (v.eHi <= garage.base + 0.02) return;              // entirely below the eave
      if (v.eHi >= ridge - 0.02) return;                    // pokes out the top
      strays.push(`u ${v.u.toFixed(2)} e ${v.eLo.toFixed(3)}..${v.eHi.toFixed(3)}`);
    });
    check('no rim-band edge is drawn through the garage roof at its side walls',
      strays.length === 0,
      `walls at u ${walls.map(n => n.toFixed(1)).join(', ')}; roof `
      + `e ${garage.base.toFixed(3)}..${ridge.toFixed(3)}`
      + `\n      ${strays.join('\n      ')}`);

    // 2. A RIDGE IS ONE LINE. `onGable` passes for a ridge terminating on a
    //    gable edge, so the flat top of the gable end wore a fascia board --
    //    a light line and a heavy one 5.5" apart, level. Movie: "you
    //    shouldn't see the bottom of the top choard in the front elevation".
    //
    //    Measured as: no LEVEL line may sit exactly one board below another
    //    level line, above the garage eave. At the eave itself that pairing
    //    is the fascia band and is correct, which is why the test starts
    //    above it.
    // AT THE RIDGE, AND ONLY THERE. The first version of this looked for any
    // level line one board under another above the garage eave, and caught
    // the HOUSE's own eave band -- which is what an eave band IS. Every eave
    // wears one; a RIDGE must not. So the height is pinned to the ridge.
    const bandAtRidge = [];
    const levelRuns = [];
    view.strokes.forEach(st => {
      for (let i = 1; i < st.pts.length; i++) {
        const a = st.pts[i - 1], b = st.pts[i];
        if (b.move) continue;
        if (Math.abs(a.e - b.e) > 0.004) continue;
        if (Math.abs(a.u - b.u) < 0.5) continue;
        levelRuns.push({ e: a.e, u0: Math.min(a.u, b.u), u1: Math.max(a.u, b.u), w: st.w, ink: st.ink });
      }
    });
    // THE RAKE BAND, BY ITS OWN TWO INKS, and this precision is the point.
    // The band is a 0.6-alpha w1 top over a solid w2.25 shadow; nothing else
    // in the file draws that pair. Asking only "is any line one board under
    // the ridge" was BROADER THAN THE FIX, and it caught something the fix
    // does not address -- see the note at the foot of this block.
    const atRidge = levelRuns.filter(r => Math.abs(r.e - ridge) < 0.02
      && Math.abs(r.w - 1) < 1e-9 && String(r.ink).includes('0.6'));
    atRidge.forEach(A => levelRuns.forEach(B => {
      if (Math.abs(B.w - 2.25) > 1e-9) return;
      if (Math.abs((A.e - FASCIA_FT) - B.e) > 0.02) return;   // B one board under A
      const lo = Math.max(A.u0, B.u0), hi = Math.min(A.u1, B.u1);
      if (hi - lo < 1) return;
      bandAtRidge.push(`ridge e ${A.e.toFixed(3)} over e ${B.e.toFixed(3)}, `
        + `u ${lo.toFixed(1)}..${hi.toFixed(1)}`);
    }));
    check('the ridge wears no RAKE FASCIA BAND',
      bandAtRidge.length === 0, bandAtRidge.join('\n      '));
    // AND THE RIDGE IS STILL DRAWN. Removing a band must not remove the line:
    // a ridge is one line, and zero is as wrong as two.
    check('the ridge is still drawn, as a single silhouette line',
      levelRuns.some(r => Math.abs(r.e - ridge) < 0.02 && Math.abs(r.w - 1.5) < 1e-9),
      `nothing at w 1.5 and e ${ridge.toFixed(3)}`);

    // 3. AND NO SOFFIT RETURNS FROM IT EITHER, which is the same defect as 2
    //    wearing different ink and was left standing by that fix.
    //
    //    A soffit return closes the open corner under a rake's LOW end -- the
    //    flat metal plane under the eave-overhang triangle. A ridge has no
    //    such corner. `rake` asked only `onGable`, which the flat top of a
    //    gable end passes as squarely as its sloped sides do, so the ridge
    //    got one: measured here before the fix, a solid w1 line level at
    //    `u 4..6`, running the roof's own 2 ft of overhang.
    //
    //    NOT AT `ridge - 5.5"`, WHICH IS WHY THIS IS A BAND AND NOT A VALUE.
    //    The note this check replaces said 5.5" from reading the constant.
    //    Measured, it is 5.40" -- 11.90208 against 11.45208 -- because the
    //    face-edge pass puts the peak 0.1" above where the silhouette pass
    //    puts it. An equality on the constant would have passed while the
    //    line was still being drawn.
    //    AND NOT KEYED ON THE WIDTH, which the first draft of this check was
    //    and which would have sifted an empty set. The returns are w1; so is
    //    the band's top; the rake SILHOUETTES are w1.5. Filtering to solid w1
    //    first and then asking about elevation left a population of two --
    //    the legitimate returns at the eave -- so the zone came out empty
    //    whatever the painter did up at the ridge. It is the ELEVATION that
    //    does the work here, so the elevation is the only filter.
    const roofUs = (roof.points || []).map(p => p.x);
    const uLo = Math.min(...roofUs), uHi = Math.max(...roofUs);
    const overlapsRoof = r => r.u1 > uLo - 0.1 && r.u0 < uHi + 0.1;
    const underRidge = levelRuns
      .filter(r => overlapsRoof(r)
        && r.e < ridge - 0.02 && r.e > ridge - FASCIA_FT - 0.02)
      .map(r => `w ${r.w} ${r.ink} level at e ${r.e.toFixed(5)} `
        + `(${((ridge - r.e) * 12).toFixed(2)}" under the ridge), u ${r.u0.toFixed(1)}..${r.u1.toFixed(1)}`);
    check('nothing returns a soffit off the ridge, a corner that is not open',
      underRidge.length === 0,
      `ridge e ${ridge.toFixed(5)}, roof u ${uLo.toFixed(1)}..${uHi.toFixed(1)}`
      + `\n      ${underRidge.join('\n      ')}`);

    // 4. AND NO RAKE TREATMENT AT ALL FROM THIS SIDE, because the gable end
    //    this roof has faces AWAY from E1.
    //
    //    Movie, 22 Sep, with the ridge fixed and the two sloping bands still
    //    there, marking them green: *"i can still see the 'lower' line of the
    //    top chord (except in the middle where the window is)"*. The middle
    //    was the ridge, already fixed; the sides are the gable end's rakes.
    //
    //    They ARE rakes and a rake IS a board -- but roof-69's gable lies at
    //    z = 38 with its outward normal pointing -z, and E1's cut sits at
    //    z = 48 looking back along -z, so that end is the far face. What the
    //    drafter sees there is the HIP in front of it, which projects onto
    //    exactly the same line. A hip is where two planes meet: one line.
    //
    //    SO THE WHOLE FAMILY GOES, band and soffit return together -- the
    //    return lies in the same z = 38 plane and is behind the same hip.
    //    THIS REPLACES A CHECK THAT DEMANDED THE OPPOSITE. Written this
    //    morning against the ridge fix, "each rake still returns its soffit at
    //    the eave" was the guard against deleting too much, and it was right
    //    about that fix. The facing rule makes its subject invisible from
    //    here, so it moves to the elevation that can see it rather than being
    //    deleted -- see E3 below.
    const slopingBand = [];
    view.strokes.forEach(st => {
      if (Math.abs(st.w - BAND_W) > 1e-9) return;
      for (let i = 1; i < st.pts.length; i++) {
        const a = st.pts[i - 1], b = st.pts[i];
        if (b.move || Math.abs(a.e - b.e) < 0.02 || Math.abs(a.u - b.u) < 0.5) continue;
        if (Math.max(a.u, b.u) < uLo - 0.1 || Math.min(a.u, b.u) > uHi + 0.1) continue;
        slopingBand.push(`u ${a.u.toFixed(1)}..${b.u.toFixed(1)} e ${a.e.toFixed(2)}..${b.e.toFixed(2)}`);
      }
    });
    check('the gable end faces away from E1, so it wears no rake band here',
      slopingBand.length === 0, slopingBand.join('\n      '));

    const eaveReturns = levelRuns.filter(r => overlapsRoof(r)
      && Math.abs(r.w - 1) < 1e-9 && !String(r.ink).includes('0.6')
      && Math.abs(r.e - garage.base) < 0.02
      && Math.abs((r.u1 - r.u0) - over) < 0.1);
    check('and no soffit returns from it either, for the same reason',
      eaveReturns.length === 0,
      eaveReturns.map(r => `u ${r.u0.toFixed(1)}..${r.u1.toFixed(1)}`).join(', '));

    // 5. AND THE PAINTER HAS NOT LOST RAKES, which is what a facing rule is
    //    one bad line away from doing. E3 is the elevation roof-69's gable
    //    DOES face, and there the board and its soffit return are both drawn,
    //    on the sliver of gable the house does not hide.
    //
    //    ZERO IS AS WRONG AS TWO -- the same rule this file states for the
    //    ridge line. Without this, `toward > 0.01` written as `toward < 0.01`
    //    silences every rake in the drawing and checks 2-4 all still pass.
    const backCut = H.standardElevationCuts(env).find(c => c.id === 'E3');
    const back = H.paintElevation(win, env, backCut, { pxPerFt: 40 });
    let bandPair = 0;
    let backReturn = 0;
    back.strokes.forEach(st => {
      for (let i = 1; i < st.pts.length; i++) {
        const a = st.pts[i - 1], b = st.pts[i];
        if (b.move) continue;
        const sloped = Math.abs(a.e - b.e) > 0.02 && Math.abs(a.u - b.u) > 0.5;
        if (sloped && Math.abs(st.w - BAND_W) < 1e-9) bandPair += 1;
        if (!sloped && Math.abs(a.e - b.e) < 0.005 && Math.abs(a.u - b.u) > 0.5
          && Math.abs(st.w - 1) < 1e-9 && !String(st.ink).includes('0.6')
          && Math.abs(a.e - garage.base) < 0.02
          && Math.abs(Math.abs(b.u - a.u) - over) < 0.1) backReturn += 1;
      }
    });
    check('but E3, which the gable DOES face, still draws its rake band',
      bandPair > 0, `${bandPair} sloping band run(s) on E3`);
    check('and that rake still returns its soffit at the eave',
      backReturn > 0, `${backReturn} return(s) of ${over}' at e ${garage.base.toFixed(3)} on E3`);
  }
}

// ── AND A WALL'S CORNER DOES NOT START UNDER A SHEET ─────────────────────
//
// Movie, 26 Sep, on a 2 STOREY + GARAGE: "found another very small problem
// where the garage connects to the house again at the gable ... a grey line
// goes down (that shouldn't show) ... the grey line covers the black line
// (black ext house wall line should show)".
//
// IT IS ONE STROKE HALF PAINTED OVER. The house's front corner runs from the
// second floor line to the plate; the garage roof's tie piece laps three feet
// onto that wall and is filled AFTER it, which is right -- the sheet stands in
// front. What is not right is that the corner's stroke sits exactly ON the
// sheet's own edge, so the fill claims whatever fraction of that pixel it
// covers and leaves the rest. Read off the canvas in DAY mode, one column:
//
//     e 13.05 .. 11.00   ink 29     the corner
//     e 10.83 ..  9.30   ink 199    the same stroke, a ghost of it
//
// 29 is the ink and 255 the paper. Half a line is the one answer that is
// never right: in front of the sheet it is ink, behind it is nothing.
//
// SO THE CLAIM IS ABOUT SHEETS, COMPUTED HERE FROM THE MODEL. Every roof face
// projects to a polygon -- `u` off the cut's axis, elevation off
// `roofFaceRise`, which is linear across a face, so the plan corners are the
// whole outline -- and no outline vertical may BEGIN strictly inside one.
//
// NOT "no ink inside a sheet", which is a different and false claim: a rake,
// a ridge and a valley all live inside their own roof's polygon. It is where
// a stroke STARTS that says it was cut off by something, and a start under a
// sheet is a start the sheet was going to paint over.
//
// AND ONLY A SHEET THE PAINTER PUTS DOWN LATER, which is where the depth
// comes from. A polygon computed here carries no answer to "is this in front
// of that wall" -- on E3 the garage's roof spans u -22..6 and the house's
// corner at u -16 stands INSIDE it while the whole garage is twenty feet
// BEHIND the house, and a check that could not tell those apart called it a
// defect. The painter has already answered it: surfaces go down far first, so
// a fill with a HIGHER sequence number is one that stands in front. Matching
// the tape's fills back to the model's sheets is what keeps this a claim
// about roofs while letting the sort say which roofs.
//
// AND THE SECOND CLAIM IS WHAT KEEPS THE FIRST HONEST, because deleting every
// corner satisfies it: some corner must begin ON a sheet's boundary -- lifted
// to it rather than removed -- and be a real line once it does.
{
  const inSheet = (pt, poly, margin) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.e > pt.e) !== (b.e > pt.e)
        && pt.u < (b.u - a.u) * (pt.e - a.e) / (b.e - a.e) + a.u) inside = !inside;
    }
    if (!inside) return false;
    return edgeGap(pt, poly) >= margin;
  };
  const edgeGap = (pt, poly) => {
    let best = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      const du = b.u - a.u, de = b.e - a.e, L2 = du * du + de * de;
      if (!L2) continue;
      const t = Math.max(0, Math.min(1, ((pt.u - a.u) * du + (pt.e - a.e) * de) / L2));
      best = Math.min(best, Math.hypot(pt.u - (a.u + du * t), pt.e - (a.e + de * t)));
    }
    return best;
  };
  let started = 0;
  drawings.forEach(file => {
    if (!fs.existsSync(file)) return;
    const label = path.basename(file);
    const env = H.buildEnv(win, JSON.parse(fs.readFileSync(file, 'utf8')));
    const CV = win.DraftCutView;
    const geo = win.DraftGeometry2D;
    const stack = CV.sectionLevelStack(env);
    const grade = stack.foundation.grade;
    H.standardElevationCuts(env).forEach(cut => {
      const view = H.paintElevation(win, env, cut, { pxPerFt: 40 });
      const axis = view.axis;
      const sheets = [];
      env.roofs().forEach(roof => {
        if (!roof.points || roof.points.length < 3) return;
        const eave = CV.roofEaveElev(roof, stack, env);
        const pitch = roof.pitch || 4;
        geo.roofFaces(roof, geo.roofSkeleton(roof)).forEach(face => {
          const poly = (face.points || []).map(pt => ({
            u: pt.x * axis.x + pt.z * axis.z,
            e: eave + geo.roofFaceRise(face, pt, pitch),
          }));
          if (poly.length >= 3) sheets.push(poly);
        });
      });
      if (!sheets.length) return;
      // THE TAPE'S FILLS, MATCHED BACK TO THOSE SHEETS. A roof face is filled
      // as its own projected polygon, so the two agree corner for corner; the
      // fascia boards and the wall fills that come through here do not.
      const near = (a, b) => Math.abs(a.u - b.u) < 0.05 && Math.abs(a.e - b.e) < 0.05;
      const roofFills = view.modelFills.filter(f => f.pts.length >= 3 && f.pts.length <= 5
        && sheets.some(poly => poly.length === f.pts.length
          && f.pts.every(pt => poly.some(q => near(pt, q)))));
      const bad = [];
      view.strokes.forEach(st => {
        if (String(st.ink) !== '#1d1f20') return;
        for (let k = 1; k < st.pts.length; k += 1) {
          const a = st.pts[k - 1], b = st.pts[k];
          if (b.move || b.close) continue;
          if (Math.abs(a.u - b.u) > 0.005) continue;         // not a vertical
          const lo = Math.min(a.e, b.e), hi = Math.max(a.e, b.e);
          if (hi - lo < 0.2 || lo < grade) continue;          // stub, or buried
          // THE FOOT, A HAIR UP. Exactly on it is the endpoint, which sits on
          // whatever boundary cut it; a hair up is inside the line.
          const foot = { u: a.u, e: lo + 0.05 };
          // NOT A WALL CORNER: the step of an edge-on roof band, where one
          // stretch of it stands nearer than the next (cut-view.js, jb's
          // 15 Dec canopy between the stucco fins). It is drawn with its own
          // stretch, right after that stretch's fill and along its end, at
          // the band's depth in the sort, so a nearer sheet rightly covers it.
          const own = view.modelFills.find(f => f.seq === st.seq - 1);
          if (own) {
            const us = own.pts.map(q => q.u), es = own.pts.map(q => q.e);
            const atEnd = Math.abs(Math.min(...us) - a.u) < 0.01 || Math.abs(Math.max(...us) - a.u) < 0.01;
            if (atEnd && lo >= Math.min(...es) - 0.01 && hi <= Math.max(...es) + 0.01) continue;
          }
          roofFills.forEach(fill => {
            if (fill.seq < st.seq) return;      // behind this stroke, not over it
            if (inSheet(foot, fill.pts, 0.05)) {
              bad.push(`u ${a.u.toFixed(2)} e ${lo.toFixed(3)}..${hi.toFixed(3)}`
                + ` under fill ${fill.seq}`);
            }
          });
          started += 1;
        }
      });
      check(`${label} ${cut.id}: no wall corner begins under a roof sheet`,
        bad.length === 0, bad.length ? bad.join(', ') : `${started} vertical(s) probed`);
    });
  });
  check('fixture: some corner was probed at all', started > 0,
    `${started} outline vertical(s) above grade`);
  // ── LIFTED, NOT DELETED ────────────────────────────────────────────────
  //
  // The claim above is satisfied by a painter that draws no corners at all,
  // and a first cut of this file tried to close that with "some corner
  // begins ON a sheet" -- which passed with the corner deleted, because a
  // gable wall's own corner stands on its own roof edge in every fixture
  // here. A count cannot tell those apart. THE ONE MOVIE REPORTED CAN.
  //
  // repro-2storey-garage-beam, E1. The house is 32 ft wide, so its right
  // corner is u 16; the tie's sheet covers it from the second floor line at
  // 9.152 up to 10.577, which is that sheet's own far edge (x = 16 is the
  // house's wall, and premade-plans's note measures the piece standing
  // 2.000 ft above its eave there). So:
  //
  //     before   u 16.00   e  9.152 .. 17.252    a foot and a half of ghost
  //     after    u 16.00   e 10.577 .. 17.252    the same corner, lifted
  //
  // The head is read off the stack rather than typed, so a change to the
  // storey heights moves the check with the drawing.
  {
    const file = drawings.find(f => path.basename(f) === 'repro-2storey-garage-beam.draft');
    const env = file && fs.existsSync(file)
      ? H.buildEnv(win, JSON.parse(fs.readFileSync(file, 'utf8'))) : null;
    const cut = env && H.standardElevationCuts(env).find(c => c.id === 'E1');
    const head = env && win.DraftCutView.sectionLevelStack(env).bearing;
    const view = cut && H.paintElevation(win, env, cut, { pxPerFt: 40 });
    const runs = [];
    if (view) {
      view.strokes.forEach(st => {
        if (String(st.ink) !== '#1d1f20') return;
        for (let k = 1; k < st.pts.length; k += 1) {
          const a = st.pts[k - 1], b = st.pts[k];
          if (b.move || b.close) continue;
          if (Math.abs(a.u - b.u) > 0.005 || Math.abs(a.u - 16) > 0.02) continue;
          const lo = Math.min(a.e, b.e), hi = Math.max(a.e, b.e);
          if (hi - lo > 0.2) runs.push({ lo, hi });
        }
      });
    }
    const corner = runs.find(r => Math.abs(r.hi - head) < 0.05);
    check('repro-2storey-garage-beam E1: the corner over the tie is still DRAWN',
      !!corner, corner ? `u 16.00 e ${corner.lo.toFixed(3)}..${corner.hi.toFixed(3)}`
        : `nothing reaching the head at ${head == null ? '?' : head.toFixed(3)}`
          + ` -- ${runs.length} run(s) at u 16`);
    check('and begins at the sheet that covers it, not at the floor below it',
      !!corner && Math.abs(corner.lo - 10.577) < 0.05,
      corner ? `foot at ${corner.lo.toFixed(3)} against 10.577 the sheet's edge`
        : 'no corner');
  }
}

// ── A 4 FT OVERHANG IS DRAWN TO ITS CORNERS ─────────────────────────────
//
// Movie, 6 Oct: with the overhang set to 4 ft on the PROJECT page the roof
// ends came out white and the outlines stopped short. The E marks run the
// walls plus 2 ft, and the painter stopped every line there while the fill
// ran on to the real corner. The roof here is the bungalow's own, pushed out
// to 4 ft by the same reshape the PROJECT page applies.
{
  const BUNGALOW = path.join(ROOT, 'proto', 'perf-bungalow.draft');
  const saved = JSON.parse(fs.readFileSync(BUNGALOW, 'utf8'));
  const L = win.DraftLevelAssembly, G = win.DraftGeometry2D;
  saved.roofs = saved.roofs.map(r =>
    L.reshapeRoof(r, { overhangFt: 4, pitch: r.pitch }, G.offsetOutlineVariable));
  const env = H.buildEnv(win, saved);
  ['E1', 'E2'].forEach(id => {
    const cut = H.standardElevationCuts(env).find(c => c.id === id);
    const view = H.paintElevation(win, env, cut, { pxPerFt: 40 });
    const axis = view.axis;
    const us = saved.roofs.flatMap(r => r.points.map(p => p.x * axis.x + p.z * axis.z));
    const lo = Math.min(...us), hi = Math.max(...us);
    const band = bandsOf(view).sort((a, b) => (b.u1 - b.u0) - (a.u1 - a.u0))[0];
    check(`a 4 ft overhang: the ${id} fascia band runs eave corner to eave corner`,
      band && Math.abs(band.u0 - lo) < 0.05 && Math.abs(band.u1 - hi) < 0.05,
      band ? `band u ${band.u0.toFixed(2)}..${band.u1.toFixed(2)}, roof u ${lo.toFixed(2)}..${hi.toFixed(2)}`
        : 'no band');
    const outline = view.strokes.filter(st => Math.abs(st.w - SILHOUETTE_W) < 1e-9)
      .flatMap(st => st.pts.map(p => p.u));
    check(`a 4 ft overhang: the ${id} roof outline reaches both corners`,
      outline.length && Math.abs(Math.min(...outline) - lo) < 0.05
        && Math.abs(Math.max(...outline) - hi) < 0.05,
      `outline u ${Math.min(...outline).toFixed(2)}..${Math.max(...outline).toFixed(2)}, roof u ${
        lo.toFixed(2)}..${hi.toFixed(2)}`);
  });
}

console.log(`fascia end harness: ${passed} checks passed, ${failures.length} failed`);
if (failures.length) {
  failures.forEach(line => console.log(`  ✘ ${line}`));
  process.exit(1);
}
