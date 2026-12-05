// VIEWPORTS THE DRAFTER PLACES ON THE REAL ESTATE PLAN (jb, 28 Nov 2026:
// "can we make these viewports so the user can place them and add or delete
// more. also would like to double click the floor plans to change scale and
// layers"; "allow the user to place and move around a logo and maybe a text
// box ... company name and or address / phone number"; "undo good idea and
// redo"). The 28 Nov "hug" gave way on 3 Dec 2026 to CONSTRUCTION LAYOUT's
// window: see realestate-viewport-handling.spec.js.
//
// Read through window.__rpSheet(), the arrangement as the page holds it, and
// through the drawing in browser storage, which is what a saved file carries.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));

async function openSheet(page, saved = HOUSE, { standards = null, viewer = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // No 3D pictures unless asked: most of these are about the sheet.
  if (!viewer) await page.route('**/viewer/**', route => route.fulfill({ status: 404, body: 'not here' }));
  await h.suppressEntryCoach(page);
  await page.setViewportSize({ width: 1360, height: 820 });
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => !!window.SharedFileStore, null, { timeout: 15000 });
  await page.evaluate(async ({ bucket, saved, standards }) => {
    localStorage.removeItem('draft-realestate-3d');
    localStorage.removeItem('draft-active-package:standards');
    if (standards) localStorage.setItem('draft-active-package:standards', JSON.stringify(standards));
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: h.STORAGE_BUCKET, saved, standards });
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

// Paper inches to page pixels, off the page's own geometry.
async function pagePt(page, xIn, yIn) {
  const s = await sheetNow(page);
  const box = await page.locator('#sheet').boundingBox();
  const cv = await page.evaluate(() => { const c = document.getElementById('sheet'); return { w: c.width, h: c.height }; });
  return { x: box.x + (s.geom.x + xIn * s.geom.k) * box.width / cv.w, y: box.y + (s.geom.y + yIn * s.geom.k) * box.height / cv.h };
}
const boxOf = (s, id) => s.boxes.find(b => b.id === id);
async function centreOf(page, id) {
  const b = boxOf(await sheetNow(page), id);
  return pagePt(page, b.x + b.w / 2, b.y + b.h / 2);
}
// A press on a viewport's BORDER moves it (inside a plan pans the drawing):
// a quarter along its top edge (the middle is a grip), a hair inside.
async function borderOf(page, id) {
  const b = boxOf(await sheetNow(page), id);
  const p = await pagePt(page, b.x + b.w / 4, b.y);
  return { x: p.x, y: p.y + 2 };
}
// The item's right-click menu, then one of its commands.
async function menuItem(page, id, key) {
  const at = await centreOf(page, id);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.locator(`#rp-menu [data-menu-item="${key}"]`).click();
}
async function dragBy(page, from, dxIn, dyIn) {
  const s = await sheetNow(page);
  const box = await page.locator('#sheet').boundingBox();
  const cvw = await page.evaluate(() => document.getElementById('sheet').width);
  const k = s.geom.k * box.width / cvw;
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dxIn * k / 2, from.y + dyIn * k / 2, { steps: 4 });
  await page.mouse.move(from.x + dxIn * k, from.y + dyIn * k, { steps: 4 });
  await page.mouse.up();
}

test('an old drawing opens as it always did, and nothing is written until the sheet is arranged', async ({ page }) => {
  const errors = await openSheet(page);
  const s = await sheetNow(page);
  expect(s.arranged).toBe(false);
  expect(s.items.map(it => it.label)).toEqual(['FRONT 3D VIEW', 'REAR 3D VIEW', 'MAIN FL', '2ND FL', 'FLOOR AREAS']);
  // A tick re-flows the rest, as before, and is not written into the drawing.
  await page.locator('.seat', { hasText: 'REAR 3D VIEW' }).locator('input').uncheck();
  expect((await sheetNow(page)).arranged).toBe(false);
  expect((await stored(page)).realEstatePlan).toBeUndefined();
  expect(errors).toEqual([]);
});

