// THE NUMBERED FINISH LIST (jb, 6 Dec 2026): FINISH 1, FINISH 2 ... each set
// to a library finish and its colour; areas wear a number; change the row and
// every area on it follows. finish-list.js + EXT. FINISH's list and pickers.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const REPRO = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-garage-house.draft'), 'utf8'));

async function open(page, saved = REPRO) {
  await h.suppressEntryCoach(page);
  await page.goto('/EXTFINISH.html');
  await page.waitForFunction(() => !!window.SharedFileStore, null, { timeout: 10000 });
  await page.evaluate(async ({ bucket, saved }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, saved });
  await page.goto('/EXTFINISH.html');
  await page.waitForSelector('#elev-list [data-elev]', { timeout: 10000 });
}
async function pickWall(page) {
  const box = await page.locator('#elev').boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.6);
  await expect(page.locator('#wall-props')).toBeVisible();
}
const stored = page => page.evaluate(async bucket => {
  const at = await window.SharedFileStore.loadSharedFileAt(bucket);
  return JSON.parse(await at.file.text());
}, BUCKET);
const settle = page => page.waitForFunction(() => /Saved/.test(document.getElementById('status')?.textContent || ''),
  null, { timeout: 10000 }).catch(() => {});

test('an old house is numbered on opening, one number per finish, nothing changed', async ({ page }) => {
  await open(page);
  const rows = page.locator('#finish-rows .frow');
  expect(await rows.count()).toBeGreaterThanOrEqual(10);
  await expect(page.locator('#finish-rows .frow[data-no="1"]')).toHaveAttribute('data-spare', 'false');
  // Every area wears a number whose row says what it wears.
  const { rows: list, areas } = await page.evaluate(() => window.__extFinishList());
  expect(areas.length).toBeGreaterThan(0);
  areas.forEach(a => {
    const row = list.find(r => r.no === a.no);
    expect(row && row.finish).toBe(a.finish);
  });
  // One number per look, and none of them spare in between.
  const looks = new Set(areas.map(a => `${a.finish}|${a.color || ''}`));
  expect(list.filter(r => r.finish).length).toBe(looks.size);
  // Opening saves nothing: the stored house is untouched until a change.
  const saved = await stored(page);
  expect(saved.finishList).toBeUndefined();
  await pickWall(page);
  await expect(page.locator('#base-finish')).toHaveValue(/^no:\d+$/);
});

test('changing FINISH 1 changes every wall on it; a NEW NUMBER pick changes one', async ({ page }) => {
  await open(page);
  await pickWall(page);
  const picked = await page.evaluate(() => document.getElementById('base-finish').value);
  const no = Number(picked.slice(3));
  // One wall onto a new number (shake).
  await page.locator('#base-finish').selectOption('shake');
  await expect(page.locator('#base-finish')).toHaveValue(/^no:\d+$/);
  const newNo = Number((await page.locator('#base-finish').inputValue()).slice(3));
  expect(newNo).not.toBe(no);
  await settle(page);
  let saved = await stored(page);
  expect(saved.finishList.find(r => r.no === newNo).finish).toBe('shake');
  const onOld = saved.walls.filter(w => w.finishNo === no).length;
  expect(onOld).toBeGreaterThan(0);
  // The old row to brick: every wall still on it follows, the shake one does not.
  await page.locator(`[data-row-finish="${no}"]`).selectOption('brick');
  await settle(page);
  saved = await stored(page);
  const walls = saved.walls.filter(w => w.finishNo === no);
  expect(walls.length).toBe(onOld);
  walls.forEach(w => expect(w.finish).toBe('brick'));
  expect(saved.walls.filter(w => w.finishNo === newNo).every(w => w.finish === 'shake')).toBe(true);
  // Its colour: every wall on it.
  await page.locator(`[data-row-colour="${no}"]`).evaluate(el => {
    el.value = '#334455'; el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await settle(page);
  saved = await stored(page);
  saved.walls.filter(w => w.finishNo === no).forEach(w => expect(w.finishColor).toBe('#334455'));
  expect(saved.finishList.find(r => r.no === no)).toMatchObject({ finish: 'brick', color: '#334455' });
  // UNDO puts the colour back.
  await page.locator('#ef-undo').click();
  await settle(page);
  saved = await stored(page);
  expect(saved.finishList.find(r => r.no === no).color).toBeUndefined();
});

test('a band laid on a number follows its row; + ADD makes a spare', async ({ page }) => {
  await open(page);
  await pickWall(page);
  await page.locator('#band-finish').selectOption('ledgestone');
  await page.locator('#band-add').click();
  await expect(page.locator('#band-list .band')).toHaveCount(1);
  await expect(page.locator('#band-list .band .what')).toContainText(/FINISH \d+ · Ledgestone/);
  await settle(page);
  let saved = await stored(page);
  const band = saved.walls.flatMap(w => w.finishBands || [])[0];
  expect(band.finishNo).toBeTruthy();
  await page.locator(`[data-row-finish="${band.finishNo}"]`).selectOption('brick');
  await settle(page);
  saved = await stored(page);
  expect(saved.walls.flatMap(w => w.finishBands || [])[0]).toMatchObject({ finishId: 'brick', finishNo: band.finishNo });
  const before = await page.locator('#finish-rows .frow').count();
  await page.locator('#finish-add').click();
  await expect(page.locator('#finish-rows .frow')).toHaveCount(before + 1);
});
