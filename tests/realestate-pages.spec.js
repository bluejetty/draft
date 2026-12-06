// THE REAL ESTATE PLAN IN PAGES, AND ON THE 3D PAGE (jb, 4 Dec 2026: "a page
// that shows the 'REAL ESTATE PLAN' ... simplify it for just viewing and
// printing a PDF or printing ... maybe a button on this 3D page that takes
// them to the real estate plan - maybe a small real estate plan layout view
// in small even might be nice, and maybe allow 3 or 4 pages"; customers pay
// the program's prices, PRINT 2 bones and the PDF 5 since jb, 5 Dec 2026).
//
// REALESTATEPLAN.html: PAGE 1-4 (+ PAGE / DELETE PAGE), saved as page 1's
// record with the rest under `more`; PRINT and SAVE PDF put out every page.
// ROUGH 3D (viewer/realestate.js): the pages drawn by the program's own page
// (?bake=1), a picture of page 1 in the left bar, the plan page with PRINT /
// SAVE PDF / BACK TO 3D; a customer copy carries the pages (`sheets`).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');
const CODE = 'STANDIN-PAD-CODE';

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
const bones = (page, n) => page.evaluate(n => {
  localStorage.setItem('draft-bone-wallet', JSON.stringify({ balance: n, lastDripAt: Date.now(), createdAt: Date.now() }));
  window.dispatchEvent(new CustomEvent('draft-bones-changed'));
}, n);
const balance = page => page.evaluate(() => window.DraftBoneWallet.read().balance);

test('REAL ESTATE PLAN: + PAGE, page tabs, saved under more, DELETE PAGE and UNDO, every page printed', async ({ page }) => {
  const errors = await openSheet(page);
  await expect(page.locator('#page-tabs button')).toHaveCount(1);
  await expect(page.locator('#rp-page-del')).toBeDisabled();
  const first = await sheetNow(page);
  expect(first.pages).toBe(1);
  const firstIds = first.items.map(it => it.id);

  // A NEW PAGE: empty, shown, page 1 arranged and kept.
  await page.locator('#rp-page-add').click();
  let s = await sheetNow(page);
  expect([s.page, s.pages, s.items.length]).toEqual([2, 2, 0]);
  await expect(page.locator('#page-tabs button')).toHaveCount(2);
  await expect(page.locator('#page-tabs button[data-page="2"]')).toHaveAttribute('aria-pressed', 'true');

  // Something on it: the company logo and a floor plan; ids new across pages.
  await page.locator('#rp-add').click();
  await page.locator('#rp-menu [data-menu-item="add-logo"]').click();
  await page.locator('#rp-add').click();
  await page.locator('#rp-menu [data-menu-item^="add-plan-"]').first().click();
  s = await sheetNow(page);
  expect(s.items.map(it => it.kind)).toEqual(['logo', 'plan']);
  s.items.forEach(it => expect(firstIds).not.toContain(it.id));
  await saved(page);
  let rec = (await stored(page)).realEstatePlan;
  expect(rec.items.map(it => it.id)).toEqual(firstIds);
  expect(rec.more.length).toBe(1);
  expect(rec.more[0].items.map(it => it.kind)).toEqual(['logo', 'plan']);

  // Page 1 again, then the paper on page 2 only.
  await page.locator('#page-tabs button[data-page="1"]').click();
  expect((await sheetNow(page)).items.map(it => it.id)).toEqual(firstIds);
  await page.locator('#page-tabs button[data-page="2"]').click();
  await page.selectOption('#paper', 'letter-port');
  await saved(page);
  rec = (await stored(page)).realEstatePlan;
  expect([rec.paper, rec.more[0].paper]).toEqual(['letter-land', 'letter-port']);

  // Opened again: both pages, page 1 showing.
  await page.reload();
  await page.waitForFunction(() => typeof window.__rpSheet === 'function' && window.__rpSheet().geom);
  s = await sheetNow(page);
  expect([s.page, s.pages, s.paper]).toEqual([1, 2, 'letter-land']);

  // EVERY PAGE ON PAPER: the PDF has two pages at their own sizes; PRINT two
  // pictures, each on its own @page. Prices as before.
  await page.evaluate(() => {
    window.__pdf = null;
    window.__draftPdfCapture = async ({ blob }) => {
      const text = new TextDecoder('latin1').decode(new Uint8Array(await blob.arrayBuffer()));
      window.__pdf = { boxes: text.match(/\/MediaBox \[[^\]]+\]/g), pages: (text.match(/\/Type \/Page /g) || []).length };
    };
    window.__printed = null;
    window.__draftPrintCapture = ({ doc, done }) => {
      window.__printed = { imgs: [...doc.images].map(i => i.getAttribute('style')), css: doc.querySelector('style').textContent };
      done();
    };
  });
  await bones(page, 10);
  await expect(page.locator('#rp-pdf')).toHaveText('SAVE PDF · 5 BONES');
  await page.locator('#rp-pdf').click();
  await page.waitForFunction(() => window.__pdf);
  const pdf = await page.evaluate(() => window.__pdf);
  expect(pdf.pages).toBe(2);
  expect(pdf.boxes).toEqual(['/MediaBox [0 0 792.00 612.00]', '/MediaBox [0 0 612.00 792.00]']);
  expect(await balance(page)).toBe(5);
  await page.locator('#rp-print').click();
  await page.waitForFunction(() => window.__printed);
  const printed = await page.evaluate(() => window.__printed);
  expect(printed.imgs.length).toBe(2);
  expect(printed.imgs[0]).toContain('page:p0');
  expect(printed.imgs[1]).toContain('page:p1');
  expect(printed.css).toContain('@page p1{size:8.5in 11in');
  expect(await balance(page)).toBe(3);

  // DELETE PAGE on page 2, and UNDO brings it back.
  await page.locator('#page-tabs button[data-page="2"]').click();
  await page.locator('#rp-page-del').click();
  s = await sheetNow(page);
  expect([s.page, s.pages]).toEqual([1, 1]);
  await saved(page);
  expect((await stored(page)).realEstatePlan.more).toBeUndefined();
  await page.locator('#rp-undo').click();
  s = await sheetNow(page);
  expect([s.page, s.pages]).toEqual([2, 2]);
  expect(s.items.map(it => it.kind)).toEqual(['logo', 'plan']);

  // No more than four.
  await page.locator('#rp-page-add').click();
  await page.locator('#rp-page-add').click();
  expect((await sheetNow(page)).pages).toBe(4);
  await expect(page.locator('#rp-page-add')).toBeDisabled();
  expect(errors).toEqual([]);
});

