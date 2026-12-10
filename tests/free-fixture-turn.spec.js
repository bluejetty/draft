// A FREE FIXTURE TURNS (Movie, 25 Oct: "the VANITY doesn't go with its back
// towards the wall, it seems to only get positioned this way and i tried to
// rotate it ... didn't work"). Dropped away from every wall, a piece stands
// with its back to the top of the sheet. ROTATE turns it where it stands.
//
// AND IT KEEPS THE WAY IT IS TURNED (jb, 9 Dec 2026: "the sink keeps
// flipping to the wrong wall. can we make it so that the sink doesn't rotate
// and grab walls unless the user uses the rotate command"): dragged with a
// SIDE against a wall it goes on side-on (ATTACH L / R), still facing the
// way it did; in a corner its back goes on the wall its back is against,
// however near the side wall is; and ROTATE turns a piece on a wall too.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const LEVELS = [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 },
  { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }];
// A 30" x 24" VANITY standing free, its back along z = 4, its middle at x 15.
const VAN = () => ({ id: 'van', wallId: null, levelId: 3, view: 'plan', kind: 'vanity', width: 2.5, depth: 2, side: 1,
  offset: 2.5, host: { id: 'free:van', start: { x: 12.5, y: 0, z: 4 }, end: { x: 17.5, y: 0, z: 4 },
    wallType: 'stud_2x4', refLine: 'center', levelId: 3, view: 'plan' } });
const drawing = (fixtures = [VAN()]) => ({
  version: 1, board: 'drafting', levels: LEVELS, activeLevelIdx: 2, nextDrawingItemId: 50,
  walls: [W('back', [0, 0], [20, 0]), W('end', [20, 0], [20, 12])],
  fixtures,
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [],
  boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
async function open(page, fixtures) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), drawing(fixtures));
  await page.goto('/MODEL.html?level=3');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