test('drag a viewport: it moves, the sheet becomes the drafter\'s, and it opens there again', async ({ page }) => {
  const errors = await openSheet(page);
  const before = boxOf(await sheetNow(page), 'plan-3');
  await dragBy(page, await borderOf(page, 'plan-3'), 1, -0.5);
  await saved(page);
  const after = boxOf(await sheetNow(page), 'plan-3');
  expect((await sheetNow(page)).arranged).toBe(true);
  expect(Math.abs(after.x - (before.x + 1))).toBeLessThan(0.15);
  expect(after.y).toBeLessThan(before.y - 0.3);
  const rec = (await stored(page)).realEstatePlan;
  expect(rec.items.find(it => it.id === 'plan-3').x).toBeCloseTo(after.x, 3);
  await page.reload();
  await page.waitForFunction(() => window.__rpSheet?.().geom);
  expect(boxOf(await sheetNow(page), 'plan-3').x).toBeCloseTo(after.x, 3);
  expect(errors).toEqual([]);
});

test('a corner grip sizes it, and the edges snap to the margin', async ({ page }) => {
  await openSheet(page);
  const plan = await centreOf(page, 'plan-3');
  await page.mouse.click(plan.x, plan.y);
  const b = boxOf(await sheetNow(page), 'plan-3');
  // Pull the bottom-right corner most of the way to the margin's corner:
  // it snaps the last bit.
  const grip = await pagePt(page, b.x + b.w, b.y + b.h);
  await dragBy(page, grip, -1, 0);
  const sized = boxOf(await sheetNow(page), 'plan-3');
  expect(sized.w).toBeLessThan(b.w - 0.5);
  expect(sized.x).toBeCloseTo(b.x, 3);
  // Back right to a hair off the margin's right edge: it lands on it.
  const s = await sheetNow(page);
  const right = s.paper === 'letter-land' ? 10.5 : 8;
  const g2 = await pagePt(page, sized.x + sized.w, sized.y + sized.h);
  await dragBy(page, g2, right - (sized.x + sized.w) - 0.03, 0);
  const snapped = boxOf(await sheetNow(page), 'plan-3');
  expect(snapped.x + snapped.w).toBeCloseTo(right, 3);
});

test('+ ADD puts on another plan; × and Delete take them off; UNDO and REDO step back and forth', async ({ page }) => {
  const errors = await openSheet(page);
  await page.locator('#rp-add').click();
  await page.locator('#rp-menu [data-menu-item="add-plan-3"]').click();
  let s = await sheetNow(page);
  const added = s.items[s.items.length - 1];
  expect(added).toMatchObject({ kind: 'plan', levelId: 3, label: 'MAIN FL', on: true });
  expect(s.selectedId).toBe(added.id);
  await page.keyboard.press('Delete');
  s = await sheetNow(page);
  expect(s.items.some(it => it.id === added.id)).toBe(false);
  await page.locator('.seat', { hasText: 'REAR 3D VIEW' }).locator('.seat-del').click();
  expect((await sheetNow(page)).items.map(it => it.label)).toEqual(['FRONT 3D VIEW', 'MAIN FL', '2ND FL', 'FLOOR AREAS']);
  await page.locator('#rp-undo').click();
  expect((await sheetNow(page)).items.map(it => it.id)).toContain('back');
  await page.locator('#rp-undo').click();
  expect((await sheetNow(page)).items.map(it => it.id)).toContain(added.id);
  await page.keyboard.press('Control+y');
  expect((await sheetNow(page)).items.map(it => it.id)).not.toContain(added.id);
  await saved(page);
  expect((await stored(page)).realEstatePlan.items.map(it => it.id)).not.toContain(added.id);
  expect(errors).toEqual([]);
});

