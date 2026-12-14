#!/usr/bin/env node
// THE OFFICE'S STAIR NUMBERS, OFFLINE (Movie, 25 Oct: "is stair limitations
// set up in STANDARDS, we should allow that to change too in STANDARDS").
// stair-geometry.js keeps the defaults -- MAX RISER 7 7/8", MIN RISER 6",
// TREAD RUN 10", MIN WIDTH 36", MIN HEADROOM 6'-10" -- clamps what a
// package hands it, and lays every stair out by what it was handed.
//
// Run: node proto/stair-standards-harness.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
require('./harness-args.js').noFlags();

const ROOT = path.join(__dirname, '..');
const load = (active) => {
  const ctx = { window: active ? { DraftProfileManager: { getActive: () => ({ content: { model: { stairStandards: active } } }) } } : {}, Math, Number, Object };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'stair-geometry.js'), 'utf8'), ctx, { filename: 'stair-geometry.js' });
  return ctx.window.DraftStairGeometry;
};
let failed = 0, passed = 0;
const check = (ok, what) => { if (ok) passed += 1; else { failed += 1; console.log(`  FAIL  ${what}`); } };
const near = (a, b) => Math.abs(a - b) < 1e-9;

// THE DEFAULTS, with no package at all.
let SG = load(null);
const d = SG.stairStandards();
check(d.maxRiserIn === 7.875 && d.minRiserIn === 6 && d.treadRunIn === 10.5 && d.minWidthIn === 36 && d.headroomIn === 82,
  'no package: 7 7/8", 6", 10 1/2", 36", 6\'-10"');
check(SG.STAIR_MAX_RISER_IN === 7.875 && SG.STAIR_TREAD_RUN_IN === 10.5 && SG.STAIR_MIN_WIDTH_IN === 36, 'the exported numbers are the defaults');
check(SG.stairLayout(9.5).risers === 15, 'a 9\'-6" rise: 15 risers under 7 7/8"');
// CLAMPED, AND THE LEAST NEVER ABOVE THE MOST.
const n = SG.normaliseStairStandards({ maxRiserIn: 30, minRiserIn: 20, treadRunIn: 'x', minWidthIn: 10, headroomIn: -1 });
check(n.maxRiserIn === 7.875, 'a 30" riser comes down to the code\'s 7 7/8" (NBC 9.8.4.1., 200 mm)');
check(n.minRiserIn === 7.875, 'the least comes down to the most');
check(n.treadRunIn === 10.5 && n.headroomIn === 82, 'nonsense keeps the default');
check(n.minWidthIn === 34, 'a 10" stair comes up to the code\'s 34" (NBC 9.8.2.1., 860 mm)');
// THE CODE'S SPANS (jb, 14 Dec 2026: "so that we will comply with it").
const c = SG.normaliseStairStandards({ minRiserIn: 3, treadRunIn: 20, headroomIn: 72, handrailIn: 48, guardIn: 30, guardHighIn: 40, maxFlightIn: 200 });
check(c.minRiserIn === 4.9375, 'MIN RISER may go under 6" but not under the code\'s 4 15/16" (125 mm)');
check(c.treadRunIn === 13.9375, 'a 20" run comes down to the code\'s 13 15/16" (355 mm)');
check(c.headroomIn === 72, 'headroom under the code\'s 6\'-4 7/8" is allowed (jb: the user addresses it)');
check(SG.normaliseStairStandards({ headroomIn: 60 }).headroomIn === 72 && SG.STAIR_CODE_WARN_LEAST.headroomIn === 76.875, 'headroom keeps the old 6\'-0" floor; the code\'s 1 950 mm is a warning');
check(c.handrailIn === 42 && c.guardIn === 35.4375 && c.guardHighIn === 42.125, 'handrail 34 1/16"-42", guard 35 7/16" and 42 1/8"');
check(c.maxFlightIn === 145.625, 'one flight no taller than 12\'-1 5/8" (3.7 m)');
const r = SG.normaliseStairStandards(null);
check(r.handrailIn === 36 && r.guardIn === 36 && r.guardHighIn === 42.125 && r.maxFlightIn === 145.625, 'the rail defaults: 36", 36", 42 1/8", 12\'-1 5/8"');
// FROM THE PACKAGE: the office's numbers lay the stair out.
SG = load({ maxRiserIn: 7.5, minRiserIn: 6.5, treadRunIn: 11, minWidthIn: 40 });
check(SG.STAIR_MAX_RISER_IN === 7.5 && SG.STAIR_TREAD_RUN_IN === 11 && SG.STAIR_MIN_WIDTH_IN === 40, 'the package\'s numbers are read');
const lay = SG.stairLayout(9.5);
check(lay.risers === Math.ceil(114 / 7.5), 'the risers by its 7 1/2" most');
check(near(lay.runFt, (lay.risers - 1) * 11 / 12), 'the run by its 11" tread');
const range = SG.stairRiserRange(9.5);
check(range.most === Math.floor(114 / 6.5), 'the most risers by its 6 1/2" least');
// HANDED ITS OWN: useStairStandards wins over the package.
SG.useStairStandards({ maxRiserIn: 7.5 });
check(SG.STAIR_MAX_RISER_IN === 7.5 && SG.STAIR_TREAD_RUN_IN === 10.5, 'useStairStandards replaces the whole set');

console.log(`stair standards: ${passed} checks, ${failed} failed`);
process.exit(failed ? 1 : 0);
