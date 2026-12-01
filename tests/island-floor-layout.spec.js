// A FREE ISLAND IS A FLOOR PLAN PIECE (jb, 1 Dec 2026): "the ISLAND
// shouldn't show on the MAIN FLOOR LAYOUT - should only show on the FLOOR
// PLAN". An island pulled free of its wall (no wallId, its own `host` line)
// showed on every layer view of its level; a piece on a wall goes by its wall.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const drawing = () => ({
  version: 1, board: 'drafting',
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 }, { id: 5, name: '2ND FL', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -10 }], activeLevelIdx: 3, nextDrawingItemId: 50,
  walls: [W('n', [0, 0], [22, 0]), W('e', [22, 0], [22, 14]), W('s', [22, 14], [0, 14]), W('w', [0, 14], [0, 0])],
  fixtures: [
    { id: 'c', wallId: 'n', levelId: 3, view: 'plan', layer: 'A-FIXT', kind: 'cabinet', offset: 11, width: 21, depth: 2, side: 1 },
    { id: 'isl', wallId: null, levelId: 3, view: 'plan', layer: 'A-FIXT', kind: 'island', offset: 3, width: 6, depth: 2, side: 1,
      host: { id: 'free:isl', start: { x: 8, y: 0, z: 6 }, end: { x: 14, y: 0, z: 6 }, wallType: 'stud_2x4', refLine: 'center' },
      overhang: { front: 13.5 / 12, back: 1 / 12, left: 1 / 12, right: 1 / 12 }, kneeWall: true, sink: 'double' },
  ],
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});
const shownOn = async (page, view) => {
  await page.goto(`/MODEL.html?level=3&view=${view}`);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(300);
  return page.evaluate(() => fixtures().map(f => f.id).sort());
};

test('a free island shows on the FLOOR PLAN and not on the FLOOR LAYOUT; nor does the cabinet on its wall', async ({ page }) => {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), drawing());
  expect(await shownOn(page, 'plan')).toEqual(['c', 'isl']);
  expect(await shownOn(page, 'floor')).toEqual([]);
  // The construction sheet's composer keeps the same rule: proto/plan-composition-harness.js.
});
