#!/usr/bin/env node
// WHAT A COLUMN STANDS ON, AND WHEN TWO PADS ARE ONE POUR.
//
// Movie, 25 Sep, looking at a built foundation with its beam and teleposts
// drawn and nothing under them: "we have beam and columns, but no footing, we
// will need footings below the columns, please check the model.DC version i
// think it had them already 36\"x36\"x8\"dp".
//
// IT DID, AND THE TABLE NEVER CAME ACROSS. MODEL.dc.html:2460 carries
// COLUMN_FOOTINGS with a size and a schedule note per row; MODEL.html carries
// id+label pairs for the picker and nothing else. So the page hands
// render-2d.js `footing: null` for every pad -- the painter draws the 3"
// telepost and stops -- and passes a hard-coded `sizeIn: 6` for every pile,
// which is why a 12" pile and an 8" pile are the same circle on the plan.
//
// Run: node proto/pad-footing-harness.js
const MUTATE = require('./harness-args.js').mutationMode();
const path = require('path');
const ROOT = path.join(__dirname, '..');

// ── THE MUTANTS ───────────────────────────────────────────────────────────
//
// THE SUBJECT IS LOADED THROUGH harness-env.js NOW, and that is the only
// reason this table can exist. It was three require() calls into
// global.window, which node caches and a mutant cannot reach; the sandbox
// loader reads every module fresh and prefers DRAFT_HARNESS_SOURCE_OVERRIDES
// when the parent has written one. Nothing else about the checks moved, and
// all 35 pass either way -- measured before the table was written, so a row
// that goes red is the row and not the loader.
const MUTATIONS = [
  // MOVIE, 15 OCT: house beats garage wherever they overlap -- that is what
  // puts P3 under a room over a garage and leaves P2 at the garage's own
  // front. Asking the garage first marks the room's piles P2.
  ['the garage is asked before the house, so a room over one reads P2',
    'build-house.js',
    c => c.replace("    if (loops.some(body => body.garage !== true && inRing(body.points))) return 'P3';\n"
      + "    if (loops.some(body => body.garage === true && inRing(body.points))) return 'P2';",
      "    if (loops.some(body => body.garage === true && inRing(body.points))) return 'P2';\n"
      + "    if (loops.some(body => body.garage !== true && inRing(body.points))) return 'P3';")],
  ['a pile outside every body is marked as if it carried the house',
    'build-house.js',
    c => c.replace("    return 'P1';\n  };\n\n  // A pad column may carry its own size",
      "    return 'P3';\n  };\n\n  // A pad column may carry its own size")],
  // dc's rule, and the one the validator shares: an unknown id is a PAD.
  // Falling back to the last row instead hands a PILE, silently, to every
  // column whose footing id was typed wrong.
  ['an unknown footing falls back to the last row, not the pad', 'build-house.js',
    c => c.replace('COLUMN_FOOTINGS.find(footing => footing.id === id) || COLUMN_FOOTINGS[0];',
      'COLUMN_FOOTINGS.find(footing => footing.id === id)'
      + ' || COLUMN_FOOTINGS[COLUMN_FOOTINGS.length - 1];')],

  // A PILE'S SIZE IS ITS DIAMETER. A typed padIn on one is a second answer to
  // a settled question, and the guard against it is one negation.
  ['a pile takes a typed pad size', 'build-house.js',
    c => c.replace('    return !footing.pile && Number.isFinite(custom) && custom > 0',
      '    return Number.isFinite(custom) && custom > 0')],

  ['a negative typed size is drawn instead of ignored', 'build-house.js',
    c => c.replace('&& Number.isFinite(custom) && custom > 0',
      '&& Number.isFinite(custom)')],

  // THE ROW THE OUT-OF-ORDER FIXTURE EXISTS FOR, and the harness says so at
  // its own site: listed 0, 3.2, 6.4 every touching pair is ALSO adjacent in
  // the array, so a next-neighbour pass gives the same single group and this
  // mutant walks through. With the middle pad listed LAST it does not.
  ['only pads adjacent in the list are compared, not every pair',
    'build-house.js',
    c => c.replace('for (let j = i + 1; j < pads.length; j++) {',
      'for (let j = i + 1; j < Math.min(i + 2, pads.length); j++) {')],

  ['the join gap is not added, so only pads that already overlap pour as one',
    'build-house.js',
    c => c.replace('if (a.minX <= b.maxX + gap && b.minX <= a.maxX + gap',
      'if (a.minX <= b.maxX && b.minX <= a.maxX')],

  // A hair either side of a boundary is not where a drafter wants the answer
  // to flip, which is why the rule is "within" and a check sits exactly on it.
  ['the gap is exclusive, so edges exactly the gap apart form twice',
    'build-house.js',
    c => c.replace('        if (a.minX <= b.maxX + gap && b.minX <= a.maxX + gap',
      '        if (a.minX < b.maxX + gap && b.minX < a.maxX + gap')],

  // A pile is a hole, not concrete to pour a rectangle over.
  ['a pile is poured into a pad group', 'build-house.js',
    c => c.replace('(columns || []).filter(column => !footingFor(column?.footing).pile',
      '(columns || []).filter(column => (true)')],

  ['a column with no point is thrown at rather than skipped', 'build-house.js',
    c => c.replace('&& column?.point && Number.isFinite(column.point.x)',
      '&& Number.isFinite(column.point.x)')],
];

