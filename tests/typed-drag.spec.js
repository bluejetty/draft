// A DRAG UNDER SELECT, MADE EXACT BY A TYPED LENGTH.
//
// Movie, 20 Oct: "when i move the line it doesn't allow me to enter the LENGTH
// textbox to allow it to go a certain distance from initial point" -- "also
// when i grab an enpoint NODE, i'd like to move it over 1/16" by typing into
// the length box". The MOVE verb took a typed length after its drag (#814);
// a line or wall dragged by its body, an assembly, and an end node dragged
// under SELECT now do the same: drag it the way it goes, type the distance,
// ENTER, and it is exactly that far from where it started. One UNDO.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const P = (x, z) => ({ x, y: 0, z });
const drawing = () => ({
  version: 1, board: 'drafting',
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 20,
  walls: [{ id: 'w1', start: P(-10, 0), end: P(0, 0), levelId: 3, view: 'plan',
    wallType: 'stud_2x4', refLine: 'center' }],
  lines: [{ id: 'l1', start: P(-10, 6), end: P(0, 6), levelId: 3, view: 'plan' }],
  floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
});

async function open(page) {
  await h.openEditor(page, { drawing: drawing(), bucket: BUCKET, url: '/MODEL.html', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  return h.planFrame(page);
}
async function saved(page) {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
}
async function drag(page, from, to) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 });
  await page.mouse.move(...to, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(150);
}

test('a line dragged by its body, then a typed length: exactly that far, one UNDO', async ({ page }) => {
  const { at } = await open(page);
  // AN EARLIER EDIT, for the second UNDO to reach: the wall dragged down 2 ft.
  await page.mouse.click(...at(-5, 0));
  await page.waitForTimeout(120);
  await drag(page, at(-5, 0), at(-5, -2));
  // PICKED, THEN GRABBED: the page's own two-step.
  await page.keyboard.press('Escape');
  await page.mouse.click(...at(-6.5, 6));
  await page.waitForTimeout(120);
  await drag(page, at(-6.5, 6), at(-6.5, 8));
  const box = page.locator('#frozen-length');
  await expect(box, 'the box takes a number after the drag').toBeEnabled();
  await page.keyboard.type("4'6");
  await expect(box).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#strip-message')).toContainText('Moved');
  let d = await saved(page);
  const line = d.lines.find(l => l.id === 'l1');
  expect(line.start.z, "exactly 4'-6\" from where it started").toBeCloseTo(10.5, 6);
  expect(line.end.z).toBeCloseTo(10.5, 6);
  await page.keyboard.press('Control+z');
  d = await saved(page);
  expect(d.lines.find(l => l.id === 'l1').start.z, 'one UNDO').toBeCloseTo(6, 6);
  // AND NOTHING LEFT BEHIND: the next UNDO is the wall's, not a dead step.
  const wallZ = d.walls.find(w => w.id === 'w1').start.z;
  expect(wallZ, 'the earlier drag stands').toBeLessThan(-1);
  await page.keyboard.press('Control+z');
  d = await saved(page);
  expect(d.walls.find(w => w.id === 'w1').start.z, 'the second UNDO takes the wall back').toBeCloseTo(0, 6);
});

test('an end NODE dragged a hair, then 1/16" typed: it sits a sixteenth from where it was', async ({ page }) => {
  const { at } = await open(page);
  await page.mouse.click(...at(-5, 0));
  await page.waitForTimeout(120);
  // The wall's west end, pulled a little further west.
  await drag(page, at(-10, 0), at(-10.6, 0));
  await expect(page.locator('#frozen-length')).toBeEnabled();
  await page.keyboard.type('1/16"');
  await page.keyboard.press('Enter');
  let d = await saved(page);
  const wall = d.walls.find(w => w.id === 'w1');
  expect(wall.start.x, 'a sixteenth of an inch west').toBeCloseTo(-10 - 1 / 192, 6);
  expect(wall.start.z, 'and not off its line').toBeCloseTo(0, 3);
  await page.keyboard.press('Control+z');
  d = await saved(page);
  expect(d.walls.find(w => w.id === 'w1').start.x, 'one UNDO').toBeCloseTo(-10, 6);
});

