// THE HALF INCH BESIDE A STOVE (jb, 2 Dec 2026): "having a hard time
// connecting the stove at the 1/2" gap line so its same as the other side of
// stove". A cabinet slid up to a stove (or a stove slid up to a cabinet)
// catches on the stove's half-inch side line, not tight against it, so both
// sides of the stove match. Cabinet to cabinet still meets side to side.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const FX = (id, kind, offset, width, depth = 2) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind, offset, width, depth, side: 1 });
const GAP = 0.5 / 12;
// A 4' cabinet 1'-5', a 30" stove 7'-9" to 10'-3", 36" cabinets 11'-6" to
// 14'-6" and 14'-6" to 17'-6".
const drawing = (more = {}) => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('a', [0, 0], [20, 0])],
  fixtures: [FX('c', 'cabinet', 3, 4), FX('st', 'stove', 9, 2.5, 2.17), FX('k', 'cabinet', 13, 3), FX('m', 'cabinet', 16, 3)],
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  ...more,
});

async function open(page, d = drawing()) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), d);
  await page.goto('/MODEL.html?level=3');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  const z = await page.evaluate(d => window.DraftFixtureGeometry.fixtureGeometry(d.walls, d.fixtures[2]).center.z, drawing());
  return { ...(await h.planFrame(page)), z };
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const offsetOf = async (page, id) => {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return (await h.savedDrawing(page)).fixtures.find(f => f.id === id).offset;
};
async function drag(page, from, to) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 4, from[1], { steps: 2 });
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
}
async function pickAndMove(page, at, x, z) {
  await page.keyboard.press('s');
  await page.mouse.click(...at(x, z));
  await page.keyboard.press('m');
  await expect(page.locator('#strip-message')).toContainText('MOVE: drag anywhere');
}

test('a cabinet slid up to the stove lands on its half-inch line, even let go tight against it', async ({ page }) => {
  const { at, z } = await open(page);
  await pickAndMove(page, at, 13, z);
  // Let go with its side right on the stove's: caught back to the line.
  await drag(page, at(13, z), at(13 - 1.25, z));
  expect(await offsetOf(page, 'k'), 'its left side half an inch off the stove').toBeCloseTo(10.25 + GAP + 1.5, 6);
  await page.keyboard.press('m');
  await page.keyboard.press('m');
  // Slid 2" away and back from 2" out: the corner of the stove never takes it tight.
  await drag(page, at(12, z), at(12 + 2 / 12, z));
  expect(await offsetOf(page, 'k'), 'left 2" further out').toBeCloseTo(10.25 + GAP + 1.5 + 2 / 12, 1);
  await page.keyboard.press('m');
  await page.keyboard.press('m');
  await drag(page, at(12, z), at(12 - 2.1 / 12, z));
  expect(await offsetOf(page, 'k'), 'still on the line').toBeCloseTo(10.25 + GAP + 1.5, 6);
});

test('the stove slid up to a cabinet stands its half inch off it', async ({ page }) => {
  const { at, z } = await open(page);
  await pickAndMove(page, at, 9, z);
  await drag(page, at(9, z), at(9 - 2.74, z));
  expect(await offsetOf(page, 'st'), 'its left side half an inch off the cabinet').toBeCloseTo(5 + GAP + 1.25, 6);
});

test('the orange ring sits on the half-inch line while it holds', async ({ page }) => {
  const { at, z } = await open(page);
  await pickAndMove(page, at, 13, z);
  await page.mouse.move(...at(13, z));
  await page.mouse.down();
  await page.mouse.move(...at(13 - 1.24, z), { steps: 8 });
  await page.waitForTimeout(80);
  const lit = JSON.parse(await page.locator('#plan').getAttribute('data-snap-magnet') || 'null');
  expect(lit?.kind, 'an orange node ring').toBe('node');
  expect(lit.at[0], 'on the stove\'s half-inch line').toBeCloseTo(10.25 + GAP, 3);
  await page.mouse.up();
});

test('two cabinets joined with Y and slid up to the stove land on its half-inch line', async ({ page }) => {
  const grouped = drawing({ groups: [{ id: 1, name: 'RUN', members: [{ type: 'fixture', id: 'k' }, { type: 'fixture', id: 'm' }] }], nextGroupId: 2 });
  const { at, z } = await open(page, grouped);
  await pickAndMove(page, at, 13, z);
  await drag(page, at(17, z + 3), at(17 - 1.26, z + 3));
  await expect(page.locator('#strip-message')).toContainText('2 pieces slid along their wall together');
  expect(await offsetOf(page, 'k')).toBeCloseTo(10.25 + GAP + 1.5, 6);
  expect(await offsetOf(page, 'm')).toBeCloseTo(10.25 + GAP + 4.5, 6);
});

test('cabinet to cabinet still meets side to side', async ({ page }) => {
  const { at, z } = await open(page);
  await pickAndMove(page, at, 16, z);
  await drag(page, at(16, z), at(16 + 0.06, z));
  expect(await offsetOf(page, 'm'), 'back tight to its neighbour').toBe(16);
});
