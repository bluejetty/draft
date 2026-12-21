// SAVE TO BINDER and OPEN FROM BINDER in MODEL (jb, 18 Dec 2026: "SAVE TO
// BINDER from MODEL and the Suite Planner, so a drawing with holograms saves
// into the binder without leaving the drawing"). Driven against the REAL
// worker code (workers/projects/worker.mjs) with an in-memory bucket.
//
// Only with 3DBONES on the pad (jb: "only me for now so 3DBONES"). SAVE AS
// offers SAVE TO BINDER, lit for a drawing with holograms; the first save
// asks job and file name, then the drawing remembers them and the next is one
// press. ONLINE's BINDER tab lists the files to open, any version.
const path = require('path');
const { pathToFileURL } = require('url');
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const API = 'https://roughdrafter-projects.bluejetty.workers.dev';
const PW = 'jb-long-password';
const BUCKET = 'model-drawing';

function fakeBucket() {
  const items = new Map();
  return {
    items,
    async get(k) { const it = items.get(k); return it ? { body: it.bytes, httpMetadata: it.httpMetadata, customMetadata: it.customMetadata, size: it.bytes.length } : null; },
    async put(k, b, o) { items.set(k, { bytes: new Uint8Array(b), httpMetadata: o.httpMetadata, customMetadata: o.customMetadata }); },
    async head(k) { const it = items.get(k); return it ? { httpMetadata: it.httpMetadata, customMetadata: it.customMetadata, size: it.bytes.length, uploaded: new Date() } : null; },
    async delete(ks) { [].concat(ks).forEach(k => items.delete(k)); },
    async list({ prefix }) {
      return { truncated: false, objects: [...items.entries()].filter(([k]) => k.startsWith(prefix))
        .map(([key, it]) => ({ key, size: it.bytes.length, customMetadata: it.customMetadata, uploaded: new Date() })) };
    },
  };
}
async function realWorker(page) {
  const worker = (await import(pathToFileURL(path.join(__dirname, '..', 'workers', 'projects', 'worker.mjs')).href)).default;
  const env = { PROJECTS: fakeBucket(), UPLOAD_PASSWORD: PW };
  await page.route(`${API}/**`, async route => {
    const req = route.request();
    const body = ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer();
    const res = await worker.fetch(new Request(req.url(), { method: req.method(), headers: await req.allHeaders(), body }), env);
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
  });
  return env;
}
const versionsIn = (env, file) => [...env.PROJECTS.items.keys()]
  .filter(k => k.startsWith(`projects/north-point/binder/${file}/v`)).map(k => Number(k.split('/v').pop())).sort((a, b) => a - b);
const versionText = (env, file, v) => new TextDecoder().decode(env.PROJECTS.items.get(`projects/north-point/binder/${file}/v${String(v).padStart(6, '0')}`).bytes);

const P = (x, z) => ({ x, y: 0, z });
const W = (id, a, b) => ({ id, start: P(...a), end: P(...b), levelId: 3, view: 'plan',
  wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8 });
