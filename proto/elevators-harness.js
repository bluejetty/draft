#!/usr/bin/env node
// ELEVATORS (elevators.js, jb 17 Dec 2026): what one is and where it stands.
//
// "we can start with how the Sask Shines one is sizewise" -- 6'-2" x 7'-5"
// inside, 3 1/2" walls, the pit 14" down onto a 10" pad, 8" pit walls, the
// pad 2'-0" past them. Each check below is one of those numbers, or one of
// the rules that place the shaft on its floors.
//
// Run: node proto/elevators-harness.js
require('./harness-args.js').noFlags();
const path = require('path');

global.window = global;
require(path.join(__dirname, '..', 'elevators.js'));
const E = window.DraftElevators;

const CHECKS = [];
const check = (label, ok, got) => CHECKS.push({ label, ok: Boolean(ok), got });
const close = (a, b, tol = 1e-9) => Math.abs(a - b) < tol;
const boxOf = ring => {
  const xs = ring.map(p => p.x), zs = ring.map(p => p.z);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
};
const LEVELS = [
  { id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 27 },
  { id: 9, name: '3RD FL', elev: 18 }, { id: 5, name: '2ND FL', elev: 9 },
  { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 },
];
const base = { id: 'elevator-1', levelId: 3, at: { x: 10, z: 20 } };

// ── THE RECORD ─────────────────────────────────────────────────────────────
check('a fresh one is lean: id, floor, middle; the Sask Shines sizes are the defaults, not written',
  JSON.stringify(E.clean({ ...base, insideWIn: 74, insideDIn: 89, wallIn: 3.5, floors: 2, doorSide: 'front' }))
  === JSON.stringify(base), JSON.stringify(E.clean({ ...base, insideWIn: 74 })));
check('the defaults are Sask Shines: 74" x 89" inside, 3 1/2" walls, 14" pit, 10" pad, 8" pit walls, 2\'-0" of pad past them',
  E.DEFAULTS.insideWIn === 74 && E.DEFAULTS.insideDIn === 89 && E.DEFAULTS.wallIn === 3.5 && E.DEFAULTS.pitIn === 14
  && E.DEFAULTS.padIn === 10 && E.DEFAULTS.pitWallIn === 8 && E.DEFAULTS.padLipIn === 24, JSON.stringify(E.DEFAULTS));
check('out of range is held to its limits; the floors are whole; a bad side is the default',
  JSON.stringify(E.clean({ ...base, insideWIn: 9999, wallIn: 0, floors: 2.6, doorSide: 'up', turn: 7 }))
  === JSON.stringify({ ...base, turn: 3, floors: 3, insideWIn: 240, wallIn: 2 }), JSON.stringify(E.clean({ ...base, insideWIn: 9999, wallIn: 0, floors: 2.6, doorSide: 'up', turn: 7 })));
check('no id, no floor or no middle is no elevator; a floor the drawing has not got is dropped',
  E.clean({ levelId: 3, at: { x: 0, z: 0 } }) === null && E.clean({ id: 'a', at: { x: 0, z: 0 } }) === null
  && E.clean({ id: 'a', levelId: 3 }) === null && E.clean(base, { levelIds: new Set([1, 5]) }) === null
  && E.cleanList([base, base]).length === 1, '');

// ── THE FLOORS ─────────────────────────────────────────────────────────────
check('it serves its floor and the next one up: MAIN FL, 2ND FL', E.floorsOf(base, LEVELS).join(',') === '3,5', E.floorsOf(base, LEVELS).join(','));
check('three floors: MAIN, 2ND, 3RD -- never the ROOF or the SITE',
  E.floorsOf({ ...base, floors: 3 }, LEVELS).join(',') === '3,5,9' && E.floorsOf({ ...base, floors: 9 }, LEVELS).join(',') === '3,5,9',
  E.floorsOf({ ...base, floors: 9 }, LEVELS).join(','));
check('its pit is on the storey under its lowest floor (the FOUNDATION); none under the lowest storey',
  E.pitLevelOf(base, LEVELS) === 1 && E.pitLevelOf({ ...base, levelId: 1 }, LEVELS) === null, '');
check('what it is on each level: shaft on 3 and 5, pit on 1, nothing on the ROOF, the 3RD or the SITE',
  [3, 5, 1, 7, 9, 8].map(l => E.roleOn(base, l, LEVELS)).join(',') === 'shaft,shaft,pit,,,',
  [3, 5, 1, 7, 9, 8].map(l => E.roleOn(base, l, LEVELS)).join(','));
check('no pit drop, no pit drawn', E.roleOn({ ...base, pitIn: 0 }, 1, LEVELS) === null, '');

