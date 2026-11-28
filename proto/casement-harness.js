#!/usr/bin/env node
// A WINDOW IS A SINGLE OR A DOUBLE CASEMENT, AND THE DOUBLE WEARS A MULLION.
//
// Movie, 22 Sep 2026, on the room over the garage:
//
//   "for windows over the garage lets put windows at 36" height can we also
//    make it 66" wide and put a seperation in the center"
//   "1 window, with 2 window panes"
//   "let make it a different window TYPE in WINDOW PROPERTIES"
//   "the first one SINGLE CASEMENT, this one DOUBLE CASEMENT"
//
// and, asked whether picking the type should resize the window it is picked
// on, both halves of the ruling in one breath:
//
//   "no size should stay the same (they can change it)"
//   "ya lets make that size default for that type"
//
// ── WHY THERE IS NO SECOND LIST TO DRIFT ─────────────────────────────────
//
// drawing-format.js owns the VOCABULARY -- what a stored record may say --
// because it validates every record every page reads, and its own rule
// forbids it reading anything off `window`. geometry-2d.js owns the SIZES,
// because that is where a placer asks what a window is.
//
// So the sizes are a TABLE KEYED BY the vocabulary rather than a list beside
// it. The two cannot disagree about which casements exist without this file
// going red, and there is no list for anyone to forget. That is the cheap
// version of what proto/window-head-harness.js has to do the expensive way,
// and the first check below is the whole of the price.
//
//   node proto/casement-harness.js
const MUTATE = require('./harness-args.js').mutationMode();

const fs = require('fs');
const path = require('path');
const E = require('./elevation-harness.js');

const ROOT = path.join(__dirname, '..');

// ── THE MUTANTS ───────────────────────────────────────────────────────────
//
// The subject is THREE files, which is this harness's whole argument: the
// vocabulary is drawing-format.js's, the sizes are geometry-2d.js's keyed by
// it, and the bar down the glass is cut-view.js's. A row in each says the
// seam between them is watched and not just described.
//
// WHAT CANNOT BE MUTATED FROM HERE, said rather than left to be discovered:
// premade-plans.js. It is loaded through node's own require() a few lines
// down -- it is not in harness-env.js's sandbox list -- so
// DRAFT_HARNESS_SOURCE_OVERRIDES never reaches it, and the six checks about
// what the design deals over the garage have no row. They are real checks
// with no mutant behind them, which is the same gap this table is closing
// elsewhere, one module further in.
const MUTATIONS = [
  // THE SEAM. The sizes are a table KEYED BY the vocabulary precisely so the
  // two cannot disagree about which casements exist without this going red.
  ['the vocabulary grows a casement the size table has never heard of',
    'drawing-format.js',
    c => c.replace("  const CASEMENT_TYPES = Object.freeze(['single', 'double', 'triple']);",
      "  const CASEMENT_TYPES = Object.freeze(['single', 'double', 'triple', 'quad']);")],

  ['a triple casement is not the 72 x 48 jb picked', 'geometry-2d.js',
    c => c.replace('    triple: Object.freeze({ widthFt: 72 / 12, heightFt: 48 / 12 }),',
      '    triple: Object.freeze({ widthFt: 66 / 12, heightFt: 48 / 12 }),')],

  ['a double casement is not the 66 inches he asked for', 'geometry-2d.js',
    c => c.replace('    double: Object.freeze({ widthFt: 66 / 12, heightFt: 36 / 12 }),',
      '    double: Object.freeze({ widthFt: 60 / 12, heightFt: 36 / 12 }),')],

  // SHORTER AND WIDER IS THE WHOLE SHAPE OF IT. Given a single's height a
  // double stops being a different unit and becomes a wide one.
  ['a double is as tall as a single, so the pair is no longer a shape',
    'geometry-2d.js',
    c => c.replace('    double: Object.freeze({ widthFt: 66 / 12, heightFt: 36 / 12 }),',
      '    double: Object.freeze({ widthFt: 66 / 12, heightFt: DEFAULT_WINDOW_HEIGHT_FT }),')],

  // A PLACER WITH NO SIZE PLACES NO WINDOW AT ALL, so an unknown casement has
  // to answer as a single rather than as undefined.
  ['an unknown casement answers with no size instead of a single',
    'geometry-2d.js',
    c => c.replace('  const casementSizeFt = kind => CASEMENT_SIZES_FT[kind] || CASEMENT_SIZES_FT.single;',
      '  const casementSizeFt = kind => CASEMENT_SIZES_FT[kind];')],

  ['a stored word that is not a casement is read straight through',
    'drawing-format.js',
    c => c.replace("          ? oneOf(opening?.casement, CASEMENT_TYPES, 'single') : null,",
      '          ? opening?.casement : null,')],

  // A `casement: 'single'` on every door in every file would be a key that
  // says nothing about the thing it is written on.
  ['a door is given a casement', 'drawing-format.js',
    c => c.replace("        casement: type === 'window'\n"
      + "          ? oneOf(opening?.casement, CASEMENT_TYPES, 'single') : null,",
      "        casement: oneOf(opening?.casement, CASEMENT_TYPES, 'single'),")],

  // THE POINT OF THE WHOLE RULING IS A BAR DOWN THE MIDDLE OF THE GLASS.
  // Everything above this row could be true with nothing drawn.
  ['the mullion is never drawn', 'cut-view.js',
    c => c.replace("            if (panes > 1 && ow > inset * 2 + bar * 1.5 * panes) {",
      '            if (false) {')],

  ['every window gets a mullion, double or not', 'cut-view.js',
    c => c.replace("            const panes = f.casement === 'triple' ? 3 : f.casement === 'double' ? 2 : 1;",
      '            const panes = 2;')],

  ['a triple is painted as a double', 'cut-view.js',
    c => c.replace("            const panes = f.casement === 'triple' ? 3 : f.casement === 'double' ? 2 : 1;",
      "            const panes = f.casement === 'single' ? 1 : 2;")],

  // THE PLAN, which is where jb found DOUBLE "not working" (27 Nov 2026).
  ['the plan never draws a mullion', 'render-2d.js',
    c => c.replace("      if (panes > 1 && glazeRun > frameAlong * (2 + 1.5 * panes)) {",
      '      if (false) {')],

  ['the plan draws a triple as a double', 'render-2d.js',
    c => c.replace("      const panes = opening.casement === 'triple' ? 3 : opening.casement === 'double' ? 2 : 1;",
      "      const panes = opening.casement === 'single' ? 1 : 2;")],

  ['a stored triple reads back as a single', 'drawing-format.js',
    c => c.replace("  const CASEMENT_TYPES = Object.freeze(['single', 'double', 'triple']);",
      "  const CASEMENT_TYPES = Object.freeze(['single', 'double']);")],

  // THE VERSION ROW BELONGS TO window-head-harness.js, which owns the same
  // line for a different argument. Both files check F.VERSION and both are
  // right to; mutating it twice would be one claim wearing two tables, which
  // is the shape this repo keeps taking back out.
];

