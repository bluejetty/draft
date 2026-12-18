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
const { buildDrawing, buildCompiled } = require('./suite-planner-fixture.js');

global.window = global;
['wall-types.js', 'geometry-2d.js', 'drawing-format.js', 'hologram.js', 'elevators.js', 'suites/suite-plan.js']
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

// ── STAGE 2: SLIDING ───────────────────────────────────────────────────────
//
// "select 1 suite and move it away from another suite or ... click all the
// suites that are 'joined' so they can slide all of them back and forth";
// "if he places it within 1 or 2 feet of another suite it would 'click them
// together' (and NEVER overlap suite)".
const shell = SP.shellBoxes(saved, [3, 5]);
const range = (pieces, ids, axis) => SP.slideRange(pieces, shell, ids, axis);
const fmtR = r => `${r.lo.toFixed(4)} .. ${r.hi.toFixed(4)}`;
check('a suite slides along its ICF front: 1BD along x, and the turned, mirrored 2BD along x too',
  piece('h1', 3).axis.x === 1 && piece('h1', 3).axis.z === 0 && piece('h4', 5).axis.x === 1 && piece('h4', 5).axis.z === 0,
  `${JSON.stringify(piece('h1', 3).axis)} ${JSON.stringify(piece('h4', 5).axis)}`);
{
  const r = range(plan.pieces, ['h1'], piece('h1', 3).axis);
  check('h1 (10..36) can go back to the end wall\'s inside face (0.9375) and on to h2 (40): -9.0625 .. 4, exactly face to face',
    close(r.lo, -9.0625, 1e-6) && close(r.hi, 4, 1e-6), fmtR(r));
}
{
  const r = range(plan.pieces, ['h3'], piece('h3', 3).axis);
  check('h3 can come out from under its stacked twin h2: back to h1 (-4), on to the far wall (53.0625)',
    close(r.lo, -4, 1e-6) && close(r.hi, 53.0625, 1e-6), fmtR(r));
}
{
  const r = range(plan.pieces, ['h4'], piece('h4', 5).axis);
  check('the 2BD upstairs has only the shell\'s end walls: -59.0625 .. 23.0625', close(r.lo, -59.0625, 1e-6) && close(r.hi, 23.0625, 1e-6), fmtR(r));
}
{
  const r = range(plan.pieces, ['h1', 'h2', 'h3'], piece('h1', 3).axis);
  check('the three 1BDs slid together: stopped only by the end walls, -9.0625 .. 53.0625',
    close(r.lo, -9.0625, 1e-6) && close(r.hi, 53.0625, 1e-6), fmtR(r));
}
{
  const into = buildDrawing();
  into.holograms[0].x = 0.5;   // h1 drawn half a foot into the end wall: 0.5..26.5
  const p = SP.read(into);
  const r = SP.slideRange(p.pieces, SP.shellBoxes(into, [3, 5]), ['h1'], p.pieces.find(q => q.id === 'h1').axis);
  check('a suite drawn a hair into the end wall: it cannot go deeper (lo 0), it can come out (hi 13.5)',
    close(r.lo, 0, 1e-6) && close(r.hi, 13.5, 1e-6), fmtR(r));
}
{
  // Stops at -9.0625 (the end wall) and 4 (h2). A slide leaving 2' or less
  // to either closes it; 2.08' (from 1.9) does not; past a stop is the stop.
  const r = { lo: -9.0625, hi: 4 };
  const ins = [3, 2.5, 2.01, 1.9, 9, -3, -7.2, -8, -20, 0.3];
  const want = [4, 4, 4, 1.9167, 4, -3, -9.0625, -9.0625, -9.0625, 0.2917];
  const got = ins.map(t => SP.settleSlide(t, r));
  check('within 2\' of a stop it clicks to it, never past it; otherwise it lands on the half inch',
    got.every((v, i) => close(v, want[i], 1e-3)), ins.map((t, i) => `${t}->${got[i].toFixed(4)}`).join(' '));
  check('the half inch exactly: 6.3 lands on 151/24', close(SP.settleSlide(6.3, { lo: -20, hi: 20 }), 151 / 24, 1e-9),
    SP.settleSlide(6.3, { lo: -20, hi: 20 }));
}
{
  check('h1 on its own is joined to nothing (4\' gap)', SP.joinedTo(plan.pieces, 'h1').join(',') === 'h1',
    SP.joinedTo(plan.pieces, 'h1').join(','));
  const moved = buildDrawing();
  SP.slideSuites(moved, ['h1'], { x: 1, z: 0 }, 3.75);   // a 3" gap left
  const p = SP.read(moved);
  const j = SP.joinedTo(p.pieces, 'h1').sort().join(',');
  check('slid to within 3" of h2, h1 is joined to h2 and its stacked twin h3', j === 'h1,h2,h3', j);
  check('the 2BD upstairs is never joined to suites on another floor', SP.joinedTo(p.pieces, 'h4').join(',') === 'h4', '');
}
{
  const d = buildDrawing();
  const before = SP.placesOf(d, ['h1', 'h4']);
  SP.slideSuites(d, ['h1', 'h4'], { x: 1, z: 0 }, 2.5);
  const h1 = d.holograms[0], h4 = d.holograms[3];
  const ok1 = h1.x === 12.5 && h1.z === 0 && h4.x === 62.5 && h4.z === 32;
  const p = SP.read(d);
  const ok2 = boxIs(p.pieces.find(q => q.id === 'h4').box, 62.5, 98.5, 32, 62);
  SP.putPlaces(d, before);
  check('a slide writes the hologram\'s x/z only (h1 10 -> 12.5; h4 60 -> 62.5, its box with it), and UNDO puts both back',
    ok1 && ok2 && JSON.stringify(d) === JSON.stringify(buildDrawing()), `${h1.x} ${h4.x}`);
}
{
  const d = buildDrawing();
  const removed = SP.removeSuites(d, ['h3']);
  const gone = d.holograms.length === 5 && !d.holograms.some(h => h.id === 'h3') && SP.read(d).stacked.length === 0;
  SP.restoreSuites(d, removed);
  check('REMOVE EXTRAS takes the stacked copy out (no stack left); UNDO puts it back in its place',
    gone && JSON.stringify(d) === JSON.stringify(buildDrawing()), removed.map(r => `${r.holo.id}@${r.index}`).join(','));
}

