// THE MAIN FLOOR'S STAIR OPENING, DOTTED, ON THE CONSTRUCTION LAYOUT'S
// FOUNDATION SHEET (jb, 14 Dec 2026: "on foundation plan can you show a dotted
// line where the main floor stair opening will be"). MODEL has drawn the holes
// in the floor the foundation carries since 25 Sep (model/01
// paintOpeningsAbove; tests/model-html-pad-footings.spec.js); the sheet now
// draws them too, with the same painter (render-2d drawOpeningAbove2D).
const { test, expect } = require('@playwright/test');

const STOCK = 'wt_stock_conc8_bsmt';
const F = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 1, view: 'foundation', wallType: STOCK, widthIn: 8, refLine: 'left', baseHeight: 0, topHeight: 8 });
const HOLE = [{ x: 4, z: 4 }, { x: 7, z: 4 }, { x: 7, z: 14 }, { x: 4, z: 14 }];
const drawing = holeLevel => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 4, nextDrawingItemId: 40,
  walls: [['fn', [0, 0], [20, 0]], ['fe', [20, 0], [20, 16]], ['fs', [20, 16], [0, 16]], ['fw', [0, 16], [0, 0]]]
    .map(([id, a, b]) => F(id, a, b)),
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [], fenestrations: [], windowWells: [],
  outlines: [], shapes: [], notes: [], stairs: [],
  surfaceOpenings: holeLevel == null ? [] : [{ id: 'well', levelId: holeLevel, hostType: 'floor', points: HOLE }],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});

// How many times the sheet asked for an opening above, and with which ring.
const drawn = (page, saved, levelId, view) => page.evaluate(({ saved, levelId, view }) => {
  const R = window.DraftRender2D;
  const real = R.drawOpeningAbove2D;
  const calls = [];
  window.DraftRender2D = { ...R, drawOpeningAbove2D: (...args) => { calls.push(args[2]); return real(...args); } };
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 900; canvas.height = 700;
    window.DraftLayoutPlan.drawPlan(canvas.getContext('2d'), p => ({ x: p.x * 40, y: p.z * 40 }), saved, levelId, { view });
  } finally { window.DraftRender2D = R; }
  return calls;
}, { saved, levelId, view });

test.beforeEach(async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
});

test('FOUNDATION sheet draws the main floor stair opening, dotted, where it is', async ({ page }) => {
  const calls = await drawn(page, drawing(3), 1, 'foundation');
  expect(calls.length).toBe(1);
  expect(calls[0]).toEqual(HOLE);
});

test('only the main floor\'s holes: none for a 2ND FL hole, none with no hole, none on the BASEMENT sheet', async ({ page }) => {
  expect((await drawn(page, drawing(5), 1, 'foundation')).length).toBe(0);
  expect((await drawn(page, drawing(null), 1, 'foundation')).length).toBe(0);
  expect((await drawn(page, drawing(3), 1, 'plan')).length).toBe(0);
});

test('it is drawn in the stair colour with short dashes', async ({ page }) => {
  const ink = await page.evaluate(saved => {
    const canvas = document.createElement('canvas');
    canvas.width = 900; canvas.height = 700;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 900, 700);
    window.DraftLayoutPlan.drawPlan(ctx, p => ({ x: p.x * 40, y: p.z * 40 }), saved, 1, { view: 'foundation' });
    // Down the hole's west edge (x 4 ft = 160 px), z 5..13 ft.
    let purple = 0, paper = 0;
    for (let y = 200; y <= 520; y += 1) {
      const d = ctx.getImageData(160, y, 1, 1).data;
      if (d[2] > d[1] + 15) purple += 1;
      if (d[0] > 235 && d[1] > 235 && d[2] > 235) paper += 1;
    }
    return { purple, paper };
  }, drawing(3));
  // Dashed: both ink and gaps down the one edge.
  expect(ink.purple).toBeGreaterThan(40);
  expect(ink.paper).toBeGreaterThan(40);
});
