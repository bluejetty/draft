// THE ISLAND SINK SLID BY HAND (jb, 2 Dec 2026): "can you make it so the user
// can grab the sink within the island and move it side to side (to one end
// or the other or back to center etc". jb chose: pick the island first, then
// a press on its sink slides the sink along the island; the island stays.
// It catches at the centre, at either end (3" in from the cabinet's end) and
// flush against a DW the island holds. OBJ / PROP: SINK AT L / CENTRE / R.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8 });
const NEW = { overhang: { front: 13.5 / 12, back: 1 / 12, left: 1 / 12, right: 1 / 12 }, kneeWall: true };
const F = (id, kind, offset, width, extra = {}) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind, layer: 'A-FIXT',
  offset, width, depth: 2, side: 1, ...extra });
// An 8' island (x 6..14) with a centred double sink, off a 20' counter wall.
const drawing = (extra = []) => ({
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 20,
  walls: [W('a', [0, 0], [20, 0]), W('b', [0, 0], [0, 14])],
  fixtures: [F('c1', 'cabinet', 4, 3), F('isl', 'island', 10, 8, { standoff: 5.5, ...NEW, sink: 'double' }), ...extra],
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
async function open(page, extra) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: drawing(extra), bucket: 'model-drawing', url: '/MODEL.html?left=1&lpane=build&level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  await h.armFromRail(page, 'select');
}
const islandMidZ = page => page.evaluate(() => {
  const isl = drawing.fixtures.find(f => f.id === 'isl');
  const g = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, isl);
  return (g.backOff + g.frontOff) / 2;
});
const island = page => page.evaluate(() => {
  const f = drawing.fixtures.find(x => x.id === 'isl');
  return { offset: f.offset, standoff: f.standoff, sinkShift: f.sinkShift, span: window.DraftFixtureGeometry.islandSinkSpan(f) };
});
const drag = async (page, from, to) => {
  const fr = await h.planFrame(page);
  await page.mouse.move(...fr.at(...from));
  await page.mouse.down();
  await page.mouse.move(...fr.at((from[0] + to[0]) / 2, (from[1] + to[1]) / 2), { steps: 6 });
  await page.mouse.move(...fr.at(...to), { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(150);
};
const click = async (page, x, z) => {
  const fr = await h.planFrame(page);
  await page.mouse.click(...fr.at(x, z));
  await page.waitForTimeout(150);
};
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

test('picked island: the sink drags along it, the island stays; one UNDO puts it back', async ({ page }) => {
  await open(page);
  const z = await islandMidZ(page);
  await click(page, 10, z);
  expect(await page.evaluate(() => selection.map(s => s.item.id))).toEqual(['isl']);
  await drag(page, [10, z], [11.6, z]);
  const isl = await island(page);
  expect(isl.offset).toBe(10);
  expect(isl.standoff).toBe(5.5);
  expect(isl.sinkShift).toBeGreaterThan(1.4);
  expect(isl.sinkShift).toBeLessThan(1.8);
  await expect(page.locator('#strip-message')).toContainText('SINK');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect((await island(page)).sinkShift).toBeUndefined();
});

test('dragged past the end it stops 3" in from the cabinet end; back near the middle it catches the centre', async ({ page }) => {
  await open(page);
  const z = await islandMidZ(page);
  await click(page, 10, z);
  await drag(page, [10, z], [16, z]);
  let isl = await island(page);
  expect(isl.span[1]).toBeCloseTo(14 - 3 / 12, 6);
  await expect(page.locator('#strip-message')).toContainText('end of the island');
  // From there back to a hair off the middle: caught dead centre, the key gone.
  const mid = (isl.span[0] + isl.span[1]) / 2;
  await drag(page, [mid, z], [mid - isl.sinkShift + 0.05, z]);
  isl = await island(page);
  expect(isl.sinkShift).toBeUndefined();
  await expect(page.locator('#strip-message')).toContainText('centred');
});

test('a press on the sink of an island not picked moves the island, as before', async ({ page }) => {
  await open(page);
  const z = await islandMidZ(page);
  await click(page, 3, 10);  // nothing picked
  await page.evaluate(() => setSelection([]));
  await drag(page, [10, z], [11, z]);
  const isl = await island(page);
  expect(isl.sinkShift).toBeUndefined();
});

test('it stops flush against a DW the island holds', async ({ page }) => {
  await open(page, [F('dw', 'dish', 13, 2, { standoff: 5.5 })]);
  const z = await islandMidZ(page);
  await click(page, 8, z);
  await drag(page, [10, z], [13, z]);
  const isl = await island(page);
  expect(isl.span[1]).toBeCloseTo(12, 6);
});

test('OBJ / PROP SINK AT: L, R and CENTRE put it there, each one UNDO', async ({ page }) => {
  await open(page);
  const z = await islandMidZ(page);
  await click(page, 7, z);
  const row = page.locator('#objprop [data-prop-row="sink at"]');
  await expect(row).toBeVisible();
  await expect(row.locator('[data-prop-value="centre"]')).toHaveAttribute('aria-pressed', 'true');
  await row.locator('[data-prop-value="left"]').click();
  const left = await island(page);
  await page.locator('#objprop [data-prop-row="sink at"] [data-prop-value="right"]').click();
  const right = await island(page);
  expect(Math.abs(left.sinkShift)).toBeCloseTo(4 - 3 / 12 - 33 / 24, 6);
  expect(right.sinkShift).toBeCloseTo(-left.sinkShift, 6);
  await page.locator('#objprop [data-prop-row="sink at"] [data-prop-value="centre"]').click();
  expect((await island(page)).sinkShift).toBeUndefined();
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect((await island(page)).sinkShift).toBeCloseTo(right.sinkShift, 6);
});

test('an island made narrower after a slide keeps its sink inside the cabinet', async ({ page }) => {
  await open(page);
  const shift = await page.evaluate(() => {
    const f = drawing.fixtures.find(x => x.id === 'isl');
    f.sinkShift = 1.5;
    f.width = 4;   // narrowed after: the sink stays inside the cabinet
    return window.DraftFixtureGeometry.islandSinkShift(f);
  });
  expect(shift).toBeCloseTo((4 - 33 / 12) / 2, 6);
});