// ── AREAS ──────────────────────────────────────────────────────────────────
//
// "leave a space with no suite and then mark it 'nurse area' or 'lounge
// area' or 'office' etc." -- an ordinary MODEL note, so the drafter finds it
// on his plan.
{
  const d = buildDrawing();
  d.notes = [{ id: 4, anchor: { x: 1, y: 0, z: 1 }, text: { x: 5, y: 0, z: 5 }, levelId: 3, view: 'plan', body: 'DRAFTER NOTE', end: 'arrow' }];
  const a = SP.addArea(d, 5, { x: 30.123456789, z: 40 }, '  nurse   station ');
  check('an area is a note: the next id (5), on its floor\'s plan, no leader, its name in capitals',
    a && a.id === 5 && a.levelId === 5 && a.view === 'plan' && a.end === 'none' && a.body === 'NURSE STATION'
    && a.areaMark === true && a.text.x === 30.123457 && a.anchor.z === 40, JSON.stringify(a));
  // What MODEL reads it as: drawing-format.js's own note reader keeps it.
  const read = window.DraftDrawingFormat.notes(d.notes, new Set([8, 7, 5, 3, 1]));
  const kept = read.find(n => n.id === 5);
  check('MODEL\'s note reader keeps it: same place, floor, words, no leader, boxed',
    kept && kept.levelId === 5 && kept.body === 'NURSE STATION' && kept.end === 'none' && kept.fill === true && kept.outline === true
    && Math.abs(kept.text.x - 30.123457) < 1e-9, JSON.stringify(kept));
  const listed = SP.areasOf(d, [3, 5]);
  check('both floors\' notes are listed; only the area this program placed is its own to move',
    listed.length === 2 && listed.find(n => n.id === 4).mine === false && listed.find(n => n.id === 5).mine === true,
    JSON.stringify(listed));
  check('the drafter\'s own note cannot be moved, renamed or deleted from here',
    !SP.moveArea(d, 4, { x: 0, z: 0 }) && !SP.renameArea(d, 4, 'X') && !SP.deleteArea(d, 4) && d.notes.length === 2, '');
  SP.moveArea(d, 5, { x: 50, z: 20 });
  SP.renameArea(d, 5, 'lounge');
  const n5 = d.notes.find(n => n.id === 5);
  check('an area moves (anchor and words together) and renames',
    n5.text.x === 50 && n5.anchor.x === 50 && n5.text.z === 20 && n5.body === 'LOUNGE', JSON.stringify(n5));
  check('an empty name is no area', SP.addArea(d, 3, { x: 0, z: 0 }, '   ') === null && !SP.renameArea(d, 5, ' '), '');
  SP.deleteArea(d, 5);
  check('an area deletes, the drafter\'s note stays', d.notes.length === 1 && d.notes[0].id === 4, JSON.stringify(d.notes));
  check('a floor\'s notes elsewhere (another view, another floor) are not areas',
    SP.areasOf({ notes: [{ id: 1, anchor: { x: 0, z: 0 }, text: { x: 0, z: 0 }, levelId: 3, view: 'stair', body: 'X' },
      { id: 2, anchor: { x: 0, z: 0 }, text: { x: 0, z: 0 }, levelId: 1, view: 'plan', body: 'Y' }] }, [3, 5]).length === 0, '');
}

