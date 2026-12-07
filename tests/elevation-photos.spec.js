// PHOTOS BEHIND AN ELEVATION.
//
// jb, 7 Dec 2026: "can i drop 'image photos' for the 'background' into a
// elevation layout" -- and, picked on the card, "MODEL elevation, also
// prints": UPLOAD IMAGE on E1-E4 or a section puts the photo under that view
// (width, move, fade, in front or behind), and the LAYOUT viewport of that
// view prints it too, with an on/off.
//
// Kept in `underlays` with the view's name (`cut`) and its middle in the
// view's own feet (`u`, `e`), the numbers the drafter's elevation lines are
// kept in; no level, so no plan ever lists or paints it.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const REPRO = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-modbilevel-roof-hood.draft'), 'utf8'));
const URL = '/MODEL.html?theme=rough&mode=day&pane=previews&right=1&level=7&lpane=drafting&left=1&view=cut%3AE2';

async function openE2(page, saved = REPRO) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, saved }) => {
    try { localStorage.removeItem('draft.trace.on'); } catch { /* fine */ }
    const f = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(f, bucket);
  }, { bucket: h.STORAGE_BUCKET, saved });
  await page.goto(URL);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}

// A plain red picture, 400 x 200.
const redPng = page => page.evaluate(async () => {
  const c = document.createElement('canvas');
  c.width = 400; c.height = 200;
  const x = c.getContext('2d');
  x.fillStyle = '#ff0000';
  x.fillRect(0, 0, 400, 200);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  return [...new Uint8Array(await blob.arrayBuffer())];
}).then(bytes => Buffer.from(bytes));

// Red pixels on MODEL's canvas.
const redOnPlan = page => page.evaluate(() => {
  const c = document.getElementById('plan');
  const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  let n = 0;
  for (let i = 0; i < data.length; i += 16) if (data[i] > 200 && data[i + 1] < 90 && data[i + 2] < 90) n += 1;
  return n;
});

const photos = page => page.evaluate(() => (drawing.underlays || []).map(u => ({ ...u })));

async function insertOnE2(page) {
  await h.underlayPick(page, 'trace');
  await expect(page.locator('#trace-ask')).toContainText('E2');
  await page.locator('[data-trace-upload]').click();
  await page.locator('[data-trace-file]').setInputFiles({ name: 'street.png', mimeType: 'image/png', buffer: await redPng(page) });
  const card = page.locator('#trace-insert');
  await expect(card.locator('[data-trace-go]')).toBeVisible({ timeout: 10000 });
  await expect(card.locator('[data-trace-width-label]')).toHaveText('WIDTH ON E2');
  await card.locator('[data-trace-width]').fill(`60'`);
  await card.locator('[data-trace-go]').click();
  await expect(card).toBeHidden();
}

