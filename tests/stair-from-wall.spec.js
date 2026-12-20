// HOW FAR A FLIGHT'S WALL SIDE STANDS IN FROM THE OUTSIDE WALL (jb, 20 Dec
// 2026): "a location to enter the distance from the ext wall edge line to
// the edge of the stairs (would be 5.5" on 2nd fl stairs) and more in the
// basement (8" conc plus 1/2" air space plus 5.5" wall = 14" total) but i
// might need to adjust it". FROM WALL (IN) per flight in OBJ / PROP.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const point = (x, z) => ({ x, y: 0, z });
const rect = (x0, z0, x1, z1) => [point(x0, z0), point(x1, z0), point(x1, z1), point(x0, z1)];
const wallsOf = (levelId, startId, pts, view = 'plan') => pts.map((pt, i) => ({
  id: startId + i, start: pt, end: pts[(i + 1) % pts.length], levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left',
}));
const fixture = (stairs, box) => ({
  version: 1,
  levels: [
    { id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 }, { id: 5, name: '2ND FL', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -9 },
  ],
  activeLevelIdx: 2,
  walls: [...wallsOf(5, 200, box), ...wallsOf(3, 100, box), ...wallsOf(1, 300, box), ...wallsOf(1, 310, box, 'foundation')],
  outlines: [{ id: 1, levelId: 3, points: box }, { id: 2, levelId: 5, points: box }],
  stairs,
  lines: [], roofs: [], fenestrations: [], dimensions: [], shapes: [], notes: [], floors: [],
  roomTags: [], columns: [], beams: [], surfaceOpenings: [], boneyardOutlines: [], boneyardShelves: [],
  groups: [], levelLocks: [], underlays: [],
  layout: { auto: true },
});
const ID = 12;
// A 2ND FL U running south, turning right (west): its top flight's east
// side 6" in from the house's east face (x = 0).
const U = { id: ID, levelId: 5, view: 'plan', start: point(-2, -9), end: point(-2, -3),
  widthFt: 3, riseFt: 9, rail: 'left', shape: 'U', turn: 'right', winders: 0, matchStack: false };
// A MAIN FL straight flight down to the basement, 1 ft off the west face.
const DOWN = { id: ID, levelId: 3, view: 'plan', start: point(-37.5, -8), end: point(-37.5, 2),
  widthFt: 3, riseFt: 9, rail: 'left', shape: 'straight', turn: 'right', winders: 0, matchStack: false };

async function open(page, stair, box = rect(-40, -10, 0, 6), level = stair.levelId) {
  await h.pinStairStandards(page, { treadRunIn: 10 });
  await h.openEditor(page, { drawing: fixture([stair], box), bucket: BUCKET, url: `/MODEL.html?left=1&right=1&level=${level}`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await h.pickModelLayer(page, level, 'plan');
  await page.waitForTimeout(300);
  await page.evaluate(id => {
    selection = [{ type: 'stair', item: drawing.stairs.find(s => Number(s.id) === id) }];
    showSelectionProps();
  }, ID);
}
const box = (page, key) => page.locator(`[data-prop-row="from wall ${key}"] input[data-stair-wall-gap]`).first();
const typeIn = async (page, key, v) => {
  await box(page, key).fill(String(v));
  await box(page, key).press('Enter');
  await page.waitForTimeout(150);
};
const stairNow = page => page.evaluate(id => {
  const s = drawing.stairs.find(st => Number(st.id) === id);
  return { start: s.start, uGapIn: s.uGapIn ?? null, sides: stairWallSides(s).map(x => [x.key, x.gapIn, x.std]) };
}, ID);

test('2ND FL U: TOP FROM WALL reads 6"; typed 5 1/2 the stair slides 1/2" toward the wall; the chip says 5 1/2"', async ({ page }) => {
  await open(page, U);
  const was = await stairNow(page);
  expect(was.sides.find(x => x[0] === 0)).toEqual([0, 6, 5.5]);
  expect(Number(await box(page, 0).inputValue())).toBe(6);
  await expect(page.locator('[data-stair-wall-std="0"]').first()).toHaveText('5 1/2"');
  await typeIn(page, 0, 5.5);
  const now = await stairNow(page);
  expect((now.start.x - was.start.x) * 12).toBeCloseTo(0.5, 3);
  expect(now.start.z).toBeCloseTo(was.start.z, 6);
  expect(now.sides.find(x => x[0] === 0)[1]).toBe(5.5);
  await expect(page.locator('#strip-message')).toContainText('in from the outside face');
  await page.evaluate(() => { undoOnce(); paint(); });
  expect((await stairNow(page)).sides.find(x => x[0] === 0)[1]).toBe(6);
});

test('2ND FL U: the far end and the return flight each have their own box; the return flight moves alone', async ({ page }) => {
  // The house 12 ft wide and 15 deep: the return flight's west side and the
  // landings' far end within 6 ft of the outside faces.
  await open(page, U, rect(-12, -10, 0, 5));
  const was = await stairNow(page);
  const keys = was.sides.map(x => x[0]);
  expect(keys).toEqual([0, 1, 2]);
  await expect(page.locator('[data-prop-row="from wall 1"] .props-title')).toHaveText('LANDING FROM WALL (IN)');
  const ret = was.sides.find(x => x[0] === 2)[1];
  await typeIn(page, 2, ret - 3);
  let now = await stairNow(page);
  expect(now.start).toEqual(was.start);
  expect(now.sides.find(x => x[0] === 2)[1]).toBeCloseTo(ret - 3, 3);
  expect(now.sides.find(x => x[0] === 0)[1]).toBe(6);
  expect(now.uGapIn).toBeCloseTo(4.5 + 3, 3);
  // The far end: the whole stair slides along its run.
  const far = now.sides.find(x => x[0] === 1)[1];
  await typeIn(page, 1, far - 2);
  now = await stairNow(page);
  expect(now.sides.find(x => x[0] === 1)[1]).toBeCloseTo(far - 2, 3);
  expect((now.start.z - was.start.z) * 12).toBeCloseTo(2, 3);
});

test('MAIN FL flight down to the basement: 14" is the usual figure; LEFT / RIGHT boxes only where a wall is near', async ({ page }) => {
  await open(page, DOWN);
  const was = await stairNow(page);
  // Walking down +z the west side (-x) is LEFT looking up. 1 ft off it.
  expect(was.sides).toEqual([['left', 12, 14]]);
  await expect(page.locator('[data-prop-row="from wall right"]')).toHaveCount(0);
  await page.locator('[data-stair-wall-std="left"]').first().click();
  await page.waitForTimeout(150);
  const now = await stairNow(page);
  expect((was.start.x - now.start.x) * 12).toBeCloseTo(-2, 3);
  expect(now.sides).toEqual([['left', 14, 14]]);
});
