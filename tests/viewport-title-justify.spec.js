// THE TITLE / SCALE LINE JUSTIFIED (jb, 5 Dec 2026: "can we allow user to
// right click on a viewport and add a section for justification for the
// title/scale LEFT / CENTER / RIGHT"). REAL ESTATE PLAN items (left unless
// set) and CONSTRUCTION LAYOUT viewports (centred unless set) alike. And on
// the REAL ESTATE PLAN a right-click just past an item's frame line still
// finds the item (jb couldn't find its OUTLINE choices).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));

// Every caption fillText: its words, alignment and x.
const TEXT_LOG = () => {
  const P = CanvasRenderingContext2D.prototype;
  const keep = P.fillText;
  window.__texts = [];
  P.fillText = function (text, x, y) {
    window.__texts.push({ text: String(text), align: this.textAlign, x, canvas: this.canvas.id || 'paper', w: this.canvas.width });
    return keep.apply(this, arguments);
  };
};

// ── REAL ESTATE PLAN ───────────────────────────────────────────────────
async function openSheet(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/viewer/**', route => route.fulfill({ status: 404, body: 'not here' }));
  await h.suppressEntryCoach(page);
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => !!window.SharedFileStore, null, { timeout: 15000 });
  await page.evaluate(async ({ bucket, saved }) => {
    localStorage.removeItem('draft-realestate-3d');
    localStorage.removeItem('draft-active-package:standards');
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: h.STORAGE_BUCKET, saved: HOUSE });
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
async function pagePt(page, xIn, yIn) {
  const s = await sheetNow(page);
  const box = await page.locator('#sheet').boundingBox();
  const cv = await page.evaluate(() => { const c = document.getElementById('sheet'); return { w: c.width, h: c.height }; });
  return { x: box.x + (s.geom.x + xIn * s.geom.k) * box.width / cv.w, y: box.y + (s.geom.y + yIn * s.geom.k) * box.height / cv.h };
}
async function rightClick(page, id, fx = 0.5, fy = 0.5) {
  const b = (await sheetNow(page)).boxes.find(x => x.id === id);
  const at = await pagePt(page, b.x + b.w * fx, b.y + b.h * fy);
  await page.mouse.click(at.x, at.y, { button: 'right' });
}

test('REAL ESTATE: right-click TITLE / SCALE LEFT, CENTER, RIGHT; saved, undone, printed', async ({ page }) => {
  const errors = await openSheet(page);
  const s0 = await sheetNow(page);
  const plan = s0.items.find(it => it.kind === 'plan' && it.on);
  expect(plan.titleAlign).toBeUndefined();
  await page.evaluate(TEXT_LOG);

  await rightClick(page, plan.id);
  await expect(page.locator('#rp-menu .rp-menu-head', { hasText: 'TITLE / SCALE' })).toBeVisible();
  await expect(page.locator('#rp-menu .rp-menu-head', { hasText: 'OUTLINE' })).toBeVisible();
  await expect(page.locator('#rp-menu [data-menu-item="title-left"]')).toHaveText('✓ LEFT');
  await page.evaluate(() => { window.__texts.length = 0; });
  await page.locator('#rp-menu [data-menu-item="title-right"]').click();
  expect((await sheetNow(page)).items.find(it => it.id === plan.id).titleAlign).toBe('right');

  // Drawn against the box's right edge.
  const s = await sheetNow(page);
  const box = s.boxes.find(b => b.id === plan.id);
  const right = s.geom.x + (box.x + box.w) * s.geom.k;
  let caption = await page.evaluate(label => window.__texts.filter(t => t.canvas === 'sheet' && t.text.startsWith(label.toUpperCase())), plan.label);
  expect(caption.length).toBeGreaterThan(0);
  expect(caption.at(-1).align).toBe('right');
  expect(Math.abs(caption.at(-1).x - right)).toBeLessThan(12);

  await rightClick(page, plan.id);
  await expect(page.locator('#rp-menu [data-menu-item="title-right"]')).toHaveText('✓ RIGHT');
  await page.evaluate(() => { window.__texts.length = 0; });
  await page.locator('#rp-menu [data-menu-item="title-center"]').click();
  caption = await page.evaluate(label => window.__texts.filter(t => t.canvas === 'sheet' && t.text.startsWith(label.toUpperCase())), plan.label);
  expect(caption.at(-1).align).toBe('center');
  const mid = s.geom.x + (box.x + box.w / 2) * s.geom.k;
  expect(Math.abs(caption.at(-1).x - mid)).toBeLessThan(2);

  await saved(page);
  expect((await stored(page)).realEstatePlan.items.find(it => it.id === plan.id).titleAlign).toBe('center');

  // UNDO back to right, then to left (nothing saved).
  await page.locator('#rp-undo').click();
  expect((await sheetNow(page)).items.find(it => it.id === plan.id).titleAlign).toBe('right');
  await page.locator('#rp-undo').click();
  expect((await sheetNow(page)).items.find(it => it.id === plan.id).titleAlign).toBeUndefined();
  await page.locator('#rp-redo').click();
  expect((await sheetNow(page)).items.find(it => it.id === plan.id).titleAlign).toBe('right');

  // On paper too.
  await page.evaluate(() => {
    window.__texts.length = 0;
    window.__draftPdfCapture = () => { window.__done = true; };
    localStorage.setItem('draft-bone-wallet', JSON.stringify({ balance: 10, lastDripAt: Date.now(), createdAt: Date.now() }));
    window.dispatchEvent(new CustomEvent('draft-bones-changed'));
  });
  await page.locator('#rp-pdf').click();
  await page.waitForFunction(() => window.__done);
  const onPaper = await page.evaluate(label => window.__texts.filter(t => t.canvas !== 'sheet' && t.text.startsWith(label.toUpperCase())), plan.label);
  expect(onPaper.length).toBeGreaterThan(0);
  expect(onPaper.every(t => t.align === 'right')).toBe(true);
  expect(errors).toEqual([]);
});

test('REAL ESTATE: the logo has no title line, so no TITLE / SCALE section', async ({ page }) => {
  const errors = await openSheet(page);
  await page.locator('#rp-add').click();
  await page.locator('#rp-menu [data-menu-item="add-logo"]').click();
  const s = await sheetNow(page);
  const logo = s.items[s.items.length - 1];
  await rightClick(page, logo.id);
  await expect(page.locator('#rp-menu .rp-menu-head', { hasText: 'OUTLINE' })).toBeVisible();
  await expect(page.locator('#rp-menu [data-menu-item="title-left"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('REAL ESTATE: a right-click just outside an item\'s frame line opens that item\'s menu', async ({ page }) => {
  const errors = await openSheet(page);
  const s = await sheetNow(page);
  const it = s.items.find(x => x.kind === 'view3d' && x.on) || s.items.find(x => x.on);
  const b = s.boxes.find(x => x.id === it.id);
  // 3 screen px above the top edge, at the middle.
  const top = await pagePt(page, b.x + b.w / 2, b.y);
  await page.mouse.click(top.x, top.y - 3, { button: 'right' });
  await expect(page.locator('#rp-menu [data-menu-item="outline-square"]')).toBeVisible();
  await expect(page.locator('#rp-menu .rp-menu-head').first()).toHaveText(it.label);
  expect(errors).toEqual([]);
});

// ── CONSTRUCTION LAYOUT ────────────────────────────────────────────────
const BUCKET = 'model-drawing';
const PW = 17;
const PH = 11;
const FIT_MARGIN = 60;
const point = (x, z) => ({ x, y: 0, z });
function houseDrawing() {
  const wall = (id, sx, sz, ex, ez) => ({
    id, start: point(sx, sz), end: point(ex, ez), levelId: 1, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left',
  });
  return {
    version: 1,
    levels: [{ id: 0, name: 'FOUNDATION', elev: -8 }, { id: 1, name: 'MAIN FL', elev: 0 }],
    walls: [wall(1, 0, 0, 24, 0), wall(2, 24, 0, 24, 16), wall(3, 24, 16, 0, 16), wall(4, 0, 16, 0, 0)],
    layout: {
      auto: false, nextViewportId: 2, sheets: [{ title: '' }],
      viewports: [{ id: 1, kind: 'plan', levelId: 1, pif: 0.25, xIn: 7, yIn: 5, sheet: 1 }],
    },
  };
}
async function openLayout(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    if (sessionStorage.getItem('draft-test-storage-cleared')) return;
    sessionStorage.setItem('draft-test-storage-cleared', '1');
    indexedDB.deleteDatabase('pdf-img-mgr-shared');
    localStorage.clear();
  });
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.evaluate(async ({ bucket, saved }) => {
    const file = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(file, bucket);
  }, { bucket: BUCKET, saved: houseDrawing() });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  return errors;
}
const savedViewports = page => page.evaluate(async bucket => {
  const file = await window.SharedFileStore.loadSharedFile(bucket);
  return JSON.parse(await file.text()).layout.viewports;
}, BUCKET);
async function withLayoutSave(page, action) {
  const seq = await page.evaluate(() => Number(document.body.dataset.layoutSaveSeq || 0));
  await action();
  await page.waitForFunction(prev => Number(document.body.dataset.layoutSaveSeq || 0) > prev, seq);
}
async function sheetToClient(page, xIn, yIn) {
  const box = await page.locator('[data-layout-canvas]').boundingBox();
  const zoom = Math.min((box.width - FIT_MARGIN * 2) / PW, (box.height - FIT_MARGIN * 2) / PH);
  const panX = (box.width - PW * zoom) / 2, panY = (box.height - PH * zoom) / 2;
  return { x: box.x + panX + xIn * zoom, y: box.y + panY + yIn * zoom };
}
const rectOf = (page, id) => page.evaluate(id =>
  JSON.parse(document.body.dataset.layoutRects).find(r => r.id === id), id);
async function rightClickViewport(page, id) {
  const r = await rectOf(page, id);
  const p = await sheetToClient(page, r.xIn + r.wIn * 0.3, r.yIn + r.hIn * 0.4);
  await page.mouse.click(p.x, p.y, { button: 'right' });
}

test('CONSTRUCTION LAYOUT: right-click TITLE / SCALE LEFT, CENTER, RIGHT; centred by default, saved, reopened', async ({ page }) => {
  const errors = await openLayout(page);
  await page.evaluate(TEXT_LOG);
  await rightClickViewport(page, 1);
  await expect(page.locator('[data-context-menu] .lay-context-head', { hasText: 'TITLE / SCALE' })).toBeVisible();
  await expect(page.locator('[data-context-item="title-center"]')).toHaveText('✓ CENTER');
  await page.evaluate(() => { window.__texts.length = 0; });
  await withLayoutSave(page, () => page.locator('[data-context-item="title-left"]').click());
  expect((await savedViewports(page)).find(v => v.id === 1).titleAlign).toBe('left');
  const caption = await page.evaluate(() => window.__texts.filter(t => t.text.startsWith('MAIN FL')));
  expect(caption.length).toBeGreaterThan(0);
  expect(caption.at(-1).align).toBe('left');

  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await rightClickViewport(page, 1);
  await expect(page.locator('[data-context-item="title-left"]')).toHaveText('✓ LEFT');
  await withLayoutSave(page, () => page.locator('[data-context-item="title-right"]').click());
  expect((await savedViewports(page)).find(v => v.id === 1).titleAlign).toBe('right');
  await rightClickViewport(page, 1);
  await withLayoutSave(page, () => page.locator('[data-context-item="title-center"]').click());
  expect((await savedViewports(page)).find(v => v.id === 1).titleAlign).toBeUndefined();
  expect(errors).toEqual([]);
});
