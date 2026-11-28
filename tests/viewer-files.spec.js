// A FOLDER FOR EACH HOUSE, AND ITS FILES IN THE VIEWER (jb, 28 Nov 2026) --
// viewer/files.js, with the folder routes of workers/projects/worker.mjs.
//
// The customer's link opens the house; FILES lists the drawing and whatever
// jb put in the folder, each a download, with nothing to upload. jb fills the
// folder from PROJECTS (3DBONES on the pad, the password). The Worker is a
// stand-in here; its real rules run in proto/projects-worker-harness.js.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(ROOT, 'proto', 'repro-movie-2storey-garage.draft');
const API = 'https://roughdrafter-projects.bluejetty.workers.dev';
const PASSWORD = 'jb-long-password';

async function standInWorker(p, start = {}) {
  const drawings = new Map(Object.entries(start.drawings || {}));
  const files = new Map(Object.entries(start.files || {})); // 'name/file' -> Buffer
  const calls = [];
  await p.route(`${API}/**`, async route => {
    const req = route.request();
    const url = new URL(req.url());
    const auth = (await req.headerValue('authorization')) || '';
    const okPw = auth === `Bearer ${PASSWORD}`;
    calls.push({ method: req.method(), path: decodeURIComponent(url.pathname), auth: okPw });
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'X-File-Name' };
    const json = (status, body) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...cors, 'Access-Control-Allow-Headers': 'Authorization, X-File-Name', 'Access-Control-Allow-Methods': 'GET, PUT, DELETE' } });
    const pm = /^\/p\/([a-z0-9-]+)$/.exec(url.pathname);
    const fm = /^\/f\/([a-z0-9-]+)(?:\/(.+))?$/.exec(url.pathname);
    if (pm && req.method() === 'GET') {
      const it = drawings.get(pm[1]);
      if (!it) return json(404, { error: 'none' });
      return route.fulfill({ status: 200, headers: { ...cors, 'X-File-Name': it.fileName }, contentType: 'application/json', body: it.body });
    }
    if (fm && !fm[2] && req.method() === 'GET') {
      const d = drawings.get(fm[1]);
      const list = [...files.keys()].filter(k => k.startsWith(`${fm[1]}/`))
        .map(k => ({ fileName: k.slice(fm[1].length + 1), size: files.get(k).length, uploadedAt: '2026-11-26T15:00:00Z' }));
      if (!d && !list.length) return json(404, { error: 'none' });
      return json(200, { name: fm[1], drawing: d ? { fileName: d.fileName, size: d.body.length, uploadedAt: '2026-11-28T15:35:00Z' } : null, files: list });
    }
    if (fm && fm[2] && req.method() === 'GET') {
      const key = `${fm[1]}/${decodeURIComponent(fm[2])}`;
      if (!files.has(key)) return json(404, { error: 'none' });
      return route.fulfill({ status: 200, headers: { ...cors, 'Content-Disposition': `attachment; filename="${decodeURIComponent(fm[2])}"` }, contentType: 'application/zip', body: files.get(key) });
    }
    if (!okPw) return json(401, { error: 'Wrong password.' });
    if (url.pathname === '/check') return json(200, { ok: true });
    if (url.pathname === '/list') {
      return json(200, { projects: [...drawings.entries()].map(([name, it]) => ({ name, size: it.body.length, uploadedAt: new Date().toISOString(), fileName: it.fileName, files: 0 })) });
    }
    if (fm && fm[2] && req.method() === 'PUT') {
      files.set(`${fm[1]}/${decodeURIComponent(fm[2])}`, req.postDataBuffer());
      return json(200, { ok: true });
    }
    if (fm && fm[2] && req.method() === 'DELETE') {
      files.delete(`${fm[1]}/${decodeURIComponent(fm[2])}`);
      return json(200, { ok: true });
    }
    return json(404, {});
  });
  return { drawings, files, calls };
}

const house = () => ({ body: fs.readFileSync(FIXTURE), fileName: 'TIMBERHOUSE.draft' });

