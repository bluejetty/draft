// THE CONSTRUCTION LAYOUT'S FOUNDATION AND BASEMENT SHEETS SHOW WHAT MODEL
// SHOWS AT A BASEMENT WINDOW (jb, 13 Dec 2026: "I JUST NOTICED THE WINDOW
// OPENINGS AREN'T showing on the construcion plan").
//
// Two misses, both on the sheets only:
// - A window drawn with a tool carries layer 'A-GLAZ', and the FOUNDATION
//   view's layer list (layer-views.js) did not carry it, so the sheet's
//   viewport dropped the hole and drew the concrete solid. MODEL never asks
//   that list, so MODEL showed it. (tests/basement-window-plans.spec.js seeds
//   a window with no layer key, which always draws, so it never saw this.)
// - Window wells were painted by MODEL alone (model/28). The sheets now lay
//   them out the same way (cut-view.js windowWellBuilds) and paint them with
//   MODEL's painter (window-wells.js paintPlan2D).
const { test, expect } = require('@playwright/test');

const STOCK = 'wt_stock_conc8_bsmt';
const F = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 1, view: 'foundation', wallType: STOCK, widthIn: 14, refLine: 'left', baseHeight: 0, topHeight: 8 });
const drawing = ({ wells = true } = {}) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 4, nextDrawingItemId: 40,
  walls: [['fn', [0, 0], [20, 0]], ['fe', [20, 0], [20, 16]], ['fs', [20, 16], [0, 16]], ['fw', [0, 16], [0, 0]]]
    .map(([id, a, b]) => F(id, a, b)),
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [],
  // As the WINDOW tool files it: with its layer.
  fenestrations: [{ id: 'bw', wallId: 'fe', levelId: 1, view: 'foundation', type: 'window', layer: 'A-GLAZ',
    offset: 8, width: 3, sillHeight: 3, headHeight: 7.667 }],
  // Outside the east wall (its left normal points in, so side -1 is out).
  windowWells: wells ? [{ id: 'windowwell-1', levelId: 1, wallId: 'fe', alongFt: 8, side: -1 }] : [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});

// 40 px a foot, x from 15 ft: the wall at x 19..20 is 160..200 px across, the
// well out to x 23 is 320 px.
const sheetDarkest = (page, saved, view, x0, x1, z) => page.evaluate(({ saved, view, x0, x1, z }) => {
  const canvas = document.createElement('canvas');
  canvas.width = 400; canvas.height = 800;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 400, 800);
  const toS = p => ({ x: (p.x - 15) * 40, y: p.z * 40 });
  window.DraftLayoutPlan.drawPlan(ctx, toS, saved, 1, { view });
  let min = 255;
  for (let x = x0; x <= x1; x += 1 / 80) {
    const s = toS({ x, z });
    const d = ctx.getImageData(Math.round(s.x), Math.round(s.y), 1, 1).data;
    min = Math.min(min, (d[0] + d[1] + d[2]) / 3);
  }
  return min;
}, { saved, view, x0, x1, z });

test.beforeEach(async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
});

test('FOUNDATION sheet: a WINDOW-tool window (layer A-GLAZ) is a hole in the concrete', async ({ page }) => {
  const saved = drawing({ wells: false });
  // Beside the window the concrete is hatched; in the window it is cut.
  expect(await sheetDarkest(page, saved, 'foundation', 19.75, 19.9, 4)).toBeLessThan(220);
  expect(await sheetDarkest(page, saved, 'foundation', 19.4, 19.9, 8.5)).toBeGreaterThan(230);
});

test('FOUNDATION and BASEMENT sheets draw the window well outside the window', async ({ page }) => {
  for (const view of ['foundation', 'plan']) {
    // The well's far wood wall, 3'-0" out from the concrete's outside face,
    // away from its W.W. and its drain.
    expect(await sheetDarkest(page, drawing(), view, 22.6, 23.4, 7)).toBeLessThan(160);
    // None without a well.
    expect(await sheetDarkest(page, drawing({ wells: false }), view, 22.6, 23.4, 7)).toBeGreaterThan(240);
  }
});

test('a MAIN FL sheet draws no well', async ({ page }) => {
  expect(await sheetDarkest(page, drawing(), 'plan', 22.6, 23.4, 7)).toBeLessThan(160);
  const onMain = await page.evaluate(saved => {
    const canvas = document.createElement('canvas');
    canvas.width = 400; canvas.height = 800;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 400, 800);
    window.DraftLayoutPlan.drawPlan(ctx, p => ({ x: (p.x - 15) * 40, y: p.z * 40 }), saved, 3, { view: 'plan' });
    const d = ctx.getImageData(Math.round(7.9 * 40), 7 * 40, 1, 1).data;
    return (d[0] + d[1] + d[2]) / 3;
  }, drawing());
  expect(onMain).toBeGreaterThan(240);
});
