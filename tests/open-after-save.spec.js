// OPEN RIGHT AFTER SAVING TO THE COMPUTER DOES NOT ASK TO SAVE (jb, 26 Dec 2026:
// "directly after a guy saves, and then he presses OPEN, can we bypass the
// 'save just in case' window , since he just saved it last action? it seems
// like a confusing thing"). LAYOUT, SPECS and WIREFRAME asked every time.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const BUCKET = 'model-drawing';
const HOUSE = { version: 1, board: 'drafting', planTurn: 0, buildType: 'bungalow', projectInfo: { name: 'HOUSE A' },
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 2, layout: { auto: true },
  walls: [{ id: 'w1', levelId: 3, view: 'plan', start: { x: 0, z: 0 }, end: { x: 20, z: 0 }, baseHeight: 0, topHeight: 8, thickness: 0.5 }] };
const PAGES = {
  LAYOUT: { url: '/LAYOUT.html', ready: () => document.body.dataset.layoutReady === '1', ask: '#lay-new-scrim', cancel: '[data-new-cancel]', keep: '[data-new-save]',
    go: '[data-lay-saveas-go]' },
  SPECS: { url: '/SPECS.html', ready: () => document.body.dataset.specsReady === '1', ask: '[data-frow-ask]', cancel: '[data-frow-ask-cancel]', keep: '[data-frow-ask-save]',
    go: '[data-frow-saveas-go]' },
};
const open = async (page, P) => { await page.goto(P.url); await page.waitForFunction(P.ready); await expect(page.locator('#file-open')).toBeEnabled(); };
const seed = async (page, P) => {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, f }) => {
    localStorage.setItem('draft-bone-wallet', JSON.stringify({ balance: 20, lastDripAt: Date.now(), createdAt: Date.now() }));
    await window.SharedFileStore.saveSharedFile(new File([JSON.stringify(f)], 'd.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f: HOUSE });
  await open(page, P);
};
const saveAs = async (page, P) => {
  await page.locator('#file-save-as').click();
  const file = page.waitForEvent('download');
  await page.locator(P.go).click();
  await file;
  await page.locator('[data-backup-email]').getByRole('button', { name: /no thanks|not now|close|skip|no/i }).first().click();   // the email offer
};
// Pressed, and what came up: the file picker, or the question.
const pressOpen = async (page, P) => {
  const picker = page.waitForEvent('filechooser', { timeout: 8000 }).then(c => ({ picker: c }), () => null);
  const asked = page.locator(P.ask).waitFor({ state: 'visible', timeout: 8000 }).then(() => ({ asked: true }), () => null);
  await page.locator('#file-open').click();
  return Promise.race([picker, asked]);
};
const change = page => page.evaluate(async bucket => {
  const d = JSON.parse(await (await window.SharedFileStore.loadSharedFile(bucket)).text());
  d.walls[0].end.x = 21;   // the same length of text, one figure different
  await window.SharedFileStore.saveSharedFile(new File([JSON.stringify(d)], 'd.json', { type: 'application/json' }), bucket);
}, BUCKET);

for (const [name, P] of Object.entries(PAGES)) {
  test(`${name}: OPEN after SAVE AS goes straight to the file picker; one change and it asks again`, async ({ page }) => {
    await seed(page, P);
    expect((await pressOpen(page, P)).asked, 'never saved to the computer').toBe(true);
    await page.locator(`${P.ask} ${P.cancel}`).click();
    await saveAs(page, P);
    expect((await pressOpen(page, P)).picker, 'just saved').toBeTruthy();
    await expect(page.locator(P.ask)).toBeHidden();
    await change(page);
    expect((await pressOpen(page, P)).asked).toBe(true);
  });

  test(`${name}: a plain SAVE is in this browser only, so OPEN still asks and says so`, async ({ page }) => {
    await seed(page, P);
    await page.locator('#save').click();
    expect((await pressOpen(page, P)).asked).toBe(true);
    await expect(page.locator(P.ask)).toContainText('SAVE keeps this drawing');
    await expect(page.locator(P.ask)).toContainText('in this browser only');
    // SAVE CURRENT on the card is a copy on the computer too.
    const picker = page.waitForEvent('filechooser');
    const file = page.waitForEvent('download');
    await page.locator(`${P.ask} ${P.keep}`).click();
    await file; await picker;
    expect((await pressOpen(page, P)).picker, 'the card just saved it').toBeTruthy();
  });

  test(`${name}: a file just opened, not touched, is not asked about`, async ({ page }) => {
    await seed(page, P);
    await saveAs(page, P);
    // A file as the page itself writes it: its sheets already dealt.
    const file = await page.evaluate(async bucket => (await window.SharedFileStore.loadSharedFile(bucket)).text(), BUCKET);
    const { picker } = await pressOpen(page, P);
    const reloaded = page.waitForEvent('load');
    await picker.setFiles({ name: 'b.draft', mimeType: 'application/json', buffer: Buffer.from(file.replace('HOUSE A', 'HOUSE B')) });
    await reloaded;
    await page.waitForFunction(P.ready);
    expect((await pressOpen(page, P)).picker).toBeTruthy();
  });
}

test('SAVE AS on MODEL counts on LAYOUT', async ({ page }) => {
  // Its sheets dealt first, so LAYOUT has nothing to add on the way in.
  await seed(page, PAGES.LAYOUT);
  await page.goto('/MODEL.html');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.evaluate(() => { delete window.showSaveFilePicker; });
  const file = page.waitForEvent('download');
  expect(await page.evaluate(() => save({ download: 'a.draft' }))).toBe(true);
  await file;
  await open(page, PAGES.LAYOUT);
  expect((await pressOpen(page, PAGES.LAYOUT)).picker).toBeTruthy();
});