async function saved(page) {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
}
const geoOf = (page, d) => page.evaluate(d => {
  const g = window.DraftFixtureGeometry.fixtureGeometry(d.walls, d.fixtures.find(f => f.id === 'van'));
  const r = p => [Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100];
  return { corners: g.corners.map(r), center: r(g.center) };
}, d);
async function drag(page, at, from, to) {
  await page.mouse.click(...at(...from));
  await page.waitForTimeout(100);
  await page.mouse.move(...at(...from));
  await page.mouse.down();
  await page.waitForTimeout(120);
  await page.mouse.move(...at(...to), { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(150);
}

test('a free vanity dragged with its SIDE against a wall goes on side-on, still facing down the sheet', async ({ page }) => {
  const { at } = await open(page);
  // ITS RIGHT SIDE (x 16.25) TO THE WALL AT x 20: three and a half feet over.
  await drag(page, at, [15, 5], [18.5, 5]);
  await expect(page.locator('#strip-message')).toContainText('its right side to it');
  const d = await saved(page);
  const van = d.fixtures.find(f => f.id === 'van');
  expect(van.wallId, 'on the end wall').toBe('end');
  expect(van.attach, 'on its right side').toBe('right');
  const g = await geoOf(page, d);
  // 30" ACROSS x AS IT WAS, its right side at the wall's face.
  const xs = g.corners.map(c => c[0]), zs = g.corners.map(c => c[1]);
  expect(Math.max(...xs)).toBeGreaterThan(19.5);
  expect(Math.round((Math.max(...xs) - Math.min(...xs)) * 100) / 100).toBe(2.5);
  expect(Math.round((Math.max(...zs) - Math.min(...zs)) * 100) / 100).toBe(2);
});

// jb's WC 1 (9 Dec 2026): a 5'-0" x 2'-2" VANITY let go in a corner, its back
// by the top wall and its end an inch nearer the side wall, turned a quarter
// and went on the side wall. It goes on the top wall, turned as it was.
test('let go in a corner with its end nearer the side wall, it goes on the wall its back is against, not turned', async ({ page }) => {
  const big = { ...VAN(), width: 5, depth: 2 + 2 / 12, offset: 5 };
  big.host = { ...big.host, start: { x: 10, y: 0, z: 4 }, end: { x: 20, y: 0, z: 4 } };
  const { at } = await open(page, [big]);
  const was = await geoOf(page, await saved(page));
  // Its back 4" off the back wall's face, its right end 2" off the end wall's.
  const face = 2.75 / 12;
  const to = [20 - face - 2 / 12 - 2.5, face + 4 / 12 + (2 + 2 / 12) / 2];
  await drag(page, at, was.center, [was.center[0] + (to[0] - was.center[0]), was.center[1] + (to[1] - was.center[1])]);
  await expect(page.locator('#strip-message')).toContainText('its back to it');
  await expect(page.locator('#attach-ask')).toBeHidden();
  const d = await saved(page);
  const van = d.fixtures.find(f => f.id === 'van');
  expect(van.wallId, 'on the back wall').toBe('back');
  expect(van.attach).toBeUndefined();
  const g = await geoOf(page, d);
  const xs = g.corners.map(c => c[0]);
  expect(Math.round((Math.max(...xs) - Math.min(...xs)) * 100) / 100, 'still 5 ft across').toBe(5);
});

test('ROTATE turns a vanity on a wall: it comes off and stands free, turned; UNDO puts it back on its wall', async ({ page }) => {
  const onWall = { id: 'van', wallId: 'back', levelId: 3, view: 'plan', kind: 'vanity', width: 2.5, depth: 2, side: 1, offset: 10 };
  const { at } = await open(page, [onWall]);
  const was = await geoOf(page, await saved(page));
  const side = (await saved(page)).fixtures[0].side;
  await page.mouse.click(...at(...was.center));
  await page.waitForTimeout(120);
  await page.locator('#model-rotate').click();
  await page.locator('[data-rotate-by="90"]').click();
  await expect(page.locator('#strip-message')).toContainText('standing free');
  let d = await saved(page);
  expect(d.fixtures[0].wallId).toBeNull();
  const now = await geoOf(page, d);
  expect(now.center, 'in place').toEqual(was.center);
  const span = (g, i) => Math.round((Math.max(...g.corners.map(c => c[i])) - Math.min(...g.corners.map(c => c[i]))) * 100) / 100;
  expect(span(now, 1), 'a quarter turn: 30" down the sheet now').toBe(2.5);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  d = await saved(page);
  expect(d.fixtures[0].wallId).toBe('back');
  expect(d.fixtures[0].host).toBeUndefined();
  expect(d.fixtures[0].side).toBe(side);
  expect((await geoOf(page, d)).corners).toEqual(was.corners);
});

test('ROTATE turns a free vanity a quarter about its own middle, and UNDO turns it back', async ({ page }) => {
  const { at } = await open(page);
  await page.mouse.click(...at(15, 5));
  await page.waitForTimeout(120);
  const was = await geoOf(page, await saved(page));
  await page.locator('#model-rotate').click();
  await page.locator('[data-rotate-by="90"]').click();
  await expect(page.locator('#strip-message')).toContainText('Turned 90');
  const now = await geoOf(page, await saved(page));
  expect(now.center, 'in place').toEqual(was.center);
  // A QUARTER TURN: 30" across x became 30" down z.
  const span = (g, i) => Math.max(...g.corners.map(c => c[i])) - Math.min(...g.corners.map(c => c[i]));
  expect(Math.round(span(was, 0) * 100) / 100).toBe(2.5);
  expect(Math.round(span(now, 1) * 100) / 100).toBe(2.5);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect((await geoOf(page, await saved(page))).corners).toEqual(was.corners);
});

test('FLIP top for bottom turns a free vanity to face the other way, in place', async ({ page }) => {
  const { at } = await open(page);
  await page.mouse.click(...at(15, 5));
  await page.waitForTimeout(120);
  const was = await geoOf(page, await saved(page));
  await page.locator('#model-flip').click();
  await page.locator('[data-flip-axis="z"]').click();
  await expect(page.locator('#strip-message')).toContainText('Flipped');
  const now = await geoOf(page, await saved(page));
  expect(now.center, 'in place').toEqual(was.center);
  // ITS BACK WAS THE TOP EDGE; NOW IT IS THE BOTTOM.
  expect(now.corners[0][1]).toBeGreaterThan(now.corners[3][1]);
  expect(was.corners[0][1]).toBeLessThan(was.corners[3][1]);
});