test('CHANGE SCALE keeps the window; FIT WINDOW sizes it round the plan; a layer goes off in that one only', async ({ page }) => {
  const errors = await openSheet(page);
  const was = boxOf(await sheetNow(page), 'plan-3');
  await menuItem(page, 'plan-3', 'change-scale');
  await expect(page.locator('#rp-card')).toBeVisible();
  await page.locator('[data-scale-list]').selectOption({ label: '1/8" = 1\'-0"' });
  let s = await sheetNow(page);
  const item = s.items.find(it => it.id === 'plan-3');
  expect(item.pif).toBe(1 / 8);
  // THE WINDOW STAYS PUT (jb, 3 Dec 2026): a scale never resizes it.
  expect(boxOf(s, 'plan-3')).toEqual(was);
  // FIT WINDOW: the plan's own extent at 1/8", plus its pad and title.
  await page.locator('#rp-card .rp-card-close').click();
  await menuItem(page, 'plan-3', 'fit-window');
  s = await sheetNow(page);
  const box = boxOf(s, 'plan-3');
  const extent = await page.evaluate(async bucket => {
    const file = await window.SharedFileStore.loadSharedFile(bucket);
    const raw = JSON.parse(await file.text());
    const F = window.DraftDrawingFormat, WT = window.DraftWallTypes;
    const levels = F.levels(raw.levels);
    const drawing = { ...raw, walls: F.walls(raw.walls, new Set(levels.map(l => l.id)), {
      wallTypes: WT.WALL_TYPES, legacyWallTypes: WT.LEGACY_WALL_TYPES,
      finishIds: WT.EXTERIOR_FINISHES.map(f => f.id), legacyFinishes: WT.LEGACY_FINISH_IDS,
      finishAnchors: WT.FINISH_ANCHORS, defaultWallTopFt: 8 }) };
    const b = window.DraftLayoutPlan.planBounds(drawing, 3, { dims: false });
    return { x: b.maxX - b.minX, z: b.maxZ - b.minZ };
  }, h.STORAGE_BUCKET);
  expect(box.w).toBeCloseTo(extent.x / 8 + 0.24, 3);
  expect(box.h).toBeCloseTo(extent.z / 8 + 0.24 + 0.22, 3);
  // A typed scale works the same.
  await menuItem(page, 'plan-3', 'change-scale');
  await page.locator('[data-scale-text]').fill('3/16');
  await page.locator('[data-scale-text]').press('Enter');
  s = await sheetNow(page);
  expect(s.items.find(it => it.id === 'plan-3').pif).toBe(3 / 16);
  // WALLS off here and nowhere else.
  await page.locator('#rp-card [data-layer-group="walls"]').click();
  s = await sheetNow(page);
  expect(s.items.find(it => it.id === 'plan-3').layersOff).toEqual(expect.arrayContaining(['A-WALL-EXT', 'A-WALL-INT']));
  expect(s.items.find(it => it.id === 'plan-5').layersOff).toBeUndefined();
  await expect(page.locator('#rp-card [data-layer-group="walls"]')).toHaveAttribute('data-state', 'OFF');
  await page.locator('#rp-card [data-layers-reset]').click();
  expect((await sheetNow(page)).items.find(it => it.id === 'plan-3').layersOff).toBeUndefined();
  // FIT draws the plan to the window again.
  await page.locator('[data-scale-list]').selectOption('0');
  expect((await sheetNow(page)).items.find(it => it.id === 'plan-3').pif).toBe(null);
  expect(errors).toEqual([]);
});