test('a photo uploaded on E2 lands under E2 alone, behind the house, and the plan never shows it', async ({ page }) => {
  await openE2(page);
  expect(await redOnPlan(page)).toBe(0);
  await insertOnE2(page);

  const list = await photos(page);
  expect(list).toHaveLength(1);
  expect(list[0].cut).toBe('E2');
  expect(list[0].levelId).toBeUndefined();
  expect(list[0].kind).toBe('image');
  expect(Math.abs(list[0].widthFt - 60)).toBeLessThan(0.01);
  expect(Math.abs(list[0].heightFt - 30)).toBeLessThan(0.01);
  expect(list[0].over).toBe(false);
  await expect.poll(() => redOnPlan(page)).toBeGreaterThan(500);

  // On the PHOTO card: its own sizes, and no ROTATE.
  await h.underlayPick(page, 'trace');
  await expect(page.locator(`[data-trace-photo-width="${list[0].id}"]`)).toHaveValue(/^60'/);
  await expect(page.locator(`[data-trace-rotate="${list[0].id}"]`)).toHaveCount(0);

  // The plan of any level lists nothing.
  await page.goto(URL.replace('&view=cut%3AE2', ''));
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  expect(await page.evaluate(() => underlays().length)).toBe(0);
  expect(await redOnPlan(page)).toBe(0);
});

test('WIDTH, FADE and IN FRONT change it, a drag moves it, and UNDO takes each back', async ({ page }) => {
  await openE2(page);
  await insertOnE2(page);
  const [first] = await photos(page);
  // Fresh in, it is in hand: a drag slides it.
  const box = await page.locator('#plan').boundingBox();
  const px = await page.evaluate(() => window.__elevFrame.pxPerFt);
  await page.mouse.move(box.x + 600, box.y + 400);
  await page.mouse.down();
  await page.mouse.move(box.x + 650, box.y + 380, { steps: 5 });
  await page.mouse.move(box.x + 700, box.y + 360, { steps: 5 });
  await page.mouse.up();
  let [now] = await photos(page);
  expect(Math.abs(now.u - (first.u + 100 / px))).toBeLessThan(0.05);
  expect(Math.abs(now.e - (first.e + 40 / px))).toBeLessThan(0.05);
  await page.keyboard.press('Control+z');
  [now] = await photos(page);
  expect(Math.abs(now.u - first.u)).toBeLessThan(1e-6);

  await h.underlayPick(page, 'trace');
  const width = page.locator(`[data-trace-photo-width="${first.id}"]`);
  await width.fill(`30'`);
  await width.press('Enter');
  [now] = await photos(page);
  expect(Math.abs(now.widthFt - 30)).toBeLessThan(0.01);
  expect(Math.abs(now.heightFt - 15)).toBeLessThan(0.01);

  await page.locator(`[data-trace-photo-fade="${first.id}"]`).click();
  [now] = await photos(page);
  expect(now.opacity).toBeCloseTo(0.7, 5);

  await page.locator(`[data-trace-photo-front="${first.id}"]`).click();
  await expect(page.locator(`[data-trace-photo-front="${first.id}"]`)).toHaveText('IN FRONT');
  [now] = await photos(page);
  expect(now.over).toBe(true);

  await page.locator('[data-trace-later]').click();
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  [now] = await photos(page);
  expect(now.over).toBe(false);
  expect(now.opacity).toBe(1);
  expect(Math.abs(now.widthFt - 60)).toBeLessThan(0.01);
});

test('saved, it comes back after a reload with its picture', async ({ page }) => {
  await openE2(page);
  await insertOnE2(page);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const saved = (await h.savedDrawing(page)).underlays;
  expect(saved).toHaveLength(1);
  expect(saved[0].cut).toBe('E2');
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await expect.poll(() => redOnPlan(page), { timeout: 10000 }).toBeGreaterThan(500);
});

// ── ON THE LAYOUT SHEET ────────────────────────────────────────────────
const BUCKET = 'model-drawing';
const PW = 17, PH = 11, FIT_MARGIN = 60;
const point = (x, z) => ({ x, y: 0, z });
function house(extra = {}) {
  const wall = (id, levelId, view, sx, sz, ex, ez, top) => ({
    id, start: point(sx, sz), end: point(ex, ez), levelId, view,
    wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: top, refLine: 'left',
  });
  const ring = (b, levelId, view, top) => [
    wall(b + 1, levelId, view, 0, 0, 36, 0, top), wall(b + 2, levelId, view, 36, 0, 36, 26, top),
    wall(b + 3, levelId, view, 36, 26, 0, 26, top), wall(b + 4, levelId, view, 0, 26, 0, 0, top),
  ];
  return {
    version: 1,
    levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 },
      { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -9 }],
    walls: [...ring(0, 3, 'plan', 8.09), ...ring(10, 1, 'foundation', 8)],
    roofs: [{ id: 1, levelId: 7, pitch: 4, overhang: 1.5,
      points: [{ x: -1.5, z: -1.5 }, { x: 37.5, z: -1.5 }, { x: 37.5, z: 27.5 }, { x: -1.5, z: 27.5 }],
      edges: ['eave', 'gable', 'eave', 'gable'] }],
    layout: { auto: true },
    ...extra,
  };
}

