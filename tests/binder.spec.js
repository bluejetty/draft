// ROUGH-BINDER (jb, 18 Dec 2026), driven against the REAL worker code
// (workers/projects/worker.mjs) with an in-memory bucket in place of R2: the
// page's every call to the projects worker is answered by the worker's own
// fetch, so what passes here is the page and the worker agreeing.
//
// jb: "online probably best ... but we should allow the user to save a
// backup on their comupter whenever they want too", "when i'm finished the
// project i can delete the online one and keep the backup files ... or i
// could also reupload the 'backup' online right?"
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { test, expect } = require('@playwright/test');

const API = 'https://roughdrafter-projects.bluejetty.workers.dev';
const PW = 'hunter2-long';

function fakeBucket() {
  const items = new Map();
  return {
    items,
    async get(key) { const it = items.get(key); return it ? { body: it.bytes, httpMetadata: it.httpMetadata, customMetadata: it.customMetadata, size: it.bytes.length } : null; },
    async put(key, bytes, opts) { items.set(key, { bytes: new Uint8Array(bytes), httpMetadata: opts.httpMetadata, customMetadata: opts.customMetadata }); },
    async head(key) { const it = items.get(key); return it ? { httpMetadata: it.httpMetadata, customMetadata: it.customMetadata, size: it.bytes.length, uploaded: new Date() } : null; },
    async delete(keys) { [].concat(keys).forEach(k => items.delete(k)); },
    async list({ prefix }) {
      return { truncated: false, objects: [...items.entries()].filter(([k]) => k.startsWith(prefix))
        .map(([key, it]) => ({ key, size: it.bytes.length, customMetadata: it.customMetadata, uploaded: new Date() })) };
    },
  };
}

async function openBinderPage(page, { remember = true } = {}) {
  const worker = (await import(pathToFileURL(path.join(__dirname, '..', 'workers', 'projects', 'worker.mjs')).href)).default;
  // The worker's clock (env.NOW), so a test can step past the wait a wrong
  // password starts instead of sitting through it.
  const env = { PROJECTS: fakeBucket(), UPLOAD_PASSWORD: PW, clock: Date.now() };
  env.NOW = () => env.clock;
  await page.route(`${API}/**`, async route => {
    const req = route.request();
    const body = ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer();
    const headers = await req.allHeaders();
    const res = await worker.fetch(new Request(req.url(), { method: req.method(), headers, body }), env);
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
  });
  if (remember) await page.addInitScript(pw => { try { localStorage.setItem('draft-viewer-projects-key', pw); } catch (e) { /* fine */ } }, PW);
  await page.goto('/binder/');
  return env;
}

const draft = (walls, holograms = []) => Buffer.from(JSON.stringify({ version: 1, walls, holograms }));
const addFiles = (page, files) => page.locator('#file-input').setInputFiles(files.map(([name, buf]) => ({ name, mimeType: 'application/json', buffer: buf })));
const card = (page, key) => page.locator(`.file[data-file="${key}"]`);

test('a password, a binder by name, files dropped in: every change a new version, the same again none', async ({ page }) => {
  const env = await openBinderPage(page, { remember: false });
  await page.locator('#pw').fill('wrong');
  await page.locator('#pw-go').click();
  await expect(page.locator('#pw-said')).toContainText('Wrong password. Wait 25 seconds');
  env.clock += 26 * 1000;
  await page.locator('#pw').fill(PW);
  await page.locator('#pw-go').click();
  await expect(page.locator('#pw')).toBeHidden();
  await page.locator('#new-name').fill('North Point');
  await page.locator('#new-go').click();
  await expect(page.locator('#heading')).toHaveText('NORTH-POINT');
  await expect(page.locator('#empty')).toBeVisible();

  await addFiles(page, [
    ['PHASE1.draft', draft([1], [{ name: '1BDph1', fileName: '1BDph1.draft' }, { name: '2BDph1', fileName: '2BDph1.draft' }])],
    ['1BDph1.draft', draft([5])],
  ]);
  await expect(page.locator('.file')).toHaveCount(2);
  await expect(card(page, 'phase1').locator('[data-file-meta]')).toContainText('v1');
  // What it holds, and which of those are not in the binder yet.
  await expect(card(page, 'phase1').locator('.file-uses span')).toHaveText(['1BDph1.draft', '2BDph1.draft']);
  await expect(card(page, 'phase1').locator('.file-uses span.missing')).toHaveText(['2BDph1.draft']);

  await addFiles(page, [['PHASE1.draft', draft([1, 2])]]);
  await expect(page.locator('#said')).toContainText('PHASE1.draft: saved as v2');
  await addFiles(page, [['PHASE1.draft', draft([1, 2])]]);
  await expect(page.locator('#said')).toContainText('the same as v2, no new version');
  await card(page, 'phase1').locator('[data-versions]').click();
  await expect(card(page, 'phase1').locator('.versions li')).toHaveCount(2);
  await expect(card(page, 'phase1').locator('.versions .vn')).toHaveText(['v2', 'v1']);

  // An older version downloads under a name that says which it is.
  const [dl] = await Promise.all([page.waitForEvent('download'),
    card(page, 'phase1').locator('.versions li[data-version="1"] button').click()]);
  expect(dl.suggestedFilename()).toBe('PHASE1 v1.draft');
  expect(JSON.parse(fs.readFileSync(await dl.path(), 'utf8')).walls).toEqual([1]);
  const [newest] = await Promise.all([page.waitForEvent('download'), card(page, 'phase1').locator('[data-download]').click()]);
  expect(newest.suggestedFilename()).toBe('PHASE1.draft');
});