// ── TWO FLOORS: a two-storey suite, and an elevator brought in as one ─────
//
// jb: "that hologram will need to span 2 or more floors like the elevator".
{
  const d = buildDrawing();
  const two = JSON.parse(JSON.stringify(d.holograms[0].source));
  two.walls = two.walls.concat(two.walls.map((w, i) => ({ ...w, id: `up-${i}`, levelId: 5 })));
  d.holograms.push({ ...d.holograms[0], id: 'h7', name: 'TOWN', source: two, x: 70, z: 32, angleDeg: 180, flip: false, pivotX: 13, pivotZ: 15 });
  const p = SP.read(d);
  const pcs = p.pieces.filter(q => q.id === 'h7');
  check('a suite drawn on MAIN FL and 2ND FL is a piece on each, standing in the same place',
    pcs.map(q => q.levelId).sort().join(',') === '3,5' && boxIs(pcs[0].box, pcs[1].box.x0, pcs[1].box.x1, pcs[1].box.z0, pcs[1].box.z1),
    pcs.map(q => `${q.levelId}:${fmtBox(q.box)}`).join(' | '));
  const r = SP.slideRange(p.pieces, SP.shellBoxes(d, [3, 5]), ['h7'], pcs[0].axis);
  // Upstairs h4 stands 60..96 at the back; h7 (70..96 x 32..62 turned) sits
  // over it there and so slides from under it; downstairs nothing is at the back.
  check('slid, both floors are asked what is in the way', Number.isFinite(r.lo) && Number.isFinite(r.hi), fmtR(r));
}
{
  const d = buildDrawing();
  const lift = { version: 1, levels: d.levels.map(l => ({ ...l })), walls: [], suiteKind: 'commercial',
    elevators: [{ id: 'elevator-1', levelId: 3, at: { x: 0, z: 0 } }] };
  d.holograms.push({ id: 'h8', name: 'ELEVATOR', x: 100, z: 20, angleDeg: 0, pivotX: 0, pivotZ: 0, hidden: false, flip: false,
    mode: 'suite', source: lift, layer: 'HOLOGRAM' });
  const p = SP.read(d);
  const pcs = p.pieces.filter(q => q.id === 'h8');
  // The Sask Shines shaft: 6'-9" x 8'-0" outside, its middle at 100,20.
  check('an ELEVATOR brought in as a suite is a type on both floors it serves, its shaft 6\'-9" x 8\'-0" outside',
    pcs.map(q => q.levelId).sort().join(',') === '3,5' && pcs.every(q => boxIs(q.box, 96.625, 103.375, 16, 24))
    && p.types.some(t => t.type === 'ELEVATOR' && t.perLevel[3] === 1 && t.perLevel[5] === 1),
    pcs.map(q => `${q.levelId}:${fmtBox(q.box)}`).join(' | '));
  check('its walls are drawn on both floors, the door side in two pieces (5 blocks)', pcs.every(q => q.bodies.length === 5),
    pcs.map(q => q.bodies.length).join(','));
}

