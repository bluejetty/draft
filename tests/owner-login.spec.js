// THE OWNER SIGNED IN NEEDS NO CODES ON THE NOTES PAD (jb, 27 Dec 2026: "i
// guess i don't need those passwords anymore now with the logins"). ONLINE,
// BINDER and PROJECTS show, and customer copies are sealed with a key from the
// accounts server that is typed nowhere.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const accountsServer = require('./accounts-server');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');
const WALLS = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).walls.length;

let at;
test.beforeEach(async ({ context, baseURL }) => {
  at = await accountsServer(context, baseURL);
  at.env.ADMIN_EMAIL = 'owner@example.ca';
});
test.afterEach(() => at.close());

const signIn = async (page, email) => {
  await page.goto('/ACCOUNT.html');
  await page.evaluate(e => DraftAccount.askLink(e), email);
  await page.evaluate(async token => { await DraftAccount.enter(token); await DraftAccount.sync(); }, at.link().split('#link=')[1]);
};
const openViewer = async page => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
};

test('the owner sees ONLINE, BINDER and PROJECTS with nothing on the pad; signed out they go', async ({ page }) => {
  await signIn(page, 'owner@example.ca');
  await openViewer(page);
  await expect(page.locator('#projects-open')).toBeVisible();
  await page.goto('/suites/index.html');
  await expect(page.locator('#online')).toBeVisible();
  await expect(page.locator('#binder')).toBeVisible();
  await page.goto('/MODEL.html');
  await expect(page.locator('#file-online')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('draft.notepad') || '')).not.toMatch(/BONES/);
  await page.evaluate(() => DraftAccount.signOut());
  await expect(page.locator('#file-online')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('draft-account-owner'))).toBeNull();
  await page.goto('/suites/index.html');
  await expect(page.locator('#online')).toBeHidden();
});

test('anyone else signed in sees none of it', async ({ page }) => {
  await signIn(page, 'pat@example.ca');
  await openViewer(page);
  await expect(page.locator('#projects-open')).toBeHidden();
  await expect(page.locator('#lock-save')).toBeHidden();
  expect(await page.evaluate(() => [DraftAccount.owner(), DraftAccount.lockCodes()])).toEqual([false, []]);
  expect(at.calls).not.toContain('POST /admin/lock');
});

test('a customer copy is sealed with the owner\'s key: it opens for the owner only', async ({ page }) => {
  await signIn(page, 'owner@example.ca');
  await openViewer(page);
  await page.setInputFiles('#file', FIXTURE);
  await page.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  await expect(page.locator('#lock-save')).toBeVisible();
  const text = await page.evaluate(async () => {
    DraftProfileManager.saveActive(DraftProfileManager.createPackage('settings', null, { model: { drafter: { name: 'T', email: 'drafter@example.com' } } }));
    return DraftViewer.lockedText();
  });
  const key = await page.evaluate(() => DraftAccount.lockCodes()[0]);
  expect(text).not.toContain(key);
  const opens = () => page.evaluate(async t => {
    const got = await DraftLockedCopy.read(t);
    return got.drawing ? got.drawing.walls.length : 0;
  }, text);
  expect(await opens()).toBe(WALLS);
  // An older copy, sealed with a code typed on the pad, still opens too.
  const old = await page.evaluate(async t => {
    const saved = await DraftLockedCopy.unlockWithPad(JSON.parse(t));
    const text = await DraftLockedCopy.lock({ saved, built: {}, code: 'OLD-PAD-CODE' });
    localStorage.setItem('draft.notepad', 'w 12\nold-pad-code');
    return (await DraftLockedCopy.read(text)).drawing.walls.length;
  }, text);
  expect(old).toBe(WALLS);
  await page.evaluate(() => { localStorage.removeItem('draft.notepad'); return DraftAccount.signOut(); });
  await expect(page.locator('#lock-save')).toBeHidden();
  expect(await opens()).toBe(0);
});

test('no internet: the owner still has the buttons and the key', async ({ page }) => {
  await signIn(page, 'owner@example.ca');
  at.up = false;
  await openViewer(page);
  await expect(page.locator('#projects-open')).toBeVisible();
  expect(await page.evaluate(() => DraftAccount.lockCodes().length)).toBe(1);
});
