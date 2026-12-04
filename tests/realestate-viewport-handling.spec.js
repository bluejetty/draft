// REAL ESTATE PLAN VIEWPORTS HANDLED LIKE CONSTRUCTION LAYOUT'S (jb, 3 Dec
// 2026: "the viewports in the real estate area are hard to manipulate can you
// make them like the constrction viewports and i'm going to change the
// initial positions and scales"; then, of a scaled plan: "they are both stuck
// up there the boxes too big don't seem obvious how to reduce size").
//
// The border moves a window, inside a plan pans the drawing, eight grips size
// it and never past the paper, a scale never resizes it, the wheel zooms the
// sheet, a double-click opens the Model Space, and a sheet can be saved as the
// STARTING LAYOUT every unarranged drawing opens with.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));

async function openSheet(page, saved = HOUSE, { standards = null, keepStandards = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/viewer/**', route => route.fulfill({ status: 404, body: 'not here' }));
  await h.suppressEntryCoach(page);
  await page.setViewportSize({ width: 1360, height: 820 });
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => !!window.SharedFileStore, null, { timeout: 15000 });
  await page.evaluate(async ({ bucket, saved, standards, keepStandards }) => {
    localStorage.removeItem('draft-realestate-3d');
    if (!keepStandards) localStorage.removeItem('draft-active-package:standards');
    if (standards) localStorage.setItem('draft-active-package:standards', JSON.stringify(standards));
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: h.STORAGE_BUCKET, saved, standards, keepStandards });
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => typeof window.__rpSheet === 'function' && window.__rpSheet().geom);
  return errors;
}
const sheetNow = page => page.evaluate(() => window.__rpSheet());
const stored = page => page.evaluate(async bucket => {
  const file = await window.SharedFileStore.loadSharedFile(bucket);
  return JSON.parse(await file.text());
}, h.STORAGE_BUCKET);
const saved = page => page.waitForFunction(() => document.body.dataset.rpSaveDirty === '0');
const itemOf = (s, id) => s.items.find(it => it.id === id);
const boxOf = (s, id) => s.boxes.find(b => b.id === id);

async function pagePt(page, xIn, yIn) {
  const s = await sheetNow(page);
  const box = await page.locator('#sheet').boundingBox();
  const cv = await page.evaluate(() => { const c = document.getElementById('sheet'); return { w: c.width, h: c.height }; });
  return { x: box.x + (s.geom.x + xIn * s.geom.k) * box.width / cv.w, y: box.y + (s.geom.y + yIn * s.geom.k) * box.height / cv.h };
}
async function centreOf(page, id) {
  const b = boxOf(await sheetNow(page), id);
  return pagePt(page, b.x + b.w / 2, b.y + b.h / 2);
}
async function inchPx(page) {
  const s = await sheetNow(page);
  const box = await page.locator('#sheet').boundingBox();
  const cvw = await page.evaluate(() => document.getElementById('sheet').width);
  return s.geom.k * box.width / cvw;
}
async function drag(page, from, dxIn, dyIn) {
  const k = await inchPx(page);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dxIn * k / 2, from.y + dyIn * k / 2, { steps: 4 });
  await page.mouse.move(from.x + dxIn * k, from.y + dyIn * k, { steps: 4 });
  await page.mouse.up();
}
async function menuItem(page, id, key) {
  const at = await centreOf(page, id);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.locator(`#rp-menu [data-menu-item="${key}"]`).click();
}
async function setScale(page, id, label) {
  await menuItem(page, id, 'change-scale');
  await page.locator('[data-scale-list]').selectOption({ label });
  await page.locator('#rp-card .rp-card-close').click();
}

test('inside a plan the drawing pans and the window stays; on the border the window moves', async ({ page }) => {
  const errors = await openSheet(page);
  const before = boxOf(await sheetNow(page), 'plan-3');
  // INSIDE: the plan slides, the window does not.
  const mid = await centreOf(page, 'plan-3');
  await page.mouse.move(mid.x, mid.y);
  await expect.poll(() => page.evaluate(() => document.getElementById('sheet').style.cursor)).toBe('grab');
  await drag(page, mid, 0.6, 0.3);
  let s = await sheetNow(page);
  expect(boxOf(s, 'plan-3')).toEqual(before);
  expect(itemOf(s, 'plan-3').look).toBeTruthy();
  await saved(page);
  expect((await stored(page)).realEstatePlan.items.find(it => it.id === 'plan-3').look).toEqual(itemOf(s, 'plan-3').look);
  // UNDO takes the pan back.
  await page.keyboard.press('Control+z');
  expect(itemOf(await sheetNow(page), 'plan-3').look).toBeUndefined();
  // THE BORDER: the window moves, cursor says so.
  // (a quarter along: the middle of the edge is its grip)
  const edge = await pagePt(page, before.x + before.w / 4, before.y);
  await page.mouse.move(edge.x, edge.y + 2);
  await expect.poll(() => page.evaluate(() => document.getElementById('sheet').style.cursor)).toBe('move');
  await drag(page, { x: edge.x, y: edge.y + 2 }, 0.7, 0);
  const after = boxOf(await sheetNow(page), 'plan-3');
  expect(after.x).toBeGreaterThan(before.x + 0.4);
  expect(after.w).toBeCloseTo(before.w, 6);
  expect(errors).toEqual([]);
});

test('eight grips: an edge middle sizes one side, and no side goes past the paper', async ({ page }) => {
  const errors = await openSheet(page);
  const mid = await centreOf(page, 'plan-5');
  await page.mouse.click(mid.x, mid.y);
  const b = boxOf(await sheetNow(page), 'plan-5');
  // The east edge's middle grip: wider, same height, same top-left.
  const east = await pagePt(page, b.x + b.w, b.y + b.h / 2);
  await page.mouse.move(east.x, east.y);
  await expect.poll(() => page.evaluate(() => document.getElementById('sheet').style.cursor)).toBe('ew-resize');
  await drag(page, east, -1, 0);
  let s = await sheetNow(page);
  expect(boxOf(s, 'plan-5').w).toBeCloseTo(b.w - 1, 1);
  expect(boxOf(s, 'plan-5').h).toBeCloseTo(b.h, 6);
  expect(boxOf(s, 'plan-5').x).toBeCloseTo(b.x, 6);
  // The south grip dragged far below the paper stops at its edge.
  const sb = boxOf(s, 'plan-5');
  const south = await pagePt(page, sb.x + sb.w / 2, sb.y + sb.h);
  await drag(page, south, 0, 6);
  s = await sheetNow(page);
  expect(boxOf(s, 'plan-5').y + boxOf(s, 'plan-5').h).toBeCloseTo(8.5, 3);
  expect(errors).toEqual([]);
});

test('a scale never sizes the window, so the plans stay where they were put and on the paper', async ({ page }) => {
  const errors = await openSheet(page);
  const was3 = boxOf(await sheetNow(page), 'plan-3');
  const was5 = boxOf(await sheetNow(page), 'plan-5');
  await setScale(page, 'plan-3', '1/4" = 1\'-0"');
  await setScale(page, 'plan-5', '1/4" = 1\'-0"');
  const s = await sheetNow(page);
  expect(boxOf(s, 'plan-3')).toEqual(was3);
  expect(boxOf(s, 'plan-5')).toEqual(was5);
  // FIT WINDOW at 1/4" on a letter sheet: round the plan, never past the paper.
  await menuItem(page, 'plan-3', 'fit-window');
  const fit = boxOf(await sheetNow(page), 'plan-3');
  expect(fit.x).toBeGreaterThanOrEqual(0);
  expect(fit.y).toBeGreaterThanOrEqual(0);
  expect(fit.x + fit.w).toBeLessThanOrEqual(11 + 1e-9);
  expect(fit.y + fit.h).toBeLessThanOrEqual(8.5 + 1e-9);
  expect(errors).toEqual([]);
});

test('a sheet saved before 3 Dec (a scaled plan hugging its drawing, off the paper) opens on the paper', async ({ page }) => {
  const old = { ...HOUSE, realEstatePlan: { paper: 'letter-land', nextId: 1, items: [
    { id: 'plan-3', kind: 'plan', label: 'MAIN FL', on: true, x: 4, y: 0.5, w: 2, h: 2, levelId: 3, pif: 0.25 },
    { id: 'plan-5', kind: 'plan', label: '2ND FL', on: true, x: 9, y: 7, w: 30, h: 30, levelId: 5, pif: null },
  ] } };
  const errors = await openSheet(page, old);
  const s = await sheetNow(page);
  s.boxes.forEach(b => {
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.w).toBeLessThanOrEqual(11 + 1e-9);
    expect(b.y + b.h).toBeLessThanOrEqual(8.5 + 1e-9);
  });
  // The scaled one took its old hug size (within the paper) as its window.
  expect(boxOf(s, 'plan-3').w).toBeGreaterThan(2.5);
  expect(errors).toEqual([]);
});

test('a stray hand dimension far off the house does not shrink the listing plan', async ({ page }) => {
  const stray = JSON.parse(JSON.stringify(HOUSE));
  stray.dimensions = [...(stray.dimensions || []), { id: 'far-off', levelId: 3, layer: 'A-DIMS-HAND',
    start: { x: 6, y: 0, z: 189 }, end: { x: 7, y: 0, z: 189 } }];
  await openSheet(page, stray);
  const spans = await page.evaluate(() => {
    const raw = window.__rpSheet();
    return raw;
  });
  expect(spans.items.length).toBeGreaterThan(0);
  const b = await page.evaluate(async bucket => {
    const file = await window.SharedFileStore.loadSharedFile(bucket);
    const raw = JSON.parse(await file.text());
    const F = window.DraftDrawingFormat, WT = window.DraftWallTypes;
    const levels = F.levels(raw.levels);
    const drawing = { ...raw, walls: F.walls(raw.walls, new Set(levels.map(l => l.id)), {
      wallTypes: WT.WALL_TYPES, legacyWallTypes: WT.LEGACY_WALL_TYPES,
      finishIds: WT.EXTERIOR_FINISHES.map(f => f.id), legacyFinishes: WT.LEGACY_FINISH_IDS,
      finishAnchors: WT.FINISH_ANCHORS, defaultWallTopFt: 8 }) };
    return { all: window.DraftLayoutPlan.planBounds(drawing, 3), listing: window.DraftLayoutPlan.planBounds(drawing, 3, { dims: false }) };
  }, h.STORAGE_BUCKET);
  expect(b.all.maxZ).toBeGreaterThan(180);
  expect(b.listing.maxZ).toBeLessThan(80);
});

test('double-click a plan opens its floor in the Model Space; the 3D view still turns on its own', async ({ page }) => {
  const errors = await openSheet(page);
  await page.evaluate(() => { window.__rpGone = null; window.__rpGoCapture = url => { window.__rpGone = url; }; });
  const at = await centreOf(page, 'plan-5');
  await page.mouse.dblclick(at.x, at.y);
  await expect.poll(() => page.evaluate(() => window.__rpGone)).toBe('./MODEL.html?level=5');
  await menuItem(page, 'plan-3', 'edit-in-model');
  await expect.poll(() => page.evaluate(() => window.__rpGone)).toBe('./MODEL.html?level=3');
  expect(errors).toEqual([]);
});

test('the wheel zooms the sheet about the pointer and FIT SHEET puts it back', async ({ page }) => {
  const errors = await openSheet(page);
  const k0 = (await sheetNow(page)).geom.k;
  const at = await centreOf(page, 'plan-3');
  await page.mouse.move(at.x, at.y);
  for (let i = 0; i < 4; i += 1) await page.mouse.wheel(0, -100);
  const k1 = (await sheetNow(page)).geom.k;
  expect(k1).toBeGreaterThan(k0 * 1.3);
  // The paper point under the pointer stayed under it.
  const again = await centreOf(page, 'plan-3');
  expect(Math.abs(again.x - at.x)).toBeLessThan(3);
  // The desk's corner: off every viewport, wherever the zoom left the paper.
  const desk = await page.locator('#sheet').boundingBox();
  await page.mouse.click(desk.x + 4, desk.y + 4, { button: 'right' });
  await page.locator('#rp-menu [data-menu-item="fit-sheet"]').click();
  expect((await sheetNow(page)).geom.k).toBeCloseTo(k0, 6);
  // Nothing on the sheet changed and nothing was written.
  expect((await sheetNow(page)).arranged).toBe(false);
  expect(errors).toEqual([]);
});

test('Ctrl+C / Ctrl+V copies a viewport, scale and layers and all', async ({ page }) => {
  const errors = await openSheet(page);
  await setScale(page, 'plan-3', '1/8" = 1\'-0"');
  const at = await centreOf(page, 'plan-3');
  await page.mouse.click(at.x, at.y);
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  const s = await sheetNow(page);
  const copy = s.items[s.items.length - 1];
  expect(copy.id).not.toBe('plan-3');
  expect(copy).toMatchObject({ kind: 'plan', levelId: 3, pif: 1 / 8 });
  expect(s.selectedId).toBe(copy.id);
  expect(errors).toEqual([]);
});

test('SAVE AS STARTING LAYOUT: the next unarranged drawing opens that way, and USE STARTING LAYOUT puts one back', async ({ page }) => {
  const errors = await openSheet(page);
  await setScale(page, 'plan-3', '1/4" = 1\'-0"');
  const mine = boxOf(await sheetNow(page), 'plan-3');
  await page.locator('#rp-save-start').click();
  const start = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('draft-active-package:standards')).content.model.realEstateStart);
  expect(start.items.find(it => it.id === 'plan-3').pif).toBe(0.25);
  // ANOTHER DRAWING, never arranged: it opens on the starting layout.
  await openSheet(page, HOUSE, { keepStandards: true });
  let s = await sheetNow(page);
  expect(itemOf(s, 'plan-3').pif).toBe(0.25);
  expect(boxOf(s, 'plan-3')).toEqual(mine);
  expect((await stored(page)).realEstatePlan).toBeUndefined();
  // Moved away, then put back.
  const edge = await pagePt(page, mine.x + mine.w / 4, mine.y);
  await drag(page, { x: edge.x, y: edge.y + 2 }, 0.5, 0.5);
  expect(boxOf(await sheetNow(page), 'plan-3')).not.toEqual(mine);
  await page.locator('#rp-use-start').click();
  s = await sheetNow(page);
  expect(boxOf(s, 'plan-3')).toEqual(mine);
  await page.locator('#rp-undo').click();
  expect(boxOf(await sheetNow(page), 'plan-3')).not.toEqual(mine);
  expect(errors).toEqual([]);
});

// THE 3D PICTURE SLIDES IN ITS WINDOW (jb, 3 Dec 2026: "an option for moving
// the 3D rendering maybe press CTL and then move and it won't rotate the
// drawing it will move it side to side up/down to make it easy to position on
// the plan"). Inside the window slides it (touch too), Ctrl+drag slides it even
// on the border band, the border alone moves the window, and RESET 3D VIEW
// puts it back in the middle.
test('drag inside a 3D view (or Ctrl+drag) slides the picture; the window and camera stay', async ({ page }) => {
  const errors = await openSheet(page);
  const before = boxOf(await sheetNow(page), 'front');
  const mid = await centreOf(page, 'front');
  await page.mouse.move(mid.x, mid.y);
  await expect.poll(() => page.evaluate(() => document.getElementById('sheet').style.cursor)).toBe('grab');
  await drag(page, mid, 0.5, -0.25);
  let s = await sheetNow(page);
  expect(boxOf(s, 'front')).toEqual(before);
  expect(itemOf(s, 'front').camera).toBe(null);
  expect(itemOf(s, 'front').slide.x).toBeCloseTo(0.5, 1);
  expect(itemOf(s, 'front').slide.y).toBeCloseTo(-0.25, 1);
  await expect(page.locator('#view3d-reset')).toBeVisible();
  await saved(page);
  expect((await stored(page)).realEstatePlan.items.find(it => it.id === 'front').slide).toEqual(itemOf(s, 'front').slide);
  // UNDO takes the slide back, REDO brings it again.
  await page.keyboard.press('Control+z');
  expect(itemOf(await sheetNow(page), 'front').slide).toBeUndefined();
  await page.keyboard.press('Control+y');
  expect(itemOf(await sheetNow(page), 'front').slide).toBeTruthy();
  // CTRL + DRAG ON THE BORDER BAND slides too; without Ctrl it moves the window.
  const edge = await pagePt(page, before.x + before.w / 4, before.y);
  await page.keyboard.down('Control');
  await drag(page, { x: edge.x, y: edge.y + 2 }, -0.3, 0);
  await page.keyboard.up('Control');
  s = await sheetNow(page);
  expect(boxOf(s, 'front')).toEqual(before);
  expect(itemOf(s, 'front').slide.x).toBeCloseTo(0.2, 1);
  // NEVER SLID RIGHT OUT OF THE WINDOW.
  await drag(page, await centreOf(page, 'front'), 20, 0);
  s = await sheetNow(page);
  expect(itemOf(s, 'front').slide.x).toBeCloseTo(before.w * 0.9, 3);
  await drag(page, { x: edge.x, y: edge.y + 2 }, 0.4, 0);
  expect(boxOf(await sheetNow(page), 'front').x).toBeGreaterThan(before.x + 0.2);
  // RESET 3D VIEW: back in the middle.
  await page.locator('#view3d-reset').click();
  expect(itemOf(await sheetNow(page), 'front').slide).toBeUndefined();
  await expect(page.locator('#view3d-reset')).toBeHidden();
  // A FINGER DRAG reaches the page (not the browser's scroll), so it slides too.
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('sheet')).touchAction)).toBe('pinch-zoom');
  expect(errors).toEqual([]);
});