test('the walls really go: a plan with WALLS off draws less ink than with them on', async ({ page }) => {
  await openSheet(page);
  // Only MAIN FL on, so the ink counted is that plan's.
  for (const name of ['FRONT 3D VIEW', 'REAR 3D VIEW', '2ND FL']) {
    await page.locator('.seat', { hasText: name }).locator('input').uncheck();
  }
  // Dark pixels on the PAPER only: the desk round it is dark in a night skin.
  const ink = () => page.evaluate(() => {
    const cv = document.getElementById('sheet');
    const { geom, paper } = window.__rpSheet();
    const w = paper === 'letter-land' ? 11 : 8.5, hh = paper === 'letter-land' ? 8.5 : 11;
    const d = cv.getContext('2d').getImageData(Math.round(geom.x) + 2, Math.round(geom.y) + 2,
      Math.round(w * geom.k) - 4, Math.round(hh * geom.k) - 4).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 90 && d[i + 1] < 90 && d[i + 2] < 90) n += 1;
    return n;
  });
  const on = await ink();
  await menuItem(page, 'plan-3', 'show-layers');
  await page.locator('#rp-card [data-layer-group="walls"]').click();
  const off = await ink();
  expect(off).toBeLessThan(on * 0.6);
});

test('a LOGO and the COMPANY box: placed, picked, typed, and the company lines kept in COMPANY STANDARDS', async ({ page }) => {
  const errors = await openSheet(page);
  await page.locator('#rp-add').click();
  await page.locator('#rp-menu [data-menu-item="add-logo"]').click();
  let s = await sheetNow(page);
  const logo = s.items[s.items.length - 1];
  // This drawing's construction sheets wear BLUEJETTY, so the logo does too.
  expect(logo).toMatchObject({ kind: 'logo', markId: 'bluejetty' });
  // Moved like anything else.
  await dragBy(page, await centreOf(page, logo.id), -2, 1);
  expect(boxOf(await sheetNow(page), logo.id).x).toBeLessThan(logo.x - 1.5);
  // Double-click: the logo list, and another pick.
  const lc = await centreOf(page, logo.id);
  await page.mouse.dblclick(lc.x, lc.y);
  await page.locator('#rp-card [data-mark-id="roughdrafter"]').click();
  expect((await sheetNow(page)).items.find(it => it.id === logo.id).markId).toBe('roughdrafter');
  await page.keyboard.press('Escape');

  await page.locator('#rp-add').click();
  await page.locator('#rp-menu [data-menu-item="add-text"]').click();
  s = await sheetNow(page);
  const text = s.items[s.items.length - 1];
  expect(text.lines.map(l => l.role)).toEqual(['name', 'address', 'phone']);
  const tc = await centreOf(page, text.id);
  await page.mouse.dblclick(tc.x, tc.y);
  await page.locator('[data-line-text="0"]').fill('BLUEJETTY DESIGN');
  await page.locator('[data-line-text="0"]').press('Enter');
  await page.locator('[data-line-text="1"]').fill('12 HARBOUR RD');
  await page.locator('[data-line-text="1"]').press('Tab');
  await page.locator('[data-line-text="2"]').fill('705-555-0134');
  await page.locator('[data-line-text="2"]').press('Tab');
  // The address off the sheet, kept in the box.
  await page.locator('[data-line-on="1"]').uncheck();
  s = await sheetNow(page);
  expect(s.items.find(it => it.id === text.id).lines).toEqual([
    { role: 'name', text: 'BLUEJETTY DESIGN', on: true },
    { role: 'address', text: '12 HARBOUR RD', on: false },
    { role: 'phone', text: '705-555-0134', on: true },
  ]);
  const info = await page.evaluate(() => JSON.parse(localStorage.getItem('draft-active-package:standards')).content.model.companyInfo);
  expect(info).toEqual({ name: 'BLUEJETTY DESIGN', address: '12 HARBOUR RD', phone: '705-555-0134' });
  // The ink on the sheet: name and phone, no address.
  const inked = await page.evaluate(() => {
    const seen = [];
    const P = CanvasRenderingContext2D.prototype, f = P.fillText;
    P.fillText = function (t) { seen.push(String(t)); return f.apply(this, arguments); };
    window.dispatchEvent(new Event('resize'));
    P.fillText = f;
    return seen;
  });
  expect(inked).toEqual(expect.arrayContaining(['BLUEJETTY DESIGN', '705-555-0134']));
  expect(inked).not.toContain('12 HARBOUR RD');
  expect(errors).toEqual([]);
});

