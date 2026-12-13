// ELEVATIONS AND SECTIONS FOLLOW THE SHEET'S SCALE TOO.
//
// jb, 13 Dec 2026: "can we do that same scale thing with the construtcion
// plans for the sections and elevations too". An elevation or section has
// its own SCALE (the LAYOUT viewport of that view, or his pick, kept as
// dimScales['cut:E1']); with TEXT LOCKED its words are drawn at the size the
// sheet prints them, and a changed sheet scale lets go of an old pick.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center' });
const drawing = (extra = {}) => ({
  version: 1, board: 'drafting',
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0, nextDrawingItemId: 40,
  walls: [W('w1', [0, 0], [30, 0]), W('w2', [30, 0], [30, 20]), W('w3', [30, 20], [0, 20]), W('w4', [0, 20], [0, 0])],
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
  ...extra,
});
const sheetAt = pif => ({ layout: { viewports: [
  { id: 1, kind: 'plan', levelId: 3, pif: 1 / 4, sheet: 1, xIn: 2, yIn: 2 },
  { id: 2, kind: 'elevation', elevId: 'E1', pif, sheet: 2, xIn: 2, yIn: 2 },
], nextViewportId: 3 } });

async function openE1(page, f, locked = true) {
  await page.addInitScript(on => { localStorage.setItem('model.textLocked', on ? '1' : '0'); }, locked);
  await h.openEditor(page, { drawing: f, url: '/MODEL.html?left=1&lpane=drafting&level=3&view=cut%3AE1', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
// The ink the elevation painter is handed (null when FREE), beside the frame's px a foot.
async function inkNow(page) {
  await page.evaluate(() => paint());
  await page.waitForTimeout(100);
  return page.evaluate(() => {
    const got = cutTextInk(activeCut());
    return { ink: got ? got.ink : undefined, px: window.__elevFrame && window.__elevFrame.pxPerFt };
  });
}

test('TEXT LOCKED on E1: words at the printed size for the elevation sheet\'s scale; the pick changes it; FREE leaves them', async ({ page }) => {
  await openE1(page, drawing(sheetAt(1 / 8)));
  const pick = page.locator('[data-cut-scale]');
  await expect(pick).toBeVisible();
  await expect(pick.locator('option').first()).toHaveText('SCALE: LAYOUT 1/8"');
  let r = await inkNow(page);
  expect(r.ink).toBeCloseTo(r.px / (1 / 8) / 72, 4);
  await pick.selectOption({ label: 'SCALE 1/4"' });
  r = await inkNow(page);
  expect(r.ink).toBeCloseTo(r.px / (1 / 4) / 72, 4);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const saved = await h.savedDrawing(page);
  expect(saved.dimScales).toEqual({ 'cut:E1': 0.25 });
  expect(saved.dimScaleSheets).toEqual({ 3: 0.25, 'cut:E1': 0.125 });
  // FREE: the painter is handed no ink and keeps its screen-size words.
  await page.locator('[data-cut-text-lock]').click();
  r = await inkNow(page);
  expect(r.ink).toBeUndefined();
});

test('a changed elevation sheet scale lets go of the E1 pick', async ({ page }) => {
  await openE1(page, drawing({ ...sheetAt(1 / 8), dimScales: { 'cut:E1': 1 / 4 }, dimScaleSheets: { 3: 1 / 4, 'cut:E1': 1 / 4 } }));
  await expect(page.locator('[data-cut-scale]')).toHaveValue('');
  const r = await inkNow(page);
  expect(r.ink).toBeCloseTo(r.px / (1 / 8) / 72, 4);
});
