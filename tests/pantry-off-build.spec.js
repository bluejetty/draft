// THE OLD CORNER WALK-IN PANTRY IS OFF THE BUILD PANE (jb, 2 Dec 2026: "we
// can remove the PANTRY which is old, i will make a better one later"). The
// KITCHEN row no longer offers it; a pantry already in a file still loads,
// draws and can be picked and deleted. The newer PANTRY SHELF in BUILT-INS
// is a different kind and stays.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const drawing = () => ({
  version: 1, board: 'drafting', activeLevelIdx: 2, nextDrawingItemId: 50,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  walls: [
    { id: 'a', levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'center', baseHeight: 0, topHeight: 9,
      start: { x: -10, y: 0, z: 0 }, end: { x: 10, y: 0, z: 0 } },
    { id: 'b', levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'center', baseHeight: 0, topHeight: 9,
      start: { x: -10, y: 0, z: 0 }, end: { x: -10, y: 0, z: 12 } },
  ],
  fixtures: [{ id: 'p', kind: 'pantry', levelId: 3, view: 'plan', layer: 'A-FIXT', wallId: 'a',
    offset: 2.25, side: 1, width: 4, depth: 4 }],
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [],
  boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});

test('PANTRY is gone from the KITCHEN row; a saved pantry still loads and draws', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await h.openEditor(page, { drawing: drawing(), url: '/MODEL.html?level=3&left=1&lpane=build', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await expect(page.locator('[data-fixture-kind="island"]'), 'the KITCHEN row is up').toBeVisible();
  await expect(page.locator('[data-fixture-kind="pantry"]')).toHaveCount(0);
  const kept = await page.evaluate(() => drawing.fixtures.filter(f => f.kind === 'pantry').length);
  expect(kept, 'the saved pantry is still in the house').toBe(1);
  expect(errors).toEqual([]);
});