async function openLayout(page, saved) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('draft-test-storage-cleared')) return;
    sessionStorage.setItem('draft-test-storage-cleared', '1');
    indexedDB.deleteDatabase('pdf-img-mgr-shared');
    localStorage.clear();
  });
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const png = await redPng(page);
  await page.evaluate(async ({ bucket, saved, bytes }) => {
    await window.SharedFileStore.saveNamedFile(new File([new Uint8Array(bytes)], 'photo-1', { type: 'image/png' }), 'underlays');
    const file = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(file, bucket);
  }, { bucket: BUCKET, saved, bytes: [...png] });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.waitForFunction(() => Number(document.body.dataset.layoutSaveSeq || 0) > 0
    && document.body.dataset.layoutSaveDirty !== '1');
}

// Red pixels inside each elevation frame on the open sheet.
async function redInElevations(page) {
  const frames = JSON.parse(await page.locator('[data-layout-canvas]').getAttribute('data-layout-frames'))
    .filter(f => f.kind === 'elevation');
  const box = await page.locator('[data-layout-canvas]').boundingBox();
  const zoom = Math.min((box.width - FIT_MARGIN * 2) / PW, (box.height - FIT_MARGIN * 2) / PH);
  const m = { zoom, panX: (box.width - PW * zoom) / 2, panY: (box.height - PH * zoom) / 2 };
  return page.evaluate(({ frames, m }) => {
    const c = document.querySelector('[data-layout-canvas]');
    const dpr = c.width / c.getBoundingClientRect().width;
    const ctx = c.getContext('2d');
    return frames.map(f => {
      const x = Math.round((m.panX + f.xIn * m.zoom) * dpr), y = Math.round((m.panY + f.yIn * m.zoom) * dpr);
      const w = Math.max(1, Math.round(f.wIn * m.zoom * dpr)), hh = Math.max(1, Math.round(f.hIn * m.zoom * dpr));
      const d = ctx.getImageData(x, y, w, hh).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 90 && d[i + 2] < 90) n += 1;
      return n;
    });
  }, { frames, m });
}

const PHOTO = { id: 'photo-1', cut: 'E1', kind: 'image', name: 'street.png', page: 1,
  u: 18, e: 6, widthFt: 50, heightFt: 25, opacity: 1, over: false, layer: 'UNDERLAY' };

async function elevationSheet(page) {
  const layout = await page.evaluate(async bucket => {
    const file = await window.SharedFileStore.loadSharedFile(bucket);
    return JSON.parse(await file.text()).layout;
  }, BUCKET);
  const v = layout.viewports.find(vp => vp.kind === 'elevation');
  await page.locator(`[data-layout-sheet="${v.sheet || 1}"]`).click();
  await page.waitForTimeout(600);
  return layout;
}

test('the LAYOUT elevation viewport of E1 prints the photo, and photosOff leaves it out', async ({ page }) => {
  await openLayout(page, house({ underlays: [PHOTO] }));
  await elevationSheet(page);
  await expect.poll(async () => (await redInElevations(page)).filter(n => n > 200).length,
    { timeout: 10000 }).toBe(1);

  // SHOW PHOTOS off on that viewport: kept on the layout, and the sheet draws none.
  await page.evaluate(async bucket => {
    const file = await window.SharedFileStore.loadSharedFile(bucket);
    const saved = JSON.parse(await file.text());
    saved.layout.viewports.forEach(v => { if (v.kind === 'elevation') v.photosOff = true; });
    saved.layout.auto = false;
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' }), bucket);
  }, BUCKET);
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const layout = await elevationSheet(page);
  expect(layout.viewports.filter(v => v.kind === 'elevation').every(v => v.photosOff === true)).toBe(true);
  expect((await redInElevations(page)).every(n => n === 0)).toBe(true);
});