if (MUTATE) {
  const all = require('./mutant-subprocess.js').runMutations('casement',
    MUTATIONS, { root: ROOT, harness: __filename });
  process.exit(all ? 0 : 1);
}

const win = E.loadDraftModules();
const G = win.DraftGeometry2D;
const F = win.DraftDrawingFormat;

let pass = 0;
const fails = [];
const eq = (label, got, want) => {
  if (String(got) === String(want)) { pass += 1; return; }
  fails.push(`${label} — got ${got}, want ${want}`);
};
const check = (label, ok, detail) => {
  if (ok) { pass += 1; return; }
  fails.push(detail ? `${label} — ${detail}` : label);
};
const inches = ft => `${(ft * 12).toFixed(2)}"`;

// ── THE TWO MODULES AGREE ON WHICH CASEMENTS EXIST ────────────────────────
eq('the vocabulary and the size table name the same casements',
  Object.keys(G.CASEMENT_SIZES_FT).sort().join(','),
  [...F.CASEMENT_TYPES].sort().join(','));
check('and there are actually some, rather than two empties agreeing',
  F.CASEMENT_TYPES.length >= 2, JSON.stringify(F.CASEMENT_TYPES));

// ── THE SIZES ARE THE ONES HE ASKED FOR ───────────────────────────────────
const dbl = G.CASEMENT_SIZES_FT.double;
eq('a double casement is 66 in wide', inches(dbl.widthFt), '66.00"');
eq('and 36 in tall', inches(dbl.heightFt), '36.00"');
const tpl = G.CASEMENT_SIZES_FT.triple;
eq('a triple casement is 72 in wide', inches(tpl.widthFt), '72.00"');
eq('and 48 in tall', inches(tpl.heightFt), '48.00"');
eq('the panes per casement', ['single', 'double', 'triple'].map(k => G.CASEMENT_PANES[k]).join(','), '1,2,3');

