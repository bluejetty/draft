#!/usr/bin/env node
// THE SUITE PLANNER'S ARITHMETIC (suites/suite-plan.js, jb 17 Dec 2026).
//
// What the page draws and counts is only as right as this: which floors are
// shown and in what order, where each suite stands once its hologram
// placement (turn, mirror, slide, levelMap) is applied, how many of each type
// there are, which are the same suite twice, and that the shell's corners
// come out solid. The building is proto/suite-planner-fixture.js, whose
// header lists every number checked here.
//
// Run: node proto/suite-plan-harness.js
require('./harness-args.js').noFlags();
const path = require('path');
const { buildDrawing } = require('./suite-planner-fixture.js');

global.window = global;
['wall-types.js', 'geometry-2d.js', 'drawing-format.js', 'hologram.js', 'suites/suite-plan.js']
  .forEach(f => require(path.join(__dirname, '..', f)));
const SP = window.DraftSuitePlan;

const CHECKS = [];
const check = (label, ok, got) => CHECKS.push({ label, ok: Boolean(ok), got });
const close = (a, b, tol = 0.01) => Math.abs(a - b) < tol;
const boxIs = (box, x0, x1, z0, z1) => box && close(box.x0, x0) && close(box.x1, x1) && close(box.z0, z0) && close(box.z1, z1);
const fmtBox = b => (b ? `${b.x0.toFixed(2)}..${b.x1.toFixed(2)} x ${b.z0.toFixed(2)}..${b.z1.toFixed(2)}` : 'none');

const saved = buildDrawing();
const plan = SP.read(saved);

// ── THE FLOORS ─────────────────────────────────────────────────────────────
check('floors: 2ND FL on top, MAIN FL under it -- no SITE, ROOF or FOUNDATION',
  plan.storeys.map(s => s.name).join(',') === '2ND FL,MAIN FL', plan.storeys.map(s => s.name).join(','));
{
  const withSuiteOnFdn = buildDrawing();
  withSuiteOnFdn.holograms[0].levelMap = { 3: 1 };
  const names = SP.storeysOf(withSuiteOnFdn).map(s => s.name).join(',');
  check('a FOUNDATION with a suite on it is shown (a basement suite), at the bottom',
    names === '2ND FL,MAIN FL,FOUNDATION', names);
}

// ── WHERE THE SUITES STAND ─────────────────────────────────────────────────
const piece = (id, levelId) => plan.pieces.find(p => p.id === id && p.levelId === levelId);
check('h1 (1BD, slid 10\'): stands 10..36 x 0..30 on MAIN FL',
  boxIs(piece('h1', 3)?.box, 10, 36, 0, 30), fmtBox(piece('h1', 3)?.box));
check('h4 (2BD, mirrored, turned 180, levelMap 3->5): stands 60..96 x 32..62 on 2ND FL, not on MAIN FL',
  boxIs(piece('h4', 5)?.box, 60, 96, 32, 62) && !piece('h4', 3), fmtBox(piece('h4', 5)?.box));
check('a suite\'s size is its walls out to their outside faces: 1BD 26 x 30, 2BD 36 x 30',
  close(piece('h1', 3)?.widthFt, 26) && close(piece('h1', 3)?.depthFt, 30)
  && close(piece('h4', 5)?.widthFt, 36) && close(piece('h4', 5)?.depthFt, 30),
  `${piece('h1', 3)?.widthFt} x ${piece('h1', 3)?.depthFt}, ${piece('h4', 5)?.widthFt} x ${piece('h4', 5)?.depthFt}`);
check('the hidden suite (h5) and the blue hologram (h6) are not suites on the plan',
  !plan.pieces.some(p => p.id === 'h5' || p.id === 'h6'), plan.pieces.map(p => p.id).join(','));
{
  // Every wall body of h4 inside its rectangle: the mirror and the turn went
  // through the bodies too, not only the corners.
  const p = piece('h4', 5) || { bodies: [[{ x: NaN, z: NaN }]], box: { x0: 0, x1: 0, z0: 0, z1: 0 } };
  const inside = p.bodies.flat().every(q => q.x > p.box.x0 - 0.01 && q.x < p.box.x1 + 0.01 && q.z > p.box.z0 - 0.01 && q.z < p.box.z1 + 0.01);
  // Its ICF front, drawn along its own z = 0, ends up against the back wall
  // (z = 62) after the turn: the thickest body sits at the top of the box.
  const icf = p.bodies.find(poly => {
    const zs = poly.map(q => q.z);
    return close(Math.max(...zs) - Math.min(...zs), 0.9375) && Math.max(...poly.map(q => q.x)) - Math.min(...poly.map(q => q.x)) > 30;
  });
  check('h4\'s walls are drawn inside its rectangle, its ICF front against the back wall (z 61.06..62)',
    inside && icf && close(Math.min(...icf.map(q => q.z)), 61.0625) && close(Math.max(...icf.map(q => q.z)), 62),
    icf ? icf.map(q => `${q.x.toFixed(2)},${q.z.toFixed(2)}`).join(' ') : 'no icf body');
}