if (MUTATE) {
  const all = require('./mutant-subprocess.js').runMutations('pad-footing',
    MUTATIONS, { root: ROOT, harness: __filename });
  process.exit(all ? 0 : 1);
}

const { COLUMN_FOOTINGS, footingFor, padSizeIn, padGroups, padGroupLabel, pileMark } =
  require('./harness-env.js').loadDraftModules().DraftBuildHouse;

let failed = 0, ran = 0;
const check = (label, got, want) => {
  ran += 1;
  if (got === want) return;
  failed += 1;
  console.log(`  FAIL ${label}\n       got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};
const near = (label, got, want, tol = 1e-9) => {
  ran += 1;
  if (Math.abs(got - want) <= tol) return;
  failed += 1;
  console.log(`  FAIL ${label}\n       got ${got}, want ${want}`);
};
const pad = (x, z, footing = 'pad36', extra = {}) => ({ point: { x, z }, footing, ...extra });

// ── THE TABLE ──────────────────────────────────────────────────────────────
{
  check('the pad Movie named is 36 inches', footingFor('pad36').sizeIn, 36);
  check('and its schedule row says 8 inches deep',
    footingFor('pad36').note.includes('8" DP'), true);
  check('a pad is not a pile', footingFor('pad36').pile, undefined);
  // EVERY PILE ITS OWN DIAMETER. The live page hard-codes 6 for all of them,
  // so this is the check that says the table is being read at all.
  check('an 8 inch pile is 8', footingFor('pile8').sizeIn, 8);
  check('a 10 inch pile is 10', footingFor('pile10').sizeIn, 10);
  check('a 12 inch pile is 12', footingFor('pile12').sizeIn, 12);
  check('and none of them is 6', COLUMN_FOOTINGS.filter(f => f.pile)
    .every(f => f.sizeIn !== 6), true);
  check('a pile is flagged as one', footingFor('pile12').pile, true);
  // FIRST ROW IS THE FALLBACK, dc's rule: an id the table has never heard of
  // is a pad, not a crash and not a missing footing.
  check('an unknown footing falls back to the standard pad', footingFor('nope').id, 'pad36');
  check('and so does a missing one', footingFor(undefined).id, 'pad36');
}

// ── THE SIZE A PAD DRAWS AT ────────────────────────────────────────────────
{
  check('a pad takes its table size', padSizeIn(pad(0, 0)), 36);
  check('a typed override wins', padSizeIn(pad(0, 0, 'pad36', { padIn: 48 })), 48);
  check('a nonsense override does not', padSizeIn(pad(0, 0, 'pad36', { padIn: -4 })), 36);
  // A PILE HAS NO OVERRIDE: its size IS its diameter and the id says which, so
  // a padIn on one would be a second answer to a settled question.
  check('a pile ignores a typed pad size',
    padSizeIn(pad(0, 0, 'pile12', { padIn: 99 })), 12);
}

// ── WHEN TWO PADS ARE ONE POUR ─────────────────────────────────────────────
{
  check('two pads far apart are two footings', padGroups([pad(0, 0), pad(10, 0)]).length, 2);
  // 36" pads at 3'-2" centres leave 2" between their edges -- under the 6"
  // join gap, so forming two is more work than pouring the rectangle between.
  const joined = padGroups([pad(0, 0), pad(3.2, 0)]);
  check('two pads almost touching are one', joined.length, 1);
  near('and the pour spans both', joined[0].maxX - joined[0].minX, 6.2);
  check('which knows it holds two columns', joined[0].columns.length, 2);
  // EXACTLY AT THE GAP still joins: the rule is "within", and a hair either
  // side of a boundary is not where a drafter wants the answer to flip.
  check('edges exactly the gap apart still pour as one',
    padGroups([pad(0, 0), pad(3.5, 0)]).length, 1);
  check('a hair further apart do not',
    padGroups([pad(0, 0), pad(3.51, 0)]).length, 2);
}

// ── WHAT A POUR SAYS ON THE PLAN (jb, 12 Dec 2026) ─────────────────────────
// "why does it say COMBINED 36 x 36 pad? think it should just say TYP 36 X 36
// PAD". Two posts on one spot are one ordinary pad.
{
  check('one pad says its type', padGroupLabel(padGroups([pad(0, 0)])[0]), 'TYP 36×36 PAD');
  check('two posts on the same spot are still TYP',
    padGroupLabel(padGroups([pad(0, 0), pad(0, 0)])[0]), 'TYP 36×36 PAD');
  check('a hair off the same spot too',
    padGroupLabel(padGroups([pad(0, 0), pad(0.02, 0)])[0]), 'TYP 36×36 PAD');
  check('a 36 inside a 42 reads as the 42',
    padGroupLabel(padGroups([pad(0, 0), pad(0, 0, 'pad42')])[0]), 'MED 42×42 PAD');
  check('a real joined pour is COMBINED, sizes written like the table',
    padGroupLabel(padGroups([pad(0, 0), pad(3.2, 0)])[0]), 'COMBINED 74 3/8×36 PAD');
  check('a typed pad size names its size',
    padGroupLabel(padGroups([pad(0, 0, 'pad36', { padIn: 48 })])[0]), '48×48 PAD');
}

// ── UNION-FIND, NOT A PAIRWISE SWEEP ───────────────────────────────────────
//
// Three pads in a row where only the NEIGHBOURS touch are still one pour. A
// pairwise pass emits two overlapping rectangles for the same concrete, and
// the drawing shows a seam through a slab that has none.
{
  const chain = padGroups([pad(0, 0), pad(3.2, 0), pad(6.4, 0)]);
  check('a chain of touching pads is ONE footing', chain.length, 1);
  check('holding all three columns', chain[0].columns.length, 3);
  near('spanning end to end', chain[0].maxX - chain[0].minX, 9.4);
  check('the two ends alone would not have joined',
    padGroups([pad(0, 0), pad(6.4, 0)]).length, 2);
  // OUT OF ORDER IS THE CHECK THAT BITES, and the version above did not.
  // Listed 0, 3.2, 6.4 every touching pair is ALSO adjacent in the array, so a
  // rule that only ever compared each pad with the NEXT one produced exactly
  // the same single group and the mutant walked through. Measured: that
  // mutation changed no answer in 32 checks.
  //
  // Here the middle pad is listed LAST. 0 and 6.4 do not touch, so a
  // next-neighbour pass joins nothing at the front and leaves two groups;
  // union-find finds the chain through the pad that arrives after both.
  const outOfOrder = padGroups([pad(0, 0), pad(6.4, 0), pad(3.2, 0)]);
  check('a chain still pours as one when its middle is listed last',
    outOfOrder.length, 1);
  check('with all three in it', outOfOrder[0].columns.length, 3);
  near('and the same span as in order', outOfOrder[0].maxX - outOfOrder[0].minX, 9.4);
}

// ── PILES ARE NOT PADS ─────────────────────────────────────────────────────
//
// A pile is a hole, not a footing to pour a rectangle over, so it never joins
// a group and never draws one.
{
  check('a pile is left out of the pads',
    padGroups([pad(0, 0), pad(0.5, 0, 'pile12')]).length, 1);
  check('and a drawing of only piles has no pad groups at all',
    padGroups([pad(0, 0, 'pile12'), pad(1, 0, 'pile10')]).length, 0);
}

// ── THINGS THAT ARE NOT A COLUMN ───────────────────────────────────────────
{
  check('no columns is no groups', padGroups([]).length, 0);
  check('and neither is nothing', padGroups(null).length, 0);
  check('a column with no point is skipped rather than thrown at',
    padGroups([pad(0, 0), { footing: 'pad36' }]).length, 1);
  check('and so is one whose point is not numbers',
    padGroups([pad(0, 0), { point: { x: NaN, z: 0 }, footing: 'pad36' }]).length, 1);
}

// ── THE GAP IS A PARAMETER ─────────────────────────────────────────────────
//
// Zero turns joining off, which is the only way the checks above can be said
// to measure the gap rather than the fixture.
{
  check('a zero gap joins only what actually overlaps',
    padGroups([pad(0, 0), pad(3.2, 0)], { joinGapFt: 0 }).length, 2);
  check('a wide gap joins what a narrow one did not',
    padGroups([pad(0, 0), pad(10, 0)], { joinGapFt: 8 }).length, 1);
}

// ── WHICH PILE IS WHICH: P1, P2, P3 ───────────────────────────────────────
//
// Movie, 15 Oct: "anything under 'HOUSE' type outline for any storey will need
// P3, and thing under GARAGE will need P2, and the ext piles for roof and deck
// P1" -- said first the long way round, with the room over the garage and the
// transition at its front spelt out. The long version and the short one are
// the same rule, and these are the checks that say so.
{
  const rect = (x0, x1, z0, z1) => [{ x: x0, z: z0 }, { x: x1, z: z0 },
    { x: x1, z: z1 }, { x: x0, z: z1 }];
  const house = { points: rect(0, 30, 0, 20), garage: false };
  const garage = { points: rect(30, 50, 0, 20), garage: true };
  // THE ROOM OVER THE BACK HALF of the garage, on the storey above: a HOUSE
  // outline that overlaps a GARAGE one, which is the case the whole first
  // telling was about.
  const roomOver = { points: rect(30, 40, 0, 20), garage: false };
  const all = [house, garage, roomOver];

  check('a pile out in the open carries a deck or a roof', pileMark({ x: 60, z: 10 }, all), 'P1');
  check('and so does one with nothing over it at all', pileMark({ x: 10, z: 40 }, all), 'P1');
  check('a pile in the house is P3', pileMark({ x: 15, z: 10 }, all), 'P3');
  check('a pile under the garage alone is P2', pileMark({ x: 45, z: 10 }, all), 'P2');
  // HOUSE BEATS GARAGE WHERE THEY OVERLAP, which is the rule the transition is
  // made of: under the room it is P3, and at the front of the garage -- roof
  // over it and nothing else -- it goes back to P2. No branch says
  // "transition"; the house loop stopping IS the transition.
  check('under the room over the garage it is P3', pileMark({ x: 35, z: 10 }, all), 'P3');
  check('and the garage front in front of it is P2 again',
    pileMark({ x: 41, z: 10 }, all), 'P2');
  check('the storey the room is on makes no difference -- any storey counts',
    pileMark({ x: 35, z: 10 }, [garage, roomOver]), 'P3');

  // EDGES AND NONSENSE. A pile with no point cannot be under anything, and a
  // drawing with no outlines is every pile out in the open.
  check('no bodies at all is P1', pileMark({ x: 15, z: 10 }, []), 'P1');
  check('a point that is not numbers is P1', pileMark({ x: NaN, z: 0 }, all), 'P1');
  check('a missing point is P1', pileMark(null, all), 'P1');
  check('a loop of two points is not a body', pileMark({ x: 15, z: 10 },
    [{ points: [{ x: 0, z: 0 }, { x: 30, z: 20 }], garage: false }]), 'P1');
}

console.log(`\npad footings: ${ran} checks, ${failed} failed`);
process.exit(failed ? 1 : 0);
