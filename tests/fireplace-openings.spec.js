// A FIREPLACE AND A DOOR OR WINDOW DO NOT SHARE A STRETCH OF WALL (jb, 28 Nov
// 2026, from the audit of the fireplace).
//
// A fireplace pressed on to the window wall right where a W 30 X 42 was went
// down, and the plan blanked the window out under it -- the set-in fireplace
// knocks its wall out -- while the elevation still showed it. jb: "All
// three, one PR each": refused, with a note on the strip, whichever comes
// second -- the fireplace pressed or slid on to an opening, or an opening
// pressed on to the fireplace.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
// A 2x6 along z = 0 from x -10 to 10; its window in the middle, 2'-6" wide.
const drawing = (fixtures = [], fenestrations = []) => ({
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 20,
  walls: [{ id: 'six', start: { x: -10, y: 0, z: 0 }, end: { x: 10, y: 0, z: 0 }, levelId: 3, view: 'plan',
    wallType: 'stud_2x6', refLine: 'center', baseHeight: 0, topHeight: 8 }],
  fixtures, fenestrations,
  lines: [], floors: [], roofs: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
const WINDOW = { id: 'fenestration-1', wallId: 'six', levelId: 3, view: 'plan', type: 'window', layer: 'A-GLAZ',
  offset: 10, width: 2.5, sillHeight: 3, headHeight: 6.6667, auto: false };
const FP = offset => ({ id: 'fp', wallId: 'six', levelId: 3, view: 'plan', kind: 'fireplace', layer: 'A-FIXT',
  offset, width: 5, depth: 19 / 12, side: 1 });

async function open(page, file, pane = 'build') {
  await h.openEditor(page, { drawing: file, bucket: BUCKET, url: `/MODEL.html?left=1&lpane=${pane}&level=3`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(200);
}
async function saved(page) {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
}
const strip = page => page.locator('#strip-message');

test('FIREPLACE pressed on to the window is refused with a note; clear of it, it goes down', async ({ page }) => {
  await open(page, drawing([], [WINDOW]));
  await page.locator('[data-fixture-kind="fireplace"]').click();
  const { at } = await h.planFrame(page);
  await page.mouse.move(...at(1, 1));
  await page.mouse.click(...at(1, 1));
  await expect(strip(page)).toContainText('would cover the window');
  expect(await page.evaluate(() => (drawing.fixtures || []).length), 'nothing placed').toBe(0);
  await page.mouse.move(...at(-6, 1));
  await page.mouse.click(...at(-6, 1));
  const d = await saved(page);
  expect(d.fixtures.map(f => f.kind)).toEqual(['fireplace']);
  expect(d.fenestrations.map(o => o.id), 'the window is still there').toEqual(['fenestration-1']);
});

test('a FIREPLACE slid along its wall on to the window goes back where it was', async ({ page }) => {
  await open(page, drawing([FP(4)], [WINDOW]), 'drafting');
  const c = await page.evaluate(() => {
    const g = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, drawing.fixtures[0]);
    return g.center;
  });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  await page.keyboard.press('s');
  const { at } = await h.planFrame(page);
  await page.mouse.click(...at(c.x, c.z));
  await expect.poll(() => page.evaluate(() => selection.map(s => s.type).join())).toBe('fixture');
  const [x0, y0] = at(c.x, c.z);
  const [x1, y1] = at(c.x + 6, c.z);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move(x0 + 4, y0, { steps: 2 });
  for (let i = 1; i <= 8; i += 1) await page.mouse.move(x0 + (x1 - x0) * i / 8, y0);
  await page.mouse.up();
  await expect(strip(page)).toContainText('would cover the window');
  const d = await saved(page);
  expect(Math.round(d.fixtures[0].offset * 1000) / 1000, 'back at 4 ft').toBe(4);
});

test('a door pressed on to the FIREPLACE is refused; clear of it, it goes in', async ({ page }) => {
  await open(page, drawing([FP(10)]));
  await h.showLeftPane(page, 'build');
  await page.locator('[data-tool-key="fenestration"]').click();
  const { at } = await h.planFrame(page);
  await page.mouse.click(...at(1, 0));
  await page.waitForTimeout(150);
  await expect(strip(page)).toContainText('A FIREPLACE is set into that stretch of wall');
  expect(await page.evaluate(() => (drawing.fenestrations || []).length)).toBe(0);
  await page.locator('[data-brush-warn-ok]').click().catch(() => {});
  await page.mouse.click(...at(-7, 0));
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => (drawing.fenestrations || []).length)).toBe(1);
});
