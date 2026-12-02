// ONE CORNER OUT OF A LOOP (jb, 2 Dec 2026).
//
// "i need to be able to 'delete' a node. could you make it so if i place one
// node on top of another it deletes the lines between those 2 nodes makes it
// one node... or another idea, when i press on a node to select to move it,
// press ATL DELETE and delete it". Both: a corner dragged onto the corner
// beside it is caught there and merges into it, and ALT + DELETE takes out
// the corner in hand or the corner grip under the cursor. Three corners
// stay. One UNDO. Shown on a stair's opening on FLOOR LAYOUT, which shares
// the drag with floors, shapes, room tags and hand-drawn holes.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const BOX = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
const wall = (id, a, b, levelId, view) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' });
const ring = (prefix, levelId, view) => BOX.map((a, i) => wall(`${prefix}-${i}`, a, BOX[(i + 1) % 4], levelId, view));
// The well with a stray corner part way along its front edge, at x = -6.
const WELL = [P(-5, -3), P(-5, -12), P(-11, -12), P(-11, -3), P(-6, -3)];
const FILE = (well = WELL) => ({
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 18, visible: true },
    { id: 5, name: '2ND FL', elev: 9, visible: true }, { id: 3, name: 'MAIN FL', elev: 0, visible: true },
    { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('s', 5, 'plan'), ...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation')],
  fenestrations: [], lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [],
  shapes: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [
    { id: 'main', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521, points: BOX },
    { id: 'second', levelId: 5, view: 'floor', structure: 'floor', thickness: 1.0521, points: BOX },
  ],
  surfaceOpenings: [{ id: 'well', hostType: 'floor', hostId: 'second', levelId: 5, points: well }],
});
const zs = pts => pts.map(p => [Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100]);

async function open(page, well) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: FILE(well), url: '/MODEL.html?right=1&level=5&view=floor', webgl: false });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  const f = await h.planFrame(page);
  await page.mouse.click(...f.at(-8, -8));
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => selection.map(s => `${s.type}:${s.item.id}`))).toEqual(['hole:well']);
  return f;
}
const well = page => page.evaluate(() => drawing.surfaceOpenings.find(o => o.id === 'well').points);

test('a corner dragged onto the one beside it merges into it; UNDO puts it back', async ({ page }) => {
  const f = await open(page);
  const [x0, y0] = f.at(-6, -3);
  // Let go a few pixels short of the corner at (-5, -3): it is caught.
  const [x1, y1] = f.at(-5, -3);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move((x0 + x1) / 2, y0, { steps: 3 });
  await page.mouse.move(x1 - 3, y1 + 2, { steps: 3 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  expect(zs(await well(page))).toEqual([[-5, -3], [-5, -12], [-11, -12], [-11, -3]]);
  await expect(page.locator('#strip-message')).toContainText('Corner merged');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(100);
  expect(zs(await well(page))).toEqual(zs(WELL));
});

test('ALT + DELETE on the corner under the cursor takes it out; three corners stay', async ({ page }) => {
  const f = await open(page);
  await page.mouse.move(...f.at(-6, -3));
  await page.waitForTimeout(80);
  // The corner under the hand is lit: the one ALT + DELETE takes.
  expect(await page.evaluate(() => litLoopCorner(selection[0].item))).toBe(4);
  await page.screenshot({ path: test.info().outputPath('lit-corner.png') });
  await page.keyboard.press('Alt+Delete');
  await page.waitForTimeout(100);
  expect(zs(await well(page))).toEqual([[-5, -3], [-5, -12], [-11, -12], [-11, -3]]);
  expect(await page.evaluate(() => selection.length), 'the opening stays picked, not deleted').toBe(1);
  await expect(page.locator('#strip-message')).toContainText('Corner deleted');
  // Down to four: one more out leaves a triangle; then three must stay.
  await page.mouse.move(...f.at(-11, -3));
  await page.waitForTimeout(80);
  await page.keyboard.press('Alt+Delete');
  await page.waitForTimeout(100);
  expect((await well(page)).length).toBe(3);
  await page.mouse.move(...f.at(-5, -3));
  await page.waitForTimeout(80);
  await page.keyboard.press('Alt+Delete');
  await page.waitForTimeout(100);
  expect((await well(page)).length).toBe(3);
  await expect(page.locator('#strip-message')).toContainText('Three corners have to stay');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(100);
  expect(zs(await well(page))).toEqual(zs(WELL));
});

test('ALT + DELETE with a corner in hand takes that corner out', async ({ page }) => {
  const f = await open(page);
  const [x0, y0] = f.at(-6, -3);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move(x0 - 20, y0 + 20, { steps: 3 });
  await page.keyboard.press('Alt+Delete');
  await page.mouse.up();
  await page.waitForTimeout(150);
  expect(zs(await well(page))).toEqual([[-5, -3], [-5, -12], [-11, -12], [-11, -3]]);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(100);
  expect(zs(await well(page))).toEqual(zs(WELL));
});
