// A SUITE DRAWN ON A SHELF, ON THE CONSTRUCTION SHEETS (jb, 8 Dec 2026: "can
// we put the floor plan into the construction plan too ... for the suite /
// holograms"). The suite's walls are all on a BONEYARD shelf, so no floor
// had any and every sheet came up blank. LAYOUT reads it standing on MAIN
// FL (drawing-format.js shelfOnFloor, as ROUGH 3D and the REAL ESTATE PLAN
// do). The fixture is jb's 1BD.draft (SAVE SHELF, shelf 6).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const BUCKET = 'model-drawing';
const SUITE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-1bd-shelf-suite.draft'), 'utf8'));

async function openLayout(page, drawing) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('draft-test-storage-cleared')) return;
    sessionStorage.setItem('draft-test-storage-cleared', '1');
    indexedDB.deleteDatabase('pdf-img-mgr-shared');
    localStorage.clear();
  });
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.evaluate(async ({ bucket, saved }) => {
    const file = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(file, bucket);
  }, { bucket: BUCKET, saved: drawing });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
}
const stored = page => page.evaluate(async bucket => {
  const file = await window.SharedFileStore.loadSharedFile(bucket);
  return file ? JSON.parse(await file.text()) : null;
}, BUCKET);
const settled = page => page.waitForFunction(() => Number(document.body.dataset.layoutSaveSeq || 0) > 0
  && document.body.dataset.layoutSaveDirty !== '1');

test('a suite on its shelf is dealt onto the sheets as the MAIN FL plan, and stays on its shelf', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const fresh = { ...SUITE };
  delete fresh.layout;
  await openLayout(page, fresh);
  await settled(page);
  const d = await stored(page);
  const plans = d.layout.viewports.filter(v => v.kind === 'plan').map(v => v.levelId);
  expect(plans).toContain(3);
  expect(d.layout.viewports.filter(v => v.kind === 'elevation')).toHaveLength(4);
  expect(d.layout.suiteStood).toBe(true);
  // The file keeps the suite on its shelf.
  expect([...new Set(d.walls.map(w => w.levelId))]).toEqual([-6]);
  // The MAIN FL plan window is sized to the suite, at a real floor-plan scale.
  const main = d.layout.viewports.find(v => v.kind === 'plan' && v.levelId === 3);
  expect(main.pif).toBeGreaterThanOrEqual(0.125);
  expect(errors).toEqual([]);
});

test('sheets dealt while the suite was still on its shelf are dealt again, once', async ({ page }) => {
  // jb's SUITE.draft: 11 sheets dealt over nothing, the MAIN FL window at 1" = 30'.
  const stale = { ...SUITE, layout: {
    paperKey: '11x17', orientation: 'landscape', auto: false, nextViewportId: 3,
    sheets: [{ title: 'SITE PLAN' }, { title: 'MAIN FL PLAN' }],
    viewports: [
      { id: 1, kind: 'plan', levelId: 8, pif: 0.025, xIn: 7.9, yIn: 5.35, sheet: 1 },
      { id: 2, kind: 'plan', levelId: 3, view: 'plan', pif: 1 / 30, xIn: 7.9, yIn: 5.35, sheet: 2 },
    ],
  } };
  await openLayout(page, stale);
  await settled(page);
  const once = (await stored(page)).layout;
  expect(once.suiteStood).toBe(true);
  expect(once.viewports.find(v => v.kind === 'plan' && v.levelId === 3).pif).toBeGreaterThanOrEqual(0.125);
  expect(once.viewports.length).toBeGreaterThan(2);

  // Arranged by hand after that, it loads exactly as saved.
  const mine = { ...(await stored(page)) };
  mine.layout = { ...mine.layout, auto: false, sheets: [{ title: 'MINE' }],
    viewports: [{ id: 1, kind: 'plan', levelId: 3, view: 'plan', pif: 0.25, xIn: 8.5, yIn: 5.5, sheet: 1 }] };
  await page.evaluate(async ({ bucket, saved }) => {
    await window.SharedFileStore.saveSharedFile(new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, saved: mine });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.waitForTimeout(500);
  const kept = (await stored(page)).layout;
  expect(kept.sheets).toEqual([{ title: 'MINE' }]);
  expect(kept.viewports).toHaveLength(1);
});

test('a window placed on the shelf itself is a hand\'s work: not dealt over', async ({ page }) => {
  const onShelf = { ...SUITE, layout: {
    paperKey: '11x17', orientation: 'landscape', auto: false, nextViewportId: 2,
    sheets: [{ title: 'SUITE' }],
    viewports: [{ id: 1, kind: 'plan', levelId: -6, pif: 0.25, xIn: 8.5, yIn: 5.5, sheet: 1 }],
  } };
  await openLayout(page, onShelf);
  await page.waitForTimeout(800);
  const layout = (await stored(page)).layout;
  expect(layout.viewports.map(v => v.levelId)).toEqual([-6]);
  expect(layout.sheets).toEqual([{ title: 'SUITE' }]);
});
