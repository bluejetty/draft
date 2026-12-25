// THE FLOOR A WC LAYS BY ITSELF, PICKED AND CHANGED (jb, 24 Dec 2026: "the
// flooring should lay itself but then be editable later by the user, he
// should be able to select it"). A click on the tile takes it up as FLOORING:
// corners, edges and the finish on its panel. Put down untouched it goes
// back to laying itself and the drawing is as it was.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const drawing = () => ({
  version: 1, board: 'drafting', activeLevelIdx: 0, nextDrawingItemId: 50, nextRoomTagId: 1,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  walls: [W('n', [0, 0], [12, 0]), W('e', [12, 0], [12, 10]), W('s', [12, 10], [0, 10]), W('w', [0, 10], [0, 0])],
  fixtures: [{ id: 'wc', wallId: 'n', levelId: 3, view: 'plan', kind: 'toilet', offset: 6, width: 3, depth: 28 / 12, side: 1 }],
  roomTags: [], lines: [], floors: [{ id: 'f', levelId: 3, points: [{ x: 0, z: 0 }, { x: 12, z: 0 }, { x: 12, z: 10 }, { x: 0, z: 10 }] }],
  fenestrations: [], shapes: [], groups: [], dimensions: [],
});
const picked = page => page.evaluate(() => selection.map(s => s.type).join());
const tags = page => page.evaluate(() => drawing.roomTags.map(t => ({ name: t.name, flooring: t.flooring?.type || null, bare: t.bare === true,
  points: t.points.map(p => [Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100]) })));
const laid = page => page.evaluate(() => wcTileRooms().length);

async function open(page) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openEditor(page, { drawing: drawing(), bucket: 'model-drawing', url: '/MODEL.html?level=3&left=1', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  await page.keyboard.press('s');
  await page.evaluate(() => { tsquareOn = true; footOn = true; });
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
// Clear of the tag's middle, where its name stands.
const SPOT = [3, 7.5];

test('a click on the tile picks it; put down untouched, it lays itself again', async ({ page }) => {
  const { at } = await open(page);
  expect(await laid(page)).toBe(1);
  await page.mouse.move(...at(...SPOT));
  await expect(page.locator('#hover-name')).toHaveText('WC FLOORING');
  const before = await page.evaluate(() => [undoStack.length, drawing.nextRoomTagId]);
  await page.mouse.click(...at(...SPOT));
  await expect.poll(() => picked(page)).toBe('roomtag');
  expect(await tags(page)).toEqual([{ name: 'WC', flooring: 'tile', bare: false, points: expect.any(Array) }]);
  expect(await laid(page), 'not tiled twice').toBe(0);
  await expect(page.locator('[data-room-flooring="tile"]')).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.click(...at(13, 5));
  await expect.poll(() => picked(page)).toBe('');
  expect(await tags(page)).toEqual([]);
  expect(await laid(page)).toBe(1);
  expect(await page.evaluate(() => [undoStack.length, drawing.nextRoomTagId])).toEqual(before);
});

test('an edge pulled in keeps, and a click anywhere on the floor picks it again', async ({ page }) => {
  const { at } = await open(page);
  await page.mouse.click(...at(...SPOT));
  await expect.poll(() => picked(page)).toBe('roomtag');
  const [gx, gy] = at(3, 10);
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  await page.mouse.move(gx + 1, gy - 8);
  await page.mouse.move(...at(3, 8), { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  await page.mouse.click(...at(13, 5));
  const [tag] = await tags(page);
  expect(Math.max(...tag.points.map(p => p[1]))).toBe(8);
  await page.mouse.click(...at(3, 6));
  await expect.poll(() => picked(page)).toBe('roomtag');
  expect((await tags(page)).length).toBe(1);
});

test('the finish changes, and NO FLOORING leaves the room bare, saved and opened again', async ({ page }) => {
  const { at } = await open(page);
  await page.mouse.click(...at(...SPOT));
  await page.locator('[data-room-flooring="hardwood"]').click();
  expect((await tags(page))[0].flooring).toBe('hardwood');
  expect(await laid(page)).toBe(0);
  await page.locator('[data-room-flooring="none"]').click();
  expect((await tags(page))[0]).toMatchObject({ flooring: null, bare: true });
  expect(await laid(page), 'the tile does not lay itself back').toBe(0);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  expect((await h.savedDrawing(page)).roomTags[0].bare).toBe(true);
  await page.reload();
  await page.waitForFunction(() => typeof wcTileRooms === 'function' && drawing?.roomTags?.length === 1);
  expect(await laid(page)).toBe(0);
  await page.evaluate(() => { drawing.roomTags = []; });
  expect(await laid(page), 'with the tag gone it does').toBe(1);
});

test('looked at, it is not saved; changed and undone, it lays itself again', async ({ page }) => {
  const { at } = await open(page);
  await page.mouse.click(...at(...SPOT));
  await expect.poll(() => picked(page)).toBe('roomtag');
  expect(await page.evaluate(() => serializeDrawing().roomTags.length)).toBe(0);
  await page.locator('[data-room-flooring="carpet"]').click();
  expect(await page.evaluate(() => serializeDrawing().roomTags.map(t => t.flooring.type))).toEqual(['carpet']);
  await page.keyboard.press('Control+z');
  await page.mouse.click(...at(13, 5));
  await expect.poll(() => picked(page)).toBe('');
  expect(await tags(page)).toEqual([]);
  expect(await laid(page)).toBe(1);
});

// jb, 24 Dec 2026: "when i placed the WC room tag it put in flooring but in
// obj prop no flooring" -- he had to press LAMINATE and then NO FLOORING.
test('a WC tag tiling its own shape shows TILE lit, and one press of NO FLOORING takes it off', async ({ page }) => {
  const { at } = await open(page);
  await page.evaluate(() => {
    drawing.fixtures = [];
    drawing.roomTags.push({ id: 9, at: { x: 6, z: 5 }, levelId: 3, view: 'plan', name: 'WC', areaSqFt: 9, underMin: false,
      stamped: true, layer: 'A-ROOM', points: [{ x: 4.5, z: 3.5 }, { x: 7.5, z: 3.5 }, { x: 7.5, z: 6.5 }, { x: 4.5, z: 6.5 }] });
    paint();
  });
  expect(await laid(page)).toBe(1);
  await page.mouse.click(...at(6, 5));
  await expect.poll(() => picked(page)).toBe('roomtag');
  const chip = kind => page.locator(`[data-room-flooring="${kind}"]`);
  await expect(chip('tile')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip('none')).toHaveAttribute('aria-pressed', 'false');
  await chip('none').click();
  await expect(chip('none')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip('tile')).toHaveAttribute('aria-pressed', 'false');
  expect(await laid(page), 'the tile is off').toBe(0);
  expect((await tags(page)).map(t => [t.name, t.flooring, t.bare])).toEqual([['WC', null, true]]);
});