// ── OFF THE WALL ───────────────────────────────────────────────────────────
//
// jb, PHASE 2 in the planner: "this 1 BD sticks out a bit on the ext wall".
{
  check('the fixture as built: every suite on its wall', plan.offWall.length === 0, JSON.stringify(plan.offWall));
  const d = buildDrawing();
  d.holograms[0].z = 0.5;   // h1 pulled 6" out past the front wall
  const r = SP.read(d);
  const o = r.offWall.find(x => x.id === 'h1');
  check('a suite 6" off its wall is reported once, with the slide that lines it up (6" back)',
    r.offWall.length === 1 && o && close(o.dz, -0.5, 1e-6) && close(o.dx, 0, 1e-6) && close(o.inches, 6, 1e-6),
    JSON.stringify(r.offWall));
  SP.lineUp(d, o);
  check('LINE UP puts it back on the wall: z 0, nothing reported', d.holograms[0].z === 0 && SP.read(d).offWall.length === 0,
    `${d.holograms[0].z} ${JSON.stringify(SP.read(d).offWall)}`);
  const far = buildDrawing();
  far.holograms[0].z = 3;   // 3' off: a suite placed away from the wall on purpose
  check('a suite more than a foot from any wall is not called off its wall', SP.read(far).offWall.length === 0, '');
}

