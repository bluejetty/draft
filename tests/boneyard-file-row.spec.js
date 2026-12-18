// SAVE AS IN THE WIREFRAME (jb, 18 Dec 2026: "can we allow the user to SAVE
// AS in the wireframe too"). The WIREFRAME page (BONEYARD.html) writes every
// change into the drawing as it is made; its top bar's file row now works as
// SPECS' does (file-row.js): SAVE AS downloads the drawing with the change
// just made, under a name the drafter picks.
const fs = require('fs');
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const empty = () => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
});
async function wireframeWithBungalow(page) {
  await h.openEditor(page, { drawing: empty(), bucket: BUCKET, url: '/MODEL.html', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await h.openDriveThru(page);
  await page.locator('#dt-tiles [data-build-family="bungalow"]').click();
  await page.locator('#dt-tiles [data-build-entry="bungalow"]').click();
  await page.locator('#dt-bone').click();
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await page.locator('#save').click();
  await h.waitForSaved(page);
  await page.goto('/BONEYARD.html');
  await expect(page.locator('body')).toHaveAttribute('data-boneyard-ready', '1', { timeout: 10000 });
}
async function tapWorld(page, x, z) {
  const canvas = page.locator('#bones2d');
  const frame = JSON.parse(await canvas.getAttribute('data-frame'));
  const box = await canvas.boundingBox();
  await page.mouse.click(box.x + frame.ox + x * frame.s, box.y + frame.oy + z * frame.s);
}
const plenty = page => page.evaluate(() => localStorage.setItem('draft-bone-wallet',
  JSON.stringify({ balance: 9, lastDripAt: Date.now(), createdAt: Date.now() })));

test('NEW, OPEN, SAVE, SAVE AS and the extension are live in the WIREFRAME', async ({ page }) => {
  await wireframeWithBungalow(page);
  for (const id of ['#file-new', '#file-open', '#save', '#file-save-as', '#file-ext']) {
    await expect(page.locator(id), id).toBeEnabled();
  }
});

test('SAVE AS downloads the drawing with the change just made here, under the name typed', async ({ page }) => {
  await wireframeWithBungalow(page);
  await plenty(page);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-boneyard-ready', '1', { timeout: 10000 });
  // Push the back wall out a foot, the change this page makes.
  await page.locator('[data-bone-level="FOUNDATION"]').click();
  await tapWorld(page, 0, -20);
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('body')).toHaveAttribute('data-boneyard-saves', '1', { timeout: 5000 });
  await page.locator('#file-save-as').click();
  const card = page.locator('[data-frow-saveas]');
  await expect(card).toBeVisible();
  await card.locator('[data-frow-saveas-name]').fill('WIREFRAME COPY.draft');
  const [dl] = await Promise.all([page.waitForEvent('download'), card.locator('[data-frow-saveas-go]').click()]);
  expect(dl.suggestedFilename()).toBe('WIREFRAME COPY.draft');
  const d = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  const fdn = d.walls.filter(w => Number(w.levelId) === 1 && w.view === 'foundation');
  expect(Math.min(...fdn.flatMap(w => [w.start.z, w.end.z])), 'the pushed wall is in the file').toBeCloseTo(-21, 4);
});
