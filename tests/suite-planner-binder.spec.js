// ROUGH-BINDER IN THE SUITE PLANNER (jb, 18 Dec 2026: "SAVE TO BINDER from
// MODEL and the Suite Planner, so a drawing with holograms saves into the
// binder without leaving the drawing"). Against the REAL worker code with an
// in-memory bucket. Only with 3DBONES on the pad; SAVE .DRAFT then asks where,
// the binder lit; a plan saved once goes back as its next version; BINDER's
// list opens any version.
const path = require('path');
const { pathToFileURL } = require('url');
const { test, expect } = require('@playwright/test');
const { buildCompiled } = require('../proto/suite-planner-fixture.js');

const API = 'https://roughdrafter-projects.bluejetty.workers.dev';
const PW = 'jb-long-password';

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

async function openPlanner(page, { key = PW } = {}) {
  await page.addInitScript(k => { delete window.showSaveFilePicker; if (k) localStorage.setItem('draft-viewer-projects-key', k); }, key);
  await page.goto('/suites/');
  await page.waitForFunction(() => document.body.dataset.plannerRecalled === '1');
}
async function openFile(page, drawing, name = 'COMPILEDPLAN.draft') {
  await page.setInputFiles('#file', { name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(drawing)) });
  await page.waitForFunction(() => document.body.dataset.plannerLoaded === '1');
}
const typeOnPad = async (page, text) => {
  await page.locator('#pad-tab').click();
  await page.locator('#pad-text').fill(text);
  await page.locator('#pad-tab').click();
};

test('without 3DBONES, SAVE .DRAFT saves to the computer as before and there is no BINDER', async ({ page }) => {
  await realWorker(page);
  await openPlanner(page);
  await openFile(page, buildCompiled());
  await expect(page.locator('#binder')).toBeHidden();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  expect(dl.suggestedFilename()).toBe('COMPILEDPLAN.draft');
  await expect(page.locator('#binder-card')).toBeHidden();
});

test('with 3DBONES: SAVE .DRAFT asks, the binder lit; v1, then one more press is v2; the same again is no new version', async ({ page }) => {
  const env = await realWorker(page);
  await openPlanner(page);
  await openFile(page, buildCompiled());
  await typeOnPad(page, '3DBONES');
  await expect(page.locator('#binder')).toBeVisible();
  await page.locator('#save').click();
  const card = page.locator('#binder-card');
  await expect(card).toBeVisible();
  await expect(page.locator('#binder-save')).toHaveClass(/lit/);
  await expect(page.locator('#binder-file')).toHaveValue('COMPILEDPLAN.draft');
  await page.locator('#binder-job').fill('north-point');
  await page.locator('#binder-file').fill('NORTH COMPILED');
  await page.locator('#binder-file').press('Enter');
  await expect(page.locator('#binder-said')).toContainText("NORTH COMPILED.draft saved to NORTH-POINT's binder as v1");
  expect(versionsIn(env, 'north-compiled')).toEqual([1]);
  const meta = env.PROJECTS.items.get('projects/north-point/binder/north-compiled/v000001').customMetadata;
  expect(meta.savedFrom).toBe('suites');
  expect(meta.uses.length).toBeGreaterThan(0);
  await expect(page.locator('#binder-list [data-binder-row="north-compiled"]')).toContainText('v1');
  // The same again: no new version.
  await page.locator('#binder-save').click();
  await expect(page.locator('#binder-said')).toContainText('the same as v1');
  expect(versionsIn(env, 'north-compiled')).toEqual([1]);
});

test('BINDER opens an older version; saving it asks before it buries the newer one', async ({ page }) => {
  const env = await realWorker(page);
  await openPlanner(page);
  const first = buildCompiled();
  await openFile(page, first, 'PHASE1.draft');
  await typeOnPad(page, '3DBONES');
  await page.locator('#save').click();
  await page.locator('#binder-job').fill('north-point');
  await page.locator('#binder-save').click();
  await expect(page.locator('#binder-said')).toContainText('as v1');
  // A second version, as if saved from MODEL.
  const second = { ...first, notes: [{ id: 'note-v2', text: 'SAVED FROM MODEL', levelId: 3, point: { x: 0, z: 0 } }], binder: { job: 'north-point', fileName: 'PHASE1.draft' } };
  const put = await page.evaluate(async ([api, pw, text]) => {
    const r = await fetch(`${api}/b/north-point/phase1`, { method: 'PUT', body: text, headers: { Authorization: `Bearer ${pw}`, 'X-File-Name': 'PHASE1.draft', 'X-Saved-From': 'model' } });
    return [r.status, await r.text()];
  }, [API, PW, JSON.stringify(second)]);
  expect(put[0]).toBe(200);
  expect(versionsIn(env, 'phase1')).toEqual([1, 2]);
  await page.locator('#binder-list-go').click();
  const row = page.locator('#binder-list [data-binder-row="phase1"]');
  await expect(row).toContainText('v2');
  await row.locator('select').selectOption('1');
  await row.locator('[data-binder-open]').click();
  await expect(page.locator('body')).toHaveAttribute('data-opened-binder', 'north-point/phase1/v1');
  await expect(page.locator('#binder-card')).toBeHidden();
  // Saved again from v1: v2 is newer, so it asks; SAVE ANYWAY makes v3.
  await page.locator('#save').click();
  await expect(page.locator('#binder-file')).toHaveValue('PHASE1.draft');
  await expect(page.locator('#binder-job')).toHaveValue('north-point');
  // v1's text with its link is what the binder holds as v1, so a change is
  // needed for a new version: the opened plan carries its link with the
  // number, which the sent copy leaves out -- unchanged, it reads the same.
  await page.locator('#binder-save').click();
  await expect(page.locator('#binder-said')).toContainText('newer version (v2)');
  await page.locator('#binder-save-anyway').click();
  await expect(page.locator('#binder-said')).toContainText('as v3');
});

test('SAVE TO THIS COMPUTER from the card is the old download', async ({ page }) => {
  await realWorker(page);
  await openPlanner(page);
  await openFile(page, buildCompiled());
  await typeOnPad(page, '3DBONES');
  await page.locator('#save').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#binder-computer').click()]);
  expect(dl.suggestedFilename()).toBe('COMPILEDPLAN.draft');
  await expect(page.locator('#binder-card')).toBeHidden();
});
