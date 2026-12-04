// A LOCKED COPY OPENED IN ROUGH-DRAFTER (jb, 3 Dec 2026: "if i open it in my
// browser with the NOTEPAD CODE ... it will just open it as if unlocked. or
// if they don't have that code in their notepad they won't even see it it
// will just take them to the 3D page when they open that plan").
//
// The locked copy is made the way jb makes one: the 3D page's SAVE .DRAFT,
// with a stand-in code on the pad (its check trusted for that page only).
// MODEL and LAYOUT need no check: the pad lines are tried as the key.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');
const CODE = 'STANDIN-PAD-CODE';
const ORIGINAL = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));

let LOCKED = null;     // the locked copy's path
let FACES = 0;         // faces the 3D page shows for the house

test.beforeAll(async ({ browser }, info) => {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const p = await ctx.newPage();
  await p.addInitScript(code => {
    try { delete window.showSaveFilePicker; } catch (e) { window.showSaveFilePicker = undefined; }
    localStorage.setItem('draft.notepad', code);
  }, CODE);
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  FACES = Number(await p.evaluate(() => document.body.dataset.loaded));
  await p.evaluate(async code => {
    DraftLockedCopy.trust(await DraftLockedCopy.checkOf(code));
    // A drafter email in SETTINGS, so SAVE .DRAFT does not ask for one.
    DraftProfileManager.saveActive(DraftProfileManager.createPackage('settings', null, { model: { drafter: { name: 'TEST DRAFTER', email: 'drafter@example.com' } } }));
    await DraftViewer.showLockSave();
  }, CODE);
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('#lock-save')]);
  LOCKED = info.outputPath(path.basename(FIXTURE));
  await download.saveAs(LOCKED);
  await ctx.close();
});

const wallTotal = page => page.evaluate(() => drawing.walls.length);

test('with the code on the pad it opens as the drawing, no word about a lock', async ({ page }) => {
  await h.openEditor(page);
  await page.evaluate(code => localStorage.setItem('draft.notepad', `w 12\n25BONES\n${code.toLowerCase()}`), CODE);
  const before = await wallTotal(page);
  expect(before).not.toBe(ORIGINAL.walls.length);
  await page.locator('#file-input').setInputFiles(LOCKED);
  await expect.poll(() => wallTotal(page), { timeout: 15000 }).toBe(ORIGINAL.walls.length);
  expect(page.url()).toContain('/MODEL.html');
  await expect(page.locator('#notice')).not.toHaveClass(/show/);
  // What it opened is the drawing that was locked: its walls, one by one.
  const ids = await page.evaluate(() => drawing.walls.map(w => w.id).sort((a, b) => a - b));
  expect(ids).toEqual(ORIGINAL.walls.map(w => w.id).sort((a, b) => a - b));
});

test('without the code it goes straight to the 3D page with the house', async ({ page }) => {
  await h.openEditor(page);
  await page.evaluate(() => localStorage.setItem('draft.notepad', 'w 12\n3DBONES\nnot the code'));
  const walls = await wallTotal(page);
  await page.locator('#file-input').setInputFiles(LOCKED);
  await page.waitForURL(/\/viewer\/index\.html\?from=file/, { timeout: 15000 });
  await page.waitForFunction(() => Number(document.body.dataset.loaded) > 0, null, { timeout: 15000 });
  expect(Number(await page.evaluate(() => document.body.dataset.loaded))).toBe(FACES);
  expect(await page.evaluate(() => DraftViewer.state.name)).toBe(path.basename(FIXTURE));
  expect(await page.locator('body').innerText()).not.toMatch(/lock/i);
  // The hand-off is used once: a reload is just the 3D page.
  expect(await page.evaluate(() => sessionStorage.getItem('draft.viewer.handoff'))).toBeNull();
  // The drafter's own drawing was not touched.
  await page.goto('/MODEL.html');
  await expect(page.locator('#readout')).toContainText(/\S/, { timeout: 10000 });
  expect(await wallTotal(page)).toBe(walls);
});

test('LAYOUT takes a locked copy as another file only with the code', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => !!window.__layoutPage);
  const text = fs.readFileSync(LOCKED, 'utf8');
  const read = pad => page.evaluate(async ([t, padText]) => {
    localStorage.setItem('draft.notepad', padText);
    const got = await window.__layoutPage._readSourceFile(new File([t], 'TIMBER.draft'));
    return got.error ? { error: got.error } : { walls: got.drawing.walls.length };
  }, [text, pad]);
  expect(await read('nothing here')).toEqual({ error: 'TIMBER.draft is not a drawing this page can read.' });
  expect(await read(`notes\n${CODE}`)).toEqual({ walls: ORIGINAL.walls.length });
});
