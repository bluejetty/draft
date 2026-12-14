// DIMENSION FIGURES SIZED OFF THE SHEET (Movie, 25 Oct).
//
// "the dimension text is pretty small. can we make it so it stays a standard
// size" -- "see the background drawing, it would be nice if the dimension
// text was approx that size" -- and, choosing, "lock it in with the layout
// scale if possible ... maybe have a secondary method to change the scale
// (not linked to the layout view)". So: a figure is 1/8" printed at the
// level's LAYOUT scale, a size in feet on the plan that grows and shrinks
// with the walls; never under 7px; DIM SCALE beside AUTO DIMS / HAND DIMS
// overrides the sheet for this level and is kept in the file.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center' });
const DIM = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', auto: false, layer: 'A-DIMS-HAND' });
const drawing = (extra = {}) => ({
  version: 1, board: 'drafting',
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0, nextDrawingItemId: 40,
  walls: [W('w1', [0, 0], [30, 0]), W('w2', [30, 0], [30, 20])], lines: [], floors: [], roofs: [],
  fenestrations: [], dimensions: [DIM(31, [0, -3], [30, -3])],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
  ...extra,
});
// The level also sits at 1" = 30' on sheet 1 beside the site plan, as his
// sheet sets deal it; the working scale is the one that counts.
const sheetAt = pif => ({ layout: { viewports: [
  { id: 1, kind: 'plan', levelId: 3, pif: 1 / 30, sheet: 1, xIn: 2, yIn: 2 },
  { id: 2, kind: 'plan', levelId: 3, pif, sheet: 2, xIn: 2, yIn: 2 },
], nextViewportId: 3 } });

