// THE FRONT STUB WALL ON A SECTION (jb, 3 Dec 2026, TIMBER S4).
//
// "the 2ft 'stub wall that sticks out the front doesn't show properly. its
// cut up and the deck in front etc.. maybe could show the dotted lines for
// the stub wall foundation". "the window well is in front of the stub wall
// so it will 'cover over' the stub wall at that location and under you will
// see the dotted lines below the window well", in the same line weight. And
// "the stub wall has lines on it, all the same surface shouldn't show those
// lines".
//
// TIMBER: foundation stub wall-107 (u -41.5..-39.5) runs on through the 1 ft
// return wall-46 to the cut wall at -38.5; wall-108, the back stub, stands
// right behind it. The front deck floor-109 notches round the stub, behind it.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const TIMBER = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-jb-timber-efoot.draft'), 'utf8'));
const GRADE = -2.5208;

async function open(page, view, file = TIMBER) {
  await h.openEditor(page, { drawing: file, bucket: 'model-drawing', url: '/MODEL.html?left=1', webgl: false });
  await page.goto(`/MODEL.html?left=1&level=3&view=${encodeURIComponent(view)}`);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
const attr = (page, name) => page.evaluate(n => JSON.parse(document.getElementById('plan').getAttribute(n) || 'null'), name);

test('S4 draws the front stub foundation once, out of the ground to the floor, footing under it', async ({ page }) => {
  await open(page, 'cut:5');
  const stubs = await attr(page, 'data-section-stub-foundations');
  expect(stubs.length).toBe(1);
  const s = stubs[0];
  expect(s.walls).toEqual(['wall-107', 'wall-46']);
  expect(s.lo).toBeCloseTo(-41.5, 3);
  expect(s.hi).toBeCloseTo(-38.5, 3);
  expect(s.grade).toBeCloseTo(GRADE, 3);
  // The 1FT WALL stub stands on it, so its face runs up to the floor.
  expect(s.faceTop).toBeCloseTo(0, 3);
  expect(s.concTop).toBeLessThan(s.faceTop);
  expect(s.base).toBeLessThan(GRADE - 5);
  expect(s.footing.lo).toBeLessThan(s.lo);
  expect(s.footing.bottom).toBeLessThan(s.base);
  // The deck is notched round the stub, behind it: not in front.
  expect(s.deckInFront).toBe(false);
});

test('S4 stub face has no seams: the 1 ft return and the side wall end draw no lines on it', async ({ page }) => {
  await open(page, 'cut:5');
  const beyond = await attr(page, 'data-section-walls-beyond');
  const byId = Object.fromEntries(beyond.map(b => [b.id, b]));
  // [left edge, right edge] drawn?
  expect(byId['wall-81'].edges).toEqual([true, false]);
  expect(byId['wall-18'].edges).toEqual([false, true]);
  expect(byId['wall-19'].edges).toEqual([false, false]);
  expect(byId['wall-69'].edges).toEqual([true, false]);
  expect(byId['wall-31'].edges).toEqual([false, true]);
});

// A plain house, 30 x 20, with a 2 ft foundation stub out the front (x < -30)
// at z = -5, and a stud stub over it. Sections across at z = -2 look toward
// -z (the stub is beyond) or toward +z (it is behind the viewer).
const P = (x, z) => ({ x, y: 0, z });
const wall = (id, a, b, levelId, view, more = {}) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'center', ...more });
const ring = (prefix, levelId, view) => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => wall(`${prefix}-${i}`, a, c[(i + 1) % 4], levelId, view));
};
const FILE = (extra = [], floors = []) => ({
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true }, { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation'),
    wall('fs', P(-30, -5), P(-32, -5), 1, 'foundation'), wall('ms', P(-30, -5), P(-32, -5), 3, 'plan'), ...extra],
  fenestrations: [], fixtures: [],
  lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [{ id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521,
    points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] },
  { id: 'slab', levelId: 1, view: 'foundation', structure: 'floor', thickness: 0.333,
    points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] }, ...floors],
});
const CUT = (dz, z = -2) => ({ id: 9, name: 'S9', startPt: { x: -40, z }, endPt: { x: 4, z }, dirVec: { x: 0, z: dz }, levelId: 3 });
const stubsOf = (page, saved, cut) => page.evaluate(({ s, cut }) => {
  const env = window.DraftCutViewEnv.buildCutViewEnv(s, s.levels);
  const canvas = document.createElement('canvas');
  canvas.width = 1600; canvas.height = 1000;
  window.DraftCutView.drawCutView(env, canvas.getContext('2d'), 1600, 1000, cut, { pxPerFt: 40 });
  return JSON.parse(canvas.getAttribute('data-section-stub-foundations') || 'null');
}, { s: saved, cut });

test.describe('a plain house with a front stub', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/MODEL.html');
    await page.waitForFunction(() => window.DraftCutView && window.DraftCutViewEnv);
  });

  test('beyond the cut it is drawn; behind the viewer or sliced it is not', async ({ page }) => {
    const ahead = await stubsOf(page, FILE(), CUT(1));
    expect(ahead.length).toBe(1);
    expect(ahead[0].walls).toEqual(['fs']);
    expect(ahead[0].faceTop).toBeCloseTo(0, 3);
    expect(await stubsOf(page, FILE(), CUT(-1))).toEqual([]);
    // The line through the stub itself: it is cut, not seen.
    expect(await stubsOf(page, FILE(), CUT(1, -5))).toEqual([]);
  });

  test('a tee wall standing free inside the basement is not a stub out past the house', async ({ page }) => {
    const file = FILE([wall('tee', P(-15, -20), P(-15, -12), 1, 'foundation')]);
    const got = await stubsOf(page, file, CUT(1));
    expect(got.map(s => s.walls[0])).toEqual(['fs']);
  });

  test('seen from inside the basement, the house\'s own wall hides it', async ({ page }) => {
    const across = { id: 9, name: 'S9', startPt: { x: -10, z: 3 }, endPt: { x: -10, z: -23 }, dirVec: { x: 1, z: 0 }, levelId: 3 };
    expect(await stubsOf(page, FILE(), across)).toEqual([]);
  });

  test('with no framing on it the face stops at the top of the concrete', async ({ page }) => {
    const file = FILE();
    file.walls = file.walls.filter(w => w.id !== 'ms');
    const got = await stubsOf(page, file, CUT(1));
    expect(got[0].faceTop).toBeCloseTo(got[0].concTop, 3);
  });

  test('a deck nearer than the stub stays in front of it; one behind does not', async ({ page }) => {
    const deck = (id, z0, z1) => ({ id, levelId: 3, view: 'floor', structure: 'floor', deck: true, thickness: 0.8333,
      points: [P(-30, z0), P(-36, z0), P(-36, z1), P(-30, z1)] });
    const front = await stubsOf(page, FILE([], [deck('d1', -3, -4)]), CUT(1));
    expect(front[0].deckInFront).toBe(true);
    const back = await stubsOf(page, FILE([], [deck('d2', -6, -9)]), CUT(1));
    expect(back[0].deckInFront).toBe(false);
  });
});
