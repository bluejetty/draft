// A WINDOW IN A FOUNDATION WALL, ON THE TWO PLANS OF LEVEL 1 (jb, 2 Dec 2026).
//
// "how they are drawn on the foundation plan is how they should look in the
// basement plan. in the foundation plan just put a hole in the foundation
// wall where the window is located don't show the frame."
//
// BASEMENT draws the foundation wall (8" CONC + 2X6 BSMT, concrete and
// lining) and now the window in it, whole: glass and frame across the wall.
// FOUNDATION draws the concrete alone and the window as its hole in it: the
// gap and the two jambs, no glass, no frame, nothing across the hidden lining.
// render-2d.js drawOpening2D (shownBandGeometry, holeOnly), model/02 + 03,
// plan-composition.js and layout-plan.js for the sheets.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const SHOTS = process.env.BASEMENT_WINDOW_SHOTS || '';
const STOCK = 'wt_stock_conc8_bsmt';
const F = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 1, view: 'foundation', wallType: STOCK, widthIn: 14, refLine: 'left', baseHeight: 0, topHeight: 8 });
const drawing = () => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 4, nextDrawingItemId: 40,
  walls: [['fn', [0, 0], [20, 0]], ['fe', [20, 0], [20, 16]], ['fs', [20, 16], [0, 16]], ['fw', [0, 16], [0, 0]]]
    .map(([id, a, b]) => F(id, a, b)),
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [],
  fenestrations: [{ id: 'bw', wallId: 'fe', levelId: 1, view: 'foundation', type: 'window',
    offset: 8, width: 3, sillHeight: 3, headHeight: 7.667 }],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});
async function open(page, view) {
  await h.openEditor(page, { drawing: drawing(), bucket: BUCKET, url: `/MODEL.html?left=1&right=1&level=1&view=${view}&mode=day`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
}
// The darkest pixel along a short run across the wall at z, from x0 to x1.
const darkest = async (page, x0, x1, z) => {
  const { at } = await h.planFrame(page);
  const a = at(x0, z), b = at(x1, z);
  return page.evaluate(([ax, ay, bx, by]) => {
    const c = document.querySelector('#plan');
    const r = c.getBoundingClientRect();
    const k = c.width / r.width;
    const ctx = c.getContext('2d');
    const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) * k));
    let min = 255 * 3;
    for (let i = 0; i <= n; i += 1) {
      const px = ax + (bx - ax) * i / n, py = ay + (by - ay) * i / n;
      const d = ctx.getImageData(Math.round((px - r.left) * k), Math.round((py - r.top) * k), 1, 1).data;
      min = Math.min(min, d[0] + d[1] + d[2]);
    }
    return min / 3;
  }, [...a, ...b]);
};
const shot = async (page, name) => {
  if (!SHOTS) return;
  const { at } = await h.planFrame(page);
  const [x, y] = at(19.4, 8);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, clip: { x: x - 90, y: y - 90, width: 180, height: 180 } });
};

test('BASEMENT draws the window in the foundation wall whole: the concrete is cut and the glass crosses it', async ({ page }) => {
  await open(page, 'plan');
  await shot(page, 'basement');
  // The concrete beside the window is hatched; in the window it is the hole.
  expect(await darkest(page, 19.75, 19.9, 4)).toBeLessThan(200);
  expect(await darkest(page, 19.75, 19.9, 8.5)).toBeGreaterThan(220);
  // The two panes run along the wall's middle (x = 20 - 7"), lining and all,
  // and the frame blocks cross the lining at the jambs.
  expect(await darkest(page, 19.36, 19.47, 8.5)).toBeLessThan(120);
  expect(await darkest(page, 18.9, 19.3, 6.5)).toBeLessThan(120);
});

test('FOUNDATION draws the window as a hole in the concrete: no glass, no frame, nothing over the hidden lining', async ({ page }) => {
  await open(page, 'foundation');
  await shot(page, 'foundation');
  expect(await darkest(page, 19.75, 19.9, 4)).toBeLessThan(200);
  // A glass-free hole: the concrete across the window is paper, end to end.
  expect(await darkest(page, 19.4, 19.95, 7.6)).toBeGreaterThan(220);
  expect(await darkest(page, 19.4, 19.95, 9.4)).toBeGreaterThan(220);
  // Where the lining hides, nothing at all: no panes, no frame blocks.
  // (Stopped short of the concrete's inside face at 19.33: since 12 Dec the
  // face runs on across the hole, light grey -- tests/wall-below-openings.)
  expect(await darkest(page, 18.9, 19.25, 8.5)).toBeGreaterThan(220);
  expect(await darkest(page, 18.9, 19.25, 6.55)).toBeGreaterThan(220);
  // And each jamb closes the cut concrete: a line across it at the jamb.
  expect(await darkest(page, 19.6, 19.6, 6.5)).toBeLessThan(120);
});

// THE SHEETS SAY THE SAME (plan-composition.js + layout-plan.js). 40 px a
// foot, x from 15 ft: the wall at x 19..20 is 160..200 px across.
const sheetDarkest = (page, view, x0, x1, z) => page.evaluate(({ saved, view, x0, x1, z }) => {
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
}, { saved: drawing(), view, x0, x1, z });

test('on the LAYOUT sheets: BASEMENT prints the whole window, FOUNDATION the hole alone', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  // BASEMENT: the panes along the middle of the whole wall.
  expect(await sheetDarkest(page, 'plan', 19.36, 19.47, 8.5)).toBeLessThan(120);
  // FOUNDATION: the hole in the concrete, and no glass or frame anywhere across it.
  expect(await sheetDarkest(page, 'foundation', 19.75, 19.9, 4)).toBeLessThan(220);
  // (Inside the concrete's two faces: the sheet's hole is cut flush with
  // them, padFt 0, so their hairlines show at its edges as on every sheet.)
  expect(await sheetDarkest(page, 'foundation', 19.4, 19.9, 8.5)).toBeGreaterThan(230);
  expect(await sheetDarkest(page, 'foundation', 19.0, 19.2, 6.5)).toBeGreaterThan(230);
});
