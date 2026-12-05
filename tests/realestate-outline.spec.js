// AN OUTLINE ON THE REAL ESTATE PLAN (jb, 5 Dec 2026: "can we have option to
// turn on a outline make a square and a rounded options"). First built round
// each item (PR #1416); jb then made it ONE line round the page, the TITLE
// BLOCK, square or rounded ("no only one outline no little boxes").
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

// TITLE BLOCK (jb, 5 Dec 2026: "TITLE BLOCK for real estate plans: only 2
// for now. a square, and then one with rounded corners" ... "no only one
// outline no little boxes"): one line round the page from + ADD, square or
// rounded; the per-item OUTLINE is gone.
async function addTitleBlock(page) {
  await page.locator('#rp-add').click();
  await page.locator('#rp-menu [data-menu-item="add-titleblock"]').click();
  const s = await sheetNow(page);
  return s.items.find(it => it.kind === 'titleblock');
}
// A right-click on the title block's own line (its left edge, half way down).
async function titleBlockMenu(page, id) {
  const b = (await sheetNow(page)).boxes.find(x => x.id === id);
  const at = await pagePt(page, b.x, b.y + b.h / 2);
  await page.mouse.click(at.x, at.y, { button: 'right' });
}

test('TITLE BLOCK: + ADD lays it on the margin, square; right-click ROUNDED; saved, undone, printed in the PDF', async ({ page }) => {
  const errors = await openSheet(page);
  await page.evaluate(OUTLINE_LOG);
  const tb = await addTitleBlock(page);
  expect(tb.outline).toBe('square');
  let s = await sheetNow(page);
  // Under everything else, on the half-inch margin of the 11 x 8.5 sheet.
  expect(s.items.filter(it => it.on)[0].id).toBe(tb.id);
  const box = s.boxes.find(b => b.id === tb.id);
  expect(box.x).toBeCloseTo(0.5, 2);
  expect(box.y).toBeCloseTo(0.5, 2);
  expect(box.w).toBeCloseTo(10, 2);
  expect(box.h).toBeCloseTo(7.5, 2);
  let log = await page.evaluate(() => window.__outlineLog.splice(0));
  expect(log.some(l => l.canvas === 'sheet' && l.path === 'rect')).toBe(true);
  // In the ON THE SHEET list, like the LOGO.
  await expect(page.locator('body')).toContainText('TITLE BLOCK');

  await titleBlockMenu(page, tb.id);
  await expect(page.locator('#rp-menu .rp-menu-head', { hasText: 'CORNERS' })).toBeVisible();
  await expect(page.locator('#rp-menu [data-menu-item="outline-square"]')).toHaveText('✓ SQUARE');
  await expect(page.locator('#rp-menu [data-menu-item="outline-none"]')).toHaveCount(0);
  await page.locator('#rp-menu [data-menu-item="outline-round"]').click();
  expect((await sheetNow(page)).items.find(it => it.id === tb.id).outline).toBe('round');
  log = await page.evaluate(() => window.__outlineLog.splice(0));
  expect(log.some(l => l.canvas === 'sheet' && l.path === 'arc,arc,arc,arc')).toBe(true);

  await saved(page);
  let file = await stored(page);
  expect(file.realEstatePlan.items.find(it => it.id === tb.id).outline).toBe('round');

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

  // UNDO back to square, and it opens again as saved.
  await page.keyboard.press('Control+z');
  expect((await sheetNow(page)).items.find(it => it.id === tb.id).outline).toBe('square');
  await page.keyboard.press('Control+y');
  await saved(page);
  await page.reload();
  await page.waitForFunction(() => typeof window.__rpSheet === 'function' && window.__rpSheet().geom);
  expect((await sheetNow(page)).items.find(it => it.id === tb.id).outline).toBe('round');
  await page.evaluate(() => window.__outlineUnhook && window.__outlineUnhook());
  expect(errors).toEqual([]);
});

test('TITLE BLOCK: only its line catches the pointer, so the plans inside still pick; no OUTLINE on other items', async ({ page }) => {
  const errors = await openSheet(page);
  const tb = await addTitleBlock(page);
  const s = await sheetNow(page);
  const plan = s.items.find(it => it.kind === 'plan' && it.on);
  const b = s.boxes.find(x => x.id === plan.id);
  const at = await pagePt(page, b.x + b.w / 2, b.y + b.h / 2);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await expect(page.locator('#rp-menu .rp-menu-head').first()).toHaveText(plan.label);
  await expect(page.locator('#rp-menu [data-menu-item="outline-square"]')).toHaveCount(0);
  await expect(page.locator('#rp-menu .rp-menu-head', { hasText: 'OUTLINE' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Bare paper inside the title block (between the margin and nothing) is the sheet's.
  const tbBox = (await sheetNow(page)).boxes.find(x => x.id === tb.id);
  expect(tbBox).toBeTruthy();
  expect(errors).toEqual([]);
});

test('an outline saved on a plan before 5 Dec is let go on open', async ({ page }) => {
  const errors = await openSheet(page);
  // Arrange the page, then write an old per-item outline into the file.
  await addTitleBlock(page);
  await saved(page);
  const file = await stored(page);
  const plan = file.realEstatePlan.items.find(it => it.kind === 'plan');
  plan.outline = 'round';
  await page.evaluate(async ({ bucket, saved }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: h.STORAGE_BUCKET, saved: file });
  await page.reload();
  await page.waitForFunction(() => typeof window.__rpSheet === 'function' && window.__rpSheet().geom);
  const s = await sheetNow(page);
  expect(s.items.find(it => it.id === plan.id).outline).toBeUndefined();
  expect(s.items.find(it => it.kind === 'titleblock').outline).toBe('square');
  expect(errors).toEqual([]);
});