// ── ON THE 3D PAGE ────────────────────────────────────────────────────────
async function viewer(p, pad, size = { width: 1366, height: 768 }) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.setViewportSize(size);
  await p.addInitScript(text => {
    try { delete window.showSaveFilePicker; } catch (e) { window.showSaveFilePicker = undefined; }
    if (text != null) localStorage.setItem('draft.notepad', text);
  }, pad == null ? null : pad);
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  return errors;
}
async function openFile(p, file) {
  await p.evaluate(() => { delete document.body.dataset.loaded; });
  await p.setInputFiles('#file', file);
  await p.waitForFunction(() => document.body.dataset.loaded);
}

test('ROUGH 3D: a .draft opens its REAL ESTATE PLAN; look, PDF 5 bones, PRINT 2 bones, BACK TO 3D', async ({ page: p }) => {
  test.setTimeout(150000);
  const errors = await viewer(p, null);
  await expect(p.locator('#rplan-group')).toBeHidden();
  await openFile(p, FIXTURE);
  // Wide screen: the picture spot in the right bar under NOTES / CALC
  // (jb, 5 Dec 2026), no PLAN word button.
  await expect(p.locator('#rplan-thumb')).toBeVisible();
  expect(await p.locator('#rplan-thumb').evaluate(b => !!b.closest('#tools'))).toBe(true);
  const [padKey, thumb] = await Promise.all([p.locator('#pad-tab').boundingBox(), p.locator('#rplan-thumb').boundingBox()]);
  expect(thumb.y).toBeGreaterThan(padKey.y + padKey.height - 0.5);
  // The picture keeps its own size in the right bar: as wide as NOTES / CALC.
  expect(thumb.width).toBeGreaterThan(padKey.width - 2);
  await expect(p.locator('#rplan-open-btn')).toBeHidden();
  await p.locator('#rplan-thumb').click();
  await p.waitForSelector('body[data-rplan="open"]', { timeout: 120000 });
  // The bake frame is gone once the pages are drawn.
  await expect(p.locator('iframe[data-rplan-bake]')).toHaveCount(0);
  const n = Number(await p.evaluate(() => document.body.dataset.rplanPages));
  expect(n).toBeGreaterThan(0);
  // Pages that came in parts are drawn here, on the page's canvas
  // (CHANGE SHEET, jb 6 Dec 2026).
  await expect(p.locator('#rplan-canvas')).toBeVisible();
  await p.waitForFunction(() => Number(document.body.dataset.rplanDrawn || 0) > 0);
  expect(await p.locator('#rplan-canvas').evaluate(c => c.width)).toBeGreaterThan(500);
  // Now the right bar shows page 1 small.
  await expect(p.locator('#rplan-thumb')).toHaveAttribute('data-has', '1');

  // Wheel zooms; FIT puts it back.
  const desk = await p.locator('#rplan-desk').boundingBox();
  await p.mouse.move(desk.x + desk.width / 2, desk.y + desk.height / 2);
  await p.mouse.wheel(0, -400);
  await expect(p.locator('#rplan-zoom-word')).not.toHaveText('100%');
  await p.locator('#rplan-fit').click();
  await expect(p.locator('#rplan-zoom-word')).toHaveText('100%');

  // jb 5 Dec 2026: the zoom cluster at the bottom LEFT of the desk, the bone
  // over the page at its bottom right; the bone says what you have.
  const zoom = await p.locator('#rplan .rp-zoom').boundingBox();
  const vp = p.viewportSize();
  expect(zoom.x - desk.x).toBeLessThan(30);
  expect(desk.y + desk.height - (zoom.y + zoom.height)).toBeLessThan(30);
  const bone = p.locator('#bone-foot');
  await expect(bone).toBeVisible();
  const bb = await bone.boundingBox();
  expect(vp.width - (bb.x + bb.width)).toBeLessThan(40);
  expect(vp.height - (bb.y + bb.height)).toBeLessThan(30);
  expect(await p.evaluate(({ x, y }) => !!document.elementFromPoint(x, y).closest('#bone-foot'),
    { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 })).toBe(true);
  // jb 6 Dec 2026: the bone opens a menu of what this page sells, each
  // line press-to-buy; a second press closes it.
  await bones(p, 7);
  await bone.click();
  const menu = p.locator('#rplan-spend');
  await expect(menu).toBeVisible();
  await expect(p.locator('#spend')).toBeHidden();
  await expect(p.locator('#rplan-spend-note')).toContainText('You have 7 bones.');
  await expect(menu.locator('[data-rplan-buy]')).toHaveText(['PRINT 2 bones', 'SAVE PDF 5 bones', 'SAVE JPG 1 bone', 'SAVE PNG 1 bone']);
  await bone.click();
  await expect(menu).toBeHidden();

  // SHORT OF BONES: nothing made, nothing spent.
  await p.evaluate(() => {
    window.__got = null;
    window.__rplanPdfCapture = async ({ blob, name }) => {
      const text = new TextDecoder('latin1').decode(new Uint8Array(await blob.arrayBuffer()));
      window.__got = { name, pages: (text.match(/\/Type \/Page /g) || []).length };
    };
    window.__printed = null;
    window.__rplanPrintCapture = ({ doc, done }) => { window.__printed = { imgs: doc.images.length }; done(); };
  });
  await bones(p, 0);
  await expect(p.locator('#rplan-pdf')).toHaveText('SAVE PDF5 BONES');
  await p.locator('#rplan-pdf').click();
  await expect(p.locator('#rplan-said')).toContainText('needs 5 bones');
  expect(await p.evaluate(() => window.__got)).toBeNull();

  await bones(p, 10);
  await p.locator('#rplan-pdf').click();
  await p.waitForFunction(() => window.__got);
  const got = await p.evaluate(() => window.__got);
  expect(got.pages).toBe(n);
  expect(got.name).toMatch(/real estate plan\.pdf$/);
  expect(await balance(p)).toBe(5);
  await expect(p.locator('#rplan-print')).toHaveText('PRINT2 BONES');
  await p.locator('#rplan-print').click();
  await p.waitForFunction(() => window.__printed);
  expect(await p.evaluate(() => window.__printed.imgs)).toBe(n);
  expect(await balance(p)).toBe(3);

  // SAVE JPG / SAVE PNG (jb 6 Dec 2026): every page for 1 bone; one page
  // is the picture itself, more come in one ZIP.
  await p.evaluate(() => {
    window.__pic = null;
    window.__rplanImageCapture = async ({ blob, name, pics }) => {
      const head = [...new Uint8Array(await blob.slice(0, 4).arrayBuffer())];
      const first = [...new Uint8Array(await pics[0].blob.slice(0, 4).arrayBuffer())];
      window.__pic = { name, type: blob.type, width: pics[0].width, count: pics.length, types: pics.map(q => q.blob.type), head, first };
    };
  });
  await expect(p.locator('#rplan-jpg')).toHaveText('SAVE JPG1 BONE');
  await expect(p.locator('#rplan-png')).toHaveText('SAVE PNG1 BONE');
  await p.locator('#rplan-jpg').click();
  await p.waitForFunction(() => window.__pic);
  let pic = await p.evaluate(() => window.__pic);
  expect(pic.count).toBe(n);
  expect(pic.types.every(t => t === 'image/jpeg')).toBe(true);
  expect(pic.first.slice(0, 2)).toEqual([0xff, 0xd8]);
  if (n === 1) {
    expect(pic.name).toMatch(/real estate plan\.jpg$/);
  } else {
    expect(pic.name).toMatch(/real estate plan JPG\.zip$/);
    expect(pic.head).toEqual([0x50, 0x4b, 0x03, 0x04]);
  }
  expect(pic.width).toBeGreaterThan(1500);
  expect(await balance(p)).toBe(2);
  // From the bone's menu: SAVE PNG bought with a press on its line.
  await p.evaluate(() => { window.__pic = null; });
  await bone.click();
  await p.locator('[data-rplan-buy="png"]').click();
  await expect(p.locator('#rplan-spend')).toBeHidden();
  await p.waitForFunction(() => window.__pic);
  pic = await p.evaluate(() => window.__pic);
  expect(pic.count).toBe(n);
  expect(pic.first).toEqual([0x89, 0x50, 0x4e, 0x47]);
  expect(pic.name).toMatch(n === 1 ? /real estate plan\.png$/ : /real estate plan PNG\.zip$/);
  expect(await balance(p)).toBe(1);
  // Short: the menu line is marked, the press refused, nothing spent.
  await bones(p, 0);
  await p.evaluate(() => { window.__pic = null; });
  await bone.click();
  await expect(p.locator('[data-rplan-buy="jpg"]')).toHaveClass(/short/);
  await p.locator('[data-rplan-buy="jpg"]').click();
  await expect(p.locator('#rplan-said')).toContainText('SAVE JPG needs 1 bone (you have 0).');
  expect(await p.evaluate(() => window.__pic)).toBeNull();
  expect(await balance(p)).toBe(0);

  // Nothing to type into until CHANGE SHEET is pressed.
  expect(await p.locator('#rplan input:visible, #rplan select:visible, #rplan textarea:visible').count()).toBe(0);
  await expect(p.locator('#rplan-panel')).toBeHidden();
  // BACK TO 3D (and the browser's back button does the same).
  await p.locator('#rplan-back').click();
  await expect(p.locator('#rplan')).toBeHidden();
  await p.locator('#rplan-thumb').click();
  await expect(p.locator('#rplan')).toBeVisible();
  await p.goBack();
  await expect(p.locator('#rplan')).toBeHidden();
  expect(errors).toEqual([]);
});

