// A FRIDGE JUST BEHIND A PARTITION (jb, 2 Dec 2026, TIMBER S4).
//
// "the refrig is showing through this section". The fridge stood on a wall
// running away from the cut, its near end an inch behind the centre of a
// short partition across its front. The sight test let a wall that close
// through -- its slack was a fiftieth of the sight line, 2" at 8 ft -- so
// the fridge was drawn whole. Now a wall 1/8" or more in front hides it.
const { test, expect } = require('@playwright/test');

const P = (x, z) => ({ x, y: 0, z });
const wall = (id, a, b, levelId, view, more = {}) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'center', ...more });
const ring = (prefix, levelId, view) => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => wall(`${prefix}-${i}`, a, c[(i + 1) % 4], levelId, view));
};
const FILE = (extra = []) => ({
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true }, { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation'),
    // A wall running away from the cut, the fridge on its +x side.
    wall('side', P(-20, -10.12), P(-20, -19), 3, 'plan'), ...extra],
  fenestrations: [], lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  fixtures: [{ id: 'fridge', wallId: 'side', levelId: 3, view: 'plan', kind: 'fridge30', offset: 1.29, width: 2.5, depth: 2, side: 1 }],
  floors: [{ id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521,
    points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] }],
});
// Across the house at z = -2.5, looking back.
const CUT = { id: 4, name: 'S4', startPt: { x: -34, z: -2.5 }, endPt: { x: 4, z: -2.5 }, dirVec: { x: 0, z: 1 }, levelId: 3 };
// TIMBER's partition: across the fridge's front, its centre 0.04 ft nearer.
const PARTITION = wall('part', P(-20, -10.12), P(-17.5, -10.12), 3, 'plan', { wallType: 'stud_2x4' });

const fixtures = (page, saved) => page.evaluate(({ s, cut }) => {
  const env = window.DraftCutViewEnv.buildCutViewEnv(s, s.levels);
  const canvas = document.createElement('canvas');
  canvas.width = 1600; canvas.height = 1000;
  window.DraftCutView.drawCutView(env, canvas.getContext('2d'), 1600, 1000, cut, { pxPerFt: 40 });
  return JSON.parse(canvas.getAttribute('data-section-fixtures') || 'null');
}, { s: saved, cut: CUT });

test.beforeEach(async ({ page }) => {
  await page.goto('/MODEL.html');
  await page.waitForFunction(() => window.DraftCutView && window.DraftCutViewEnv);
});

test('a fridge seen past the cut with nothing in front of it is drawn', async ({ page }) => {
  const got = await fixtures(page, FILE());
  const fridge = (got || []).find(f => f.id === 'fridge');
  expect(fridge, 'nothing stands in front of it').toBeTruthy();
  expect(fridge.spans.reduce((n, [lo, hi]) => n + hi - lo, 0)).toBeGreaterThan(1.5);
});

test('the partition just in front of the fridge hides it', async ({ page }) => {
  const got = await fixtures(page, FILE([PARTITION]));
  expect((got || []).find(f => f.id === 'fridge')).toBeUndefined();
});

// THE EDGE OF WHAT A WALL HIDES (jb, 3 Dec 2026, TIMBER S4: "the island top
// counter two tiny lines poking past into the 'stair landing room'"). Things
// are looked at every 2" across, and the edge of what showed was left on
// that grid -- up to 2" past the end of the wall hiding the rest.
test('what shows of a fixture starts where the wall in front of it ends, not on the 2" grid', async ({ page }) => {
  const END = -18.83;
  const stub = wall('stub', P(-20, -9), P(END, -9), 3, 'plan', { wallType: 'stud_2x4' });
  const got = await fixtures(page, FILE([stub]));
  const fridge = (got || []).find(f => f.id === 'fridge');
  expect(fridge, 'half of it still shows').toBeTruthy();
  expect(fridge.spans.length).toBe(1);
  expect(Math.abs(fridge.spans[0][0] - END)).toBeLessThan(0.01);
});
