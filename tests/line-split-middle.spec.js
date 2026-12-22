// SHIFT + PULL A PICKED LINE'S MIDDLE DIAMOND SPLITS IT INTO TWO LINES (jb,
// 21 Dec 2026: "arc works good, but if i want to grab that point and make 2
// lines is that possible too?" -- "press and hold shift and grab the point to
// split the line into 2"). model/19-line-arcs.js lineSplitDrag; the plain pull
// still bends (tests/line-bend-middle.spec.js).
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const V = (x, z) => ({ x, y: 0, z });
const FIXTURE = () => ({
  version: 1, board: 'drafting',
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0, nextDrawingItemId: 50,
  lines: [
    { id: 'la', start: V(-20, -15), end: V(-14, -15), levelId: 3, view: 'plan', layer: 'draft', bulge: 0 },
    { id: 'lb', start: V(14, 15), end: V(20, 15), levelId: 3, view: 'plan', layer: 'draft', bulge: 0 },
  ],
  walls: [], shapes: [], outlines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [],
  groups: [], levelLocks: [], underlays: [],
});

async function open(page) {
  await h.openEditor(page, { drawing: FIXTURE(), bucket: BUCKET, url: '/MODEL.html?left=1', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  return h.planFrame(page);
}
const click = async (page, at, x, z) => { await page.mouse.click(...at(x, z)); await page.waitForTimeout(120); };
const drag = async (page, at, from, to, shift = false) => {
  await page.mouse.move(...at(...from));
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.down();
  for (let i = 1; i <= 8; i += 1) {
    await page.mouse.move(...at(from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8));
  }
  await page.mouse.up();
  if (shift) await page.keyboard.up('Shift');
  await page.waitForTimeout(120);
};
async function zoomIn(page) {
  const { at } = await h.planFrame(page);
  await page.mouse.move(...at(0, 3));
  for (let i = 0; i < 20 && await page.evaluate(() => view.scale) < 16; i += 1) {
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(60);
  }
  return (await h.planFrame(page)).at;
}
const drawn = page => page.evaluate(() => drawing.lines.slice(2).map(l =>
  [l.start.x, l.start.z, l.end.x, l.end.z, l.bulge || 0].map(v => Math.round(v * 100) / 100 + 0)));

async function oneLine(page) {
  let { at } = await open(page);
  await page.keyboard.press('l');
  await click(page, at, -10, 0);
  await click(page, at, 10, 0);
  await page.keyboard.press('Enter');
  await page.keyboard.press('s');
  at = await zoomIn(page);
  await click(page, at, -6, 0);
  expect(await page.evaluate(() => selection.length)).toBe(1);
  return at;
}

test('SHIFT + pull the diamond: two straight lines meeting at the hand, ends unmoved, both picked, one UNDO', async ({ page }) => {
  const at = await oneLine(page);
  await drag(page, at, [0, 0], [2, 4], true);
  expect(await drawn(page)).toEqual([[-10, 0, 2, 4, 0], [2, 4, 10, 0, 0]]);
  // Joined: the first half's end IS the second half's start, one corner.
  expect(await page.evaluate(() => drawing.lines[2].end === drawing.lines[3].start)).toBe(true);
  // Both halves picked, each wearing its own diamond.
  expect(await page.evaluate(() => selection.length)).toBe(2);
  expect(await page.evaluate(() => lineBendPieces().length)).toBe(2);
  expect(await page.evaluate(() => stripNotice)).toContain('split in two');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(120);
  expect(await drawn(page)).toEqual([[-10, 0, 10, 0, 0]]);
});

test('an arc SHIFT-pulled comes out as two straight lines; let go on the line and nothing changes; a plain pull still bends', async ({ page }) => {
  const at = await oneLine(page);
  // Plain pull: still an arc.
  await drag(page, at, [0, 0], [0, 4]);
  expect(Math.abs((await drawn(page))[0][4])).toBe(8);
  // SHIFT-pulled from the arc's middle: two straight pieces.
  await drag(page, at, [0, 4], [0, 3], true);
  expect(await drawn(page)).toEqual([[-10, 0, 0, 3, 0], [0, 3, 10, 0, 0]]);
  // A SHIFT pull that ends back on a straight half leaves it whole.
  await page.keyboard.press('Escape');
  await click(page, at, -7, 0.9);
  const before = await drawn(page);
  await drag(page, at, [-5, 1.5], [-5, 1.5 + 0.01], true);
  expect(await drawn(page)).toEqual(before);
});

test('a SHIFT-click on the diamond (no drag) still takes the line out of the pick, as any Shift-click does', async ({ page }) => {
  const at = await oneLine(page);
  await page.keyboard.down('Shift');
  await page.mouse.click(...at(0, 0));
  await page.keyboard.up('Shift');
  await page.waitForTimeout(120);
  expect(await drawn(page)).toEqual([[-10, 0, 10, 0, 0]]);
  expect(await page.evaluate(() => selection.length)).toBe(0);
});