// ── THE COUNTS ─────────────────────────────────────────────────────────────
const t = name => plan.types.find(x => x.type === name);
check('1BD x3, all on MAIN FL (the stacked copy is in the file, so it counts)',
  t('1BD')?.count === 3 && t('1BD')?.perLevel[3] === 3 && !t('1BD')?.perLevel[5], JSON.stringify(t('1BD')));
check('2BD x1, on 2ND FL (the hidden one is not counted)',
  t('2BD')?.count === 1 && t('2BD')?.perLevel[5] === 1, JSON.stringify(t('2BD')));
check('types in name order', plan.types.map(x => x.type).join(',') === '1BD,2BD', plan.types.map(x => x.type).join(','));

// ── STACKED AND OVERLAPPING ────────────────────────────────────────────────
check('h2 and h3 found STACKED: one group, 1BD on MAIN FL, h2 kept first',
  plan.stacked.length === 1 && plan.stacked[0].type === '1BD' && plan.stacked[0].levelId === 3
  && plan.stacked[0].ids.join(',') === 'h2,h3', JSON.stringify(plan.stacked));
check('a stacked pair is not ALSO reported as an overlap; nothing else overlaps',
  plan.overlaps.length === 0, JSON.stringify(plan.overlaps));
{
  const moved = buildDrawing();
  moved.holograms[2].x = 50;   // h3 half over h2 now, not on it
  const r = SP.read(moved);
  check('a suite slid half over another: no longer STACKED, reported as an OVERLAP of 16 x 30',
    r.stacked.length === 0 && r.overlaps.length === 1 && close(r.overlaps[0].sqft, 16 * 30),
    `${JSON.stringify(r.stacked)} ${JSON.stringify(r.overlaps)}`);
}
{
  const touching = buildDrawing();
  touching.holograms[2].x = 66;   // h3 against h2's side, sharing a face line
  const r = SP.read(touching);
  check('two suites side by side, touching, are not an overlap', r.overlaps.length === 0, JSON.stringify(r.overlaps));
}

// ── THE SHELL ──────────────────────────────────────────────────────────────
{
  const bodies = SP.shellBodies(saved, 3);
  check('the shell on MAIN FL: 4 walls and 4 corner patches', bodies.length === 8, bodies.length);
  // The patch at the (0,0) corner fills 0..0.9375 both ways -- the square the
  // two bodies would otherwise leave open or overlap.
  const corner = bodies.slice(4).find(poly => poly.some(q => close(q.x, 0) && close(q.z, 0)));
  const xs = corner ? corner.map(q => q.x) : [], zs = corner ? corner.map(q => q.z) : [];
  check('the corner patch at 0,0 is the 11 1/4" square inside the corner',
    corner && close(Math.min(...xs), 0) && close(Math.max(...xs), 0.9375) && close(Math.min(...zs), 0) && close(Math.max(...zs), 0.9375),
    corner ? corner.map(q => `${q.x.toFixed(3)},${q.z.toFixed(3)}`).join(' ') : 'none');
}
check('the frame holds the shell and every suite on the floors shown: 0..120 x 0..62',
  boxIs(plan.extents, 0, 120, 0, 62), fmtBox(plan.extents));

// ── A LOCKED COPY ──────────────────────────────────────────────────────────
check('a locked copy is known as one (it cannot be planned)',
  SP.isLockedCopy({ format: 'rough-3d', version: 1, view: {}, pack: 'abc' }) && !SP.isLockedCopy(saved), '');

// ── READ ONLY ──────────────────────────────────────────────────────────────
check('reading a drawing changes nothing in it',
  JSON.stringify(saved) === JSON.stringify(buildDrawing()), '');

const failed = CHECKS.filter(c => !c.ok);
failed.forEach(c => console.log(`FAIL  ${c.label}\n      got  ${c.got}`));
console.log(`\n${CHECKS.length - failed.length}/${CHECKS.length} checks passed`);
if (failed.length) process.exitCode = 1;
