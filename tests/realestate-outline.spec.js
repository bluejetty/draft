// AN OUTLINE ROUND ANY ITEM ON THE REAL ESTATE PLAN (jb, 5 Dec 2026: "can we
// have option to turn on a outline make a square and a rounded options";
// picked "Any item, each on its own"). Right-click an item: OUTLINE NONE /
// SQUARE / ROUNDED. Saved in the drawing, drawn on screen and on paper.
// And a LOGO from + ADD lands in the lower right ("in the lower right of
// this can you make option for a logo to be selected").
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));

async function openSheet(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/viewer/**', route => route.fulfill({ status: 404, body: 'not here' }));
  await h.suppressEntryCoach(page);
  await page.setViewportSize({ width: 1360, height: 820 });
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
async function menuItem(page, id, key) {
  const b = (await sheetNow(page)).boxes.find(x => x.id === id);
  const at = await pagePt(page, b.x + b.w / 2, b.y + b.h / 2);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.locator(`#rp-menu [data-menu-item="${key}"]`).click();
}
// The outline strokes on one canvas pass: square = a rect, rounded = arcs.
const OUTLINE_LOG = () => {
  const P = CanvasRenderingContext2D.prototype;
  const log = [];
  const keep = { beginPath: P.beginPath, arcTo: P.arcTo, rect: P.rect, stroke: P.stroke };
  P.beginPath = function () { this.__path = []; return keep.beginPath.apply(this, arguments); };
  P.arcTo = function () { (this.__path ||= []).push('arc'); return keep.arcTo.apply(this, arguments); };
  P.rect = function () { (this.__path ||= []).push('rect'); return keep.rect.apply(this, arguments); };
  P.stroke = function () {
    if (this.strokeStyle === '#1f2326') log.push({ canvas: this.canvas.id || 'paper', w: this.canvas.width, lw: this.lineWidth, path: (this.__path || []).join(',') });
    return keep.stroke.apply(this, arguments);
  };
  window.__outlineLog = log;
  window.__outlineUnhook = () => Object.assign(P, keep);
};

test('a new LOGO from + ADD lands in the lower right, inside the margin', async ({ page }) => {
  const errors = await openSheet(page);
  await page.locator('#rp-add').click();
  await page.locator('#rp-menu [data-menu-item="add-logo"]').click();
  const s = await sheetNow(page);
  const logo = s.items[s.items.length - 1];
  const box = s.boxes.find(b => b.id === logo.id);
  // Letter landscape, 11 x 8.5: right and bottom edges near the margin.
  expect(box.x + box.w).toBeGreaterThan(9.5);
  expect(box.x + box.w).toBeLessThan(11);
  expect(box.y + box.h).toBeGreaterThan(7);
  expect(box.y + box.h).toBeLessThan(8.5);
  expect(errors).toEqual([]);
});

test('right-click OUTLINE: square, rounded, none; saved, undone, and printed in the PDF', async ({ page }) => {
  const errors = await openSheet(page);
  await page.locator('#rp-add').click();
  await page.locator('#rp-menu [data-menu-item="add-areas"]').click();
  let s = await sheetNow(page);
  const areas = s.items[s.items.length - 1];
  expect(areas.outline).toBeUndefined();

  await page.evaluate(OUTLINE_LOG);
  await menuItem(page, areas.id, 'outline-square');
  expect((await sheetNow(page)).items.find(it => it.id === areas.id).outline).toBe('square');
  let log = await page.evaluate(() => window.__outlineLog.splice(0));
  expect(log.some(l => l.canvas === 'sheet' && l.path === 'rect')).toBe(true);

  // The menu shows which is on.
  const b = (await sheetNow(page)).boxes.find(x => x.id === areas.id);
  const at = await pagePt(page, b.x + b.w / 2, b.y + b.h / 2);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await expect(page.locator('#rp-menu [data-menu-item="outline-square"]')).toHaveText('✓ SQUARE');
  await page.locator('#rp-menu [data-menu-item="outline-round"]').click();
  expect((await sheetNow(page)).items.find(it => it.id === areas.id).outline).toBe('round');
  log = await page.evaluate(() => window.__outlineLog.splice(0));
  expect(log.some(l => l.canvas === 'sheet' && l.path === 'arc,arc,arc,arc')).toBe(true);

  // Kept in the drawing.
  await saved(page);
  let file = await stored(page);
  expect(file.realEstatePlan.items.find(it => it.id === areas.id).outline).toBe('round');

  // On paper too: one point wide (the print canvas draws at 96 a paper inch, scaled up to 300 dpi).
  await page.evaluate(() => {
    window.__draftPdfCapture = () => { window.__done = true; };
    localStorage.setItem('draft-bone-wallet', JSON.stringify({ balance: 10, lastDripAt: Date.now(), createdAt: Date.now() }));
    window.dispatchEvent(new CustomEvent('draft-bones-changed'));
  });
  await page.locator('#rp-pdf').click();
  await page.waitForFunction(() => window.__done);
  log = await page.evaluate(() => window.__outlineLog.splice(0));
  const onPaper = log.filter(l => l.canvas !== 'sheet' && l.w > 2000);
  expect(onPaper.length).toBeGreaterThan(0);
  expect(onPaper[0].path).toBe('arc,arc,arc,arc');
  expect(onPaper[0].lw).toBeCloseTo(96 / 72, 2);

  // NONE takes it off; UNDO brings it back.
  await menuItem(page, areas.id, 'outline-none');
  expect((await sheetNow(page)).items.find(it => it.id === areas.id).outline).toBeUndefined();
  await page.keyboard.press('Control+z');
  expect((await sheetNow(page)).items.find(it => it.id === areas.id).outline).toBe('round');

  // And it opens again with the outline on.
  await saved(page);
  await page.reload();
  await page.waitForFunction(() => typeof window.__rpSheet === 'function' && window.__rpSheet().geom);
  expect((await sheetNow(page)).items.find(it => it.id === areas.id).outline).toBe('round');
  await page.evaluate(() => window.__outlineUnhook && window.__outlineUnhook());
  expect(errors).toEqual([]);
});
