// ORDER'S TO FRONT AND TO BACK, OVER THE WALLS AND UNDER EVERYTHING FOR A LINE
// OR A SHAPE (jb, 27 Dec 2026: a line drawn across a foundation wall "is hiding
// behind, can i have somewhere to 'object to top'").
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const V = (x, z) => ({ x, y: 0, z });
const FIXTURE = {
  version: 1,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0,
  walls: [
    { id: 'w-1', start: V(-10, -8), end: V(10, -8), levelId: 3, wallType: '8conc' },
    { id: 'w-2', start: V(10, -8), end: V(10, 8), levelId: 3 },
  ],
  // ACROSS THE WALL, clear past both faces so there is somewhere to click it.
  lines: [{ id: 'l-1', start: V(0, -11), end: V(0, -5), levelId: 3, view: 'plan', layer: 'draft', bulge: 0, color: '#ff0000', weight: 6 }],
  shapes: [{ id: 's-1', levelId: 3, points: [V(-6, -9), V(-3, -9), V(-3, -5), V(-6, -5)], layer: 'SHAPE', hatch: 'black' }],
  outlines: [], groups: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [],
  boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  board: 'drafting',
};
const open = async page => {
  await h.openEditor(page, { drawing: FIXTURE, bucket: BUCKET, url: '/MODEL.html?left=1', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('s');
};
const pick = (page, type, list) => page.evaluate(([t, l]) => {
  setSelection([{ type: t, item: drawing[l][0] }]); paint();
}, [type, list]);
const press = async (page, which) => {
  if (await page.locator('#order-bar').isHidden()) await page.locator('#model-order').click();
  await page.locator(`[data-order-${which}]`).click();
};
const strip = page => page.evaluate(() => stripNotice);
const band = page => page.evaluate(() => drawing.lines[0].drawOrder || '');
// HOW MUCH RED IS SEEN INSIDE THE WALL, with nothing selected.
const redInWall = page => page.evaluate(() => {
  setSelection([]); paint();
  const canvas = document.getElementById('plan');
  const p = toS({ x: 0, z: -8 }), k = canvas.width / canvas.getBoundingClientRect().width;
  const d = canvas.getContext('2d').getImageData(Math.round(p.x * k) - 6, Math.round(p.y * k) - 1, 13, 3).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 60 && d[i + 2] < 60) n += 1;
  return n;
});
// THE CALLS A SHEET MAKES, in order, through the composer every sheet uses.
const sheetOrder = page => page.evaluate(() => {
  const said = [], real = window.DraftRender2D;
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : k === 'stroke' ? () => said.push('line') : () => ({ width: 1 })),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  window.DraftRender2D = { ...real,
    drawShape2D: () => said.push('shape'), drawWallSeg2D: () => said.push('wall'),
    drawFloor2D: () => said.push('floor'), drawDimension2D: () => said.push('dim') };
  const item = { ...drawing.lines[0] };
  try {
    window.DraftPlanComposition.drawPlan(ctx, p => ({ x: p.x, y: p.z }), {
      levelId: 3, floors: [{ id: 'f', levelId: 3, points: [] }], shapes: drawing.shapes, walls: drawing.walls, lines: [item],
      dimensions: [{ id: 'd', levelId: 3 }],
      floorEnv: {}, shapeEnv: {}, wallEnv: {}, dimensionEnv: {},
    });
  } finally { window.DraftRender2D = real; }
  return said.filter((s, i) => s !== said[i - 1]);
});

test('TO FRONT brings a line out from behind the wall it crosses, NORMAL puts it back, UNDO steps through', async ({ page }) => {
  await open(page);
  expect(await redInWall(page), 'as drawn, the wall covers it').toBe(0);
  await pick(page, 'line', 'lines');
  await press(page, 'front');
  expect(await strip(page)).toContain('over the walls and fixtures');
  expect(await redInWall(page)).toBeGreaterThan(5);
  await pick(page, 'line', 'lines');
  await press(page, 'front');
  expect(await strip(page)).toContain('already at the front');
  await press(page, 'normal');
  expect(await band(page)).toBe('');
  expect(await redInWall(page)).toBe(0);
  await page.keyboard.press('Control+z');
  expect(await band(page)).toBe('top');
  await page.keyboard.press('Control+z');
  expect(await band(page)).toBe('');
});

test('TO FRONT brings a hatched shape over the wall it lies on', async ({ page }) => {
  await open(page);
  const at = () => page.evaluate(() => {
    setSelection([]); paint();
    const canvas = document.getElementById('plan');
    const p = toS({ x: -4.5, z: -8 }), k = canvas.width / canvas.getBoundingClientRect().width;
    return [...canvas.getContext('2d').getImageData(Math.round(p.x * k), Math.round(p.y * k), 1, 1).data].join();
  });
  await page.evaluate(() => { drawing.shapes.splice(0); });
  const bare = await at();
  await page.evaluate(shape => { drawing.shapes.push(shape); }, FIXTURE.shapes[0]);
  expect(await at(), 'as drawn, the wall covers it').toBe(bare);
  await pick(page, 'shape', 'shapes');
  await press(page, 'front');
  expect(await at()).not.toBe(bare);
});

test('a wall still goes only among the walls: the strip says so, and NORMAL is not offered', async ({ page }) => {
  await open(page);
  await pick(page, 'wall', 'walls');
  await page.locator('#model-order').click();
  await expect(page.locator('[data-order-normal]')).toBeHidden();
  await press(page, 'front');
  expect(await strip(page)).toContain('over the other walls only');
  expect(await page.evaluate(() => drawing.walls.some(w => 'drawOrder' in w))).toBe(false);
});

test('the front and the back are kept with the drawing, and an unknown one is dropped', async ({ page }) => {
  await open(page);
  const read = await page.evaluate(() => {
    const F = window.DraftDrawingFormat, levels = new Set([3]);
    const line = o => F.lines([{ ...drawing.lines[0], drawOrder: o }], levels)[0].drawOrder;
    const shape = o => F.shapes([{ ...drawing.shapes[0], drawOrder: o }], levels)[0].drawOrder;
    return [line('top'), line('bottom'), line('sideways') ?? null, shape('top'), shape('bottom'), shape(undefined) ?? null];
  });
  expect(read).toEqual(['top', 'bottom', null, 'top', 'bottom', null]);
});

test('a sheet paints the same order: back under the floors, front over the walls and under the dimensions', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { drawing.shapes[0].drawOrder = 'bottom'; drawing.lines[0].drawOrder = 'top'; });
  expect(await sheetOrder(page)).toEqual(['shape', 'floor', 'wall', 'line', 'dim']);
  await page.evaluate(() => { drawing.shapes[0].drawOrder = 'top'; drawing.lines[0].drawOrder = 'bottom'; });
  expect(await sheetOrder(page)).toEqual(['line', 'floor', 'wall', 'shape', 'dim']);
  await page.evaluate(() => { delete drawing.shapes[0].drawOrder; delete drawing.lines[0].drawOrder; });
  expect(await sheetOrder(page)).toEqual(['floor', 'shape', 'wall', 'line', 'dim']);
});
