// A CLICK TAKES THE WHOLE CHAIN, SHIFT-CLICK ONE LEG (jb, 21 Dec 2026).
//
// "when i select dims can it select the whole line of all dimensions in the
// chain, unless i'm holding down the SHIFT key while i select the line - in
// that case only one leg of the dimension". (Replaces 5 Dec's "1 click is
// one peice / 2 clicks whole thing".)
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center' });
const DIM = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', layer: 'A-DIMS-HAND', auto: false });
// Three pieces chained on one line over the wall, and one on another line.
const drawing = () => ({
  version: 1, board: 'drafting', units: 'imperial',
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0, nextDrawingItemId: 20,
  walls: [W('w1', [0, 0], [24, 0]), W('w2', [24, 0], [24, 12])],
  lines: [], floors: [], roofs: [], fenestrations: [],
  dimensions: [DIM(7, [0, -4], [8, -4]), DIM(8, [8, -4], [16, -4]), DIM(9, [16, -4], [24, -4]),
    DIM(10, [28, 0], [28, 12])],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
});

async function open(page) {
  await h.openEditor(page, { drawing: drawing(), bucket: BUCKET, url: '/MODEL.html?left=1&lpane=drafting', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('s');
}
// The middle of a piece's drawn line, a little off its figure.
async function at(page, id, along = 0.5) {
  const p = await page.evaluate(([i, t]) => {
    const l = dimDrawnLine(drawing.dimensions.find(d => d.id === i));
    return { x: l[0].x + (l[1].x - l[0].x) * t, y: l[0].y + (l[1].y - l[0].y) * t };
  }, [id, along]);
  const box = await page.locator('#plan').boundingBox();
  return [box.x + p.x, box.y + p.y];
}
const picked = page => page.evaluate(() => selection.map(s => s.item.id).sort((a, b) => a - b));
async function click(page, xy) {
  await page.mouse.click(...xy);
  await page.waitForTimeout(150);
}

async function shiftClick(page, xy) {
  await page.keyboard.down('Shift');
  await page.mouse.click(...xy);
  await page.keyboard.up('Shift');
  await page.waitForTimeout(150);
}

test('one click takes the whole chain, DELETE takes the line', async ({ page }) => {
  await open(page);
  await click(page, await at(page, 8, 0.3));
  expect(await picked(page)).toEqual([7, 8, 9]);
  await page.keyboard.press('Delete');
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => drawing.dimensions.map(d => d.id))).toEqual([10]);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => drawing.dimensions.map(d => d.id).sort((a, b) => a - b))).toEqual([7, 8, 9, 10]);
});

test('SHIFT-click takes one leg, from an empty hand or from the whole chain in hand', async ({ page }) => {
  await open(page);
  await shiftClick(page, await at(page, 8, 0.3));
  expect(await picked(page)).toEqual([8]);
  // A plain click on that leg: its whole chain.
  await click(page, await at(page, 8, 0.7));
  expect(await picked(page)).toEqual([7, 8, 9]);
  // SHIFT on a piece of the chain in hand: just that piece.
  await shiftClick(page, await at(page, 9));
  expect(await picked(page)).toEqual([9]);
  await page.keyboard.press('Delete');
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => drawing.dimensions.map(d => d.id))).toEqual([7, 8, 10]);
});

test('SHIFT adds one leg of another line to what is in hand', async ({ page }) => {
  await open(page);
  await click(page, await at(page, 7));
  expect(await picked(page)).toEqual([7, 8, 9]);
  await shiftClick(page, await at(page, 10, 0.3));
  expect(await picked(page)).toEqual([7, 8, 9, 10]);
});

test('the chain in hand clicked on another of its pieces stays the chain; the same spot again is the one piece', async ({ page }) => {
  await open(page);
  const spot = await at(page, 8, 0.3);
  await click(page, spot);
  await click(page, await at(page, 9));
  expect(await picked(page)).toEqual([7, 8, 9]);
  await click(page, await at(page, 9));
  expect(await picked(page)).toEqual([9]);
  await click(page, await at(page, 9, 0.6));
  expect(await picked(page)).toEqual([7, 8, 9]);
});

test('a lone dimension is still a lone dimension', async ({ page }) => {
  await open(page);
  await click(page, await at(page, 10, 0.3));
  expect(await picked(page)).toEqual([10]);
  await click(page, await at(page, 10, 0.3));
  expect(await picked(page)).toEqual([10]);
});

test('a double-click still opens the typing box on the one piece', async ({ page }) => {
  await open(page);
  await page.mouse.dblclick(...(await at(page, 8, 0.3)));
  await expect(page.locator('#dim-figure-edit')).toBeVisible();
  expect(await picked(page)).toEqual([8]);
});