test('ROUGH 3D: a customer copy carries the plan pages and shows them with no drawing', async ({ page: p, browser }, info) => {
  test.setTimeout(180000);
  await viewer(p, CODE);
  await openFile(p, FIXTURE);
  await p.evaluate(async code => {
    DraftLockedCopy.trust(await DraftLockedCopy.checkOf(code));
    DraftProfileManager.saveActive(DraftProfileManager.createPackage('settings', null, { model: { drafter: { name: 'TEST DRAFTER', email: 'drafter@example.com' } } }));
    await DraftViewer.showLockSave();
  }, CODE);
  const [download] = await Promise.all([p.waitForEvent('download', { timeout: 150000 }), p.click('#lock-save')]);
  const out = info.outputPath('copy.draft');
  await download.saveAs(out);
  const locked = JSON.parse(fs.readFileSync(out, 'utf8'));
  expect(locked.sheets.length).toBeGreaterThan(0);
  locked.sheets.forEach(pg => {
    expect(pg.src).toMatch(/^data:image\/(png|jpeg);base64,/);
    expect(pg.thumb).toMatch(/^data:image\/jpeg;base64,/);
    expect(pg.w).toBeGreaterThan(0);
  });

  // A customer, on a phone held upright: the PLAN button, the pages from the copy.
  const ctx = await browser.newContext();
  const q = await ctx.newPage();
  const qErrors = await viewer(q, null, { width: 390, height: 844 });
  await openFile(q, out);
  await expect(q.locator('#rplan-open-btn')).toBeVisible();
  await expect(q.locator('#rplan-thumb')).toBeHidden();
  expect(await q.evaluate(() => document.body.dataset.rplanPages)).toBe(String(locked.sheets.length));
  await q.locator('#rplan-open-btn').click();
  await q.waitForSelector('body[data-rplan="open"]');
  // Nothing drawn again: no bake frame was ever made.
  await expect(q.locator('iframe[data-rplan-bake]')).toHaveCount(0);
  // The pages came in parts: drawn here, with CHANGE SHEET offered.
  expect(locked.sheets[0].parts.items.length).toBeGreaterThan(0);
  await expect(q.locator('#rplan-canvas')).toBeVisible();
  await expect(q.locator('#rplan-edit')).toBeVisible();
  expect(await q.locator('body').innerText()).not.toMatch(/lock/i);
  expect(qErrors).toEqual([]);
  await ctx.close();
});

