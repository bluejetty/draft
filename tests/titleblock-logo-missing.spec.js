// A TITLEBLOCK WHOSE LOGO THIS BROWSER NO LONGER HAS.
//
// jb, 20 Dec 2026: "my construction layouts just flipped to something else,
// thats not the titleblock i had in there earlier" ... "it isn't letting me
// change it they all look the same". His file named his own uploaded logo
// (logo:<id>), which lives in the browser's COMPANY STANDARDS, not the file.
// With it gone every frame drew the grey TITLE BLOCK placeholder band. Now the
// chosen frame is drawn with an empty logo cell, and the LOGO menu says the
// logo is missing instead of standing blank.
const { test, expect } = require('@playwright/test');

const point = (x, z) => ({ x, y: 0, z });
function houseDrawing(layout) {
  const wall = (id, sx, sz, ex, ez) => ({
    id, start: point(sx, sz), end: point(ex, ez), levelId: 1, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left',
  });
  return {
    format: 'draft-drawing', version: 1,
    levels: [{ id: 1, name: 'FOUNDATION', elev: 0 }],
    walls: [wall('w1', -12, -9, 12, -9), wall('w2', 12, -9, 12, 9),
      wall('w3', 12, 9, -12, 9), wall('w4', -12, 9, -12, -9)],
    layout,
  };
}

async function openLayout(page, drawing) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('draft-test-storage-cleared')) return;
    sessionStorage.setItem('draft-test-storage-cleared', '1');
    indexedDB.deleteDatabase('pdf-img-mgr-shared');
    localStorage.clear();
  });
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.evaluate(async saved => {
    const file = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(file, 'model-drawing');
  }, drawing);
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await expect(page.locator('[data-layout-mark]')).toBeVisible();
}

test('a missing uploaded logo keeps the chosen frame, not the placeholder band', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await openLayout(page, houseDrawing({
    paperKey: '11x17', orientation: 'landscape',
    titleblock: 'LSQUARE01', titleblockMark: 'logo:gone-from-this-browser',
    viewports: [], sheets: [{ title: 'SITE PLAN' }],
  }));

  const style = await page.evaluate(() => {
    const s = page._titleblockStyle(1);
    return s && { frameId: s.frameId, placement: s.placement, missing: s.missing === true, markId: s.markId };
  });
  expect(style, 'no titleblock at all: the sheet falls back to the placeholder band').not.toBeNull();
  expect(style).toEqual({ frameId: 'LSQUARE01', placement: 'right', missing: true,
    markId: 'logo:gone-from-this-browser' });

  // The frame picker still changes what is drawn.
  await page.locator('[data-layout-frame]').selectOption('LROUND01');
  const round = await page.evaluate(() => page._titleblockStyle(1)?.frameId);
  expect(round).toBe('LROUND01');
  await page.locator('[data-layout-frame]').selectOption('LBAND01');
  const band = await page.evaluate(() => page._titleblockStyle(1)?.placement);
  expect(band).toBe('bottom');

  // The LOGO menu names the problem rather than standing blank, and the file
  // keeps naming the logo (nothing is swapped behind the drafter's back).
  await expect(page.locator('[data-layout-mark]')).toHaveValue('logo:gone-from-this-browser');
  await expect(page.locator('[data-layout-mark] option:checked')).toContainText('LOGO MISSING');
  expect(errors).toEqual([]);
});

test('a logo that is there is drawn as before (no missing flag)', async ({ page }) => {
  await openLayout(page, houseDrawing({
    paperKey: '11x17', orientation: 'landscape',
    titleblock: 'LSQUARE01', titleblockMark: 'bluejetty', viewports: [], sheets: [],
  }));
  const style = await page.evaluate(() => {
    const s = page._titleblockStyle(1);
    return s && { frameId: s.frameId, markId: s.markId, missing: s.missing === true };
  });
  expect(style).toEqual({ frameId: 'LSQUARE01', markId: 'bluejetty', missing: false });
  await expect(page.locator('[data-layout-mark] option')).toHaveText(['ROUGH DRAFTER', 'BLUEJETTY']);
});