test('a new COMPANY box starts with what COMPANY STANDARDS already holds', async ({ page }) => {
  const standards = { format: 'draft-profile-package', version: 1, kind: 'standards', name: 'MINE',
    content: { model: { companyInfo: { name: 'ACME HOMES', address: '1 MAIN ST', phone: '555-0100' } } } };
  await openSheet(page, HOUSE, { standards });
  await page.locator('#rp-add').click();
  await page.locator('#rp-menu [data-menu-item="add-text"]').click();
  const s = await sheetNow(page);
  expect(s.items[s.items.length - 1].lines.map(l => l.text)).toEqual(['ACME HOMES', '1 MAIN ST', '555-0100']);
});

test('right-click: the item\'s commands, or + ADD at that spot on the paper', async ({ page }) => {
  const errors = await openSheet(page);
  const at = await centreOf(page, 'plan-5');
  await page.mouse.click(at.x, at.y, { button: 'right' });
  for (const key of ['show-layers', 'edit-in-model', 'change-scale', 'fit-window', 'copy', 'paste', 'delete', 'to-front', 'to-back']) {
    await expect(page.locator(`#rp-menu [data-menu-item="${key}"]`)).toBeVisible();
  }
  await page.locator('#rp-menu [data-menu-item="to-back"]').click();
  expect((await sheetNow(page)).items[0].id).toBe('plan-5');
  // Empty paper: the add menu, the new item centred where it was asked for.
  const spot = await pagePt(page, 0.3, 0.3);
  await page.mouse.click(spot.x, spot.y, { button: 'right' });
  await page.locator('#rp-menu [data-menu-item="add-areas"]').click();
  const s = await sheetNow(page);
  const areas = s.items[s.items.length - 1];
  expect(areas.kind).toBe('areas');
  expect(areas.x).toBeCloseTo(0, 3);
  expect(errors).toEqual([]);
});

test('another paper keeps the arrangement, stretched to fit', async ({ page }) => {
  await openSheet(page);
  await dragBy(page, await borderOf(page, 'plan-3'), 0.5, 0);
  await page.selectOption('#paper', 'tabloid-land');
  const s = await sheetNow(page);
  expect(s.paper).toBe('tabloid-land');
  const b = boxOf(s, 'plan-3');
  expect(b.x + b.w).toBeLessThanOrEqual(17);
  expect(b.w).toBeGreaterThan(5);
  await saved(page);
  expect((await stored(page)).realEstatePlan.paper).toBe('tabloid-land');
});

test('on an arranged sheet a turned 3D view is kept in the drawing, and RESET puts it back', async ({ page }) => {
  const errors = await openSheet(page, HOUSE, { viewer: true });
  await page.waitForFunction(() => (document.body.dataset.view3dDrawn || '').split(' ').length === 2, null, { timeout: 30000 });
  // Arrange it: the 2ND FL nudged right.
  const p5 = await centreOf(page, 'plan-5');
  await page.mouse.click(p5.x, p5.y);
  await page.keyboard.press('Shift+ArrowRight');
  expect((await sheetNow(page)).arranged).toBe(true);
  const at = await centreOf(page, 'front');
  await page.mouse.dblclick(at.x, at.y);
  const inside = page.frameLocator('[data-view3d-frame]');
  await expect(inside.locator('#embed-bar')).toBeVisible({ timeout: 20000 });
  await inside.locator('[data-preset="back"]').click();
  await inside.locator('#embed-done').click();
  await expect.poll(async () => (await sheetNow(page)).items.find(it => it.id === 'front').camera).not.toBe(null);
  await saved(page);
  expect((await stored(page)).realEstatePlan.items.find(it => it.id === 'front').camera).toBeTruthy();
  await expect(page.locator('#view3d-reset')).toBeVisible();
  await page.locator('#view3d-reset').click();
  expect((await sheetNow(page)).items.find(it => it.id === 'front').camera).toBe(null);
  await expect(page.locator('#view3d-reset')).toBeHidden();
  // One UNDO brings the turned view back.
  await page.locator('#rp-undo').click();
  expect((await sheetNow(page)).items.find(it => it.id === 'front').camera).toBeTruthy();
  expect(errors).toEqual([]);
});

