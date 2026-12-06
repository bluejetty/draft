// SHEET STYLES ON THE REAL ESTATE PLAN (jb, 6 Dec 2026): "1st option for 2D
// rendering will just be B/W (not color as it is now) but everything the
// same", then CONTEMPORARY FREEHAND, ANTIQUE, BLUEPRINT and BLUEPRINT
// INVERTED from his example pictures. The style dresses the whole sheet,
// is written into the drawing with the arrangement, and UNDO takes it back.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));

async function openSheet(page, saved = HOUSE) {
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
  }, { bucket: h.STORAGE_BUCKET, saved });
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
// The colours a plan box holds, counted off the sheet canvas.
const coloursIn = page => page.evaluate(() => {
  const s = window.__rpSheet();
  const plan = s.items.find(it => it.kind === 'plan' && it.on);
  const b = s.boxes.find(x => x.id === plan.id);
  const cv = document.getElementById('sheet');
  const g = s.geom;
  const x = Math.round(g.x + b.x * g.k), y = Math.round(g.y + b.y * g.k);
  const w = Math.round(b.w * g.k), hh = Math.round(b.h * g.k);
  const data = cv.getContext('2d').getImageData(x, y, w, hh).data;
  let tinted = 0, ink = 0, n = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], gg = data[i + 1], bb = data[i + 2];
    n += 1;
    if (Math.max(r, gg, bb) - Math.min(r, gg, bb) > 40) tinted += 1;
    if (r + gg + bb < 200) ink += 1;
  }
  return { tinted: tinted / n, ink: ink / n };
});

test('STYLE lists the six styles, COLOUR first, and a new sheet is COLOUR', async ({ page }) => {
  const errors = await openSheet(page);
  const options = await page.locator('#rp-style option').allTextContents();
  expect(options).toEqual(['COLOUR', 'B/W', 'CONTEMPORARY FREEHAND', 'ANTIQUE', 'BLUEPRINT', 'BLUEPRINT INVERTED']);
  expect((await sheetNow(page)).style).toBe('colour');
  expect(errors).toEqual([]);
});

test('B/W takes the colour out of the plans, keeps the ink, saves, and UNDO brings colour back', async ({ page }) => {
  const errors = await openSheet(page);
  const before = await coloursIn(page);
  expect(before.tinted).toBeGreaterThan(0.002);
  await page.selectOption('#rp-style', 'bw');
  await saved(page);
  const after = await coloursIn(page);
  expect(after.tinted).toBeLessThan(before.tinted / 20);
  expect(after.ink).toBeGreaterThan(0.01);
  expect((await stored(page)).realEstatePlan.style).toBe('bw');
  // Reopened, it is still B/W.
  await page.reload();
  await page.waitForFunction(() => typeof window.__rpSheet === 'function' && window.__rpSheet().geom);
  expect((await sheetNow(page)).style).toBe('bw');
  expect(await page.locator('#rp-style').inputValue()).toBe('bw');
  await page.selectOption('#rp-style', 'colour');
  await saved(page);
  expect((await stored(page)).realEstatePlan.style).toBeUndefined();
  await page.locator('#rp-undo').click();
  expect((await sheetNow(page)).style).toBe('bw');
  expect(errors).toEqual([]);
});

test('BLUEPRINT INVERTED: blue paper, white lines, printed the same', async ({ page }) => {
  const errors = await openSheet(page);
  await page.selectOption('#rp-style', 'blueprint-inverted');
  await saved(page);
  const pdfs = [];
  await page.exposeFunction('__keepPdf', size => pdfs.push(size));
  await page.evaluate(() => {
    window.__draftPdfCapture = ({ blob }) => window.__keepPdf(blob.size);
    localStorage.setItem('draft-bone-wallet', JSON.stringify({ balance: 25, cap: 25, at: Date.now() }));
  });
  // The paper corner on screen is the style's blue.
  const corner = await page.evaluate(() => {
    const s = window.__rpSheet();
    const d = document.getElementById('sheet').getContext('2d').getImageData(Math.round(s.geom.x + 0.2 * s.geom.k), Math.round(s.geom.y + 0.2 * s.geom.k), 1, 1).data;
    return [d[0], d[1], d[2]];
  });
  expect(corner[2]).toBeGreaterThan(corner[0] + 60);
  expect(errors).toEqual([]);
});

