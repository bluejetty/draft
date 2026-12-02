// OBJ / PROP WHILE PLACING (jb, 2 Dec 2026): "when i'm placing objects walls
// doors etc. can we show the OBJ PROP of what will be placed so i can change
// it if i need to as i go". With a placing tool in hand the window holds that
// tool's panel; a change holds for every placement after it and never for
// what is already down; put the tool down and it goes back to what is picked.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const drawing = () => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('a', [0, 0], [20, 0]), W('b', [0, 0], [0, 12]), W('c', [20, 0], [20, 12]), W('d', [0, 12], [3.5, 12])],
  fixtures: [], fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});
async function open(page) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await page.setViewportSize({ width: 1366, height: 700 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), drawing());
  await page.goto('/MODEL.html?level=3&right=1&left=1&lpane=build&pane=levels');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const inked = page => page.evaluate(() => [...document.querySelectorAll('#objprop [data-objprop-view]')].map(cv => {
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n += 1;
  return [cv.dataset.objpropView, n > 50];
}));
const type = async (input, text) => { await input.fill(text); await input.press('Enter'); };

test('door tool: OBJ / PROP shows the next door; a width typed there is the next doors\' and not the placed one\'s', async ({ page }) => {
  const { at } = await open(page);
  await page.locator('#objprop-tab').click();
  const win = page.locator('#objprop');
  await expect(win.locator('[data-objprop-title]')).toHaveText('PICK ANYTHING TO SEE ITS PROPERTIES');
  await page.evaluate(() => setTool('fenestration'));
  await expect(win.locator('[data-objprop-title]')).toHaveText(/^NEXT DOOR/);
  await expect(win.locator('.objprop-views')).toBeHidden();
  await expect(win.locator('[data-prop-field="width"]')).toHaveValue('3\'-0"');
  await page.mouse.click(...at(5, 0));
  await type(win.locator('[data-prop-field="width"]'), '2-6');
  await expect(win.locator('[data-prop-field="width"]')).toHaveValue('2\'-6"');
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/1-door-tool-objprop.png` });
  // The PROPERTIES box shows the same number: one setting, two places.
  await expect(page.locator('#props-slot [data-prop-field="width"]')).toHaveValue('2\'-6"');
  await page.mouse.click(...at(12, 0));
  await page.mouse.click(...at(16, 0));
  const widths = await page.evaluate(() => drawing.fenestrations.map(f => f.width));
  expect(widths).toEqual([3, 2.5, 2.5]);
  // A WINDOW reads as one.
  await win.locator('[data-prop-row="opening"] button', { hasText: 'WINDOW' }).click();
  await expect(win.locator('[data-objprop-title]')).toHaveText(/^NEXT WINDOW/);
  // Put down, it goes back to what is picked: nothing.
  await page.keyboard.press('s');
  await expect(win.locator('[data-objprop-title]')).toHaveText('PICK ANYTHING TO SEE ITS PROPERTIES');
});

test('wall tool: the next wall\'s panel shows', async ({ page }) => {
  await open(page);
  await page.locator('#objprop-tab').click();
  await page.evaluate(() => setTool('wall'));
  const win = page.locator('#objprop');
  await expect(win.locator('[data-objprop-title]')).toHaveText(/^NEXT WALL/);
  await expect(win.locator('[data-prop-row="wall type"]')).toBeVisible();
});

test('fixture tool: the next fridge drawn in four views, its width and depth held for every fridge after, RESET SIZE', async ({ page }) => {
  const { at } = await open(page);
  await page.locator('#objprop-tab').click();
  await page.locator('#tool-slot [data-fixture-kind="fridge"]').click();
  const win = page.locator('#objprop');
  await expect(win.locator('[data-objprop-title]')).toHaveText(/^NEXT FRIDGE/);
  await expect(win.locator('.objprop-views')).toBeVisible();
  expect(await inked(page)).toEqual([['top', true], ['front', true], ['left', true], ['right', true]]);
  await expect(win.locator('[data-prop-field="width"]')).toHaveValue('3\'-0"');
  // A piece pressed onto a wall asks which side it backs onto; BACK.
  const place = async x => {
    await page.mouse.click(...at(x, 1.5));
    if (await page.evaluate(() => !!attachPending)) await page.keyboard.press('b');
  };
  await place(4);
  // WIDTH typed, then a press straight on DEPTH: the box pressed keeps the caret.
  await win.locator('[data-prop-field="width"]').fill('2-9');
  await win.locator('[data-prop-field="depth"]').click();
  const focused = page.locator('#objprop :focus');
  await expect(focused).toHaveAttribute('data-prop-field', 'depth');
  await focused.fill('2-4');
  await focused.press('Enter');
  await expect(win.locator('[data-prop-field="depth"]')).toHaveValue('2\'-4"');
  await place(10);
  await place(16);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/2-fridge-tool-objprop.png` });
  const sizes = await page.evaluate(() => drawing.fixtures.map(f => [f.width, Math.round(f.depth * 1200) / 1200]));
  expect(sizes).toEqual([[3, 2.5], [2.75, Math.round(28 / 12 * 1200) / 1200], [2.75, Math.round(28 / 12 * 1200) / 1200]]);
  // Another kind keeps its own; back to FRIDGE, the held size is still there.
  await page.locator('#tool-slot [data-fixture-kind="stove"]').click();
  await expect(win.locator('[data-objprop-title]')).toHaveText(/^NEXT STOVE/);
  await expect(win.locator('[data-prop-field="width"]')).toHaveValue('2\'-6"');
  await page.locator('#tool-slot [data-fixture-kind="fridge"]').click();
  await expect(win.locator('[data-prop-field="width"]')).toHaveValue('2\'-9"');
  await win.locator('[data-fixture-size-reset]').click();
  await expect(win.locator('[data-prop-field="width"]')).toHaveValue('3\'-0"');
  await expect(win.locator('[data-fixture-size-reset]')).toHaveCount(0);
});

test('a door refused on a short wall says the most it can take', async ({ page }) => {
  const { at } = await open(page);
  await page.evaluate(() => setTool('fenestration'));
  await page.mouse.click(...at(1.75, 12));
  await expect(page.locator('body')).toContainText(/TOO BIG — that wall is too short to carry a 3'-0" opening\. The most it can take is/);
});
