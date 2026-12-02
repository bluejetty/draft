// A GABLE-END WALL THE CUT SLICES CLIMBS TO THE ROOF (jb, 2 Dec 2026).
//
// TIMBER S4, a section running with the ridge: "at the back you should see a
// gable wall extend up from 2nd floor wall and ... fascia at top". The walls
// the cut slices all stopped at their plate, leaving sky between the plate
// and the roof over each gable end. Now a wall under a gable edge goes on up
// to the underside of the roof's top chord; the roof's own overhang (6") and
// fascia (5 1/2") stay the roof's.
const { test, expect } = require('@playwright/test');

const P = (x, z) => ({ x, y: 0, z });
const wall = (id, a, b, levelId, view) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8 });
const ring = (prefix, levelId, view) => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => wall(`${prefix}-${i}`, a, c[(i + 1) % 4], levelId, view));
};
// Ridge along x: eaves front and back, gables at x = 0 and x = -30, 6" all round.
const ROOF = { id: 'r', levelId: 7, points: [P(0.5, 0.5), P(-30.5, 0.5), P(-30.5, -20.5), P(0.5, -20.5)],
  edges: ['eave', 'gable', 'eave', 'gable'], overhang: 0.5, edgeOverhang: [0.5, 0.5, 0.5, 0.5], pitch: 8, fascia: 5.5 };
const FILE = (roof = ROOF) => ({
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true }, { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation')],
  fenestrations: [], fixtures: [],
  lines: [], outlines: [], groups: [], roofs: [roof], dimensions: [], cuts: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [{ id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521,
    points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] }],
});
const WITH_RIDGE = { id: 9, name: 'S9', startPt: { x: -34, z: -7 }, endPt: { x: 4, z: -7 }, dirVec: { x: 0, z: -1 }, levelId: 3 };
const ACROSS = { id: 9, name: 'S9', startPt: { x: -12, z: 4 }, endPt: { x: -12, z: -24 }, dirVec: { x: 1, z: 0 }, levelId: 3 };

const gables = (page, saved, cut) => page.evaluate(({ s, cut }) => {
  const env = window.DraftCutViewEnv.buildCutViewEnv(s, s.levels);
  const canvas = document.createElement('canvas');
  canvas.width = 1600; canvas.height = 1000;
  window.DraftCutView.drawCutView(env, canvas.getContext('2d'), 1600, 1000, cut, { pxPerFt: 40 });
  return JSON.parse(canvas.getAttribute('data-section-gable-walls') || 'null');
}, { s: saved, cut });

test.beforeEach(async ({ page }) => {
  await page.goto('/MODEL.html');
  await page.waitForFunction(() => window.DraftCutView && window.DraftCutViewEnv);
});

test('a cut with the ridge: both gable-end walls climb to the roof', async ({ page }) => {
  const got = await gables(page, FILE(), WITH_RIDGE);
  expect(got.map(g => g.id).sort()).toEqual(['m-1', 'm-3']);
  // 3 ft in from the eave at 8/12 is about 2 ft of roof over the plate.
  got.forEach(g => expect(g.top - g.plate).toBeGreaterThan(1.5));
  expect(got[0].top).toBeCloseTo(got[1].top, 3);
});

test('a cut across the ridge slices only eave walls: none climb', async ({ page }) => {
  expect(await gables(page, FILE(), ACROSS)).toEqual([]);
});

test('a gable wall switched off (GABLE WALL OFF) does not climb', async ({ page }) => {
  const got = await gables(page, FILE({ ...ROOF, edgeOpen: [false, true, false, false] }), WITH_RIDGE);
  expect(got.map(g => g.id)).toEqual(['m-3']);
});