// PRINT AND SAVE PDF (jb, 28 Nov 2026: "ok make a print and PDF button
// please"), at CONSTRUCTION LAYOUT's bone prices, taken only once the sheet
// is drawn, refused when short.
const bones = (page, n) => page.evaluate(n => {
  localStorage.setItem('draft-bone-wallet', JSON.stringify({ balance: n, lastDripAt: Date.now(), createdAt: Date.now() }));
  window.dispatchEvent(new CustomEvent('draft-bones-changed'));
}, n);
const balance = page => page.evaluate(() => window.DraftBoneWallet.read().balance);

test('SAVE PDF writes one page at the paper\'s size and costs its bones; PRINT hands the sheet to the print window', async ({ page }) => {
  const errors = await openSheet(page);
  await page.evaluate(() => {
    window.__pdf = null;
    window.__draftPdfCapture = async ({ blob, name }) => {
      const text = new TextDecoder('latin1').decode(new Uint8Array(await blob.arrayBuffer()));
      window.__pdf = { name, head: text.slice(0, 5), boxes: text.match(/\/MediaBox \[[^\]]+\]/g), pages: (text.match(/\/Type \/Page /g) || []).length };
    };
    window.__printed = null;
    window.__draftPrintCapture = ({ doc, done }) => {
      const img = doc.querySelector('img');
      window.__printed = { imgs: doc.images.length, w: img.style.width || getComputedStyle(img).width, css: doc.querySelector('style').textContent };
      done();
    };
  });
  const costs = await page.evaluate(() => window.DraftBoneWallet.COSTS);
  // SHORT: greyed and named.
  await bones(page, costs.realEstatePdf - 1);
  await expect(page.locator('#rp-pdf')).toBeDisabled();
  await expect(page.locator('#rp-pdf')).toHaveText('SAVE PDF · 5 BONES');
  expect(costs.realEstatePdf).toBe(5);
  // Enough: one Letter landscape page, the price taken.
  await bones(page, 10);
  await page.locator('#rp-pdf').click();
  await page.waitForFunction(() => window.__pdf);
  const pdf = await page.evaluate(() => window.__pdf);
  expect(pdf.head).toBe('%PDF-');
  expect(pdf.pages).toBe(1);
  expect(pdf.boxes).toEqual(['/MediaBox [0 0 792.00 612.00]']);
  expect(pdf.name).toMatch(/real estate plan\.pdf$/);
  expect(await balance(page)).toBe(10 - costs.realEstatePdf);
  // PRINT: the sheet as one image at the paper's size.
  await page.locator('#rp-print').click();
  await page.waitForFunction(() => window.__printed);
  const printed = await page.evaluate(() => window.__printed);
  expect(printed.imgs).toBe(1);
  expect(printed.css).toContain('@page{size:11in 8.5in;margin:0}');
  expect(await balance(page)).toBe(10 - costs.realEstatePdf - costs.printPackage);
  expect(errors).toEqual([]);
});