// ── ITS SHAPE ──────────────────────────────────────────────────────────────
{
  const o = boxOf(E.outside(base)), i = boxOf(E.inside(base));
  check('6\'-9" x 8\'-0" outside, 6\'-2" x 7\'-5" inside, round its middle',
    close(o.x1 - o.x0, 6.75) && close(o.z1 - o.z0, 8) && close(i.x1 - i.x0, 74 / 12) && close(i.z1 - i.z0, 89 / 12)
    && close((o.x0 + o.x1) / 2, 10) && close((o.z0 + o.z1) / 2, 20), JSON.stringify({ o, i }));
}
{
  const walls = E.wallBodies(base);
  // The front is -z at turn 0: its two pieces stand at z 16..16.29, the gap
  // between them the 42" door, centred.
  const front = walls.map(boxOf).filter(b => close(b.z0, 16));
  const gap = front.length === 2 ? Math.min(front[0].x1, front[1].x1) : null;
  const gap2 = front.length === 2 ? Math.max(front[0].x0, front[1].x0) : null;
  check('five wall blocks: the door wall in two, a 3\'-6" gap centred in it',
    walls.length === 5 && front.length === 2 && close(gap2 - gap, 3.5) && close((gap + gap2) / 2, 10), JSON.stringify(front));
}
{
  const wide = { ...base, doorWIn: 96 };
  const front = E.wallBodies(wide).map(boxOf).filter(b => close(b.z0, 16));
  check('a door wider than its wall is the wall: the front is a 3 1/2" stub at each corner',
    E.doorWIn(wide) === 74 && front.length === 2 && front.every(b => close(b.x1 - b.x0, 3.5 / 12)), JSON.stringify(front));
}
{
  // A quarter turn swaps the width and depth exactly, and carries the door:
  // at turn 1 the front (-q) faces +x... v = (-u.z, u.x) with u = (0,1) is (-1,0), so -v is +x.
  const t = { ...base, turn: 1 };
  const o = boxOf(E.outside(t));
  const [a, b] = E.doorAt(t);
  check('turned a quarter: 8\'-0" across x, 6\'-9" along z, the door now on the +x side',
    close(o.x1 - o.x0, 8) && close(o.z1 - o.z0, 6.75) && close(a.x, b.x) && close(a.x, 10 + 89 / 24), JSON.stringify({ o, a, b }));
  const four = boxOf(E.outside({ ...base, turn: 4 }));
  check('four quarter turns is no turn', JSON.stringify(four) === JSON.stringify(boxOf(E.outside(base))), '');
}
{
  const side = s => { const [a, b] = E.doorAt({ ...base, doorSide: s }); return `${((a.x + b.x) / 2 - 10).toFixed(3)},${((a.z + b.z) / 2 - 20).toFixed(3)}`; };
  check('the door on each side: FRONT -z, BACK +z, LEFT -x, RIGHT +x (unturned), on the inside face',
    side('front') === `0.000,${(-89 / 24).toFixed(3)}` && side('back') === `0.000,${(89 / 24).toFixed(3)}`
    && side('left') === `${(-74 / 24).toFixed(3)},0.000` && side('right') === `${(74 / 24).toFixed(3)},0.000`,
    ['front', 'back', 'left', 'right'].map(side).join(' '));
}
{
  const P = E.pitRings(base);
  const pad = boxOf(P.pad), pit = boxOf(P.pitOut);
  check('the pad is 11\'-6" across the width (2\' + 8" + 6\'-2" + 8" + 2\'), 12\'-9" along the depth',
    close(pad.x1 - pad.x0, 11.5) && close(pad.z1 - pad.z0, 12.75) && close(pit.x1 - pit.x0, 90 / 12), JSON.stringify(pad));
}
check('picked by its outside, a little reach round it, not past it',
  E.hit(base, { x: 13.3, z: 20 }) && !E.hit(base, { x: 13.5, z: 20 }) && E.hit(base, { x: 13.5, z: 20 }, 0.2), '');

// ── HOW IT IS WRITTEN ──────────────────────────────────────────────────────
check('sizes read the way a plan writes them', ['74', '89', '3.5', '42', '138'].map(v => E.inchesText(Number(v))).join(' | ')
  === '6\'-2" | 7\'-5" | 3 1/2" | 3\'-6" | 11\'-6"', ['74', '89', '3.5', '42', '138'].map(v => E.inchesText(Number(v))).join(' | '));
check('the pit says what Sask Shines says: 14" DROP, 10" DP PAD', E.pitWords(base).join(' / ') === 'ELEVATOR PIT / 14" DROP / 10" DP PAD',
  E.pitWords(base).join(' / '));

const failed = CHECKS.filter(c => !c.ok);
failed.forEach(c => console.log(`FAIL  ${c.label}\n      got  ${c.got}`));
console.log(`\n${CHECKS.length - failed.length}/${CHECKS.length} checks passed`);
if (failed.length) process.exitCode = 1;
