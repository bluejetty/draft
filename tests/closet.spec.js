// The CLOSET fixture is a small room hosted on a wall: two clicks set the
// width, the body projects 2'-1" inside behind 2x4 closet walls, side walls
// skip where the run end snugs into an existing crossing wall, and the door
// comes off the DD/D ladder by the width that fits between the side walls.
//
// Moved off the old page (MODEL.dc.html), 28 Nov 2026: the CLOSET chip on
// MODEL.html's BUILD pane, the same closets.js door table.
//
// THE CHIP IS GONE (jb, 1 Dec 2026: "oh ya the other 'BEDROOM / CLOSET
// button' that one lets delete it, this one much better" -- the CLOSET SHELF
// in BUILT-INS). Closets already in a file still load, draw and pick, and
// the placing code stays, so these arm the kind the way the chip did.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const drawing = walls => ({
  version: 1, board: 'drafting', activeLevelIdx: 2, nextDrawingItemId: 50,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  walls, fixtures: [],
  // A FRAME LINE well clear of the walls, so the plan fits wide enough to aim at.
  lines: [{ id: 1, levelId: 3, view: 'plan', start: { x: -24, y: 0, z: -14 }, end: { x: 24, y: 0, z: -14 } }],
  floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [],
  boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
const ONE_WALL = () => [W('w', [-10, 0], [10, 0])];

async function open(page, walls = ONE_WALL()) {
  await h.openEditor(page, { drawing: drawing(walls), url: '/MODEL.html?level=3&left=1&lpane=build', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  return h.planFrame(page);
}
const chip = page => page.locator('[data-fixture-kind="closet"]');
async function arm(page) {
  await page.evaluate(() => {
    fixtureKindId = 'closet';
    washroomPreset = null;
    kitchenPreset = null;
    fixtureRunStart = null;
    setTool('fixture');
    syncFixturePanel();
  });
}
async function press(page, at, x, z) {
  await page.mouse.move(...at(x, z));
  await page.waitForTimeout(40);
  await page.mouse.click(...at(x, z));
  await page.waitForTimeout(120);
}
async function saved(page) {
  await page.locator('#save').click();
  await expect(page.locator('#save')).toHaveText(/SAVE/, { timeout: 6000 });
  await page.waitForTimeout(200);
  return h.savedDrawing(page);
}

test('CLOSET is no longer on the BUILD pane; CLOSET SHELF is, in BUILT-INS', async ({ page }) => {
  await open(page);
  await expect(page.locator('[data-tool-group="fixture-bedroom"]')).toBeVisible();
  await expect(chip(page)).toHaveCount(0);
  await expect(page.locator('[data-fixture-pop="built-ins"]')).toBeVisible();
});

test('two clicks along a wall place a closet on A-FIXT with the clicked width', async ({ page }) => {
  const { at } = await open(page);
  await arm(page);
  await press(page, at, -3, 0.4);
  await press(page, at, 3, 0.4);

  const d = await saved(page);
  expect(d.fixtures).toHaveLength(1);
  const closet = d.fixtures[0];
  expect(closet.kind).toBe('closet');
  expect(closet.layer).toBe('A-FIXT');
  expect(closet.wallId).toBe('w');
  expect(closet.width).toBeCloseTo(6, 0);          // the two clicks are 6ft apart
  expect(closet.offset).toBeCloseTo(10, 0);        // centred on the wall
  expect(closet.depth).toBeCloseTo(2 + 1 / 12 + 3.5 / 12, 5); // 2'-1" inside + 2x4 front wall
  expect(closet.side).toBe(1);
});

test('a run too narrow for a D18 refuses the closet, and says so', async ({ page }) => {
  const { at } = await open(page);
  await arm(page);
  await press(page, at, 0, 0.4);
  await press(page, at, 1.5, 0.4); // 1'-6" -- under D18 + framing clearance
  await expect(page.locator('#strip-message')).toContainText('Too narrow for a closet');
  expect((await saved(page)).fixtures ?? []).toHaveLength(0);
});

test('closets survive a reload attached to their walls', async ({ page }) => {
  const { at } = await open(page);
  await arm(page);
  await press(page, at, -2, 0.4);
  await press(page, at, 4, 0.4);
  await saved(page);

  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const d = await h.savedDrawing(page);
  expect(d.fixtures).toHaveLength(1);
  expect(d.fixtures[0].kind).toBe('closet');
  expect(d.fixtures[0].wallId).toBe('w');
});

test('a run click near a wall corner node still starts the closet', async ({ page }) => {
  const { at } = await open(page, [...ONE_WALL(), W('x', [-10, -8], [-10, 2])]);
  await arm(page);
  await press(page, at, -9.6, 0.3); // within node-grab range of the corner
  await press(page, at, -5, 0.3);
  const d = await saved(page);
  expect(d.fixtures).toHaveLength(1);
  expect(d.fixtures[0].kind).toBe('closet');
});

test('a click on the opposite wall face restarts the run instead of spanning faces', async ({ page }) => {
  const { at } = await open(page);
  await arm(page);
  await press(page, at, -6, 0.4);  // start on the south face
  await press(page, at, -1, -0.4); // north face -- restarts, no closet yet
  expect((await saved(page)).fixtures ?? []).toHaveLength(0);

  await press(page, at, 4, -0.4);  // completes the north-face run
  const d = await saved(page);
  expect(d.fixtures).toHaveLength(1);
  expect(d.fixtures[0].side).toBe(-1);
  expect(d.fixtures[0].width).toBeCloseTo(5, 0);
});