async function viewer(p, query = '') {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto(`/viewer/index.html?painter=plain${query}`);
  await p.waitForSelector('body[data-ready="1"]');
  return errors;
}

test('a customer on the link sees FILES, lists the folder and downloads from it, with nothing to upload', async ({ page: p }) => {
  const { calls } = await standInWorker(p, {
    drawings: { timberhouse: house() },
    files: { 'timberhouse/PLANS SET.zip': Buffer.from('PK\u0003\u0004plans') },
  });
  const errors = await viewer(p, '&project=timberhouse');
  await p.waitForFunction(() => document.body.dataset.project === 'timberhouse');
  await expect(p.locator('#files-open')).toBeVisible();
  await p.locator('#files-open').click();
  const panel = p.locator('#files');
  await expect(panel.locator('tr[data-file="PLANS SET.zip"]')).toBeVisible();
  await expect(panel.locator('tr[data-file="drawing"]')).toContainText('TIMBERHOUSE.draft');
  await expect(p.locator('#files-title')).toHaveText('TIMBERHOUSE · FILES');
  // The zip is a plain link to the store, which hands it out as a download.
  expect(await panel.locator('tr[data-file="PLANS SET.zip"] a').getAttribute('href'))
    .toBe(`${API}/f/timberhouse/PLANS%20SET.zip`);
  // The drawing comes down as a file of its own name.
  const [dl] = await Promise.all([
    p.waitForEvent('download'),
    panel.locator('tr[data-file="drawing"] button').click(),
  ]);
  expect(dl.suggestedFilename()).toBe('TIMBERHOUSE.draft');
  // No way in for the customer: no upload, no PROJECTS, no password sent.
  await expect(panel.locator('input[type="file"]')).toHaveCount(0);
  await expect(p.locator('#projects-open')).toBeHidden();
  expect(calls.every(c => c.method === 'GET' && !c.auth)).toBe(true);
  expect(errors).toEqual([]);
});

test('a house opened from this computer has no FILES button', async ({ page: p }) => {
  await standInWorker(p);
  await viewer(p);
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 100);
  await expect(p.locator('#files-open')).toBeHidden();
});

test('jb adds files to a house\'s folder from PROJECTS and takes one out, password and all', async ({ page: p }) => {
  const { files, calls } = await standInWorker(p, { drawings: { timberhouse: house() } });
  await viewer(p);
  await p.evaluate(pw => {
    localStorage.setItem('draft.notepad', '3DBONES');
    localStorage.setItem('draft-viewer-projects-key', pw);
  }, PASSWORD);
  await p.reload();
  await p.waitForSelector('body[data-ready="1"]');
  await p.locator('#projects-open').click();
  const row = p.locator('#projects-list tr[data-project="timberhouse"]');
  await row.locator('button', { hasText: 'FILES' }).click();
  await expect(p.locator('#projects-folder')).toBeVisible();
  await expect(p.locator('#projects-folder-title')).toHaveText('TIMBERHOUSE FOLDER');
  await p.setInputFiles('#projects-folder-file', [
    { name: 'Permit drawings.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 permit') },
    { name: 'lot photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff]) },
  ]);
  await p.waitForFunction(() => document.body.dataset.folderFiles === 'Permit drawings.pdf,lot photo.jpg'
    || document.body.dataset.folderFiles === 'lot photo.jpg,Permit drawings.pdf');
  expect([...files.keys()].sort()).toEqual(['timberhouse/Permit drawings.pdf', 'timberhouse/lot photo.jpg']);
  expect(calls.filter(c => c.method === 'PUT').every(c => c.auth)).toBe(true);
  await expect(p.locator('#projects-said')).toContainText('2 files added to timberhouse');
  // DELETE asks twice.
  const del = p.locator('#projects-folder-list tr[data-file="lot photo.jpg"] button');
  await del.click();
  await expect(del).toHaveText('SURE?');
  expect(files.has('timberhouse/lot photo.jpg')).toBe(true);
  await del.click();
  await p.waitForFunction(() => document.body.dataset.folderFiles === 'Permit drawings.pdf');
  expect(files.has('timberhouse/lot photo.jpg')).toBe(false);
});