// AND THE SINGLE IS WHAT A WINDOW HAS ALWAYS BEEN, derived from this file's
// own defaults rather than typed again: 4'-0" wide, and 4'-2" tall because a
// 2'-6" sill under the 6'-8" head windows and doors used to share is 4'-2".
const sgl = G.CASEMENT_SIZES_FT.single;
eq('a single casement is the app-s own default window width',
  sgl.widthFt, G.DEFAULT_WINDOW_WIDTH_FT);
eq('and its height is the old sill-to-shared-head distance, not a new number',
  sgl.heightFt, G.DEFAULT_OPENING_HEAD_FT - G.DEFAULT_WINDOW_SILL_FT);
check('so a double is SHORTER and WIDER than a single, which is the whole shape of it',
  dbl.heightFt < sgl.heightFt && dbl.widthFt > sgl.widthFt,
  `double ${inches(dbl.widthFt)}x${inches(dbl.heightFt)}, single ${inches(sgl.widthFt)}x${inches(sgl.heightFt)}`);

// A PLACER WITH NO SIZE PLACES NOTHING, so an unknown casement answers as a
// single rather than as undefined.
check('an unknown casement still yields a size', Number(G.casementSizeFt('trouble')?.widthFt) > 0,
  JSON.stringify(G.casementSizeFt('trouble')));

// ── THE READER ────────────────────────────────────────────────────────────
const ids = new Set([3]);
const read = (over) => F.fenestrations([{
  id: 'f1', wallId: 'w1', levelId: 3, type: 'window', width: 4, offset: 5,
  sillHeight: 3, headHeight: 7, ...over,
}], ids)[0];

eq('a window with nothing stored reads as a single', read({}).casement, 'single');
eq('a stored double survives the read', read({ casement: 'double' }).casement, 'double');
eq('a stored triple survives the read', read({ casement: 'triple' }).casement, 'triple');
eq('and a word that is not a casement falls back rather than through',
  read({ casement: 'quad' }).casement, 'single');
// A DOOR HAS NO CASEMENT. A `casement: 'single'` on every door in every file
// would be a key that says nothing about the thing it is written on.
eq('a door carries none even when one is stored on it',
  String(read({ type: 'door', sillHeight: 0, casement: 'double' }).casement), 'null');
// NO VERSION BUMP, and that is load-bearing: the stored shape only GAINS an
// optional key. checkEnvelope reads an older version as 'invalid' rather than
// as something to upgrade, so a bump would refuse every existing file.
eq('the stored format version is unchanged by this type', F.VERSION, 1);

// ── THE DESIGN DEALS THEM OVER THE GARAGE ─────────────────────────────────
// loadDraftModules() runs its files in a vm sandbox and hands back THAT
// sandbox's window. premade-plans.js is not in its list, so it is loaded here
// in node's own realm -- pointed at the same window object, or it would attach
// its exports somewhere nothing else can see and read a DraftGeometry2D that
// is not the one checked above.
global.window = win;
require(path.join(ROOT, 'premade-plans.js'));
const plan = win.DraftPremadePlans.planFor('twoStorey-over');
const over = plan.overGarageOpenings.filter(o => o.type === 'window');
check('the room over the garage takes windows at all', over.length > 0, `${over.length}`);
check('and every one of them is a double casement',
  over.every(o => o.casement === 'double'),
  over.map(o => o.casement).join(', '));
check('at the type-s own size, read rather than typed',
  over.every(o => Math.abs(o.widthFt - dbl.widthFt) < 1e-9),
  over.map(o => inches(o.widthFt)).join(', '));
// THE HEAD DOES NOT MOVE. 21 Sep: the head is the datum, so a shorter unit
// hangs its sill lower rather than dropping its head.
check('heading at 7 ft like every other window in the design',
  over.every(o => Math.abs(o.headFt - G.DEFAULT_WINDOW_HEAD_FT) < 1e-9),
  over.map(o => o.headFt).join(', '));
check('with the sill DERIVED from that head and the height, not carried',
  over.every(o => Math.abs((o.headFt - o.sillFt) - dbl.heightFt) < 1e-9),
  over.map(o => `${inches(o.headFt - o.sillFt)} of glass`).join(', '));
// AND THE REST OF THE DESIGN IS UNTOUCHED, which is the half that keeps the
// rest honest: this was a new type, not a change to what a window is.
const upper = plan.upperOpenings.filter(o => o.type === 'window');
check('every other window in the design is still a single',
  upper.length > 0 && upper.every(o => o.casement === 'single'),
  `${upper.length} upper windows: ${[...new Set(upper.map(o => o.casement))].join(', ')}`);
