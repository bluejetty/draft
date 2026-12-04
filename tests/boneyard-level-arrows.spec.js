// THE BONE AND THE LEVEL ARROWS ON WIREFRAME (jb, 4 Dec 2026): "in the
// WIREFRAME area can we add the bone and the 2 arrows to go up and down level
// on each side. might have to move LOCKED LEVEL button to right side of it".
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

async function bungalow(page) {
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
const pickedName = page => page.locator('[data-bone-level][aria-pressed="true"]').getAttribute('data-bone-level');
const rail = page => page.locator('[data-bone-level]').evaluateAll(bs => bs.map(b => b.dataset.boneLevel));

test('UP, the bone, DOWN in the middle of the foot; UP climbs the rail, DOWN comes back, greyed at the ends', async ({ page }) => {
  await bungalow(page);
  const up = page.locator('#trio-up');
  const down = page.locator('#trio-down');
  const bone = page.locator('#dt-trio #bone');
  await expect(up).toBeVisible();
  await expect(down).toBeVisible();
  await expect(bone).toBeVisible();
  const u = await up.boundingBox(); const b = await bone.boundingBox(); const d = await down.boundingBox();
  expect(u.x + u.width).toBeLessThanOrEqual(b.x + 1);
  expect(b.x + b.width).toBeLessThanOrEqual(d.x + 1);
  const names = await rail(page);
  const start = names.indexOf(await pickedName(page));
  expect(start).toBeGreaterThanOrEqual(0);
  // Down to the bottom of the rail (FOUNDATION).
  for (let i = start; i > 0; i -= 1) await down.click();
  expect(await pickedName(page)).toBe(names[0]);
  await expect(down).toBeDisabled();
  // Up a step at a time to the top.
  for (let i = 1; i < names.length; i += 1) {
    await up.click();
    expect(await pickedName(page)).toBe(names[i]);
  }
  await expect(up).toBeDisabled();
  await expect(down).toBeEnabled();
});

test('LEVEL LOCK stands right of the trio and still toggles; the verbs stay left of it', async ({ page }) => {
  await bungalow(page);
  const lock = page.locator('#dt-verbs-right #beam-lock');
  await expect(lock).toBeVisible();
  const trio = await page.locator('#dt-trio').boundingBox();
  const l = await lock.boundingBox();
  expect(l.x).toBeGreaterThan(trio.x + trio.width);
  const sheets = await page.locator('#sheet-row').boundingBox();
  expect(l.x + l.width).toBeLessThan(sheets.x);
  for (const id of ['#undo', '#break', '#beam-add', '#column-add', '#beam-delete']) {
    const v = await page.locator(`#dt-verbs ${id}`).boundingBox();
    expect(v.x + v.width, `${id} left of the trio`).toBeLessThan(trio.x);
  }
  await lock.click();
  await expect(lock).toHaveText('LEVEL UNLOCK');
  await lock.click();
  await expect(lock).toHaveText('LEVEL LOCK');
});

test('the bone shows the wallet count', async ({ page }) => {
  await bungalow(page);
  await expect(page.locator('#bone-balance')).not.toBeEmpty();
});