test('ROUGH 3D: SAVE PNG on a two-page plan puts both pages in one ZIP for 1 bone', async ({ page }, info) => {
  test.setTimeout(150000);
  // Two pages made on the program's REAL ESTATE PLAN page.
  await openSheet(page);
  await page.locator('#rp-page-add').click();
  await page.locator('#rp-add').click();
  await page.locator('#rp-menu [data-menu-item^="add-plan-"]').first().click();
  await saved(page);
  const drawing = await stored(page);
  expect(drawing.realEstatePlan.more.length).toBe(1);
  const file = info.outputPath('two-pages.draft');
  fs.writeFileSync(file, JSON.stringify(drawing));

  const p = await page.context().newPage();
  const errors = await viewer(p, null);
  await openFile(p, file);
  await p.locator('#rplan-thumb').click();
  await p.waitForSelector('body[data-rplan="open"]', { timeout: 120000 });
  expect(await p.evaluate(() => document.body.dataset.rplanPages)).toBe('2');
  await p.evaluate(() => {
    window.__pic = null;
    window.__rplanImageCapture = async ({ blob, name, pics }) => {
      const z = await window.DraftZipBundle.readZip(blob);
      window.__pic = { name, count: pics.length, names: z.map(f => f.name), heads: z.map(f => [...f.bytes.slice(0, 4)]) };
    };
  });
  await bones(p, 3);
  await expect(p.locator('#rplan-png')).toHaveAttribute('title', /all 2 pages in a ZIP/);
  await p.locator('#rplan-png').click();
  await p.waitForFunction(() => window.__pic);
  const pic = await p.evaluate(() => window.__pic);
  expect(pic.name).toMatch(/real estate plan PNG\.zip$/);
  expect(pic.count).toBe(2);
  expect(pic.names).toHaveLength(2);
  expect(pic.names[0]).toMatch(/real estate plan page 1\.png$/);
  expect(pic.names[1]).toMatch(/real estate plan page 2\.png$/);
  pic.heads.forEach(h => expect(h).toEqual([0x89, 0x50, 0x4e, 0x47]));
  expect(await balance(p)).toBe(2);
  expect(errors).toEqual([]);
});

test('locked-copy sheetsOf keeps four page pictures at most and nothing else', async ({ page: p }) => {
  await viewer(p, null);
  const got = await p.evaluate(() => {
    const ok = { w: 11, h: 8.5, src: 'data:image/png;base64,AAAA', thumb: 'data:image/jpeg;base64,BBBB' };
    return DraftLockedCopy.sheetsOf({ sheets: [
      ok, { ...ok, src: 'javascript:alert(1)' }, { ...ok, w: -1 }, { ...ok, thumb: 'http://x/y.png' }, ok, ok, ok,
    ] });
  });
  expect(got.length).toBe(4);
  expect(got[1].thumb).toBe('data:image/png;base64,AAAA');
});
