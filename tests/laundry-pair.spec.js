// A DRYER PRESSED BESIDE A WASHER STANDS BESIDE IT (jb, 10 Dec 2026): "i
// can't place the dryer beside the washer properly its rotating sideways.
// if a user places a dryer right beside a washer can the program position
// them same direction beside each other and lock the back to same wall".
// In a tight laundry closet the press for the dryer is nearer the closet's
// side wall than the back wall the washer stands on, so the nearest-wall
// rule put the dryer on the side wall, turned a quarter, over the washer.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
// A 5' closet: back wall a along x, side walls l and r running +z (or -z,
// whichever way the washer faces) 3' into the room.
const drawing = (sign, fixtures) => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('a', [0, 0], [5, 0]), W('l', [0, 0], [0, 3 * sign]), W('r', [5, 0], [5, 3 * sign])],
  fixtures,
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});
const FX = (id, kind, wallId, offset, side = 1) => ({ id, wallId, levelId: 3, view: 'plan', layer: 'A-FIXT', kind, offset, width: 2.25, depth: 2.25, side });

async function open(page, fixturesFor) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openModel(page, { webgl: false });
  // Which way the washer on wall a faces with side 1.
  const z = await page.evaluate(d => window.DraftFixtureGeometry.fixtureGeometry(d.walls, d.fixtures[0]).center.z,
    drawing(1, [FX('w', 'washer', 'a', 1.4)]));
  const sign = z > 0 ? 1 : -1;
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), drawing(sign, fixturesFor(sign)));
  await page.goto('/MODEL.html?level=3&left=1&lpane=build');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  return { ...(await h.planFrame(page)), sign };
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const saved = async page => {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
};
const geoOf = (page, d, id) => page.evaluate(({ d, id }) => {
  const g = window.DraftFixtureGeometry.fixtureGeometry(d.walls, d.fixtures.find(f => f.id === id));
  return { center: g.center, alongStart: g.alongStart, alongEnd: g.alongEnd };
}, { d, id });

test('a DRYER pressed beside the washer in a tight closet stands beside it on the same wall', async ({ page }) => {
  const { at, sign } = await open(page, () => [FX('w', 'washer', 'a', 1.4)]);
  await h.armFromRail(page, 'fixture');
  await page.locator('[data-fixture-kind="dryer"]').click();
  // Where the dryer will stand: right of the washer, nearer wall r than wall a.
  await page.mouse.click(...at(3.75, 1.85 * sign));
  await page.waitForTimeout(150);
  const d = await saved(page);
  const w = d.fixtures.find(f => f.kind === 'washer');
  const dr = d.fixtures.find(f => f.kind === 'dryer');
  expect(dr, 'a dryer was placed').toBeTruthy();
  expect(dr.wallId, 'on the washer\'s wall').toBe('a');
  expect(dr.side).toBe(w.side);
  expect(dr.attach).toBeUndefined();
  // Tight beside it, on the side the press was.
  expect(dr.offset - w.offset).toBeCloseTo(2.25, 2);
  await expect(page.locator('#strip-message')).toContainText('beside the WASHER');
});

test('a WASHER pressed left of a dryer stands beside it the same way', async ({ page }) => {
  const { at, sign } = await open(page, () => [FX('d', 'dryer', 'a', 3.6)]);
  await h.armFromRail(page, 'fixture');
  await page.locator('[data-fixture-kind="washer"]').click();
  await page.mouse.click(...at(1.2, 1.85 * sign));
  await page.waitForTimeout(150);
  const d = await saved(page);
  const w = d.fixtures.find(f => f.kind === 'washer');
  const dr = d.fixtures.find(f => f.id === 'd');
  expect(w.wallId).toBe('a');
  expect(w.side).toBe(dr.side);
  expect(dr.offset - w.offset).toBeCloseTo(2.25, 2);
});

test('no room either side: the washer slides to the far wall to make room, one UNDO puts it all back', async ({ page }) => {
  const { at, sign } = await open(page, () => [FX('w', 'washer', 'a', 2.0)]);
  await h.armFromRail(page, 'fixture');
  await page.locator('[data-fixture-kind="dryer"]').click();
  await page.mouse.click(...at(3.9, 1.85 * sign));
  await page.waitForTimeout(150);
  await expect(page.locator('#strip-message')).toContainText('slid over to make room');
  let d = await saved(page);
  const w = d.fixtures.find(f => f.id === 'w');
  const dr = d.fixtures.find(f => f.kind === 'dryer');
  expect(dr.wallId).toBe('a');
  expect(dr.offset - w.offset).toBeCloseTo(2.25, 2);
  // Both inside the closet, the washer its half inch off the left wall's face.
  const wg = await geoOf(page, d, 'w');
  const dg = await geoOf(page, d, dr.id);
  const face = 0.5 * 3.5 / 12;
  expect(Math.min(wg.alongStart, dg.alongStart)).toBeCloseTo(face + 0.5 / 12, 2);
  expect(Math.max(wg.alongEnd, dg.alongEnd)).toBeLessThan(5 - face);
  await page.keyboard.press('Control+z');
  d = await saved(page);
  expect(d.fixtures.map(f => [f.id, f.offset])).toEqual([['w', 2.0]]);
});

test('a dryer stuck sideways on the side wall over the washer, nudged, goes beside it', async ({ page }) => {
  // jb's closet as it was: the dryer on wall r, turned, over the washer.
  let rSide = 1;
  const { at, sign } = await open(page, s => [FX('w', 'washer', 'a', 1.4), FX('d', 'dryer', 'r', 1.5, rSide)]);
  // Which face of r looks into the closet.
  rSide = await page.evaluate(() => {
    const FG = window.DraftFixtureGeometry;
    const r = drawing.walls.find(w => w.id === 'r');
    const c = FG.fixtureGeometry(drawing.walls, { kind: 'dryer', wallId: 'r', offset: 1.5, width: 2.25, depth: 2.25, side: 1 }).center;
    return c.x < r.start.x ? 1 : -1;
  });
  if (rSide !== 1) await page.evaluate(() => { drawing.fixtures.find(f => f.id === 'd').side = -1; paint(); });
  const g0 = await page.evaluate(() => window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, drawing.fixtures.find(f => f.id === 'd')).center);
  await page.keyboard.press('s');
  const from = at(g0.x + 0.3, g0.z);
  await page.mouse.click(...from);
  await page.waitForTimeout(100);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.waitForTimeout(120);
  await page.mouse.move(from[0], from[1] + 4, { steps: 2 });
  await page.mouse.move(...at(g0.x + 0.3, g0.z + 0.4 * sign), { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  await expect(page.locator('#strip-message')).toContainText('beside the WASHER');
  const d = await saved(page);
  const w = d.fixtures.find(f => f.id === 'w');
  const dr = d.fixtures.find(f => f.id === 'd');
  expect(dr.wallId).toBe('a');
  expect(dr.side).toBe(w.side);
  expect(dr.offset - w.offset).toBeCloseTo(2.25, 2);
});

