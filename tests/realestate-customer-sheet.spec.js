// THE CUSTOMER MAKES THE REAL ESTATE PLAN THEIR OWN (jb, 6 Dec 2026: "for
// the REAL ESTATE plan i'd like the guy to have some extra options for
// making it for their company advertising or whatever. can we allow the
// user to change the 3D view window for sure. and also change the logo and
// offer the square or rounded TBs", the STYLES, and "a button 'ROUGH 3D'
// ... left of screen on top").
//
// viewer/realestate.js CHANGE SHEET over pages baked in parts
// (REALESTATEPLAN.html ?bake=1 -> parts; viewer/realestate-sheet.js).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');
const CODE = 'STANDIN-PAD-CODE';
// A small red square, as a customer's logo file.
const LOGO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAICAIAAAB/FOjAAAAAFklEQVR4nGM8ISfHQApgIkn1qAYiAQCamQEU0I3VvwAAAABJRU5ErkJggg==', 'base64');

async function viewer(p, pad, size = { width: 1400, height: 860 }) {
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
async function openPlan(p) {
  await p.locator('#rplan-thumb, #rplan-open-btn').filter({ visible: true }).first().click();
  await p.waitForSelector('body[data-rplan="open"]', { timeout: 120000 });
  await p.waitForFunction(() => Number(document.body.dataset.rplanDrawn || 0) > 0);
}
const drawn = p => p.evaluate(() => Number(document.body.dataset.rplanDrawn || 0));
const choices = p => p.evaluate(() => window.DraftViewerRealEstate.choices());
// A spot on the page, in paper inches, as screen pixels.
async function at(p, xIn, yIn) {
  const r = await p.locator('#rplan-paper').boundingBox();
  const pg = await p.evaluate(() => { const pg = window.DraftViewerRealEstate.pages()[0]; return { w: pg.w, h: pg.h }; });
  return { x: r.x + xIn / pg.w * r.width, y: r.y + yIn / pg.h * r.height };
}
const partsOf = (p, kind) => p.evaluate(k => window.DraftViewerRealEstate.pages()[0].parts.items.filter(it => it.kind === k), kind);
const pixel = (p, xIn, yIn) => p.evaluate(([x, y]) => {
  const c = document.getElementById('rplan-canvas');
  const pg = window.DraftViewerRealEstate.pages()[0];
  const d = c.getContext('2d').getImageData(Math.round(x / pg.w * c.width), Math.round(y / pg.h * c.height), 1, 1).data;
  return [d[0], d[1], d[2]];
}, [xIn, yIn]);

test('CHANGE SHEET: style, title block, own logo, turn and move the 3D view, kept, printed; ROUGH 3D goes back', async ({ page: p }) => {
  test.setTimeout(200000);
  const errors = await viewer(p, null);
  await openFile(p, FIXTURE);
  await openPlan(p);
  await expect(p.locator('#rplan-rough3d')).toBeVisible();
  await expect(p.locator('#rplan-edit')).toBeVisible();
  await expect(p.locator('#rplan-panel')).toBeHidden();
  await p.locator('#rplan-edit').click();
  await expect(p.locator('#rplan-panel')).toBeVisible();
  // Six styles; BLUEPRINT INVERTED makes the paper blue.
  await expect(p.locator('#rplan-styles button')).toHaveCount(6);
  await p.locator('[data-sheet-style="blueprint-inverted"]').click();
  await p.waitForFunction(() => document.body.dataset.rplanStyle === 'blueprint-inverted');
  await p.waitForTimeout(200);
  const corner = await pixel(p, 0.15, 0.15);
  expect(corner[2]).toBeGreaterThan(corner[0] + 60);
  expect((await choices(p)).style).toBe('blueprint-inverted');
  // ROUNDED title block, on the margin when the page had none.
  await p.locator('[data-corners="round"]').click();
  await expect(p.locator('[data-corners="round"]')).toHaveClass(/lit/);
  expect((await choices(p)).corners).toBe('round');

  // THEIR OWN LOGO.
  await p.setInputFiles('#rplan-logo-file', { name: 'mine.png', mimeType: 'image/png', buffer: LOGO });
  await p.waitForFunction(() => (window.DraftViewerRealEstate.choices().logo || '').startsWith('data:image/png'));
  await expect(p.locator('#rplan-logo-up')).toHaveClass(/lit/);

  // THE 3D VIEW: picked by a tap, turned by a drag inside, moved by its edge.
  const views = await partsOf(p, 'view3d');
  expect(views.length).toBeGreaterThan(0);
  const v = views[0];
  const mid = await at(p, v.x + v.w / 2, v.y + v.h / 2);
  await p.mouse.move(mid.x, mid.y);
  await p.mouse.down();
  await p.mouse.move(mid.x + 80, mid.y + 10, { steps: 6 });
  await p.mouse.up();
  let c = await choices(p);
  expect(c.items[v.id].camera).toBeTruthy();
  const yaw1 = c.items[v.id].camera.yaw;
  // FRONT puts the house square on.
  await p.locator('[data-rp-preset="front"]').click();
  c = await choices(p);
  expect(c.items[v.id].camera.yaw).not.toBe(yaw1);
  // The wheel over it zooms the house, not the page.
  const zoomWord = await p.locator('#rplan-zoom-word').textContent();
  const dist0 = c.items[v.id].camera.dist;
  await p.mouse.move(mid.x, mid.y);
  await p.mouse.wheel(0, -300);
  await p.waitForTimeout(450);
  c = await choices(p);
  expect(c.items[v.id].camera.dist).toBeLessThan(dist0);
  await expect(p.locator('#rplan-zoom-word')).toHaveText(zoomWord);
  // Its edge moves the window.
  const edge = await at(p, v.x + v.w / 2, v.y + 0.02);
  await p.mouse.move(edge.x, edge.y);
  await p.mouse.down();
  await p.mouse.move(edge.x - 40, edge.y + 30, { steps: 5 });
  await p.mouse.up();
  c = await choices(p);
  expect(c.items[v.id].x).toBeLessThan(v.x);
  expect(c.items[v.id].y).toBeGreaterThan(v.y);

  // KEPT in this browser: closed and opened, the same sheet.
  await p.locator('#rplan-edit-done').click();
  await expect(p.locator('#rplan-panel')).toBeHidden();
  await p.locator('#rplan-rough3d').click();
  await expect(p.locator('#rplan')).toBeHidden();
  await openPlan(p);
  c = await choices(p);
  expect(c.style).toBe('blueprint-inverted');
  expect(c.corners).toBe('round');

  // SAVE PDF draws the pages with the choices (blue paper on the PDF page).
  await p.evaluate(() => {
    localStorage.setItem('draft-bone-wallet', JSON.stringify({ balance: 10, lastDripAt: Date.now(), createdAt: Date.now() }));
    window.dispatchEvent(new CustomEvent('draft-bones-changed'));
    window.__rplanPdfCapture = ({ blob, name }) => { window.__got = { size: blob.size, name }; };
  });
  const made = await p.evaluate(async () => {
    const c = await window.DraftViewerRealEstate.pageCanvas(0, 50);
    const d = c.getContext('2d').getImageData(5, 5, 1, 1).data;
    return [d[0], d[1], d[2]];
  });
  expect(made[2]).toBeGreaterThan(made[0] + 60);
  await p.locator('#rplan-pdf').click();
  await p.waitForFunction(() => window.__got, null, { timeout: 60000 });

  // START OVER puts it back as it came.
  await p.locator('#rplan-edit').click();
  await p.locator('#rplan-start-over').click();
  c = await choices(p);
  expect(c).toEqual({ items: {} });
  expect(errors).toEqual([]);
});

test('a customer copy: the sheet in parts, SAVE MY CHOICES keeps the sheet in the copy', async ({ page: p, browser }, info) => {
  test.setTimeout(240000);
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
  const parts = locked.sheets[0].parts;
  expect(parts.items.some(it => it.kind === 'plan' && it.ops.length > 100)).toBe(true);
  expect(parts.items.some(it => it.kind === 'view3d')).toBe(true);

  const ctx = await browser.newContext({ acceptDownloads: true });
  const q = await ctx.newPage();
  const qErrors = await viewer(q, null);
  await openFile(q, out);
  await openPlan(q);
  await q.locator('#rplan-edit').click();
  await q.locator('[data-sheet-style="antique"]').click();
  await q.locator('[data-corners="square"]').click();
  await expect(q.locator('#rplan-save-mine')).toBeVisible();
  const [saved] = await Promise.all([q.waitForEvent('download'), q.locator('#rplan-save-mine').click()]);
  const mine = info.outputPath('mine.draft');
  await saved.saveAs(mine);
  const theirs = JSON.parse(fs.readFileSync(mine, 'utf8'));
  expect(theirs.customer.sheet.style).toBe('antique');
  expect(theirs.customer.sheet.corners).toBe('square');
  // The drawing inside is untouched.
  expect(theirs.pack).toEqual(locked.pack);

  // Opened on another computer: their sheet comes with the file.
  const ctx2 = await browser.newContext();
  const r = await ctx2.newPage();
  const rErrors = await viewer(r, null);
  await openFile(r, mine);
  await openPlan(r);
  expect((await choices(r)).style).toBe('antique');
  expect(qErrors).toEqual([]);
  expect(rErrors).toEqual([]);
  await ctx.close();
  await ctx2.close();
});

test('parts from a file are checked: unknown canvas calls and bad pictures are dropped', async ({ page: p }) => {
  await viewer(p, null);
  const got = await p.evaluate(() => {
    const S = window.DraftViewerSheet;
    const parts = S.cleanParts({ style: 'nope', items: [
      { id: 'a', kind: 'plan', x: 1, y: 1, w: 2, h: 2, ops: [['moveTo', 0, 0], ['lineTo', 5, 5], ['stroke']] },
      { id: 'b', kind: 'plan', x: 1, y: 1, w: 2, h: 2, ops: [['drawImage', 'x'], ['stroke']] },
      { id: 'c', kind: 'text', x: 1, y: 1, w: 2, h: 2, ops: [['=', 'onload', 'alert(1)']] },
      { id: 'd', kind: 'logo', x: 1, y: 1, w: 2, h: 2, src: 'javascript:alert(1)' },
      { id: 'e', kind: 'script', x: 1, y: 1, w: 2, h: 2 },
    ] });
    const ch = S.cleanChoices({ style: 'bw', corners: 'oval', logo: 'http://x/y.png', items: { v1: { x: 1, camera: { yaw: 'x' } } } });
    return { parts, ch };
  });
  expect(got.parts.style).toBe('colour');
  expect(got.parts.items.map(it => it.id)).toEqual(['a', 'b', 'c', 'd']);
  expect(got.parts.items[0].ops.length).toBe(3);
  expect(got.parts.items[1].ops).toBeUndefined();
  expect(got.parts.items[2].ops).toBeUndefined();
  expect(got.parts.items[3].src).toBeUndefined();
  expect(got.ch).toEqual({ style: 'bw', items: { v1: { x: 1 } } });
});
