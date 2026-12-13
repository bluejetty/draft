// THE TOP BAR'S FILE ROW ON SPECIFICATIONS (jb, 13 Dec 2026: "can you make
// the SAVE AS (and other buttons up there) work on the SPECIFICATIONS page
// too don't seem to do anything").
//
// The spec edits live in the drawing (`specs`), so the drawing's own file
// carries them. SAVE AS downloads it (1 bone, as on MODEL), OPEN reads one
// back and the page shows its specs, NEW goes through MODEL's blank and comes
// back here, PRINTSCREEN prints the sheets. Units stay grey: the spec is text.
const { test, expect } = require('@playwright/test');
const fs = require('fs');

const BUCKET = 'model-drawing';
const stored = page => page.evaluate(async bucket => {
  const file = await window.SharedFileStore.loadSharedFile(bucket);
  return file ? JSON.parse(await file.text()) : null;
}, BUCKET);
const bones = (page, n) => page.evaluate(n => localStorage.setItem('draft-bone-wallet',
  JSON.stringify({ balance: n, lastDripAt: Date.now(), createdAt: Date.now() })), n);
const balance = page => page.evaluate(() => window.DraftBoneWallet.read().balance);

const openSpecs = async page => {
  await page.goto('/SPECS.html');
  await expect(page.locator('body')).toHaveAttribute('data-specs-ready', '1');
};
const seed = async (page, drawing) => {
  await page.goto('/SPECS.html');
  await page.evaluate(async ({ bucket, f }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f: drawing });
  await openSpecs(page);
};
const HOUSE = (name, specs) => ({ version: 1, board: 'drafting', planTurn: 0, buildType: 'bungalow',
  projectInfo: { name },
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 2,
  walls: [
  { id: 'w1', levelId: 3, view: 'plan', start: { x: 0, z: 0 }, end: { x: 20, z: 0 }, baseHeight: 0, topHeight: 8, thickness: 0.5 },
], ...(specs ? { specs } : {}) });

test('NEW, OPEN, SAVE, SAVE AS, the extension and PRINTSCREEN are live on SPECS; METRIC stays grey', async ({ page }) => {
  await openSpecs(page);
  for (const id of ['#file-new', '#file-open', '#save', '#file-save-as', '#file-ext', '#printscreen']) {
    await expect(page.locator(id), id).toBeEnabled();
  }
  await expect(page.locator('#units-corner button[data-units="metric"]')).toBeDisabled();
});

test('SAVE AS carries the spec edit -- even one typed and not yet saved -- and costs 1 bone', async ({ page }) => {
  await seed(page, HOUSE('HOUSE A'));
  await bones(page, 4);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-specs-ready', '1');
  await page.locator('[data-toc-row="2-B"]').click();
  // Typed in the side box, SAVE TEXT not pressed.
  await page.locator('[data-section-body]').fill('SUMP PIT LID BOLTED DOWN');
  await page.locator('#file-save-as').click();
  const card = page.locator('[data-frow-saveas]');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Costs 1 bone (you have 4)');
  await expect(page.locator('[data-frow-saveas-name]')).toHaveValue(/\.draft$/);
  await page.locator('[data-frow-saveas-name]').fill('my specs');
  const download = page.waitForEvent('download');
  await page.locator('[data-frow-saveas-go]').click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('my specs.draft');
  const copy = JSON.parse(fs.readFileSync(await file.path(), 'utf8'));
  expect(copy.walls).toHaveLength(1);
  expect(copy.specs.sections.find(s => s.id === '2-B').body).toBe('SUMP PIT LID BOLTED DOWN');
  await expect(card).toBeHidden();
  await expect.poll(() => balance(page)).toBe(3);
});

test('SAVE AS at 0 bones is refused and downloads nothing', async ({ page }) => {
  await openSpecs(page);
  await bones(page, 0);
  let downloads = 0;
  page.on('download', () => { downloads += 1; });
  await page.locator('#file-save-as').click();
  await expect(page.locator('[data-frow-saveas-toll]')).toContainText('you have 0');
  await page.locator('[data-frow-saveas-go]').click();
  await expect(page.locator('[data-frow-saveas]')).toBeVisible();
  await page.locator('[data-frow-saveas-cancel]').click();
  await page.waitForTimeout(300);
  expect(downloads).toBe(0);
});

test('SAVE writes a typed edit into the drawing and says so', async ({ page }) => {
  await seed(page, HOUSE('HOUSE A'));
  await page.locator('[data-toc-row="2-B"]').click();
  await page.locator('[data-section-body]').fill('TYPED THEN SAVE');
  await page.locator('#save').click();
  await expect(page.locator('#status')).toContainText('Saved with the drawing');
  const d = await stored(page);
  expect(d.specs.sections.find(s => s.id === '2-B').body).toBe('TYPED THEN SAVE');
  expect(d.walls).toHaveLength(1);
});

test('OPEN asks first, then reads a drawing in and shows its specs', async ({ page }) => {
  await seed(page, HOUSE('HOUSE A'));
  await page.locator('#file-open').click();
  const ask = page.locator('[data-frow-ask]');
  await expect(ask).toBeVisible();
  await expect(ask.locator('[data-frow-ask-title]')).toHaveText('Open a drawing');
  const other = HOUSE('HOUSE B', { sections: [{ id: '2-B', body: 'FROM THE OTHER FILE' }] });
  const chooser = page.waitForEvent('filechooser');
  await ask.locator('[data-frow-ask-discard]').click();
  const reloaded = page.waitForEvent('load');
  await (await chooser).setFiles({ name: 'other.draft', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(other)) });
  await reloaded;
  await expect(page.locator('body')).toHaveAttribute('data-specs-ready', '1');
  await expect.poll(async () => (await stored(page))?.projectInfo?.name).toBe('HOUSE B');
  await expect(page.locator('.sheets')).toContainText('FROM THE OTHER FILE');
});

test('NEW goes through MODEL\'s blank and comes back to SPECS', async ({ page }) => {
  await seed(page, HOUSE('HOUSE A', { sections: [{ id: '2-B', body: 'OLD JOB' }] }));
  await page.locator('#file-new').click();
  const ask = page.locator('[data-frow-ask]');
  await expect(ask.locator('[data-frow-ask-title]')).toHaveText('New drawing');
  await ask.locator('[data-frow-ask-discard]').click();
  await page.waitForURL(/MODEL\.html/, { timeout: 10000 });
  await page.waitForURL(/SPECS\.html$/, { timeout: 20000 });
  await expect(page.locator('body')).toHaveAttribute('data-specs-ready', '1');
  const d = await stored(page);
  expect(d.walls || []).toHaveLength(0);
  expect((d.specs?.sections || []).find(s => s.id === '2-B')).toBeUndefined();
});

test('PRINTSCREEN prints the sheets, and the bars stay off the paper', async ({ page }) => {
  await openSpecs(page);
  await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed += 1; }; });
  await page.locator('#printscreen').click();
  await expect.poll(() => page.evaluate(() => window.__printed)).toBe(1);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#strip')).toBeHidden();
  await expect(page.locator('#house-strip')).toBeHidden();
});
