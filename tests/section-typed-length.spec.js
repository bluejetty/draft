// R TYPES A LENGTH ON A SECTION (jb, 27 Dec 2026: "i'm trying to draw a line
// in the section but it isn't brining up the length box when i click R").
//
// With a LINE or a SHAPE edge in hand on a section or elevation the LENGTH
// box opens to R or a digit, as on the plan, and ENTER puts the end that far
// along the way the hand points (model/13 elevRun, elevTypedRun).
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const wall = (id, sx, sz, ex, ez) => ({ id, start: P(sx, sz), end: P(ex, ez), levelId: 3, view: 'plan',
  wallType: 'stud_2x6', refLine: 'left', baseHeight: 0, topHeight: 8 });
// S1 runs east-west through a 30 x 20 house; along it `u` runs -30..0.
const HOUSE = {
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 500,
  walls: [wall(101, 0, 0, 30, 0), wall(102, 30, 0, 30, 20), wall(103, 30, 20, 0, 20), wall(104, 0, 20, 0, 0)],
  floors: [], lines: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [], surfaceOpenings: [],
  stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
  cuts: [{ id: 1, name: 'S1', levelId: 3, startPt: { x: -5, z: 10 }, endPt: { x: 35, z: 10 }, dirVec: { x: 0, z: -1 } }],
  elevationMarks: [],
};
const open = async (page, tool, square) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing: HOUSE, url: '/MODEL.html?left=1&level=3&view=cut:1', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.evaluate(({ tool, square }) => { setTool(tool); tsquareOn = square; snapOn = false; }, { tool, square });
};
const at = async (page, u, e) => {
  const box = await page.locator('#plan').boundingBox();
  const p = await page.evaluate(q => elevPx(q), { u, e });
  return [box.x + p.x, box.y + p.y];
};
const press = async (page, u, e) => page.mouse.click(...await at(page, u, e));
const hover = async (page, u, e) => page.mouse.move(...await at(page, u, e));
const marks = page => page.evaluate(() => drawing.elevationMarks);
const box = page => page.locator('#frozen-length');

test('R opens the LENGTH box on a section line; ENTER draws it that long, square, and the next one runs on', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page, 'line', true);
  await expect(box(page)).toBeDisabled();
  await press(page, -20, 3);
  // Mostly across: the T-square holds it level.
  await hover(page, -15, 3.6);
  await expect(box(page)).toBeEnabled();
  await expect(box(page)).toHaveValue(/^[45]'/);
  await page.keyboard.press('r');
  await expect(box(page)).toBeFocused();
  await page.keyboard.type(`6'10 3/4"`);
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await marks(page)).length).toBe(1);
  const [a] = await marks(page);
  expect(a.kind).toBe('line');
  expect(a.b.u - a.a.u).toBeCloseTo(6 + 10.75 / 12, 6);
  expect(a.b.e).toBeCloseTo(a.a.e, 9);
  await expect(box(page)).not.toBeFocused();
  // The next line starts at that end, straight up, opened by a digit.
  await hover(page, a.b.u + 0.2, 6);
  await page.keyboard.type('2');
  await expect(box(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await marks(page)).length).toBe(2);
  const b = (await marks(page))[1];
  expect(b.a).toEqual(a.b);
  expect(b.b.u).toBeCloseTo(a.b.u, 9);
  expect(b.b.e - b.a.e).toBeCloseTo(2, 6);
  expect(errors).toEqual([]);
});

test('without the T-square the typed line runs the way the hand points; ESC puts the line down and shuts the box', async ({ page }) => {
  await open(page, 'line', false);
  await press(page, -20, 2);
  await hover(page, -17, 6);
  await page.keyboard.press('r');
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await marks(page)).length).toBe(1);
  const [a] = await marks(page);
  const du = a.b.u - a.a.u, de = a.b.e - a.a.e;
  expect(Math.hypot(du, de)).toBeCloseTo(10, 6);
  expect(de / du).toBeCloseTo(4 / 3, 1);
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeDisabled();
  await expect(box(page)).toHaveValue('');
  expect((await marks(page)).length).toBe(1);
});

test('a SHAPE edge on a section takes a typed length too', async ({ page }) => {
  await open(page, 'shape', true);
  await press(page, -20, 2);
  await hover(page, -16, 2.3);
  await page.keyboard.press('r');
  await expect(box(page)).toBeFocused();
  await page.keyboard.type('5');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => elevShapePts.length)).toBe(2);
  const [a, b] = await page.evaluate(() => elevShapePts);
  expect(b.u - a.u).toBeCloseTo(5, 6);
  expect(b.e).toBeCloseTo(a.e, 9);
});

test('nothing in hand on a section: the box stays shut and R does not open it', async ({ page }) => {
  await open(page, 'line', true);
  await hover(page, -15, 3);
  await page.keyboard.press('r');
  await expect(box(page)).toBeDisabled();
  await expect(box(page)).not.toBeFocused();
});
