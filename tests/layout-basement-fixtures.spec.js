// THE BASEMENT PLAN SHEET DRAWS ITS FIXTURES (jb, 4 Dec 2026: "the kitchen
// cabinets sink ref. etc. aren't showing in basement", "also show WC stuff i
// will be adding it"). The BASEMENT (WALLS) view's layer list did not name
// A-FIXT, so a CONSTRUCTION LAYOUT basement plan printed its kitchen and
// washroom as empty rooms; and a piece MODEL hosts on a foundation wall
// (model/11 fixtureWallsHere) had no host among the sheet's own walls.
const { test, expect } = require('@playwright/test');

const W = (id, view, a, b, wallType) => ({ id, levelId: 1, view, wallType, refLine: 'center', baseHeight: 0, topHeight: 8,
  start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const FX = (id, kind, wallId, offset, width, depth, more) => ({ id, wallId, levelId: 1, view: 'plan', kind, layer: 'A-FIXT',
  offset, width, depth, side: 1, ...more });
const drawing = () => ({
  version: 1,
  levels: [{ id: 1, name: 'BASEMENT', elev: -9 }, { id: 3, name: 'MAIN FL', elev: 0 }],
  walls: [
    // The concrete ring, clockwise, the room inside.
    W('f1', 'foundation', [0, 0], [20, 0], 'concrete_8'), W('f2', 'foundation', [20, 0], [20, 14], 'concrete_8'),
    W('f3', 'foundation', [20, 14], [0, 14], 'concrete_8'), W('f4', 'foundation', [0, 14], [0, 0], 'concrete_8'),
    // A basement stud wall across the room.
    W('b1', 'plan', [10, 0.5], [10, 13.5], 'stud_2x4'),
  ],
  fixtures: [
    FX('sink', 'sinkbase', 'b1', 4, 3, 2),
    FX('vanity', 'vanity', 'b1', 9, 2.5, 1.75, { side: -1 }),
    FX('drawers', 'drawerbase', 'f1', 3, 2, 2),
    FX('dw', 'dish', 'f1', 5, 2, 2),
  ],
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [],
});

test('the BASEMENT plan sheet draws pieces on its own walls and on the foundation walls', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => window.DraftLayoutPlan && window.DraftClosets && window.DraftLayerViews);
  const got = await page.evaluate(saved => {
    const c = document.createElement('canvas'); c.width = 600; c.height = 600;
    const marks = view => {
      window.__sheetSizeMarks = {};
      window.DraftLayoutPlan.drawPlan(c.getContext('2d'), p => ({ x: 20 + p.x * 20, y: 20 + p.z * 20 }), saved, 1,
        { view, sizeMarks: { showFixtures: true, showCabinets: true } });
      return [...new Set((window.__sheetSizeMarks[1] || []).map(m => m.id))].sort();
    };
    return { layers: window.DraftLayerViews.layersFor(1, 'plan').includes('A-FIXT'), plan: marks('plan') };
  }, drawing());
  expect(got.layers, 'BASEMENT (WALLS) names A-FIXT').toBe(true);
  expect(got.plan).toEqual(['drawers', 'dw', 'sink', 'vanity']);
});