// ── PASTE, DROP, CHANGE TO ─────────────────────────────────────────────────
//
// "COPY and PASTE it in new location"; "drag a hologram from the side menu
// and drop it into the plan"; "change a suite from one type of hologram to a
// different kind" -- each put down lined up on the nearest exterior wall,
// in the nearest room, clicked to a neighbour within 2 ft.
{
  const boxOfId = (d, id, lv) => SP.read(d).pieces.find(p => p.id === id && p.levelId === lv)?.box;
  let d = buildDrawing();
  let r = SP.placeCopy(d, 'h1', 3, 3, { x: 85, z: 10 });
  check('a copy put down near the front wall stands on it, its middle where it was put: 72..98 x 0..30',
    r.ok && boxIs(boxOfId(d, r.id, 3), 72, 98, 0, 30), `${JSON.stringify(r)} ${fmtBox(boxOfId(d, r.id, 3))}`);
  check('the copy has its own id, from the drawing\'s counter; the file is the same suite\'s',
    r.id === 'hologram-1' && d.nextDrawingItemId === 2 && d.holograms.at(-1).source === d.holograms[0].source && d.holograms.at(-1).name === '1BD',
    `${r.id} ${d.nextDrawingItemId}`);
  d = buildDrawing();
  r = SP.placeCopy(d, 'h1', 3, 3, { x: 30, z: 50 });
  check('put down nearer the back wall, it turns about to face it: 17..43 x 32..62, turned 180',
    r.ok && boxIs(boxOfId(d, r.id, 3), 17, 43, 32, 62) && d.holograms.find(h => h.id === r.id).angleDeg === 180,
    `${fmtBox(boxOfId(d, r.id, 3))} ${d.holograms.find(h => h.id === r.id)?.angleDeg}`);
  d = buildDrawing();
  r = SP.placeCopy(d, 'h1', 3, 3, { x: 50, z: 12 });
  check('put down on top of h2 (40..66), it goes to the nearest room: against h2\'s far end, 66..92 -- never over it',
    r.ok && boxIs(boxOfId(d, r.id, 3), 66, 92, 0, 30), fmtBox(boxOfId(d, r.id, 3)));
  d = buildDrawing();
  r = SP.placeCopy(d, 'h1', 3, 3, { x: 38.5, z: 12 });
  check('put down within 2\' of a neighbour, it clicks to it: 37..63 would overlap; it lands against h2 or h1',
    r.ok && (() => { const b = boxOfId(d, r.id, 3); return b && (close(b.x1, 40) || close(b.x0, 66) || close(b.x0, 36)); })(),
    fmtBox(boxOfId(d, r.id, 3)));
  d = buildDrawing();
  r = SP.placeCopy(d, 'h1', 3, 5, { x: 20, z: 10 });
  check('pasted on the 2ND FL: it stands on the 2ND FL only (levelMap 3 -> 5), 7..33 x 0..30',
    r.ok && boxIs(boxOfId(d, r.id, 5), 7, 33, 0, 30) && !boxOfId(d, r.id, 3) && d.holograms.at(-1).levelMap['3'] === 5,
    `${fmtBox(boxOfId(d, r.id, 5))} ${JSON.stringify(d.holograms.at(-1).levelMap)}`);
  d = buildDrawing();
  const n = d.holograms.length;
  r = SP.placeCopy(d, 'h4', 5, 3, { x: 60, z: 80 });
  check('a copy that cannot be put where asked leaves nothing behind', d.holograms.length === n + (r.ok ? 1 : 0), JSON.stringify(r));
  // CHANGE TO
  d = buildDrawing();
  r = SP.changeType(d, 'h1', 'h4', 3);
  const h1 = SP.read(d).pieces.find(p => p.id === 'h1');
  check('h1 changed from 1BD to 2BD: the same id and floor, now 36\' wide, against h2 (4..40), not over it',
    r.ok && h1.type === '2BD' && h1.levelId === 3 && boxIs(h1.box, 4, 40, 0, 30) && r.before.name === '1BD',
    `${h1?.type} ${fmtBox(h1?.box)}`);
  const restored = buildDrawing();
  SP.changeType(restored, 'h1', 'h4', 3);
  const at = restored.holograms.findIndex(h => h.id === 'h1');
  restored.holograms[at] = r.before;
  check('UNDO is the old record put back', JSON.stringify(restored.holograms[at]) === JSON.stringify(buildDrawing().holograms[0]), '');
}

// ── FLIP ───────────────────────────────────────────────────────────────────
{
  const d = buildDrawing();
  const r = SP.flipSuite(d, 'h1', 3);
  const b = SP.read(d).pieces.find(p => p.id === 'h1' && p.levelId === 3).box;
  check('FLIP mirrors h1 side to side: flipped, still 10..36 on the front wall',
    r.ok && d.holograms[0].flip === true && boxIs(b, 10, 36, 0, 30), `${JSON.stringify(r)} ${fmtBox(b)}`);
  SP.putPlaces(d, [{ id: 'h1', ...r.before }]);
  check('UNDO of a FLIP is the record as it was', JSON.stringify(d.holograms[0]) === JSON.stringify(buildDrawing().holograms[0]), '');
}

