// THE CUSTOMER'S COPY ONLINE (jb, 3 Dec 2026: "later on i won't want the
// customer to get the DRAFT file"). Step 5 of the customer copy plan.
//
// The drafter, with the PROJECTS password and the code on the NOTES pad,
// puts up the house's customer copy (locked-copy.js) beside the drawing.
// From then on the project link gives customers that copy only: they see
// the house and can change finishes, and ROUGH-DRAFTER without the code
// sends it to the 3D page. The drafter's own password still brings the
// drawing itself.
//
// The worker here is the real workers/projects/worker.mjs, run in the test
// against a bucket kept in memory: every request the page makes to the
// project store is answered by it.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(ROOT, 'proto', 'repro-jb-timber-footings.draft');
const ORIGINAL = fs.readFileSync(FIXTURE, 'utf8');
const API = 'https://roughdrafter-projects.bluejetty.workers.dev';
const PASSWORD = 'jb-long-password';
const CODE = 'STANDIN-PAD-CODE';
const KEY_STORE = 'draft-viewer-projects-key';

function memoryBucket() {
  const items = new Map();
  return {
    items,
    async get(key) {
      const it = items.get(key);
      return it ? { body: it.bytes, httpMetadata: it.httpMetadata, customMetadata: it.customMetadata, size: it.bytes.length } : null;
    },
    async put(key, bytes, opts) { items.set(key, { bytes: new Uint8Array(bytes), httpMetadata: opts.httpMetadata, customMetadata: opts.customMetadata }); },
    async head(key) {
      const it = items.get(key);
      return it ? { httpMetadata: it.httpMetadata, customMetadata: it.customMetadata, size: it.bytes.length, uploaded: new Date() } : null;
    },
    async delete(keys) { [].concat(keys).forEach(k => items.delete(k)); },
    async list({ prefix }) {
      return { objects: [...items.entries()].filter(([k]) => k.startsWith(prefix))
        .map(([key, it]) => ({ key, size: it.bytes.length, customMetadata: it.customMetadata, uploaded: new Date() })), truncated: false };
    },
  };
}

let worker = null;
const env = { PROJECTS: memoryBucket(), UPLOAD_PASSWORD: PASSWORD };
test.beforeAll(async () => {
  worker = (await import(pathToFileURL(path.join(ROOT, 'workers', 'projects', 'worker.mjs')).href)).default;
  env.PROJECTS.items.clear();
  // The house, saved online from ROUGH-DRAFTER.
  await worker.fetch(new Request(`${API}/p/timber`, {
    method: 'PUT', body: ORIGINAL,
    headers: { Authorization: `Bearer ${PASSWORD}`, 'X-File-Name': 'TIMBER.draft', Origin: 'https://roughdrafter.com' },
  }), env);
});

// The page's project store calls, answered by the worker.
async function realWorker(page) {
  await page.context().route(`${API}/**`, async route => {
    const req = route.request();
    const headers = { ...req.headers(), origin: 'https://roughdrafter.com' };
    const body = ['GET', 'HEAD', 'OPTIONS'].includes(req.method()) ? undefined : req.postDataBuffer();
    const res = await worker.fetch(new Request(req.url(), { method: req.method(), headers, body }), env);
    const out = {};
    res.headers.forEach((v, k) => { out[k] = v; });
    out['access-control-allow-origin'] = '*';
    route.fulfill({ status: res.status, headers: out, body: Buffer.from(await res.arrayBuffer()) });
  });
}

async function viewer(p, { pad = null, password = null, query = '' } = {}) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await realWorker(p);
  await p.addInitScript(o => {
    try { delete window.showSaveFilePicker; } catch (e) { window.showSaveFilePicker = undefined; }
    if (o.pad) localStorage.setItem('draft.notepad', o.pad);
    if (o.password) localStorage.setItem(o.key, o.password);
  }, { pad, password, key: KEY_STORE });
  await p.goto(`/viewer/index.html?painter=plain${query}`);
  await p.waitForSelector('body[data-ready="1"]');
  return errors;
}