async function open(page, f) {
  await h.openEditor(page, { drawing: f, bucket: BUCKET, url: '/MODEL.html?left=1&lpane=drafting', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
// The sheet's 11px figure x ink (always TEXT LOCKED, jb 14 Dec 2026):
// ink = px a foot / pif / 72.
const fig = (scale, pif) => 11 * scale / pif / 72;
// The figure's font, in px, as one paint at `scale` px a foot draws it.
async function figurePx(page, scale) {
  return page.evaluate(s => {
    const proto = CanvasRenderingContext2D.prototype;
    const real = proto.fillText;
    const fonts = [];
    proto.fillText = function (text, ...rest) {
      if (/^30'/.test(String(text))) fonts.push(this.font);
      return real.call(this, text, ...rest);
    };
    try {
      view.scale = s;
      paint();
    } finally { proto.fillText = real; }
    const m = /([\d.]+)px/.exec(fonts[0] || '');
    return m ? Number(m[1]) : null;
  }, scale);
}

test('1/8" printed at the level\'s most detailed LAYOUT scale: grows with the zoom, follows the sheet', async ({ page }) => {
  await open(page, drawing(sheetAt(1 / 4)));
  // 1/8" printed at 1/4" = 1': the sheet's 11px figure x ink.
  expect(await figurePx(page, 20)).toBeCloseTo(fig(20, 1 / 4), 1);
  expect(await figurePx(page, 40)).toBeCloseTo(fig(40, 1 / 4), 1);
  // Zoomed right out it shrinks with the house (always locked, jb 14 Dec
  // 2026: the 7px floor was TEXT FREE's).
  expect(await figurePx(page, 2)).toBeCloseTo(fig(2, 1 / 4), 1);
});

test('a 1/8" sheet doubles the figure; no sheet reads 1/4"', async ({ page }) => {
  await open(page, drawing(sheetAt(1 / 8)));
  expect(await figurePx(page, 20)).toBeCloseTo(fig(20, 1 / 8), 1);
  await open(page, drawing());
  expect(await figurePx(page, 20)).toBeCloseTo(fig(20, 1 / 4), 1);
});

test('DIM SCALE beside HAND DIMS: names the sheet, overrides it on this level, is kept in the file, and LAYOUT again lets go', async ({ page }) => {
  await open(page, drawing(sheetAt(1 / 4)));
  const pick = page.locator('[data-dim-scale]');
  await expect(pick).toBeVisible();
  await expect(pick.locator('option').first()).toHaveText('SCALE: LAYOUT 1/4"');
  await pick.selectOption({ label: 'SCALE 1/2"' });
  expect(await figurePx(page, 20)).toBeCloseTo(fig(20, 1 / 2), 1);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  expect((await h.savedDrawing(page)).dimScales).toEqual({ 3: 0.5 });
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await expect(page.locator('[data-dim-scale]')).toHaveValue('0.5');
  expect(await figurePx(page, 20)).toBeCloseTo(fig(20, 1 / 2), 1);
  await page.locator('[data-dim-scale]').selectOption({ index: 0 });
  expect(await figurePx(page, 20)).toBeCloseTo(fig(20, 1 / 4), 1);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  expect((await h.savedDrawing(page)).dimScales).toEqual({});
});

// jb, 13 Dec 2026: "WHEN THE USER CHANGES THE SCALE ON THE COnstruction
// layouts can the model change to match ... (and still allow user to change
// it if he wishes)". The level remembers the sheet scale it last saw; a new
// one lets go of his pick, a pick made after holds until the sheet changes.
test('a changed LAYOUT scale lets go of the SCALE pick; a pick after it holds; an old file keeps its pick', async ({ page }) => {
  // Picked 1/8" while the sheet read 1/8"; the sheet now reads 1/4".
  await open(page, drawing({ ...sheetAt(1 / 4), dimScales: { 3: 1 / 8 }, dimScaleSheets: { 3: 1 / 8 } }));
  const pick = page.locator('[data-dim-scale]');
  await expect(pick).toHaveValue('');
  await expect(pick.locator('option').first()).toHaveText('SCALE: LAYOUT 1/4"');
  expect(await figurePx(page, 20)).toBeCloseTo(fig(20, 1 / 4), 1);
  // His own pick still works, and is kept with the sheet it was made against.
  await pick.selectOption({ label: 'SCALE 1/2"' });
  expect(await figurePx(page, 20)).toBeCloseTo(fig(20, 1 / 2), 1);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const saved = await h.savedDrawing(page);
  expect(saved.dimScales).toEqual({ 3: 0.5 });
  expect(saved.dimScaleSheets).toEqual({ 3: 0.25 });
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await expect(page.locator('[data-dim-scale]')).toHaveValue('0.5');
  // A file saved before this: no sheet noted, so the pick stays.
  await open(page, drawing({ ...sheetAt(1 / 4), dimScales: { 3: 1 / 8 } }));
  await expect(page.locator('[data-dim-scale]')).toHaveValue('0.125');
});

test('a changed LAYOUT scale lays the AUTO DIMS rows again at the new paper spacing', async ({ page }) => {
  // How far the furthest auto string stands off the walls (0..30 x 0..20).
  const autoOut = () => page.evaluate(() => drawing.dimensions.filter(x => x.auto === true)
    .map(x => Math.max(-x.start.z, x.start.z - 20, -x.start.x, x.start.x - 30, 0)).reduce((a, b) => Math.max(a, b), 0));
  // Rows laid with his 1/8" pick, made while the sheet read 1/8".
  await open(page, drawing({ ...sheetAt(1 / 8), dimScales: { 3: 1 / 8 }, dimScaleSheets: { 3: 1 / 8 } }));
  await page.evaluate(() => { placeAutoDims(3, 'plan'); });
  const at8 = await autoOut();
  expect(at8).toBeGreaterThan(0);
  const dims = await page.evaluate(() => JSON.parse(JSON.stringify(drawing.dimensions)));
  // The sheet goes to 1/4": the pick lets go and the rows step in.
  await open(page, drawing({ ...sheetAt(1 / 4), dimensions: dims, dimScales: { 3: 1 / 8 }, dimScaleSheets: { 3: 1 / 8 } }));
  const at4 = await autoOut();
  expect(at4).toBeGreaterThan(0);
  expect(at4).toBeLessThan(at8 * 0.75);
});
