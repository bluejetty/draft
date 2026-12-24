// LINE OR CONSTRUCTION LINE (jb, 14 Dec 2026): "can you show option in OBJ
// PROP for line for SHOW ON CONST. LAYOUT / DON'T SHOW ON CONST. LAYOUT ...
// or how about call it CONSTRUCTION LINE (don't show) and then just LINE
// (show)".
//
// A CONSTRUCTION LINE draws in MODEL, red and orange (21 Dec), and is left off the
// CONSTRUCTION LAYOUT sheets (and so their prints, PDFs and DXFs, which paint
// the sheet). Every picked line in one UNDO; saved with the file; carried by
// COPY / PASTE; the next line drawn is a plain LINE.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const point = (x, z) => ({ x, y: 0, z });
const L = (id, a, b, extra = {}) => ({ id, start: point(...a), end: point(...b), levelId: 3, view: 'plan', layer: 'draft', ...extra });
const drawing = (lines = []) => ({
  version: 1, board: 'drafting', planTurn: 0, levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0,
  nextDrawingItemId: 50,
  walls: [], lines, floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
});
const URL = '/MODEL.html?level=3&left=1&lpane=drafting';

async function open(page, f, { keepStorage = false } = {}) {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, f, keep }) => {
    if (!keep) { try { localStorage.setItem('draft-skin', JSON.stringify({ tsquare: false, footLight: false })); } catch { /* fine */ } }
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f, keep: keepStorage });
  await page.goto(URL);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
async function zoomTo(page, target) {
  const box = await page.locator('#plan').boundingBox();
  const { scale } = await h.planFrame(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -Math.log(target / scale) / 0.0015);
  await page.waitForTimeout(120);
  return h.planFrame(page);
}
const saved = async page => {
  await page.keyboard.press('Escape');
  await expect(page.locator('#save')).toBeEnabled({ timeout: 4000 });
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
};
// THE RED ON THE MODEL SCREEN around a world point: a line drawn lighter
// is still there, but its red is washed toward the paper.
const redAt = (page, x, z) => page.evaluate(([wx, wz]) => {
  const c = document.getElementById('plan');
  const [cx, cz, scale] = c.getAttribute('data-view').trim().split(/\s+/).map(Number);
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  const px = Math.round(((wx - cx) * scale + r.width / 2) * dpr);
  const py = Math.round(((wz - cz) * scale + r.height / 2) * dpr);
  const d = c.getContext('2d').getImageData(px - 6, py - 6, 13, 13).data;
  let strong = 0, any = 0, orange = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i] > 180 && d[i + 1] < 90 && d[i + 2] < 90) strong += 1;
    if (d[i] > 70 && d[i] - d[i + 1] > 40) any += 1;
    // THE CONSTRUCTION ORANGE (line-styles.js, #ff9a1f): a red line has none.
    if (d[i] > 200 && d[i + 1] > 110 && d[i + 1] < 190 && d[i + 2] < 90) orange += 1;
  }
  return { strong, any, orange };
}, [x, z]);

test('LINE / CONSTRUCTION LINE on the panel: every picked line, one UNDO, saved, drawn red and orange, next line plain', async ({ page }) => {
  await open(page, drawing([
    L('l1', [0, 0], [10, 0], { color: '#ff0000', weight: 4 }),
    L('l2', [0, 3], [10, 3], { color: '#ff0000', weight: 4 }),
  ]));
  const { at } = await zoomTo(page, 40);
  const before = await redAt(page, 5, 0);
  expect(before.strong).toBeGreaterThan(5);
  expect(before.orange, 'a red LINE has no orange').toBe(0);
  await page.keyboard.press('s');
  await page.mouse.click(...at(5, 0));
  await page.keyboard.down('Shift');
  await page.mouse.click(...at(5, 3));
  await page.keyboard.up('Shift');
  await page.waitForTimeout(120);
  await expect(page.locator('[data-line-construction]')).toHaveCount(2);
  await expect(page.locator('[data-line-construction="line"]')).toHaveText('LINE');
  await expect(page.locator('[data-line-construction="construction"]')).toHaveText('CONSTRUCTION LINE');
  await expect(page.locator('[data-line-construction="line"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-line-construction="construction"]').click();
  await expect(page.locator('[data-line-construction="construction"]')).toHaveAttribute('aria-pressed', 'true');
  let d = await saved(page);
  expect(d.lines.map(l => l.constructionLine)).toEqual([true, true]);
  // Red and orange dashes in MODEL (jb, 21 Dec 2026), whatever its own colour.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  const after = await redAt(page, 5, 0);
  expect(after.orange, 'orange dashes').toBeGreaterThan(3);
  expect(after.strong, 'and red ones').toBeGreaterThan(3);
  // One UNDO takes both back.
  await page.locator('#model-undo').click();
  await page.waitForTimeout(100);
  d = await saved(page);
  expect(d.lines.map(l => 'constructionLine' in l)).toEqual([false, false]);
  // Read back from the file, the chip says so; LINE writes no key.
  await open(page, drawing([L('l1', [0, 0], [10, 0], { constructionLine: true })]), { keepStorage: true });
  const again = await zoomTo(page, 40);
  await page.keyboard.press('s');
  await page.mouse.click(...again.at(5, 0));
  await page.waitForTimeout(120);
  await expect(page.locator('[data-line-construction="construction"]')).toHaveAttribute('aria-pressed', 'true');
  // The next line drawn takes nothing from it: with LINE's D lit (jb, 24
  // Dec 2026) it is a plain LINE.
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelector('[data-arc-pop-default="line"]').click());
  await page.keyboard.press('l');
  await page.mouse.click(...again.at(0, 6));
  await page.mouse.click(...again.at(8, 6));
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  d = await saved(page);
  expect(d.lines.length).toBe(2);
  expect(d.lines[0].constructionLine).toBe(true);
  expect('constructionLine' in d.lines[1]).toBe(false);
});

