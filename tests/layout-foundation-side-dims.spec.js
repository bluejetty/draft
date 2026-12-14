// THE FOUNDATION SHEET CARRIES THE FENS AND INT ROWS (jb, 14 Dec 2026: "the
// back dimensions aren't showing on the construction plan"). auto-dims.js
// lays a FENS row (foundation window centres from the corners) and an INT
// row (wall faces) on the FOUNDATION view, and MODEL draws them; the view's
// layer list (layer-views.js) named neither, so the sheet dropped them and
// TIMBER's right side went bare on 6 FOUNDATION.
const { test, expect } = require('@playwright/test');

const point = (x, z) => ({ x, y: 0, z });
const autoDim = (id, layer, sx, sz, ex, ez) => ({
  id, start: point(sx, sz), end: point(ex, ez), levelId: 1, view: 'foundation', layer, auto: true,
});
const wall = (id, sx, sz, ex, ez) => ({
  id, start: point(sx, sz), end: point(ex, ez), levelId: 1, view: 'foundation',
  wallType: 'conc_8', baseHeight: 0, topHeight: 8, refLine: 'left',
});

// 7'-3", 4'-9" and 23'-1" appear nowhere else on this box.
const saved = {
  version: 1,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  walls: [wall(1, 0, 0, 30, 0), wall(2, 30, 0, 30, 20), wall(3, 30, 20, 0, 20), wall(4, 0, 20, 0, 0)],
  dimensions: [
    autoDim(11, 'A-DIMS-FENS', 31.5, 0, 31.5, 7.25),
    autoDim(12, 'A-DIMS-FENS', 31.5, 7.25, 31.5, 12),
    autoDim(13, 'A-DIMS-INT', 33, 0, 33, 23 + 1 / 12),
  ],
};

const wordsOnSheet = (page, layersOff = []) => page.evaluate(({ saved, layersOff }) => {
  const canvas = document.createElement('canvas');
  canvas.width = 1200; canvas.height = 900;
  const ctx = canvas.getContext('2d');
  const words = [];
  const fill = ctx.fillText.bind(ctx);
  ctx.fillText = (text, ...rest) => { words.push(String(text)); return fill(text, ...rest); };
  const toS = p => ({ x: 100 + p.x * 20, y: 100 + p.z * 20 });
  window.DraftLayoutPlan.drawPlan(ctx, toS, saved, 1, { view: 'foundation', inkScale: 1, layersOff: new Set(layersOff) });
  return words.join(' | ');
}, { saved, layersOff });

test.beforeEach(async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
});

test('the FOUNDATION view names the FENS and INT dimension layers', async ({ page }) => {
  const layers = await page.evaluate(() => window.DraftLayerViews.layersFor(1, 'foundation'));
  expect(layers).toEqual(expect.arrayContaining(['A-DIMS-FENS', 'A-DIMS-INT']));
});

test('FENS and INT auto dims on the foundation print on its sheet', async ({ page }) => {
  const words = await wordsOnSheet(page);
  expect(words).toContain(`7'-3"`);
  expect(words).toContain(`4'-9"`);
  expect(words).toContain(`23'-1"`);
});

test('switching the layers off in SHOW LAYERS still takes them off', async ({ page }) => {
  const words = await wordsOnSheet(page, ['A-DIMS-FENS', 'A-DIMS-INT']);
  expect(words).not.toContain(`7'-3"`);
  expect(words).not.toContain(`23'-1"`);
});