test('LOCK keeps a finished file as it is', async ({ page }) => {
  await openBinderPage(page);
  await page.locator('#new-name').fill('north-point');
  await page.locator('#new-go').click();
  await addFiles(page, [['PHASE1.draft', draft([1])]]);
  await card(page, 'phase1').locator('[data-lock]').click();
  await expect(card(page, 'phase1').locator('.lockmark')).toHaveText('LOCKED');
  await addFiles(page, [['PHASE1.draft', draft([1, 9])]]);
  await expect(page.locator('#said')).toContainText('is locked');
  await card(page, 'phase1').locator('[data-lock]').click();
  await expect(card(page, 'phase1').locator('.lockmark')).toHaveCount(0);
  await addFiles(page, [['PHASE1.draft', draft([1, 9])]]);
  await expect(page.locator('#said')).toContainText('saved as v2');
});

test('a full backup, then DELETE BINDER (only after it), then the backup put back: same versions, same dates', async ({ page }) => {
  const env = await openBinderPage(page);
  await page.locator('#new-name').fill('north-point');
  await page.locator('#new-go').click();
  await addFiles(page, [['PHASE1.draft', draft([1])]]);
  await addFiles(page, [['PHASE1.draft', draft([1, 2])], ['2BDph1.draft', draft([3])]]);
  await expect(page.locator('.file')).toHaveCount(2);
  await expect(page.locator('#sub [data-last-backup]')).toHaveText('never');
  const before = JSON.parse(await page.evaluate(() => JSON.stringify(window.RoughBinder.state.files)));

  // DELETE waits for a full backup AND the name.
  await page.locator('#delete-binder').click();
  await expect(page.locator('#delete-name')).toBeDisabled();
  await expect(page.locator('#delete-go')).toBeDisabled();
  const [zip] = await Promise.all([page.waitForEvent('download'), page.locator('#delete-backup').click()]);
  expect(zip.suggestedFilename()).toMatch(/^NORTH-POINT BINDER ALL VERSIONS \d{4}-\d\d-\d\d \d{4}\.zip$/);
  await expect(page.locator('#delete-said')).toContainText('Backup checked and saved');
  await page.locator('#delete-name').fill('north');
  await expect(page.locator('#delete-go')).toBeDisabled();
  await page.locator('#delete-name').fill('north-point');
  await expect(page.locator('#delete-go')).toBeEnabled();
  await page.locator('#delete-go').click();
  await expect(page.locator('#empty')).toBeVisible();
  expect([...env.PROJECTS.items.keys()].filter(k => k.includes('/binder/'))).toEqual([]);

  // The backup, unzipped, is ordinary .draft files.
  const zipPath = await zip.path();
  const entries = await page.evaluate(async b64 => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    return (await window.DraftZipBundle.readZip(new Blob([bytes]))).map(e => e.name).sort();
  }, fs.readFileSync(zipPath).toString('base64'));
  expect(entries.filter(n => !n.startsWith('versions/'))).toEqual(['2BDph1.draft', 'PHASE1.draft', 'binder.json']);
  expect(entries.filter(n => n.startsWith('versions/PHASE1/')).length).toBe(2);

  // And dropped back, it is the binder again.
  await page.locator('#zip-input').setInputFiles(zipPath);
  await expect(page.locator('#said')).toContainText('3 versions restored');
  await expect(page.locator('.file')).toHaveCount(2);
  const after = JSON.parse(await page.evaluate(() => JSON.stringify(window.RoughBinder.state.files)));
  const shape = files => files.map(f => [f.key, f.fileName, f.versions.map(v => [v.v, v.savedAt, v.size])]);
  expect(shape(after)).toEqual(shape(before));
  // Put back twice, nothing doubles.
  await page.locator('#zip-input').setInputFiles(zipPath);
  await expect(page.locator('#said')).toContainText('0 versions restored, 3 already here');
});

test('the binder reminds when there is no backup on this computer, and BACKUP TO COMPUTER clears it', async ({ page }) => {
  await openBinderPage(page);
  await page.goto('/binder/?b=north-point');
  await expect(page.locator('#heading')).toHaveText('NORTH-POINT');
  await addFiles(page, [['PHASE1.draft', draft([1])]]);
  await expect(page.locator('#sub')).toContainText('make one with BACKUP TO COMPUTER');
  await page.locator('#backup').click();
  const [zip] = await Promise.all([page.waitForEvent('download'), page.locator('#backup-go').click()]);
  expect(zip.suggestedFilename()).toMatch(/^NORTH-POINT BINDER NEWEST /);
  await expect(page.locator('#sub [data-last-backup]')).not.toHaveText('never');
  await expect(page.locator('#sub')).not.toContainText('make one');
});