test('the drafter puts up the customer copy; the link then gives customers only that', async ({ browser }) => {
  test.setTimeout(180000);
  // A customer before: the link still opens the drawing (nothing broke).
  let ctx = await browser.newContext();
  let q = await ctx.newPage();
  await viewer(q, { query: '&project=timber' });
  await q.waitForFunction(() => document.body.dataset.project === 'timber');
  expect(await q.evaluate(() => !!DraftViewer.state.lockedFile)).toBe(false);
  await ctx.close();

  // jb: password remembered, code on the pad, the project open.
  ctx = await browser.newContext();
  const p = await ctx.newPage();
  const errors = await viewer(p, { pad: CODE, password: PASSWORD, query: '&project=timber' });
  await p.waitForFunction(() => document.body.dataset.project === 'timber');
  expect(await p.evaluate(() => !!DraftViewer.state.lockedFile)).toBe(false);
  await p.evaluate(async code => {
    DraftLockedCopy.trust(await DraftLockedCopy.checkOf(code));
    DraftProfileManager.saveActive(DraftProfileManager.createPackage('settings', null, { model: { drafter: { name: 'TEST DRAFTER', email: 'drafter@example.com' } } }));
  }, CODE);
  expect(await p.evaluate(() => DraftViewerProjects.shareCopy('timber'))).toBe(true);
  await expect(p.locator('#status')).toContainText('Customer copy of timber is up');
  const stored = Buffer.from(env.PROJECTS.items.get('projects/timber/view').bytes).toString();
  expect(JSON.parse(stored).format).toBe('rough-3d');
  expect(stored).not.toContain('"walls"');
  // The drafter's own link still opens the drawing.
  await p.evaluate(() => DraftViewerProjects.openProject('timber'));
  await p.waitForFunction(() => document.body.dataset.project === 'timber');
  expect(await p.evaluate(() => !!DraftViewer.state.lockedFile)).toBe(false);
  expect(errors).toEqual([]);
  await ctx.close();

  // A customer after: the customer copy, the same house, finishes to change.
  ctx = await browser.newContext();
  q = await ctx.newPage();
  const qErrors = await viewer(q, { query: '&project=timber' });
  await q.waitForFunction(() => document.body.dataset.project === 'timber');
  expect(await q.evaluate(() => !!DraftViewer.state.lockedFile)).toBe(true);
  expect(Number(await q.evaluate(() => document.body.dataset.loaded))).toBeGreaterThan(100);
  await q.click('#extfin-open');
  await expect(q.locator('#extfin-mine')).toBeVisible();
  expect(await q.locator('body').innerText()).not.toMatch(/lock/i);
  expect(qErrors).toEqual([]);
  await ctx.close();
});

test('no code on the pad, or no password: nothing goes up', async ({ page: p }) => {
  const before = env.PROJECTS.items.has('projects/timber/view') ? Buffer.from(env.PROJECTS.items.get('projects/timber/view').bytes).toString() : null;
  await viewer(p, { password: PASSWORD, query: '&project=timber' });
  await p.waitForFunction(() => document.body.dataset.project === 'timber');
  expect(await p.evaluate(() => DraftViewerProjects.shareCopy('timber'))).toBe(false);
  await expect(p.locator('#status')).toContainText('NOTES pad');
  await p.evaluate(k => localStorage.removeItem(k), KEY_STORE);
  await p.evaluate(code => localStorage.setItem('draft.notepad', code), CODE);
  expect(await p.evaluate(() => DraftViewerProjects.shareCopy('timber'))).toBe(false);
  await expect(p.locator('#status')).toContainText('PROJECTS password');
  const after = env.PROJECTS.items.has('projects/timber/view') ? Buffer.from(env.PROJECTS.items.get('projects/timber/view').bytes).toString() : null;
  expect(after).toBe(before);
});
