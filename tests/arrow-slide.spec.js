// THE ARROWS SLIDE DOORS, WINDOWS AND WALL PIECES ALONG THEIR WALL (jb, 25
// Dec 2026: "do the snapping copying arrow key fixes"): an inch a press, a
// foot with Ctrl, one UNDO each.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 9,
  start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const O = (id, wallId, type, offset, width = 3) => ({ id, wallId, levelId: 3, view: 'plan', type, offset, width,
  sillHeight: type === 'door' ? 0 : 3, headHeight: 7 });
const C = (id, offset, more = {}) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind: 'cabinet', offset, width: 2, depth: 2, side: 1, ...more });
const FILE = {
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 90,
  // `c` is drawn right to left, `s` slants.
  walls: [W('a', [0, 0], [30, 0]), W('b', [30, 0], [30, 20]), W('c', [30, 20], [0, 20]), W('d', [0, 20], [0, 0]), W('s', [8, 8], [14, 14])],
  fenestrations: [O('win', 'c', 'window', 10), O('door', 'b', 'door', 8), O('w2', 'b', 'window', 13), O('sl', 's', 'door', 4, 2.5)],
  fixtures: [C('c1', 10), C('c2', 12), C('stove', 20, { kind: 'stove', width: 2.5 }), C('dw', 24, { kind: 'dish' }),
    { ...C('free', 5), wallId: null, host: { id: 'free:free', start: { x: 18, y: 0, z: 10 }, end: { x: 26, y: 0, z: 10 }, wallType: 'stud_2x4', refLine: 'center', levelId: 3, view: 'plan' } }],
  lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
};
async function open(page) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), FILE);
  await page.goto('/MODEL.html?level=3');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const pick = (page, ...ids) => page.evaluate(ids => setSelection(ids.map(id => {
  const o = drawing.fenestrations.find(x => x.id === id);
  return o ? { type: 'fenestration', item: o } : { type: 'fixture', item: drawing.fixtures.find(x => x.id === id) };
})), ids);
const off = (page, id) => page.evaluate(id => [...drawing.fenestrations, ...drawing.fixtures].find(x => x.id === id).offset, id);
const strip = page => page.evaluate(() => String(stripNotice));
const IN = 1 / 12;

test('a window goes the way the arrow points, whichever way its wall was drawn; across it, nothing', async ({ page }) => {
  await open(page);
  await pick(page, 'win');
  const x = () => page.evaluate(() => { const o = drawing.fenestrations[0]; return 30 - o.offset; });
  const was = await x();
  await page.keyboard.press('ArrowRight');
  expect(await x()).toBeCloseTo(was + IN, 6);
  await page.keyboard.press('Control+ArrowLeft');
  expect(await x()).toBeCloseTo(was + IN - 1, 6);
  await page.keyboard.press('ArrowUp');
  expect(await x()).toBeCloseTo(was + IN - 1, 6);
  expect(await strip(page)).toContain('along its wall only');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect(await x()).toBeCloseTo(was, 6);
});

test('a door stops at the window beside it, slides an inch on a slanted wall, and two go together', async ({ page }) => {
  await open(page);
  await pick(page, 'door');
  await page.keyboard.press('Control+ArrowDown');
  await page.keyboard.press('Control+ArrowDown');
  expect(await off(page, 'door')).toBeCloseTo(10, 6);
  await page.keyboard.press('Control+ArrowDown');
  expect(await off(page, 'door')).toBeCloseTo(10, 6);
  expect(await strip(page)).toContain('would run into the window');
  await pick(page, 'door', 'w2');
  await page.keyboard.press('Control+ArrowDown');
  expect([await off(page, 'door'), await off(page, 'w2')]).toEqual([11, 14]);
  await page.keyboard.press('Control+z');
  expect([await off(page, 'door'), await off(page, 'w2')]).toEqual([10, 13]);
  await pick(page, 'sl');
  await page.keyboard.press('ArrowRight');
  expect(await off(page, 'sl')).toBeCloseTo(4 + IN, 6);
});

test('a cabinet leaves the one it touches by an exact inch; two slide together', async ({ page }) => {
  await open(page);
  await pick(page, 'c1');
  await page.keyboard.press('ArrowLeft');
  expect(await off(page, 'c1')).toBeCloseTo(10 - IN, 6);
  await page.keyboard.press('ArrowDown');
  expect(await off(page, 'c1')).toBeCloseTo(10 - IN, 6);
  expect(await strip(page)).toContain('along its wall only');
  await page.keyboard.press('Control+z');
  expect(await off(page, 'c1')).toBeCloseTo(10, 6);
  await pick(page, 'c1', 'c2');
  await page.keyboard.press('Control+ArrowRight');
  expect(await off(page, 'c1')).toBeCloseTo(11, 6);
  expect(await off(page, 'c2')).toBeCloseTo(13, 6);
  await page.keyboard.press('Control+z');
  expect(await off(page, 'c2')).toBeCloseTo(12, 6);
});

test('a stove stops at the dishwasher; a piece on no wall still goes any way', async ({ page }) => {
  await open(page);
  await pick(page, 'stove');
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Control+ArrowRight');
  expect(await off(page, 'stove')).toBeLessThanOrEqual(23 - 1.25 + 1e-6);
  expect(await strip(page)).toContain('can\'t go further');
  await pick(page, 'free');
  await page.keyboard.press('Control+ArrowDown');
  expect(await page.evaluate(() => drawing.fixtures.find(f => f.id === 'free').host.start.z)).toBeCloseTo(11, 6);
});
