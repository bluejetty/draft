// THE SUITE PLANNER'S NOTEPAD AND ONLINE LINK (jb, 18 Dec 2026).
//
// "can we add a notepad like on the rough3d and allow me to put in a password
// so i can save the NORTH file online and i can just give shawn a link that
// he can open and the file will already be saved for him... and then he can
// save it to his computer or change it and save that one to his computer".
//
// The online folder is the projects Worker (workers/projects/worker.mjs),
// stood in for here by a route that keeps what is PUT and hands it back.
const { test, expect } = require('@playwright/test');
const { buildCompiled } = require('../proto/suite-planner-fixture.js');

const API = 'https://roughdrafter-projects.bluejetty.workers.dev';
const PASSWORD = 'right-one';

// A stand-in folder: PUT needs the password, GET hands anyone the drawing.
async function folder(page, seed = {}) {
  const store = { ...seed };
  const calls = [];
  await page.route(`${API}/**`, async route => {
    const req = route.request();
    const name = decodeURIComponent(new URL(req.url()).pathname.replace(/^\/p\//, ''));
    calls.push({ method: req.method(), name, auth: req.headers().authorization || '', file: req.headers()['x-file-name'] || '' });
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'X-File-Name' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...cors, 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET, PUT' } });
    if (req.method() === 'PUT') {
      if (req.headers().authorization !== `Bearer ${PASSWORD}`) return route.fulfill({ status: 401, headers: cors, body: '{"error":"Wrong password. Wait 25 seconds before the next try.","waitSeconds":25}' });
      store[name] = { body: req.postData(), file: req.headers()['x-file-name'] };
      return route.fulfill({ status: 200, headers: cors, body: '{"ok":true}' });
    }
    if (!store[name]) return route.fulfill({ status: 404, headers: cors, body: `{"error":"No project called ${name}."}` });
    return route.fulfill({ status: 200, headers: { ...cors, 'X-File-Name': store[name].file || `${name}.draft`, 'Content-Type': 'application/json' }, body: store[name].body });
  });
  return { store, calls };
}

async function openPlanner(page, query = '') {
  await page.addInitScript(() => { delete window.showSaveFilePicker; });
  await page.goto(`/suites/${query}`);
  await page.waitForFunction(() => document.body.dataset.plannerRecalled === '1');
}
async function openFile(page, drawing, name = 'COMPILEDPLAN.draft') {
  await page.setInputFiles('#file', { name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(drawing)) });
  await page.waitForFunction(() => document.body.dataset.plannerLoaded === '1');
}
const typeOnPad = async (page, text) => {
  await page.locator('#pad-tab').click();
  await expect(page.locator('#pad')).toBeVisible();
  await page.locator('#pad-text').fill(text);
};

test('the NOTEPAD opens; 3DBONES on page 1 shows ONLINE, and taking it off hides it', async ({ page }) => {
  await folder(page);
  await openPlanner(page);
  await expect(page.locator('#online')).toBeHidden();
  await typeOnPad(page, 'north point notes\n3DBONES');
  await expect(page.locator('#online')).toBeVisible();
  // The CALC tab is the drafter's calculator.
  await page.locator('[data-pad-tab="calc"]').click();
  await page.locator('#calc-line').fill("10' + 2'6\"");
  await expect(page.locator('[data-calc-answer]')).toContainText("12'");
  await page.locator('[data-pad-tab="notes"]').click();
  await page.locator('#pad-text').fill('north point notes');
  await expect(page.locator('#online')).toBeHidden();
});

test('SAVE ONLINE: a wrong password is refused; the right one saves the plan and gives the link', async ({ page }) => {
  const f = await folder(page);
  await openPlanner(page);
  await typeOnPad(page, '3DBONES');
  await page.locator('#pad-close').click();
  await openFile(page, buildCompiled());
  await page.locator('#online').click();
  await expect(page.locator('#online-name')).toHaveValue('compiledplan');
  await page.locator('#online-name').fill('north-point');
  await page.locator('#online-pw').fill('wrong');
  await page.locator('#online-save').click();
  await expect(page.locator('#online-said')).toContainText('password was not right. Wait 25 seconds before the next try');
  await expect(page.locator('#online-link')).toBeHidden();
  await page.locator('#online-pw').fill(PASSWORD);
  await page.locator('#online-save').click();
  await expect(page.locator('#online-link')).toBeVisible();
  await expect(page.locator('#online-link span')).toHaveText(/\/suites\/\?p=north-point$/);
  expect(JSON.parse(f.store['north-point'].body)).toEqual(buildCompiled());
  expect(f.store['north-point'].file).toBe('COMPILEDPLAN.DRAFT');
  // Remembered: the next save does not ask.
  expect(await page.evaluate(() => localStorage.getItem('draft-viewer-projects-key'))).toBe(PASSWORD);
  await page.locator('#online').click();
  await page.locator('#online').click();
  await expect(page.locator('#online-pw-row')).toBeHidden();
  await expect(page.locator('#online-name')).toHaveValue('north-point');
});

test('the link opens the plan for anyone, no password; changes stay his through a reload; CLOSE then the link gets the latest', async ({ page }) => {
  const f = await folder(page, { 'north-point': { body: JSON.stringify(buildCompiled()), file: 'COMPILEDPLAN.DRAFT' } });
  await openPlanner(page, '?p=north-point');
  await page.waitForFunction(() => document.body.dataset.plannerLoaded === '1');
  await expect(page.locator('#file-name')).toHaveText('COMPILEDPLAN.DRAFT');
  await expect(page.locator('#buildings li')).toHaveCount(2);
  await expect(page.locator('#status')).toContainText("opened from your drafter's link");
  expect(f.calls.filter(c => c.method === 'GET').every(c => c.auth === '')).toBe(true);
  // He changes something (deletes a suite), and reloads the link: kept.
  await page.evaluate(() => { const P = window.DraftSuitePlanner; P.pick(['h1']); });
  await page.evaluate(() => { const P = window.DraftSuitePlanner; P.pick(['P2/h2']); });
  await page.keyboard.press('Delete');
  await page.waitForFunction(() => document.body.dataset.plannerRemembered);
  await page.waitForTimeout(400);
  const inner = () => page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[1].source.holograms.length);
  expect(await inner()).toBe(5);
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.plannerLoaded === '1');
  expect(await inner()).toBe(5);
  await expect(page.locator('#status')).toContainText('your changes from last time are kept');
  // SAVE .DRAFT gives him his own file.
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  expect(download.suggestedFilename()).toBe('COMPILEDPLAN.draft');
  // CLOSE: the page without the link, empty.
  page.once('dialog', d => d.accept());
  await Promise.all([page.waitForURL(/\/suites\/$/), page.locator('#close').click()]);
  await page.waitForFunction(() => document.body.dataset.plannerRecalled === '1');
  await expect(page.locator('.floor')).toHaveCount(0);
  // The link again: the drafter's copy, whole.
  await page.goto('/suites/?p=north-point');
  await page.waitForFunction(() => document.body.dataset.plannerLoaded === '1');
  expect(await inner()).toBe(6);
});

test('a link to nothing says so plainly', async ({ page }) => {
  await folder(page);
  await openPlanner(page, '?p=no-such-plan');
  await expect(page.locator('#status')).toContainText('no plan online called no-such-plan');
  await expect(page.locator('#status')).toHaveClass(/warn/);
});
