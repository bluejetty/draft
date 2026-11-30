// AUTO DIMS FOLLOW A MOVE TOOL MOVE (jb, 30 Nov 2026: "when i moved the walls
// the dimensions didn't follow them. can the dims 'stick' to the walls,
// windows etc"). A drag with SELECT re-laid the auto strings; MOVE, the arrow
// nudge, ROTATE, FLIP and STRETCH did not, so the strings stood still over
// walls that had gone.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const W = (id, a, b, type = 'stud_2x6') => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: type, refLine: 'center', baseHeight: 0, topHeight: 8 });
const drawing = () => ({
  version: 1, board: 'drafting',
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 20,
  walls: [W('n', [0, 0], [24, 0]), W('e', [24, 0], [24, 16]), W('s', [24, 16], [0, 16]), W('w', [0, 16], [0, 0]),
    W('i1', [10, 0], [10, 16], 'stud_2x4'), W('i2', [16, 0], [16, 16], 'stud_2x4')],
  lines: [], floors: [], roofs: [], dimensions: [], fenestrations: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
async function open(page) {
  await h.openEditor(page, { drawing: drawing(), bucket: BUCKET, url: '/MODEL.html?level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const levels = page.getByRole('button', { name: 'LEVELS / LAYERS' });
  if (await levels.getAttribute('aria-expanded') === 'true') await levels.click();
  await page.evaluate(() => { placeAutoDims(3, 'plan'); paint(); });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  return h.planFrame(page);
}
// THE INTERIOR STRING'S STATIONS ALONG X: every end of every A-DIMS-INT piece.
const intXs = page => page.evaluate(() => [...new Set((drawing.dimensions || [])
  .filter(d => d.auto === true && d.layer === 'A-DIMS-INT' && Number(d.levelId) === 3)
  .filter(d => Math.abs(d.start.z - d.end.z) < 1e-6)
  .flatMap(d => [d.start.x, d.end.x]).map(x => Math.round(x * 1000) / 1000))].sort((a, b) => a - b));
const click = async (page, at, x, z) => { await page.mouse.click(...at(x, z)); await page.waitForTimeout(100); };
async function drag(page, at, from, to) {
  await page.mouse.move(...at(...from));
  await page.mouse.down();
  await page.mouse.move(...at(...to), { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(150);
}
const T = 3.5 / 24;   // half a 2x4
const r = n => Math.round(n * 1000) / 1000;

test('MOVE of two interior walls takes the auto strings with them, and one UNDO puts both back', async ({ page }) => {
  const { at } = await open(page);
  const before = await intXs(page);
  expect(before, 'the faces of both walls are on the string').toEqual(expect.arrayContaining([r(10 - T), r(10 + T), r(16 - T), r(16 + T)]));
  await click(page, at, 10, 8);
  await page.keyboard.down('Shift');
  await click(page, at, 16, 8);
  await page.keyboard.up('Shift');
  await page.locator('#model-move').click();
  await drag(page, at, [13, 8], [15, 8]);
  const xs = await page.evaluate(() => ['i1', 'i2'].map(id => drawing.walls.find(w => w.id === id).start.x));
  const dx = xs[0] - 10;
  expect(Math.abs(dx), 'the walls moved').toBeGreaterThan(0.5);
  const after = await intXs(page);
  expect(after, 'the string re-laid on the moved faces').toEqual(expect.arrayContaining([r(10 + dx - T), r(10 + dx + T), r(16 + dx - T), r(16 + dx + T)]));
  expect(after).not.toContain(r(10 - T));
  await page.keyboard.press('Escape');
  await page.locator('#model-undo').click();
  await page.waitForTimeout(150);
  expect(await intXs(page), 'UNDO puts the walls and the strings back').toEqual(before);
});

test('the arrow nudge takes the auto strings too', async ({ page }) => {
  const { at } = await open(page);
  const before = await intXs(page);
  await click(page, at, 10, 8);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(150);
  const x = await page.evaluate(() => drawing.walls.find(w => w.id === 'i1').start.x);
  expect(x).not.toBe(10);
  const after = await intXs(page);
  expect(after).toEqual(expect.arrayContaining([r(x - T), r(x + T)]));
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect(await intXs(page)).toEqual(before);
});

test('MOVE made exact by a typed length lays the strings at the exact place, and one UNDO puts it all back', async ({ page }) => {
  const { at } = await open(page);
  const before = await intXs(page);
  const count = () => page.evaluate(() => drawing.dimensions.filter(d => d.auto === true).length);
  const n = await count();
  await click(page, at, 10, 8);
  await page.locator('#model-move').click();
  await drag(page, at, [10, 8], [12, 8]);
  const box = page.locator('#frozen-length');
  await box.fill('0-9 1/2');
  await box.press('Enter');
  await page.waitForTimeout(150);
  const x = await page.evaluate(() => drawing.walls.find(w => w.id === 'i1').start.x);
  expect(r(x), 'nine and a half inches over').toBe(r(10 + 9.5 / 12));
  expect(await intXs(page)).toEqual(expect.arrayContaining([r(x - T), r(x + T)]));
  expect(await count(), 'no strings left over from the drag').toBe(n);
  await page.keyboard.press('Escape');
  await page.locator('#model-undo').click();
  await page.waitForTimeout(150);
  expect(await intXs(page)).toEqual(before);
});