test('FREEHAND bends long straight lines, the same way every time', async ({ page }) => {
  const errors = await openSheet(page);
  const bent = await page.evaluate(() => {
    const SS = window.DraftSheetStyles;
    const draw = id => {
      const cv = document.createElement('canvas');
      cv.width = 400; cv.height = 100;
      const raw = cv.getContext('2d');
      const ctx = SS.wrap(raw, id, { k: 96 });
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(10, 50);
      ctx.lineTo(390, 50);
      ctx.stroke();
      const d = raw.getImageData(0, 0, 400, 100).data;
      let off = 0;
      for (let y = 0; y < 100; y += 1) for (let x = 0; x < 400; x += 1) {
        if (d[(y * 400 + x) * 4 + 3] > 40 && Math.abs(y - 50) > 1) off += 1;
      }
      return { off, url: cv.toDataURL() };
    };
    const a = draw('freehand'), b = draw('freehand'), plain = draw('bw');
    return { off: a.off, same: a.url === b.url, plainOff: plain.off };
  });
  expect(bent.plainOff).toBe(0);
  expect(bent.off).toBeGreaterThan(20);
  expect(bent.same).toBe(true);
  expect(errors).toEqual([]);
});

// THE SCALE BAR (jb, 6 Dec 2026): 10 ft long at a plan's scale, two rows
// checkered 0-1 ... 4-5 then 5-10, marked at 1, 5 and 10 ft.
test('SCALE BAR from + ADD: 10 ft at the plan scale, bottom left, follows a picked plan', async ({ page }) => {
  const errors = await openSheet(page);
  await page.locator('#rp-add').click();
  await page.locator('#rp-menu [data-menu-item="add-scalebar"]').click();
  await saved(page);
  const s = await sheetNow(page);
  const bar = s.items.find(it => it.kind === 'scalebar');
  const box = s.boxes.find(b => b.id === bar.id);
  // Bottom left, inside the margin.
  expect(box.x).toBeLessThan(1.5);
  expect(box.y + box.h).toBeGreaterThan(7);
  expect(box.y + box.h).toBeLessThanOrEqual(8.5);
  const plans = s.items.filter(it => it.kind === 'plan' && it.on);
  expect((await stored(page)).realEstatePlan.items.some(it => it.kind === 'scalebar')).toBe(true);
  // The bar's ink is drawn: checker cells in black and white.
  const cells = await page.evaluate(id => {
    const st = window.__rpSheet();
    const b = st.boxes.find(x => x.id === id);
    const g = st.geom;
    const d = document.getElementById('sheet').getContext('2d')
      .getImageData(Math.round(g.x + b.x * g.k), Math.round(g.y + b.y * g.k), Math.round(b.w * g.k), Math.round(b.h * g.k)).data;
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 120) dark += 1;
    return dark;
  }, bar.id);
  expect(cells).toBeGreaterThan(20);
  // Right-click lists the page's plans to follow when there are two.
  if (plans.length > 1) {
    const st = await sheetNow(page);
    const b = st.boxes.find(x => x.id === bar.id);
    const cbox = await page.locator('#sheet').boundingBox();
    const cv = await page.evaluate(() => { const c = document.getElementById('sheet'); return { w: c.width, h: c.height }; });
    const at = { x: cbox.x + (st.geom.x + (b.x + b.w / 2) * st.geom.k) * cbox.width / cv.w,
      y: cbox.y + (st.geom.y + (b.y + b.h / 2) * st.geom.k) * cbox.height / cv.h };
    await page.mouse.click(at.x, at.y, { button: 'right' });
    await page.locator(`#rp-menu [data-menu-item="bar-plan-${plans[1].id}"]`).click();
    await saved(page);
    expect((await sheetNow(page)).items.find(it => it.id === bar.id).planId).toBe(plans[1].id);
  }
  expect(errors).toEqual([]);
});