// ── A COMPILED PLAN: BUILDINGS, AND THE SUITES INSIDE THEM ────────────────
//
// jb, 17 Dec 2026: "can we keep the multiple levels of holograms so the
// suites will also show up?", and PHASE 2 drawn as "a large square building
// with a T inside it" -- one suite's rectangle round the whole phase.
{
  const d = buildCompiled();
  const cp = SP.read(d);
  const piece = (id, lv) => cp.pieces.find(p => p.id === id && p.levelId === lv);
  check('the phases are BUILDINGS: PHASE1 holds 4 suites, PHASE2 3 (its h1 switched off inside it)',
    cp.buildings.map(b => `${b.name}:${b.suites}`).join(',') === 'PHASE1:4,PHASE2:3', JSON.stringify(cp.buildings));
  check('a building is not a suite type: no PHASE1 or PHASE2 in the menu, 1BD x5 and 2BD x2',
    cp.types.map(t => `${t.type}x${t.count}`).join(',') === '1BDx5,2BDx2', cp.types.map(t => `${t.type}x${t.count}`).join(','));
  check('a suite inside PHASE1 stands through both placements: P1/h1 at 270..300 x 10..36, marked nested',
    boxIs(piece('P1/h1', 3)?.box, 270, 300, 10, 36) && piece('P1/h1', 3).nested && piece('P1/h1', 3).inside === 'PHASE1',
    fmtBox(piece('P1/h1', 3)?.box));
  check('its levelMap still counts: P1/h4 on 2ND FL at 238..268 x 60..96',
    boxIs(piece('P1/h4', 5)?.box, 238, 268, 60, 96) && !piece('P1/h4', 3), fmtBox(piece('P1/h4', 5)?.box));
  check('a suite switched off inside its building is left out (P2/h1); a hidden one too (h5)',
    !cp.pieces.some(p => p.id === 'P2/h1' || p.id.endsWith('/h5')), cp.pieces.map(p => p.id).join(','));
  check('the buildings\' walls are shell: MAIN FL has both phases\' wall bodies',
    SP.shellBodies(d, 3).length === 2 * SP.shellBodies(buildDrawing(), 3).length, SP.shellBodies(d, 3).length);
  check('the floors come from the buildings: 2ND FL over MAIN FL',
    cp.storeys.map(s => s.name).join(',') === '2ND FL,MAIN FL', cp.storeys.map(s => s.name).join(','));
  check('a stack inside each building is still found', cp.stacked.length === 2, cp.stacked.length);
  check('the fit takes in the buildings\' walls (PHASE1\'s reach 300, PHASE2\'s 262)',
    cp.extents && close(cp.extents.x1, 300) && close(cp.extents.z1, 262), JSON.stringify(cp.extents));

  // Sliding one: written into the building's own copy, through its turn.
  const before = piece('P1/h1', 3);
  SP.slideSuites(d, ['P1/h1'], before.axis, 2);
  const after = SP.read(d).pieces.find(p => p.id === 'P1/h1' && p.levelId === 3);
  const inner = d.holograms[0].source.holograms[0];
  check('P1/h1 slid 2\' along its wall moves 2\' on the plan, written into PHASE1\'s copy; PHASE1 itself stays',
    close(after.box.x0 - before.box.x0, before.axis.x * 2) && close(after.box.z0 - before.box.z0, before.axis.z * 2)
      && close(Math.hypot(inner.x - 10, inner.z), 2) && d.holograms[0].x === 300,
    `${fmtBox(after.box)} inner ${inner.x},${inner.z}`);
  const places = SP.placesOf(buildCompiled(), ['P1/h1']);
  SP.putPlaces(d, places);
  check('UNDO of a nested slide puts the inside record back', JSON.stringify(d) === JSON.stringify(buildCompiled()), '');

  // A building flipped as well: the slide still goes the way it is dragged.
  const f = buildCompiled();
  Object.assign(f.holograms[0], { flip: true, angleDeg: 270 });
  const fb = SP.read(f).pieces.find(p => p.id === 'P1/h1' && p.levelId === 3);
  SP.slideSuites(f, ['P1/h1'], fb.axis, -3);
  const fa = SP.read(f).pieces.find(p => p.id === 'P1/h1' && p.levelId === 3);
  check('in a mirrored, turned building a slide of -3\' lands -3\' along its axis',
    close(fa.box.x0 - fb.box.x0, -3 * fb.axis.x) && close(fa.box.z0 - fb.box.z0, -3 * fb.axis.z), `${fmtBox(fb.box)} -> ${fmtBox(fa.box)}`);
}