test('the printed sheet carries the company box and leaves the screen\'s dashed frames off', async ({ page }) => {
  await openSheet(page);
  await page.locator('#rp-add').click();
  await page.locator('#rp-menu [data-menu-item="add-text"]').click();
  const s = await sheetNow(page);
  const text = s.items[s.items.length - 1];
  const tc = await centreOf(page, text.id);
  await page.mouse.dblclick(tc.x, tc.y);
  await page.locator('[data-line-text="0"]').fill('ACME HOMES');
  await page.locator('[data-line-text="0"]').press('Enter');
  await page.keyboard.press('Escape');
  const seen = await page.evaluate(async () => {
    const words = [], dashes = [];
    const P = CanvasRenderingContext2D.prototype;
    const f = P.fillText, d = P.setLineDash;
    window.__draftPdfCapture = () => { window.__done = true; };
    localStorage.setItem('draft-bone-wallet', JSON.stringify({ balance: 10, lastDripAt: Date.now(), createdAt: Date.now() }));
    window.dispatchEvent(new CustomEvent('draft-bones-changed'));
    P.fillText = function (t) { if (this.canvas.id !== 'sheet') words.push(String(t)); return f.apply(this, arguments); };
    P.setLineDash = function (a) { if (this.canvas.id !== 'sheet' && a && a.length && this.canvas.width > 2000) dashes.push(a.join(',')); return d.apply(this, arguments); };
    document.getElementById('rp-pdf').click();
    await new Promise(r => { const t = setInterval(() => { if (window.__done) { clearInterval(t); r(); } }, 50); });
    P.fillText = f; P.setLineDash = d;
    return { words, dashes };
  });
  expect(seen.words).toContain('ACME HOMES');
  expect(seen.words).toContain('MAIN FL');
  expect(seen.words).not.toContain('DOUBLE-CLICK TO TURN');
  expect(seen.dashes).not.toContain('3,3');
});

// A SLID 3D VIEW IS DRAWN WHOLE (jb, 4 Dec 2026: "i moved over the 3D but the
// edge of the grass is still cut off on the edge"). The viewer pans its
// camera for the slid picture, so the house is drawn out to the window's
// edges -- on screen and on paper -- and the item's camera stays unturned.
test('a slid 3D view is drawn again, slid, out to the window edges, on screen and on paper', async ({ page }) => {
  // Every picture the sheet asks the viewer for, with its size and slide.
  await page.addInitScript(() => {
    window.__asked = [];
    let real;
    Object.defineProperty(window, 'DraftView3dHost', {
      configurable: true,
      get: () => real,
      set: host => {
        real = Object.freeze({ ...host, picture: async args => {
          const out = await host.picture(args);
          window.__asked.push({ w: args.w, shift: args.shift || null, done: !!out });
          return out;
        } });
      },
    });
  });
  const errors = await openSheet(page, HOUSE, { viewer: true });
  await page.waitForFunction(() => (document.body.dataset.view3dDrawn || '').split(' ').length === 2, null, { timeout: 30000 });
  // The far right column of the FRONT view's picture area: how much ink.
  const inkAtRight = () => page.evaluate(b => {
    const cv = document.getElementById('sheet');
    const s = window.__rpSheet();
    const box = s.boxes.find(x => x.id === 'front');
    const x = Math.round(s.geom.x + (box.x + box.w) * s.geom.k) - 6;
    const y0 = Math.round(s.geom.y + box.y * s.geom.k) + 6, y1 = Math.round(s.geom.y + (box.y + box.h) * s.geom.k) - 22;
    const px = cv.getContext('2d').getImageData(x, y0, 1, y1 - y0).data;
    let ink = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] < 700) ink += 1;
    return ink;
  });
  await dragBy(page, await centreOf(page, 'front'), -1.2, 0);
  const slide = (await sheetNow(page)).items.find(it => it.id === 'front').slide;
  expect(slide.x).toBeCloseTo(-1.2, 1);
  // A new picture asked for at that slide, as parts of the picture's width.
  await page.waitForFunction(() => window.__asked.some(a => a.done && a.shift && a.shift.x < -0.2), null, { timeout: 20000 });
  expect((await sheetNow(page)).items.find(it => it.id === 'front').camera).toBe(null);
  // The grass reaches the window's right edge: no blank strip where the old
  // picture ended.
  await expect.poll(inkAtRight, { timeout: 10000 }).toBeGreaterThan(5);
  // ON PAPER the sharp picture is asked for at the same slide.
  await page.evaluate(() => {
    window.__pdf = null;
    window.__draftPdfCapture = async () => { window.__pdf = true; };
    window.__asked = [];
  });
  await bones(page, 10);
  await page.locator('#rp-pdf').click();
  await page.waitForFunction(() => window.__pdf);
  const paper = await page.evaluate(() => window.__asked.filter(a => a.w > 600));
  expect(paper.length).toBeGreaterThan(0);
  expect(paper.some(a => a.shift && a.shift.x < -0.2)).toBe(true);
  expect(errors).toEqual([]);
});

