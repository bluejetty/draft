// PLEASE WAIT (jb, 26 Dec 2026, opening a 29-suite building in ROUGH 3D): "we
// should make a popup when they load a plan ... so they realize that it will
// be coming soon and don't close it out". It is up from the ask until the
// house is on the screen, or until the page says what went wrong.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-movie-2storey-garage.draft');
const API = 'https://roughdrafter-projects.bluejetty.workers.dev';
const wait = page => page.locator('#loading');
const hint = page => page.locator('#drop-hint');
const loaded = page => expect(page.locator('body')).toHaveAttribute('data-loaded', /^[1-9]/);

// Notes, when each house is built, whether the message was already painted.
const watchBuild = page => page.evaluate(() => {
  window.__built = [];
  let frames = 0;
  const tick = () => { frames = document.body.dataset.loading ? frames + 1 : 0; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const mesh = window.DraftHouseMesh;
  window.DraftHouseMesh = { ...mesh, build: (...a) => { window.__built.push(frames > 0 && !!document.body.dataset.loading); return mesh.build(...a); } };
});

test('from the drafter: up at once, while the drawing comes and is built, then gone', async ({ page, context }) => {
  await page.goto('/404.html');
  const popup = context.waitForEvent('page');
  await page.evaluate(() => {
    window.addEventListener('message', e => { if (e.data.type === 'draft-viewer-ready') window.__viewer = e.source; });
    window.open('/viewer/index.html?from=drafter', '_blank');
  });
  const viewer = await popup;
  await expect(wait(viewer)).toBeVisible();
  await expect(wait(viewer)).toHaveText('Please wait, the plan is loading...');
  await expect(hint(viewer), 'not asking for a file that is on its way').toBeHidden();
  await page.waitForFunction(() => window.__viewer);
  await watchBuild(viewer);
  await page.evaluate(drawing => window.__viewer.postMessage({ type: 'draft-viewer-drawing', drawing, name: 'x.draft' }, location.origin), JSON.parse(fs.readFileSync(FIXTURE, 'utf8')));
  await loaded(viewer);
  await expect(wait(viewer)).toBeHidden();
  await expect(hint(viewer)).toBeHidden();
  expect(await viewer.evaluate(() => window.__built), 'painted before the page went quiet to build').toEqual([true]);
});

test('up before the page\'s own scripts have come', async ({ page }) => {
  let go;
  const held = new Promise(done => { go = done; });
  await page.route('**/viewer/viewer.js*', async route => { await held; await route.continue(); });
  await page.route(`${API}/**`, route => route.abort());
  await page.goto('/viewer/index.html?project=smith-house', { waitUntil: 'commit' });
  await expect(wait(page)).toBeVisible();
  go();
  await expect(page.locator('#status')).toContainText('Could not reach');
  await expect(wait(page), 'and not over a plan that is never coming').toBeHidden();
  await expect(hint(page)).toBeVisible();
});

test('a project link: until the house is there, or the page says why not', async ({ page }) => {
  let go;
  const held = new Promise(done => { go = done; });
  await page.route(`${API}/**`, async route => {
    await held;
    const there = route.request().url().endsWith('/smith-house');
    await route.fulfill({ status: there ? 200 : 404, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: there ? fs.readFileSync(FIXTURE, 'utf8') : '{}' });
  });
  await page.goto('/viewer/index.html?project=smith-house');
  await expect(page.locator('body')).toHaveAttribute('data-project', 'loading');
  await expect(wait(page)).toBeVisible();
  go();
  await loaded(page);
  await expect(wait(page)).toBeHidden();
  await page.goto('/viewer/index.html?project=nobody');
  await expect(page.locator('#status')).toContainText('no project called nobody');
  await expect(wait(page)).toBeHidden();
  await page.goto('/viewer/index.html?project=!!');
  await expect(page.locator('#status')).toContainText('not a project name');
  await expect(wait(page)).toBeHidden();
});

test('an empty page asks for a file; a picked one says to wait; a bad one does not hang', async ({ page }) => {
  await page.goto('/viewer/index.html');
  await expect(page.locator('body')).toHaveAttribute('data-ready', '1');
  await expect(hint(page)).toHaveText('Open .draft file, or drop .draft into display area');
  await expect(hint(page)).toBeVisible();
  await expect(wait(page)).toBeHidden();
  await watchBuild(page);
  const open = text => page.evaluate(body => window.DraftViewer.openFile(new File([body], 'x.draft')).then(() => null), text);
  await open('not a drawing');
  await expect(page.locator('#status')).toContainText('Could not open');
  await expect(wait(page)).toBeHidden();
  await open(fs.readFileSync(FIXTURE, 'utf8'));
  await loaded(page);
  await expect(wait(page)).toBeHidden();
  expect(await page.evaluate(() => window.__built)).toEqual([true]);
});

test('a .draft dropped on the display area opens', async ({ page }) => {
  await page.goto('/viewer/index.html');
  await expect(page.locator('body')).toHaveAttribute('data-ready', '1');
  const data = await page.evaluateHandle(body => {
    const d = new DataTransfer();
    d.items.add(new File([body], 'x.draft'));
    return d;
  }, fs.readFileSync(FIXTURE, 'utf8'));
  // On the words themselves, where a person would let go.
  const box = await hint(page).locator('p').boundingBox();
  const under = await page.evaluateHandle(([x, y]) => document.elementFromPoint(x, y), [box.x + box.width / 2, box.y + box.height / 2]);
  await under.dispatchEvent('drop', { dataTransfer: data });
  await loaded(page);
  await expect(hint(page)).toBeHidden();
});

test('the drafter tab is gone: no waiting for it', async ({ page }) => {
  await page.goto('/viewer/index.html?from=drafter');
  await expect(page.locator('#status')).toContainText('is gone');
  await expect(wait(page)).toBeHidden();
});

test('a very long wait says what to do', async ({ page }) => {
  await page.clock.install();
  await page.route(`${API}/**`, () => {});
  await page.goto('/viewer/index.html?project=smith-house');
  await expect(page.locator('body')).toHaveAttribute('data-project', 'loading');
  await page.clock.fastForward(46000);
  await expect(wait(page)).toContainText('close this tab and open the plan again');
});