// ── THE SAME TOOLS INSIDE A BUILDING ─────────────────────────────────────
//
// jb, 18 Dec 2026: "i can't move the suite to rest it outside the building
// ... and i can't seperate it from the exterior wall and move it to the
// other side and (autoflip it) to line up the ext walls". PHASE1 is turned
// 90 at x 300: its front wall is x 300, its back wall x 238.
{
  const pieceOf = (d, id, lv) => SP.read(d).pieces.find(p => p.id === id && p.levelId === lv);
  // FLIP inside PHASE1: mirrored, still on its wall, in PHASE1's copy.
  const f = buildCompiled();
  const fr = SP.flipSuite(f, 'P1/h1', 3);
  const fb = pieceOf(f, 'P1/h1', 3);
  check('FLIP of P1/h1: mirrored in PHASE1\'s copy, still 270..300 x 10..36',
    fr.ok && f.holograms[0].source.holograms[0].flip === true && boxIs(fb.box, 270, 300, 10, 36), `${JSON.stringify(fr)} ${fmtBox(fb && fb.box)}`);
  // PULLED LOOSE to the far side and let go: it turns to face PHASE1's back
  // wall and lines up on it (local z 32..62 is free on MAIN FL).
  const m = buildCompiled();
  SP.moveBy(m, 'P1/h1', { x: -35, z: 0 });
  const mr = SP.settle(m, 'P1/h1', 3, null, { turn: true, reachFt: 6 });
  const mb = pieceOf(m, 'P1/h1', 3);
  check('P1/h1 pulled loose to the far side lands on PHASE1\'s back wall, turned about: 238..268 x 10..36',
    mr.ok && boxIs(mb.box, 238, 268, 10, 36) && Number(m.holograms[0].source.holograms[0].angleDeg) === 180 && m.holograms[0].x === 300,
    `${JSON.stringify(mr)} ${fmtBox(mb && mb.box)} angle ${m.holograms[0].source.holograms[0].angleDeg}`);
  // Parked outside: just moved, nothing else.
  const k = buildCompiled();
  SP.moveBy(k, 'P1/h1', { x: 40, z: 0 });
  check('parked outside PHASE1: 40\' further out, still a suite of PHASE1', boxIs(pieceOf(k, 'P1/h1', 3).box, 310, 340, 10, 36), fmtBox(pieceOf(k, 'P1/h1', 3).box));
  // PASTE a PHASE1 suite into PHASE2 where its h1 is switched off: it goes
  // into PHASE2's copy, facing PHASE2 as it faced PHASE1, on the front wall.
  const c = buildCompiled();
  const cr = SP.placeCopy(c, 'P1/h1', 3, 3, { x: 23, z: 215 });
  const cb = cr.ok && pieceOf(c, cr.id, 3);
  check('PASTE of P1/h1 into PHASE2: a suite of PHASE2 on its front wall, 10..36 x 200..230',
    cr.ok && cr.id.startsWith('P2/') && c.holograms[1].source.holograms.length === 7 && boxIs(cb.box, 10, 36, 200, 230),
    `${JSON.stringify(cr)} ${fmtBox(cb && cb.box)}`);
  SP.removeHolo(c, cr.id);
  // (PHASE2's id counter stays moved on, as MODEL's does after an undo.)
  check('UNDO of that paste takes it back out of PHASE2', JSON.stringify(c.holograms[1].source.holograms) === JSON.stringify(buildCompiled().holograms[1].source.holograms), '');
  // CHANGE TO inside PHASE1: P1/h1 becomes a 2BD from PHASE2.
  const t = buildCompiled();
  const tr = SP.changeType(t, 'P1/h1', 'P2/h4', 3);
  const tb = tr.ok && pieceOf(t, 'P1/h1', 3);
  check('CHANGE P1/h1 to the 2BD: 36\' along PHASE1\'s front wall, against h2 (40..66 local)',
    tr.ok && tb.type === '2BD' && Math.abs((tb.box.z1 - tb.box.z0) - 36) < 0.05 && Math.abs(tb.box.x1 - 300) < 0.01 && tb.box.z1 <= 40.01,
    `${JSON.stringify(tr && tr.why)} ${fmtBox(tb && tb.box)}`);
  SP.replaceHolo(t, 'P1/h1', tr.before);
  check('UNDO puts the 1BD record back inside PHASE1', JSON.stringify(t) === JSON.stringify(buildCompiled()), '');
  // REMOVE EXTRAS inside PHASE2, and back.
  const r = buildCompiled();
  const removed = SP.removeSuites(r, ['P2/h3']);
  check('REMOVE EXTRAS takes P2/h3 out of PHASE2\'s copy', removed.length === 1 && !r.holograms[1].source.holograms.some(h => h.id === 'h3'), JSON.stringify(removed.map(x => x.in)));
  SP.restoreSuites(r, removed);
  check('and UNDO puts it back where it was', JSON.stringify(r) === JSON.stringify(buildCompiled()), '');
  // OFF ITS WALL inside PHASE1, and LINE UP.
  const o = buildCompiled();
  o.holograms[0].source.holograms[0].z = 0.5;
  const ow = SP.read(o).offWall.find(w => w.id === 'P1/h1');
  check('P1/h1 6" off PHASE1\'s front wall is found', ow && Math.abs(ow.inches - 6) < 0.01, JSON.stringify(ow));
  if (ow) SP.lineUp(o, ow);
  check('LINE UP puts it back on, in PHASE1\'s copy', o.holograms[0].source.holograms[0].z === 0, String(o.holograms[0].source.holograms[0].z));
}

