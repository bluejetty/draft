// A ROOM'S FLOOR AREA PUSHED OR PULLED BY AN EDGE (jb, 30 Nov 2026): "can i
// make the floor so if i grab near middle (but not on the seperation notch)
// push and pull it parellel?" -- "like the walls". A picked ROOM TAG's edge,
// pressed clear of its corner and midpoint handles, slides square to
// itself as a shape's or a floor's does; the neighbours stretch, the two
// corners carried off let go of their walls, one set down on a wall's
// corner links to it again, and ONE UNDO puts it back, links and all.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const LEVELS = [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }];
// A 12 x 10 room; the WC's floor tied to the north wall's two inside
// corners, its south edge free at z = 4.
const drawing = () => ({
  version: 1, board: 'drafting', levels: LEVELS, activeLevelIdx: 2, nextDrawingItemId: 50, nextRoomTagId: 3,
  walls: [W('n', [0, 0], [12, 0]), W('e', [12, 0], [12, 10]), W('s', [12, 10], [0, 10]), W('w', [0, 10], [0, 0])],
  roomTags: [{ id: 1, at: { x: 6, z: 2 }, levelId: 3, view: 'plan', name: 'WC', areaSqFt: 0, stamped: true,
    flooring: { type: 'tile' },
    points: [{ x: 0.15, z: 0.15, link: { wallId: 'n', end: 'start', dx: 0.15, dz: 0.15 } },
      { x: 11.85, z: 0.15, link: { wallId: 'n', end: 'end', dx: -0.15, dz: 0.15 } },
      { x: 11.85, z: 4 }, { x: 0.15, z: 4 }] }],
  fixtures: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});

async function open(page) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), drawing());
  await page.goto('/MODEL.html?level=3&left=1');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  await page.keyboard.press('s');
  await page.evaluate(() => { tsquareOn = true; footOn = true; });
  const frame = await h.planFrame(page);
  await page.mouse.click(...frame.at(6, 2)); // the tag's name picks it
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => selection.map(s => s.type))).toEqual(['roomtag']);
  return frame;
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const tagPts = page => page.evaluate(() => drawing.roomTags[0].points
  .map(p => [Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100, p.link ? p.link.wallId : null]));
async function push(page, at, x, fromZ, toZ) {
  const [gx, gy] = at(x, fromZ);
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  await page.mouse.move(gx + 1, gy + 8);
  await page.mouse.move(...at(x, toZ), { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(150);
}

test('the south edge, grabbed clear of its midpoint, pulled 2 ft: the sides stretch, the north ties kept; UNDO', async ({ page }) => {
  const { at } = await open(page);
  await push(page, at, 3, 4, 6);
  expect(await tagPts(page)).toEqual([[0.15, 0.15, 'n'], [11.85, 0.15, 'n'], [11.85, 6, null], [0.15, 6, null]]);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect(await tagPts(page), 'UNDO').toEqual([[0.15, 0.15, 'n'], [11.85, 0.15, 'n'], [11.85, 4, null], [0.15, 4, null]]);
});

test('the north edge pushed 2 ft off its wall lets its corners go; UNDO ties them back', async ({ page }) => {
  const { at } = await open(page);
  await push(page, at, 3, 0.15, 2.15);
  expect(await tagPts(page)).toEqual([[0.15, 2.15, null], [11.85, 2.15, null], [11.85, 4, null], [0.15, 4, null]]);
  // The walls never moved.
  expect(await page.evaluate(() => walls().map(w => [w.start.x, w.start.z]))).toEqual([[0, 0], [12, 0], [12, 10], [0, 10]]);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect(await tagPts(page), 'UNDO').toEqual([[0.15, 0.15, 'n'], [11.85, 0.15, 'n'], [11.85, 4, null], [0.15, 4, null]]);
  await page.mouse.click(...at(20, 20));
  await page.evaluate(() => { walls().find(w => w.id === 'n').start.z = -1; walls().find(w => w.id === 'w').end.z = -1; paint(); });
  expect((await tagPts(page))[0], 'still follows its wall').toEqual([0.15, -0.85, 'n']);
});

test('the south edge pulled onto the south wall’s inside face catches it, and its corners tie to that wall', async ({ page }) => {
  const { at } = await open(page);
  await push(page, at, 3, 4, 9.8);
  const pts = await tagPts(page);
  expect(pts.slice(0, 2)).toEqual([[0.15, 0.15, 'n'], [11.85, 0.15, 'n']]);
  expect(pts[2][1], 'on the face').toBeCloseTo(9.85, 1);
  expect(pts[2][2] && pts[3][2], 'tied to a wall').toBeTruthy();
});