test('COPY / PASTE carries a CONSTRUCTION LINE', async ({ page }) => {
  await open(page, drawing([L('l1', [0, 0], [10, 0], { constructionLine: true })]));
  const { at } = await zoomTo(page, 40);
  await page.keyboard.press('s');
  await page.mouse.click(...at(5, 0));
  await page.waitForTimeout(120);
  await page.mouse.move(...at(5, 4));
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(150);
  const lines = await page.evaluate(() => drawing.lines.map(l => l.constructionLine === true));
  expect(lines.length).toBe(2);
  expect(lines).toEqual([true, true]);
});

// THE SHEET.
const sheetDrawing = lines => {
  const wall = (id, sx, sz, ex, ez) => ({
    id, start: point(sx, sz), end: point(ex, ez), levelId: 1, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left',
  });
  return {
    version: 1,
    levels: [{ id: 0, name: 'FOUNDATION', elev: -8 }, { id: 1, name: 'MAIN FL', elev: 0 }],
    walls: [wall(1, 0, 0, 24, 0), wall(2, 24, 0, 24, 16), wall(3, 24, 16, 0, 16), wall(4, 0, 16, 0, 0)],
    lines,
    fenestrations: [],
    layout: {
      auto: false, nextViewportId: 2, sheets: [{ title: '' }],
      viewports: [{ id: 1, kind: 'plan', levelId: 1, pif: 0.25, xIn: 8, yIn: 5, sheet: 1 }],
    },
  };
};
async function openLayout(page, f) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('draft-test-storage-cleared')) return;
    sessionStorage.setItem('draft-test-storage-cleared', '1');
    indexedDB.deleteDatabase('pdf-img-mgr-shared');
    localStorage.clear();
  });
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.evaluate(async ({ bucket, f }) => {
    await window.SharedFileStore.saveSharedFile(new File([JSON.stringify(f)], 'model-drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.waitForTimeout(400);
}
const colourOnSheet = page => page.evaluate(() => {
  const canvas = document.querySelector('[data-layout-canvas]');
  const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let red = 0, blue = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i] > 180 && d[i + 1] < 90 && d[i + 2] < 90) red += 1;
    if (d[i + 2] > 180 && d[i] < 90 && d[i + 1] < 90) blue += 1;
  }
  return { red, blue };
});

test('the CONSTRUCTION LAYOUT sheet leaves a CONSTRUCTION LINE off and keeps a LINE', async ({ page }) => {
  const L1 = (id, a, b, extra) => ({ ...L(id, a, b, extra), levelId: 1 });
  await openLayout(page, sheetDrawing([
    L1('shown', [2, 8], [22, 8], { color: '#ff0000', weight: 6 }),
    L1('kept', [2, 4], [22, 4], { color: '#0000ff', weight: 6 }),
  ]));
  const both = await colourOnSheet(page);
  expect(both.red).toBeGreaterThan(50);
  expect(both.blue).toBeGreaterThan(50);
  await openLayout(page, sheetDrawing([
    L1('shown', [2, 8], [22, 8], { color: '#ff0000', weight: 6, constructionLine: true }),
    L1('kept', [2, 4], [22, 4], { color: '#0000ff', weight: 6 }),
  ]));
  const one = await colourOnSheet(page);
  expect(one.red, 'the CONSTRUCTION LINE is not on the sheet').toBe(0);
  expect(one.blue, 'the LINE still is').toBeGreaterThan(50);
  // The file in the store keeps it.
  const stored = await page.evaluate(() => window.LayoutApp?._savedRaw?.lines?.length ?? null);
  if (stored != null) expect(stored).toBe(2);
});