// SHIFT + DRAG SHIFTS THE 3D PICTURE WITHOUT TURNING IT (jb, 5 Dec 2026: "is it
// posible to shift the 3d view over without rotating the image somehow", "make
// it so it slide shifts when i have SHIFT key held down"). A plain slide pans
// the camera, so the house is seen a little more from the side; SHIFT held is
// a lens shift: the new picture is the old one moved over, pixel for pixel
// where they overlap, and still drawn out to the window's edges.
test('Shift+drag shifts a 3D view over with its angle kept exactly', async ({ page }) => {
  await page.addInitScript(() => {
    window.__asked = [];
    let real;
    Object.defineProperty(window, 'DraftView3dHost', {
      configurable: true,
      get: () => real,
      set: host => {
        real = Object.freeze({ ...host, picture: async args => {
          const out = await host.picture(args);
          window.__asked.push({ w: args.w, h: args.h, shift: args.shift || null, png: out && out.png });
          return out;
        } });
      },
    });
  });
  const errors = await openSheet(page, HOUSE, { viewer: true });
  await page.waitForFunction(() => (document.body.dataset.view3dDrawn || '').split(' ').length === 2, null, { timeout: 30000 });
  await page.keyboard.down('Shift');
  await dragBy(page, await centreOf(page, 'front'), -1, 0);
  await page.keyboard.up('Shift');
  const front = (await sheetNow(page)).items.find(it => it.id === 'front');
  expect(front.lens.x).toBeCloseTo(-1, 1);
  expect(front.slide).toBeUndefined();
  expect(front.camera).toBe(null);
  await page.waitForFunction(() => window.__asked.some(a => a.png && a.shift && a.shift.lx < -0.2), null, { timeout: 20000 });
  // The shifted picture against the first FRONT picture: the same pixels,
  // moved over by the shift.
  const diff = await page.evaluate(async () => {
    const shifted = window.__asked.find(a => a.png && a.shift && a.shift.lx < -0.2);
    const first = window.__asked.find(a => a.png && a.w === shifted.w && a.h === shifted.h && !(a.shift && (a.shift.lx || a.shift.x)));
    const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; });
    const [A, B] = await Promise.all([load(first.png), load(shifted.png)]);
    const px = img => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
    const a = px(A), b = px(B), W = A.width, H = A.height;
    const dx = Math.round(shifted.shift.lx * W);
    // Parts of the overlap that differ, with the old picture moved by `by`.
    const differ = by => {
      let bad = 0, n = 0;
      for (let y = 0; y < H; y += 2) {
        for (let x = Math.max(0, -by) + 2; x < W - 2 && x + by < W - 2; x += 2) {
          const i = (y * W + x) * 4, j = (y * W + x + by) * 4;
          n += 1;
          if (Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2]) > 60) bad += 1;
        }
      }
      return bad / n;
    };
    return { dx, bad: differ(dx), unmoved: differ(0) };
  });
  expect(diff.dx).toBeLessThan(-20);
  // Moved over, it matches (bar the odd anti-aliased edge pixel); not moved,
  // it plainly does not.
  expect(diff.bad).toBeLessThan(0.03);
  expect(diff.unmoved).toBeGreaterThan(diff.bad * 4);
  // RESET puts it back.
  await page.locator('#view3d-reset').click();
  expect((await sheetNow(page)).items.find(it => it.id === 'front').lens).toBeUndefined();
  expect(errors).toEqual([]);
});