const BOX = [W('n', [0, 0], [20, 0]), W('e', [20, 0], [20, 10]), W('s', [20, 10], [0, 10]), W('w', [0, 10], [0, 0])];
const base = walls => ({
  version: 1, levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls, fenestrations: [], lines: [], fixtures: [], dimensions: [], floors: [], roofs: [], outlines: [],
  shapes: [], surfaceOpenings: [], notes: [], stairs: [], roomTags: [], columns: [], beams: [],
  boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
const WITH_HOLOGRAM = () => ({ ...base(BOX), holograms: [{ id: 'hologram-1', name: '1BDph1', fileName: '1BDph1.draft',
  x: 30, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, source: base([W('h1', [0, 0], [10, 0])]) }] });

async function openWithPad(page, saved, pad = '3DBONES') {
  await h.openEditor(page, { drawing: saved, bucket: BUCKET, url: '/MODEL.html', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.evaluate(pw => localStorage.setItem('draft-viewer-projects-key', pw), PW);
  if (pad == null) return;
  const tab = page.locator('#notes-tab');
  if (await tab.getAttribute('aria-expanded') !== 'true') await tab.click();
  await page.locator('[data-pad-tab="notes"]').click();
  await page.locator('[data-notes-text]').fill(pad);
  await tab.click();
}
const strip = page => page.locator('#strip-message');

test('without 3DBONES there is no SAVE TO BINDER', async ({ page }) => {
  await realWorker(page);
  await openWithPad(page, WITH_HOLOGRAM(), null);
  await page.locator('#file-save-as').click();
  await expect(page.locator('#save-as')).toBeVisible();
  await expect(page.locator('#save-as-binder')).toBeHidden();
});

test('a drawing with holograms: SAVE TO BINDER is lit; the first save asks job and name, the next is one press and a new version', async ({ page }) => {
  const env = await realWorker(page);
  await openWithPad(page, WITH_HOLOGRAM());
  await page.locator('#file-save-as').click();
  const go = page.locator('#save-as-binder');
  await expect(go).toBeVisible();
  await expect(go).toHaveClass(/binder-first/);
  await page.locator('#save-as-name').fill('PHASE1');
  // ENTER takes the lit one.
  await page.locator('#save-as-name').press('Enter');
  const card = page.locator('#save-binder');
  await expect(card).toBeVisible();
  await expect(page.locator('#binder-file')).toHaveValue('PHASE1.draft');
  await page.locator('#binder-job').fill('North Point');
  await page.locator('#binder-save').click();
  await expect(card.locator('[data-binder-said]')).toContainText("saved to NORTH-POINT's binder as v1");
  expect(versionsIn(env, 'phase1')).toEqual([1]);
  const v1 = JSON.parse(versionText(env, 'phase1', 1));
  expect(v1.walls.length).toBe(4);
  expect(v1.binder).toMatchObject({ job: 'north-point', fileName: 'PHASE1.draft' });
  // The list shows it, and what it holds.
  await expect(card.locator('[data-binder-row="phase1"]')).toContainText('PHASE1.draft');
  const meta = env.PROJECTS.items.get('projects/north-point/binder/phase1/v000001').customMetadata;
  expect(meta.uses).toBe('1BDph1.draft');
  expect(meta.savedFrom).toBe('model');
  // SAVED popup: says so, and OK closes it and the card.
  const done = card.locator('[data-binder-done]');
  await expect(done).toBeVisible();
  await expect(done).toContainText("PHASE1.draft saved to NORTH-POINT's binder as v1");
  await expect(card.locator('#binder-ok')).toBeFocused();
  await card.locator('#binder-ok').click();
  await expect(card).toBeHidden();
  expect(await page.evaluate(() => drawing.binder)).toEqual({ job: 'north-point', fileName: 'PHASE1.draft', v: 1 });

  // A CHANGE, then ONE PRESS: no card, the next version.
  await page.evaluate(() => { drawing.walls[0].end.x = 22; markDirty(); });
  await page.locator('#file-save-as').click();
  await expect(page.locator('#save-as-name')).toHaveValue('PHASE1.draft');
  await page.locator('#save-as-binder').click();
  await expect(strip(page)).toContainText("PHASE1.draft saved to NORTH-POINT's binder as v2");
  await expect(card).toBeHidden();
  expect(versionsIn(env, 'phase1')).toEqual([1, 2]);
  // Nothing changed: no v3.
  await page.locator('#file-save-as').click();
  await page.locator('#save-as-binder').click();
  await expect(strip(page)).toContainText('the same as v2');
  expect(versionsIn(env, 'phase1')).toEqual([1, 2]);

  // The link survives a reload: it is written with the drawing.
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  expect(await page.evaluate(() => drawing.binder)).toEqual({ job: 'north-point', fileName: 'PHASE1.draft', v: 2 });
});

test('OPEN FROM BINDER: an older version opens; saving it is asked before it buries the newer one', async ({ page }) => {
  const env = await realWorker(page);
  await openWithPad(page, WITH_HOLOGRAM());
  await page.evaluate(() => window.DraftBinderModel.saveDrawing({ job: 'north-point', fileName: 'PHASE1.draft' }));
  await page.evaluate(() => { drawing.walls[0].end.x = 24; markDirty(); });
  await page.evaluate(() => window.DraftBinderModel.saveDrawing({ job: 'north-point', fileName: 'PHASE1.draft' }));
  expect(versionsIn(env, 'phase1')).toEqual([1, 2]);

  await page.locator('#file-online').click();
  await page.locator('#online-mode-binder').click();
  const card = page.locator('#save-binder');
  await expect(card).toBeVisible();
  await expect(page.locator('#binder-job')).toHaveValue('north-point');
  const row = card.locator('[data-binder-row="phase1"]');
  await expect(row).toContainText('v2');
  await row.locator('select').selectOption('1');
  await row.locator('[data-binder-open]').click();
  await expect(page.locator('body')).toHaveAttribute('data-opened-binder', 'north-point/phase1/v1');
  expect(await page.evaluate(() => drawing.walls[0].end.x)).toBe(20);
  expect(await page.evaluate(() => drawing.binder)).toEqual({ job: 'north-point', fileName: 'PHASE1.draft', v: 1 });

  // Changed and saved: v2 is newer than v1, so it asks.
  await page.evaluate(() => { drawing.walls[1].end.z = 12; markDirty(); });
  await page.locator('#file-save-as').click();
  await page.locator('#save-as-binder').click();
  await expect(card).toBeVisible();
  await expect(card.locator('[data-binder-said]')).toContainText('newer version (v2)');
  expect(versionsIn(env, 'phase1')).toEqual([1, 2]);
  // A refusal shows no SAVED popup: the card stays open to choose.
  await expect(card.locator('[data-binder-done]')).toBeHidden();
  await card.locator('#binder-save-anyway').click();
  await expect(card.locator('[data-binder-said]')).toContainText('as v3');
  expect(versionsIn(env, 'phase1')).toEqual([1, 2, 3]);
  await expect(card.locator('[data-binder-done]')).toContainText('as v3');
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
});

test('a LOCKED file in the binder takes no new version, and says so', async ({ page }) => {
  const env = await realWorker(page);
  await openWithPad(page, WITH_HOLOGRAM());
  await page.evaluate(() => window.DraftBinderModel.saveDrawing({ job: 'north-point', fileName: 'PHASE1.draft' }));
  await env.PROJECTS.put('projects/north-point/binder/phase1/locked', new Uint8Array(0), { customMetadata: {} });
  await page.evaluate(() => { drawing.walls[0].end.x = 26; markDirty(); });
  await page.locator('#file-save-as').click();
  await page.locator('#save-as-binder').click();
  await expect(page.locator('#save-binder [data-binder-said]')).toContainText('LOCKED');
  expect(versionsIn(env, 'phase1')).toEqual([1]);
});

test('SAVE SHELF: "to the binder" ticked once a job is known, and the shelf goes in as a new version', async ({ page }) => {
  const env = await realWorker(page);
  const { buildDrawing } = require('../proto/suite-planner-fixture.js');
  const d = buildDrawing();
  d.holograms = [];
  d.boneyardShelves = [{ id: 1, name: '1BDEN' }];
  d.activeBoneyardShelfId = 1;
  d.walls.push({ id: 'shelf-wall', start: { x: 0, y: 0, z: 0 }, end: { x: 20, y: 0, z: 0 }, levelId: -1, view: 'plan', wallType: 'stud_2x6', refLine: 'left' });
  d.binder = { job: 'north-point', fileName: 'PHASE1.draft', v: 1 };
  await page.setViewportSize({ width: 1366, height: 900 });
  await openWithPad(page, d);
  await h.openModelRail(page);
  await page.locator('[data-boneyard]').click();
  await page.locator('#file-save-as').click();
  await page.locator('#save-which-shelf').click();
  const card = page.locator('#shelf-suite');
  await expect(card).toBeVisible();
  await expect(page.locator('#shelf-to-binder')).toBeChecked();
  await expect(page.locator('#shelf-binder-job')).toHaveValue('north-point');
  await card.locator('[data-shelf-suite-kind="residential"]').click();
  await expect(strip(page)).toContainText("1BDEN.draft saved to NORTH-POINT's binder as v1");
  await expect(card).toBeHidden();
  expect(versionsIn(env, '1bden')).toEqual([1]);
  const saved = JSON.parse(versionText(env, '1bden', 1));
  expect(saved.suiteKind).toBe('residential');
  expect(env.PROJECTS.items.get('projects/north-point/binder/1bden/v000001').customMetadata.savedFrom).toBe('model-shelf');
  // Unticked, it is the computer again: no binder call, the old download
  // (the folder picker taken away, so the save is a plain download here).
  await page.evaluate(() => { try { delete window.showSaveFilePicker; } catch { window.showSaveFilePicker = undefined; } });
  await page.locator('#file-save-as').click();
  await page.locator('#save-which-shelf').click();
  await page.locator('#shelf-to-binder').uncheck();
  const [dl] = await Promise.all([page.waitForEvent('download'), card.locator('[data-shelf-suite-kind="residential"]').click()]);
  expect(dl.suggestedFilename()).toBe('1BDEN.draft');
  expect(versionsIn(env, '1bden')).toEqual([1]);
});
