// HAND DIMS REACH THE SHEET (jb, 2 Dec 2026: "i don't think the HAND DIMS
// are showing on the layout view"). A string drawn with the DIMENSION tool on
// a floor's walls plan sits on A-DIMS-HAND, filed under that view; the view's
// layer list (layer-views.js) never named the layer, so plan-composition
// dropped every one on a floor, basement or foundation sheet -- with HAND
// DIMS ON in the viewport's SHOW LAYERS card. SITE and ROOF name no views,
// which is why theirs always printed.
const { test, expect } = require('@playwright/test');

const point = (x, z) => ({ x, y: 0, z });
const wall = (id, levelId, view, sx, sz, ex, ez) => ({
  id, start: point(sx, sz), end: point(ex, ez), levelId, view,
  wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left',
});
const box = (levelId, view, first) => [
  wall(first, levelId, view, 0, 0, 24, 0), wall(first + 1, levelId, view, 24, 0, 24, 16),
  wall(first + 2, levelId, view, 24, 16, 0, 16), wall(first + 3, levelId, view, 0, 16, 0, 0),
];
// 7'-3" and 5'-9" appear nowhere else on a 24 x 16 box.
const hand = (id, levelId, view, len) => ({
  id, start: point(6, 4), end: point(6, 4 + len), levelId, view, layer: 'A-DIMS-HAND', auto: false,
});

const saved = {
  version: 1,
  levels: [{ id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  walls: [...box(5, 'plan', 1), ...box(3, 'plan', 11), ...box(3, 'floor', 15), ...box(1, 'foundation', 21)],
  dimensions: [hand(101, 5, 'plan', 7.25), hand(102, 3, 'floor', 5.75), hand(103, 1, 'foundation', 5.75)],
};

// Every word the sheet's painter lays on a canvas for one viewport.
const wordsOnSheet = (page, levelId, view, layersOff = []) => page.evaluate(({ saved, levelId, view, layersOff }) => {
  const canvas = document.createElement('canvas');
  canvas.width = 1200; canvas.height = 900;
  const ctx = canvas.getContext('2d');
  const words = [];
  const fill = ctx.fillText.bind(ctx);
  ctx.fillText = (text, ...rest) => { words.push(String(text)); return fill(text, ...rest); };
  const toS = p => ({ x: 100 + p.x * 30, y: 100 + p.z * 30 });
  window.DraftLayoutPlan.drawPlan(ctx, toS, saved, levelId, { view, inkScale: 1, layersOff: new Set(layersOff) });
  return words.join(' | ');
}, { saved, levelId, view, layersOff });

test.beforeEach(async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
});

test('every floor, basement and foundation view names A-DIMS-HAND', async ({ page }) => {
  const missing = await page.evaluate(() => {
    const V = window.DraftLayerViews;
    const out = [];
    [5, 3, 1].forEach(levelId => ['plan', 'floor', 'foundation', 'e-power'].forEach(view => {
      const own = V.layerViewsForLevelId ? V.layerViewsForLevelId(levelId) : null;
      if (own && !own.some(v => v.id === view)) return;
      if (!V.layersFor(levelId, view).includes('A-DIMS-HAND')) out.push(`${levelId}:${view}`);
    }));
    return out;
  });
  expect(missing).toEqual([]);
});

test('a hand dimension on 2ND FL walls plan draws in its viewport', async ({ page }) => {
  expect(await wordsOnSheet(page, 5, 'plan')).toContain(`7'-3"`);
});

test('a hand dimension on a FLOOR LAYOUT and on the FOUNDATION draws too', async ({ page }) => {
  expect(await wordsOnSheet(page, 3, 'floor')).toContain(`5'-9"`);
  expect(await wordsOnSheet(page, 1, 'foundation')).toContain(`5'-9"`);
});

test('HAND DIMS OFF in SHOW LAYERS still takes them off', async ({ page }) => {
  expect(await wordsOnSheet(page, 5, 'plan', ['A-DIMS-HAND'])).not.toContain(`7'-3"`);
});

test('a hand dimension drawn on another view stays off this one', async ({ page }) => {
  // 102 is on MAIN FL's FLOOR LAYOUT: the walls plan of that level is not its sheet.
  expect(await wordsOnSheet(page, 3, 'plan')).not.toContain(`5'-9"`);
});
