// THE ASSEMBLY KEY (Movie, 18 Oct).
//
// "can we put it up in with the other main letters and allow the user to
// press Y first and THEN puts them into select mode the items and THEn press
// ENTER or DOUBLE CLICK or press Y again to close the assembly as one new
// unit with the items within moving, copy rotate as one unit" -- and before
// that, "just tried pressing Y ENTER as a command and it didn't assemble the
// WC s that i picked": the Y on the panel's button was a label nothing
// listened to.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center' });
// Three free walls, and two more already an assembly -- a WC, say.
const WALLS = [W('a', [0, 0], [6, 0]), W('b', [0, 4], [6, 4]), W('c', [0, 8], [6, 8]),
  W('wc1', [10, 0], [16, 0]), W('wc2', [16, 0], [16, 6])];
const drawing = () => ({
  version: 1, board: 'drafting',
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0, nextDrawingItemId: 20, nextGroupId: 2,
  walls: WALLS, lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [{ id: 'group-1', name: 'WC 1', fixed: true, stretchBehavior: 'rigid',
    members: [{ type: 'wall', id: 'wc1' }, { type: 'wall', id: 'wc2' }] }],
  levelLocks: [], underlays: [],
});

async function open(page) {
  await h.openEditor(page, { drawing: drawing(), bucket: BUCKET, url: '/MODEL.html?left=1&lpane=drafting', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  return h.planFrame(page);
}
const key = page => page.locator('[data-tool-key="assembly"]');
const click = async (page, at, x, z) => { await page.mouse.click(...at(x, z)); await page.waitForTimeout(80); };
async function saved(page) {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
}
const ids = g => g.members.map(m => m.id).sort();

test('ASSEMBLY is a key among the DRAW / EDIT letters, Y on its face', async ({ page }) => {
  await open(page);
  await expect(key(page)).toBeVisible();
  await expect(key(page)).toContainText('Y');
  await expect(key(page)).toContainText('ASSEMBLY');
});

test('Y, click two walls -- no Shift -- and ENTER: one new assembly of both', async ({ page }) => {
  const { at } = await open(page);
  await page.keyboard.press('y');
  await expect(key(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#strip-message')).toContainText('ASSEMBLY');
  await click(page, at, 3, 0);
  await click(page, at, 3, 4);
  await page.keyboard.press('Enter');
  await expect(key(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#strip-message')).toContainText('2 items move, copy and rotate as one');
  const d = await saved(page);
  const made = d.groups.find(g => g.id !== 'group-1');
  expect(ids(made)).toEqual(['a', 'b']);
  expect(made.fixed).toBe(true);
});

test('a second click takes one back out; Y again closes it', async ({ page }) => {
  const { at } = await open(page);
  await page.keyboard.press('y');
  await click(page, at, 3, 0);
  await click(page, at, 3, 4);
  await click(page, at, 3, 8);
  await click(page, at, 3, 4);
  await page.keyboard.press('y');
  const made = (await saved(page)).groups.find(g => g.id !== 'group-1');
  expect(ids(made)).toEqual(['a', 'c']);
});

test('a double-click closes it, and what it lands on is in', async ({ page }) => {
  const { at } = await open(page);
  await page.keyboard.press('y');
  await click(page, at, 3, 0);
  await page.mouse.dblclick(...at(3, 8));
  await page.waitForTimeout(100);
  const made = (await saved(page)).groups.find(g => g.id !== 'group-1');
  expect(ids(made)).toEqual(['a', 'c']);
});

test('a WC picked by one wall goes in whole: the new unit holds it and the free wall', async ({ page }) => {
  const { at } = await open(page);
  await page.keyboard.press('y');
  await click(page, at, 13, 0);
  await click(page, at, 3, 0);
  await page.keyboard.press('Enter');
  const d = await saved(page);
  expect(d.groups).toHaveLength(1);
  expect(ids(d.groups[0])).toEqual(['a', 'wc1', 'wc2']);
});

test('Escape puts it down with nothing made', async ({ page }) => {
  const { at } = await open(page);
  await page.keyboard.press('y');
  await click(page, at, 3, 0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(key(page)).toHaveAttribute('aria-pressed', 'false');
  expect((await saved(page)).groups).toHaveLength(1);
});

// Y ON A PICKED ASSEMBLY BUSTS IT (10 Nov: "select a Y'd items group and
// then press the Y command and it will break apart"), and UNDO puts it back.
test('Y with an assembly picked and nothing loose busts it; UNDO puts it back', async ({ page }) => {
  const { at } = await open(page);
  await page.keyboard.press('s');
  await click(page, at, 13, 0);
  await page.keyboard.press('y');
  await expect(key(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#strip-message')).toContainText('WC 1 busted');
  expect((await saved(page)).groups).toHaveLength(0);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(100);
  const d = await saved(page);
  expect(d.groups).toHaveLength(1);
  expect(ids(d.groups[0])).toEqual(['wc1', 'wc2']);
});

// PICK FIRST, THEN Y (jb, 21 Dec 2026: "i'd like it to also work if i choose
// all the object i'd like to assemble and then select Y assemble after
// choosing the items"): two or more units picked, Y makes the assembly at once.
test('pick two loose walls, then Y: one new assembly at once, nothing left armed', async ({ page }) => {
  const { at } = await open(page);
  await page.keyboard.press('s');
  await click(page, at, 3, 0);
  await page.keyboard.down('Shift');
  await click(page, at, 3, 4);
  await page.keyboard.up('Shift');
  await page.keyboard.press('y');
  await expect(key(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#strip-message')).toContainText('ASSEMBLY 2 made');
  const d = await saved(page);
  expect(d.groups).toHaveLength(2);
  expect(ids(d.groups[1])).toEqual(['a', 'b']);
});

test('one loose wall picked, then Y: ASSEMBLY arms with it in, the next click adds, Y closes', async ({ page }) => {
  const { at } = await open(page);
  await page.keyboard.press('s');
  await click(page, at, 3, 0);
  await page.keyboard.press('y');
  await expect(key(page)).toHaveAttribute('aria-pressed', 'true');
  await click(page, at, 3, 8);
  await page.keyboard.press('y');
  const d = await saved(page);
  expect(d.groups).toHaveLength(2);
  expect(ids(d.groups[1])).toEqual(['a', 'c']);
});

test('Y with a loose wall beside a picked assembly makes the new unit at once, and UNDO takes it away', async ({ page }) => {
  const { at } = await open(page);
  await page.keyboard.press('s');
  await click(page, at, 13, 0);
  await page.keyboard.down('Shift');
  await click(page, at, 3, 0);
  await page.keyboard.up('Shift');
  await page.keyboard.press('y');
  await expect(key(page)).toHaveAttribute('aria-pressed', 'false');
  let d = await saved(page);
  expect(d.groups).toHaveLength(1);
  expect(ids(d.groups[0])).toEqual(['a', 'wc1', 'wc2']);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(100);
  d = await saved(page);
  expect(d.groups).toHaveLength(1);
  expect(ids(d.groups[0])).toEqual(['wc1', 'wc2']);
});
