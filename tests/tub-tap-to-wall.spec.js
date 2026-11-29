// THE TUB'S TAP END GOES TO A WALL, LIKE A MAGNET (jb, 29 Nov 2026: "i
// tried to drop the tub in but it is rotating sidways for some reason" --
// "the back part with the tap should go to a wall magentically"). A free tub
// let go in a corner keeps the way it is held: its tap end goes to the wall
// its end meets, its back to the wall along its side. Let go with only its
// end against a wall, it turns end for end if it must and stands free with
// the tap end there. An alcove tub pulled well out of its corner goes free.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
// A 12' x 9' room; wall a along the top of the sheet, d up its left side.
const ROOM = [W('a', [0, 0], [12, 0]), W('b', [12, 0], [12, 9]), W('c', [12, 9], [0, 9]), W('d', [0, 9], [0, 0])];
// A free 60 x 30 tub centred at (cx, cz): along x (its tap at the +x end), or
// along z (its tap at the +z end).
const freeTub = (cx, cz, alongZ = false) => ({ id: 't', wallId: null, levelId: 3, view: 'plan', kind: 'tub',
  offset: 5, width: 5, depth: 2.5, side: 1,
  host: alongZ ? { id: 'free:t', start: { x: cx, y: 0, z: cz - 5 }, end: { x: cx, y: 0, z: cz + 5 }, wallType: 'stud_2x4', refLine: 'center' }
    : { id: 'free:t', start: { x: cx - 5, y: 0, z: cz }, end: { x: cx + 5, y: 0, z: cz }, wallType: 'stud_2x4', refLine: 'center' } });
const drawing = fixtures => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: ROOM, fixtures,
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});
async function open(page, fixtures) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openEditor(page, { webgl: false, drawing: drawing(fixtures), url: '/MODEL.html?level=3' });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const tubNow = page => page.evaluate(() => {
  const f = drawing.fixtures.find(x => x.id === 't');
  const g = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, f);
  // The tap end: an alcove tub's faucet end, a plain one's far end.
  const c = g.corners;
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  const tap = g.faucetAlong != null ? g.frame.at(g.faucetAlong, (g.backOff + g.frontOff) / 2) : mid(c[1], c[2]);
  return { ...f, center: g.center, tap, decks: (g.decks || []).length,
    xs: c.map(p => p.x), zs: c.map(p => p.z) };
});
// THE TUB TAKEN BY ITS MIDDLE and that middle let go at (x, z).
async function dragTub(page, at, x, z) {
  const t = await tubNow(page);
  await drag(page, at(t.center.x, t.center.z), at(x, z));
}
async function drag(page, from, to) {
  await page.keyboard.press('s');
  await page.mouse.click(...from);
  await page.waitForTimeout(100);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.waitForTimeout(120);
  await page.mouse.move(from[0] + 4, from[1], { steps: 2 });
  await page.mouse.move(...to, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(150);
}
const FACE = 3.5 / 24;           // a 2x4's half thickness
const HALF_IN = 0.5 / 12;

test('let go in the top-left corner the way it is held, its tap end goes to the side wall, its back to the top', async ({ page }) => {
  const { at } = await open(page, [freeTub(6, 4.5)]);
  // Its middle to 2'-10" in from the left, 1'-5" down: both walls within reach.
  await dragTub(page, at, 2.85, 1.45);
  await expect(page.locator('#strip-message')).toContainText('tap end against the wall');
  const t = await tubNow(page);
  expect(t.wallId).toBe('a');
  expect(t.endWallId).toBe('d');
  expect(t.host).toBeUndefined();
  // Lying along the top as it was held, its tap at the left wall.
  expect(Math.max(...t.xs) - Math.min(...t.xs)).toBeCloseTo(5, 2);
  expect(t.tap.x).toBeLessThan(t.center.x);
  expect(Math.min(...t.xs)).toBeCloseTo(FACE + HALF_IN, 2);
  // No deck strip runs on along the 12' wall past the tub.
  expect(t.decks).toBe(0);
  // One UNDO: free where it was.
  await page.keyboard.press('Control+z');
  const back = await tubNow(page);
  expect(back.wallId).toBeNull();
  expect(back.endWallId).toBeUndefined();
  expect(back.center.x).toBeCloseTo(6, 1);
});

test('held up the sheet with its head at the top, it turns end for end so the tap meets the top wall', async ({ page }) => {
  // Along z, its tap at the +z (bottom) end; let go in the top-left corner.
  const { at } = await open(page, [freeTub(6, 5, true)]);
  await dragTub(page, at, 1.45, 2.85);
  await expect(page.locator('#strip-message')).toContainText('tap end against the wall');
  const t = await tubNow(page);
  expect(t.wallId).toBe('d');
  expect(t.endWallId).toBe('a');
  expect(Math.max(...t.zs) - Math.min(...t.zs)).toBeCloseTo(5, 2);
  expect(t.tap.z).toBeLessThan(t.center.z);
});

test('let go with only its end against a wall, it stands free with its tap end there', async ({ page }) => {
  // Along x, its head (-x end) let go 4" off the left wall, mid-room.
  const { at } = await open(page, [freeTub(6, 4.5)]);
  await dragTub(page, at, 2.85, 4.5);
  await expect(page.locator('#strip-message')).toContainText('tap end against that wall');
  const t = await tubNow(page);
  expect(t.wallId).toBeNull();
  expect(t.endWallId).toBeUndefined();
  expect(t.tap.x).toBeLessThan(t.center.x);
  expect(Math.min(...t.xs)).toBeCloseTo(FACE + HALF_IN, 2);
  expect(t.center.z).toBeCloseTo(4.5, 1);
});

test('a corner tub pulled well out of its corner goes free, tap end kept, and lands in another corner', async ({ page }) => {
  const corner = { id: 't', wallId: 'a', levelId: 3, view: 'plan', kind: 'tub', offset: 0, width: 5, depth: 2.5, side: 1, endWallId: 'd', dir: 1 };
  const { at } = await open(page, [corner]);
  expect((await tubNow(page)).center.z).toBeGreaterThan(0);
  // Out into the bottom-right corner, held as it was.
  await dragTub(page, at, 9.15, 7.55);
  const t = await tubNow(page);
  expect(t.wallId).toBe('c');
  expect(t.endWallId).toBe('b');
  // Its tap at the right wall now.
  expect(t.tap.x).toBeGreaterThan(t.center.x);
});