check('and still the size it was',
  upper.every(o => Math.abs(o.widthFt - sgl.widthFt) < 1e-9),
  upper.map(o => inches(o.widthFt)).join(', '));

// ── AND THE PAINTER DRAWS THE MULLION ─────────────────────────────────────
//
// The point of the whole ruling is a bar down the middle of the glass, and
// everything above this could be true with nothing drawn. Measured by painting
// the SAME drawing twice -- every window single, then one of them flipped to a
// double -- because the difference between two paints is exactly the mullion
// and nothing else has to be identified.
{
  const file = path.join(ROOT, 'proto', 'repro-L-house.draft');
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const windows = (raw.fenestrations || []).filter(f => f.type === 'window');
  check('the fixture carries windows to flip', windows.length > 0, `${windows.length}`);

  // COUNTED BY SHAPE, NOT BY DIFFERENCE, and that was a correction. The first
  // version of this block measured the mullion as the DELTA between two
  // paints, which cannot tell "never draws one" from "draws one on every
  // window": both leave the delta at zero, and both then failed the same
  // check with the message "nothing was drawn at all". A failure that names
  // the wrong cause costs the next reading more than no check does.
  //
  // A mullion is the only stroke this painter emits as FOUR points forming two
  // short-separated verticals, so it can be counted outright. The all-single
  // paint below is what says that filter is clean: it must find none.
  const isMullion = st => {
    if (st.pts.length !== 4) return false;
    const seg = [[st.pts[0], st.pts[1]], [st.pts[2], st.pts[3]]];
    if (!seg.every(([a, b]) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) > 1)) return false;
    const apart = Math.abs(seg[0][0].x - seg[1][0].x);
    return apart > 0.5 && apart < 40;
  };
  const mullionsIn = saved => {
    const env = E.buildEnv(win, saved);
    return E.standardElevationCuts(env)
      .map(cut => E.paintElevation(win, env, cut).rawStrokes.filter(isMullion).length);
  };

  const allSingle = JSON.parse(JSON.stringify(raw));
  (allSingle.fenestrations || []).forEach(f => {
    if (f.type === 'window') f.casement = 'single';
  });
  const allDouble = JSON.parse(JSON.stringify(raw));
  (allDouble.fenestrations || []).forEach(f => {
    if (f.type === 'window') f.casement = 'double';
  });
  const oneDouble = JSON.parse(JSON.stringify(raw));
  oneDouble.fenestrations.find(f => f.type === 'window').casement = 'double';

  const none = mullionsIn(allSingle);
  const every = mullionsIn(allDouble);
  const one = mullionsIn(oneDouble);

  // THE THREE READINGS THAT SEPARATE THE THREE PAINTERS. A painter that draws
  // no mullion fails the second; one that bars every window fails the first;
  // one that bars the right windows passes all three, and nothing else does.
  check('a drawing of nothing but singles wears no mullion at all',
    none.every(n => n === 0), `per elevation: ${none.join(', ')}`);
  check('and a drawing of nothing but doubles wears plenty',
    every.reduce((a, b) => a + b, 0) > 0, `per elevation: ${every.join(', ')}`);
  check('and one double wears fewer than all of them do',
    one.reduce((a, b) => a + b, 0) > 0
    && one.reduce((a, b) => a + b, 0) < every.reduce((a, b) => a + b, 0),
    `one double: ${one.join(', ')}   all double: ${every.join(', ')}`);

  // ONE BAR PER DRAWING OF THE WINDOW, and a window is drawn more than once:
  // the flipped one shows on E1 AND E3, the opposite pair, because the
  // elevation painter does not cull a far wall's openings -- looking at the
  // back of the house you get the front wall's windows too. That is the
  // painter's existing behaviour and none of this ruling's business; what
  // matters is that each drawing gets ONE bar and never two.
  check('one double casement puts one mullion on each elevation that draws it',
    one.every(n => n === 0 || n === 1) && one.some(n => n === 1),
    `per elevation: ${one.join(', ')}`);
  check('and none on the elevations that do not',
    one.some(n => n === 0), `per elevation: ${one.join(', ')}`);

  // AND SAYING 'single' OUT LOUD IS THE SAME AS SAYING NOTHING, which is what
  // makes the default in the reader a description of every drawing made before
  // this type existed rather than a new opinion about them.
  const strokeCount = saved => {
    const env = E.buildEnv(win, saved);
    return E.standardElevationCuts(env)
      .reduce((n, cut) => n + E.paintElevation(win, env, cut).rawStrokes.length, 0);
  };
  eq('a window stored as single draws the same as one storing nothing',
    strokeCount(allSingle), strokeCount(raw));

  // A TRIPLE WEARS TWO BARS WHERE A DOUBLE WEARS ONE (jb, 27 Nov 2026).
  const allTriple = JSON.parse(JSON.stringify(raw));
  (allTriple.fenestrations || []).forEach(f => {
    if (f.type === 'window') f.casement = 'triple';
  });
  const three = mullionsIn(allTriple);
  check('a drawing of nothing but triples wears two bars for every double\'s one',
    three.every((n, i) => n === 2 * every[i]) && three.some(n => n > 0),
    `triples: ${three.join(', ')}   doubles: ${every.join(', ')}`);
}