test('another tool put in hand ends it: the box is that tool\'s again', async ({ page }) => {
  const { at } = await open(page);
  await page.mouse.click(...at(-6.5, 6));
  await page.waitForTimeout(120);
  await drag(page, at(-6.5, 6), at(-6.5, 8));
  await expect(page.locator('#frozen-length')).toBeEnabled();
  await h.armFromRail(page, 'line');
  await page.mouse.move(...at(4, 10));
  await page.waitForTimeout(100);
  await expect(page.locator('#frozen-length'), 'nothing to type into until a run is in hand').toBeDisabled();
  await page.keyboard.type('3');
  await page.keyboard.press('Enter');
  const d = await saved(page);
  expect(d.lines.find(l => l.id === 'l1').start.z, 'the dragged line stayed where the drag left it')
    .toBeCloseTo((await saved(page)).lines.find(l => l.id === 'l1').end.z, 6);
  await expect(page.locator('#strip-message')).not.toContainText('Moved 3');
});

// THE SAME WITH A DOOR AND A WINDOW ON THE WALL (jb, 24 Dec 2026: "i'd like
// to move this wall node over 2ft ... press 'm' .. and enter 2' into the
// distance box, when it places the node it only moves it to where the cursor
// position is (not the distance that was specified)"). The end's openings
// stay put, which puts the drag on the undo stack as a batch.
const withOpenings = () => ({ ...drawing(), fenestrations: [
  { id: 'far', wallId: 'w1', levelId: 3, view: 'plan', type: 'window', offset: 8, width: 2, sillHeight: 3, headHeight: 6.67 },
  { id: 'near', wallId: 'w1', levelId: 3, view: 'plan', type: 'window', offset: 2.5, width: 2, sillHeight: 3, headHeight: 6.67 }] });
async function openWith(page) {
  await h.openEditor(page, { drawing: withOpenings(), bucket: BUCKET, url: '/MODEL.html', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  const { at } = await h.planFrame(page);
  await page.mouse.click(...at(-5, 0));
  await page.waitForTimeout(120);
  return at;
}
const wallAt = d => d.walls.find(w => w.id === 'w1').start.x;
const offsets = d => Object.fromEntries(d.fenestrations.map(f => [f.id, f.offset]));

for (const when of ['before the release', 'after it']) {
  test(`an end NODE with windows on its wall, M and 1' typed ${when}: one foot, the windows where they stood`, async ({ page }) => {
    const at = await openWith(page);
    await page.mouse.move(...at(-10, 0));
    await page.mouse.down();
    await page.mouse.move(...at(-9.7, 0), { steps: 4 });
    await page.mouse.move(...at(-9.4, 0), { steps: 4 });
    if (when === 'after it') await page.mouse.up();
    await page.keyboard.press('m');
    await page.keyboard.type("1'");
    await expect(page.locator('#frozen-length')).toHaveValue("1'");
    if (when === 'after it') await page.keyboard.press('Enter'); else await page.mouse.up();
    await expect(page.locator('#strip-message')).toContainText('Moved');
    let d = await saved(page);
    expect(wallAt(d)).toBeCloseTo(-9, 6);
    expect(offsets(d)).toEqual({ far: 7, near: 1.5 });
    await page.keyboard.press('Control+z');
    d = await saved(page);
    expect(wallAt(d), 'one UNDO').toBeCloseTo(-10, 6);
    expect(offsets(d)).toEqual({ far: 8, near: 2.5 });
  });
}

test('typed past a window, the window goes; typed short of it after, it is back', async ({ page }) => {
  const at = await openWith(page);
  await drag(page, at(-10, 0), at(-9.4, 0));
  await page.keyboard.type("3'");
  await page.keyboard.press('Enter');
  await expect(page.locator('#strip-message')).toContainText('1 off the wall now');
  let d = await saved(page);
  expect(wallAt(d)).toBeCloseTo(-7, 6);
  expect(offsets(d)).toEqual({ far: 5 });
  await page.keyboard.press('r');
  await page.keyboard.type("0'6");
  await page.keyboard.press('Enter');
  d = await saved(page);
  expect(wallAt(d)).toBeCloseTo(-9.5, 6);
  expect(offsets(d)).toEqual({ far: 7.5, near: 2 });
  await page.keyboard.press('Control+z');
  d = await saved(page);
  expect(wallAt(d)).toBeCloseTo(-10, 6);
  expect(offsets(d)).toEqual({ far: 8, near: 2.5 });
});