// ── LOCKED ───────────────────────────────────────────────────────────────
//
// jb: "phase 1 is completed so we should have the ability to LOCK that phase
// one suites in so they can't be moved by the user".
{
  const d = buildCompiled();
  SP.setLocked(d, 'P1', true);
  const cp = SP.read(d);
  check('PHASE1 locked: every suite inside it reads locked (not by itself); PHASE2\'s do not',
    cp.pieces.filter(p => p.id.startsWith('P1/')).every(p => p.locked && !p.lockedOwn)
      && cp.pieces.filter(p => p.id.startsWith('P2/')).every(p => !p.locked)
      && cp.buildings[0].locked && !cp.buildings[0].lockedAbove, '');
  SP.setLocked(d, 'P1', false);
  check('unlocked, the flag is gone from the file (not left false)', !('locked' in d.holograms[0]), JSON.stringify(d.holograms[0].locked));
  const one = buildDrawing();
  SP.setLocked(one, 'h1', true);
  const p1 = SP.read(one).pieces.find(p => p.id === 'h1');
  check('a single suite locks by itself', p1.locked && p1.lockedOwn, '');
  const F = window.DraftDrawingFormat;
  const kept = F.holograms([{ ...one.holograms[0] }, { ...one.holograms[1] }]);
  check('MODEL keeps the lock when it opens the file (drawing-format holograms), and adds none',
    kept[0].locked === true && !('locked' in kept[1]), JSON.stringify(kept.map(h => h.locked)));
  const off = buildDrawing();
  off.holograms[0].z = 0.5;
  off.holograms[0].locked = true;
  check('a locked suite off its wall is not offered LINE UP', !SP.read(off).offWall.some(o => o.id === 'h1'), '');
}

const failed = CHECKS.filter(c => !c.ok);
failed.forEach(c => console.log(`FAIL  ${c.label}\n      got  ${c.got}`));
console.log(`\n${CHECKS.length - failed.length}/${CHECKS.length} checks passed`);
if (failed.length) process.exitCode = 1;