// ── FRAME, MULLION AND DOOR COLOURS ON THE ELEVATION (jb, 28 Nov 2026) ──
//
// MAIN WINDOWS / MAIN DOORS (drawing.openingLook) paint the frame band, the
// mullions and a door's leaf in their colours where the elevation wears its
// finishes -- and the line work is the same with or without them.
{
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-L-house.draft'), 'utf8'));
  (raw.fenestrations || []).forEach(f => { if (f.type === 'window') f.casement = 'double'; });
  const looked = JSON.parse(JSON.stringify(raw));
  looked.openingLook = { window: { frameColor: '#26282a', mullionColor: '#5b4a3a' }, door: { slabColor: '#8a2a2a' } };
  const inks = (saved, finishes) => {
    const env = E.buildEnv(win, saved);
    const seen = new Set();
    E.standardElevationCuts(env).forEach(cut => {
      (E.paintElevation(win, env, cut, { finishes }).fills || []).forEach(f => seen.add(String(f.ink).toLowerCase()));
    });
    return seen;
  };
  const on = inks(looked, true);
  check('MAIN WINDOWS frame colour fills the frame band', on.has('#26282a'), [...on].join(' '));
  check('and the mullion its own colour', on.has('#5b4a3a'), [...on].join(' '));
  const doors = (raw.fenestrations || []).filter(f => f.type === 'door' && !f.garage).length;
  check('and MAIN DOORS colour fills a door', doors === 0 || on.has('#8a2a2a'), `${doors} doors; ${[...on].join(' ')}`);
  const off = inks(looked, false);
  check('a construction elevation (no finishes) wears none of them',
    !off.has('#26282a') && !off.has('#5b4a3a') && !off.has('#8a2a2a'), [...off].join(' '));
  const strokes = saved => {
    const env = E.buildEnv(win, saved);
    return E.standardElevationCuts(env).reduce((n, cut) => n + E.paintElevation(win, env, cut).rawStrokes.length, 0);
  };
  eq('colours change no line work', strokes(looked), strokes(raw));
}

// ── AND THE PLAN DRAWS THEM TOO ───────────────────────────────────────────
//
// jb, 27 Nov 2026: "the DOUBLE option isn't working". The elevation had its
// bar from the start, but the plan drew every window alike, so on a plan
// DOUBLE changed nothing anyone could see. A mullion on plan is the only
// FILLED quad drawOpening2D adds for a window, so fills are what is counted.
{
  const R = win.DraftRender2D;
  const wall = { id: 'w', start: { x: 0, y: 0, z: 0 }, end: { x: 20, y: 0, z: 0 },
    wallType: 'stud_2x6', refLine: 'left', baseHeight: 0, topHeight: 8 };
  const fillsFor = casement => {
    const opening = { id: 'o', wallId: 'w', type: 'window', width: 6, offset: 7,
      sillHeight: 3, headHeight: 7, casement };
    const geometry = G.openingGeometry(opening, wall, { walls: [wall], thicknessFt: () => 6.5 / 12 });
    let fills = 0;
    const noop = () => {};
    const ctx = new Proxy({ fill: () => { fills += 1; }, globalAlpha: 1 }, {
      get: (t, k) => (k in t ? t[k] : noop),
      set: (t, k, v) => { t[k] = v; return true; },
    });
    R.drawOpening2D(ctx, p => ({ x: p.x * 20, y: p.z * 20 }), opening, { geometry }, { isPrinting: true });
    return fills;
  };
  const base = fillsFor('single');
  check('the plan can draw a window at all', base > 0, `${base}`);
  eq('a double on plan adds one mullion', fillsFor('double') - base, 1);
  eq('a triple on plan adds two', fillsFor('triple') - base, 2);
}

console.log(`casement harness: ${pass} checks passed, ${fails.length} failed`);
fails.forEach(line => console.log('  ✘ ' + line));
process.exitCode = fails.length ? 1 : 0;
