#!/usr/bin/env node
// STOREY HEIGHTS FOLLOW THE WALLS (jb, 28 Nov 2026).
//
// Sections, elevations, the 3D viewer and the stairs stack each storey on
// the walls drawn on it, not on PROJECT's wall height; 8'-0" walls (the old
// wall-tool default) read as PROJECT, so saved houses draw as they did.
// Checks level-assembly.js storeyWallHeightFt, cut-view.js
// sectionLevelStack and stair-geometry.js stairDescent, on real fixtures.
const fs = require('fs');
const path = require('path');
const H = require('./harness-env.js');

const ROOT = path.join(__dirname, '..');
const win = H.loadDraftModules();
const LA = win.DraftLevelAssembly;
const CV = win.DraftCutView;
const SG = win.DraftStairGeometry;
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`);
  if (!ok) failed += 1;
};
const near = (a, b, tol = 1e-4) => Math.abs(a - b) < tol;
const PROJECT = LA.DEFAULT_WALL_TOP_FT;
const W = (x0, z0, x1, z1, top, more = {}) => ({ levelId: 3, view: 'plan', baseHeight: 0,
  start: { x: x0, z: z0 }, end: { x: x1, z: z1 }, topHeight: top, ...more });
const box = (top, more) => [W(0, 0, 40, 0, top, more), W(40, 0, 40, 30, top, more),
  W(40, 30, 0, 30, top, more), W(0, 30, 0, 0, top, more)];

// ── THE RULE ──────────────────────────────────────────────────────────────
check(near(LA.storeyWallHeightFt([], 3, PROJECT), PROJECT), 'no walls: PROJECT');
check(near(LA.storeyWallHeightFt(box(8), 3, PROJECT), PROJECT), "8'-0\" walls read as PROJECT");
check(near(LA.storeyWallHeightFt(box(9.5), 3, PROJECT), 9.5), 'walls all at 9\'-6": 9\'-6"');
check(near(LA.storeyWallHeightFt([...box(9.5), W(5, 5, 5, 20, 12)], 3, PROJECT), 9.5),
  'one tall inside wall does not lift the storey');
check(near(LA.storeyWallHeightFt([...box(9.5), W(5, 5, 35, 5, 3.5)], 3, PROJECT), 9.5),
  'a rail wall does not count');
check(near(LA.storeyWallHeightFt([...box(PROJECT), ...box(11, { body: 'garage' })], 3, PROJECT), PROJECT),
  "a garage's walls do not count");
check(near(LA.storeyWallHeightFt(box(9.5, { levelId: 5 }), 3, PROJECT), PROJECT),
  "another level's walls do not count");
check(near(LA.storeyWallHeightFt(box(9.5, { baseHeight: 2 }), 3, PROJECT), PROJECT),
  'walls on a raised base do not count');

// ── EVERY SAVED FIXTURE STACKS AS IT DID ─────────────────────────────────
// Stacked with the walls, and again with PROJECT's own number forced in:
// a fixture whose walls agree with PROJECT (or sit at the old 8'-0") must
// give the same storeys both ways.
const fixtures = fs.readdirSync(path.join(ROOT, 'proto')).filter(f => f.endsWith('.draft'));
let same = 0;
const stackOf = saved => {
  const st = CV.sectionLevelStack(H.buildEnv(win, saved));
  return st ? st.floors.map(l => [l.floorTop, l.wallTop]) : [];
};
fixtures.forEach(name => {
  const saved = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', name), 'utf8'));
  const walls = saved.walls || [];
  const forced = JSON.parse(JSON.stringify(saved));
  // PROJECT's answer: drop every storey wall back to the level's own height.
  forced.walls = walls.map(wall => {
    if ((wall.view || 'plan') !== 'plan' || !(Number(wall.topHeight) >= 7.9 && Number(wall.topHeight) <= 8.01)) return wall;
    return { ...wall, topHeight: LA.levelAssemblyFor(saved.levelAssemblies, wall.levelId).wallHeightFt };
  });
  const a = stackOf(saved), b = stackOf(forced);
  if (a.length === b.length && a.every((row, i) => near(row[0], b[i][0]) && near(row[1], b[i][1]))) same += 1;
  else console.log(`      ${name} moved`);
});
check(same === fixtures.length, `${same}/${fixtures.length} saved fixtures stack the same with 8'-0" walls`);

// ── WALLS TYPED TALLER LIFT THE FLOOR ABOVE, THE ROOF AND THE STAIR ───────
const house = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
const tall = JSON.parse(JSON.stringify(house));
const TALL = 9 + 1.125 / 12;
tall.walls.forEach(wall => {
  if (wall.levelId === 3 && (wall.view || 'plan') === 'plan') wall.topHeight = TALL;
});
const s0 = CV.sectionLevelStack(H.buildEnv(win, house));
const s1 = CV.sectionLevelStack(H.buildEnv(win, tall));
const main0 = s0.floors.find(l => l.id === 3), main1 = s1.floors.find(l => l.id === 3);
const up0 = s0.floors.find(l => l.id === 5), up1 = s1.floors.find(l => l.id === 5);
check(near(main1.wallTop - main1.floorTop, TALL), "MAIN FL stands 9'-1 1/8\" when its walls do");
check(near(up1.floorTop - up0.floorTop, 1), '2ND FL goes up the foot');
check(near(s1.bearing - s0.bearing, 1), 'and so does the roof');
check(near(s1.foundation.wallBottom, s0.foundation.wallBottom), 'the foundation does not move');

const levelsFor = d => ({
  floors: [{ id: 3, name: 'MAIN FL' }, { id: 5, name: '2ND FL' }],
  assemblyFor: id => LA.levelAssemblyFor(d.levelAssemblies, id),
  floorFtFor: id => LA.levelFloorFt(LA.levelAssemblyFor(d.levelAssemblies, id)),
  wallTopFtFor: (id, view) => LA.levelWallTopFt(d.walls, id, view),
  storeyFtFor: id => LA.storeyWallHeightFt(d.walls, id, LA.levelAssemblyFor(d.levelAssemblies, id).wallHeightFt),
});
const r0 = SG.stairDescent(5, levelsFor(house)).riseFt;
const r1 = SG.stairDescent(5, levelsFor(tall)).riseFt;
check(near(r1, up1.floorTop - main1.floorTop), 'the stair up rises exactly what the section stacks');
check(near(r1 - r0, 1), 'and is a foot taller');

// ── RAISING THE STOREY ON PROJECT TAKES THE 8'-0" PARTITIONS WITH IT ─────
// jb, 30 Nov 2026: MAIN FL from 8'-1 1/8" to 9'-1 1/8" moved the outside
// walls and left the hand-drawn inside ones at 8'-0".
{
  const NOW = 9 + 1.125 / 12;
  const walls = [W(0, 0, 40, 0, PROJECT, { id: 'ext' }), W(5, 5, 5, 20, 8, { id: 'int' }),
    W(5, 5, 20, 5, 3.5, { id: 'pony' }), W(10, 10, 10, 20, 12, { id: 'foyer' })];
  const out = LA.wallsFollowingHeights(walls, {}, { 3: { wallHeightFt: NOW } }) || walls;
  const top = id => out.find(w => w.id === id).topHeight;
  check(near(top('ext'), NOW), 'the outside wall on PROJECT follows');
  check(near(top('int'), NOW), "an 8'-0\" partition follows too");
  check(near(top('pony'), 3.5), 'a pony wall keeps its own height');
  check(near(top('foyer'), 12), 'a typed 12\' wall keeps its own height');
}

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
