// DIAGONAL HATCH AND ITS SPACING (jb, 27 Dec 2026).
//
// "CAN WE MAKE A ... 'HATCH' TYPE WITH DIAGONAL LINES SPACED AND ALLOW ONE OF
// THE obj prop TO CHANGE THE SPACEING".
//
// The lines run at 45 degrees, stand HATCH SPACING apart in the drawing's own
// inches, and stop at the shape's edge. The spacing is typed in OBJ / PROP
// where the other hatches have HATCH SCALE, is saved, and is one UNDO.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const square = (x, z, w, d) => [{ x, z }, { x: x + w, z }, { x: x + w, z: z + d }, { x, z: z + d }];
const S = (id, pts, extra = {}) => ({ id, points: pts, levelId: 3, layer: 'SHAPE', ...extra });
const drawing = (shapes = []) => ({
  version: 1, board: 'drafting', planTurn: 0, levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0,
  nextDrawingItemId: 50,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes, surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
});
const URL = '/MODEL.html?mode=day&level=3&left=1&lpane=drafting';

async function open(page, f, { keepStorage = false } = {}) {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, f, keep }) => {
    if (!keep) { try { localStorage.setItem('draft-skin', JSON.stringify({ tsquare: false, footLight: false })); } catch { /* fine */ } }
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f, keep: keepStorage });
  await page.goto(URL);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
async function zoomTo(page, target) {
  const box = await page.locator('#plan').boundingBox();
  const { scale } = await h.planFrame(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -Math.log(target / scale) / 0.0015);
  await page.waitForTimeout(120);
  const frame = await h.planFrame(page);
  expect(Math.abs(frame.scale - target)).toBeLessThan(target * 0.05);
  return frame;
}
const saved = async page => {
  await page.keyboard.press('Escape');
  await expect(page.locator('#save')).toBeEnabled({ timeout: 4000 });
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
};
const undo = async page => { await page.keyboard.press('Escape'); await page.locator('#model-undo').click(); await page.waitForTimeout(80); };
// Pick a shape by pressing inside it with SELECT, and wait for its panel.
async function selectShape(page, at, x, z) {
  await page.keyboard.press('Escape');
  await page.keyboard.press('s');
  await page.mouse.click(...at(x, z));
  await page.waitForTimeout(120);
  await expect(page.locator('[data-shape-hatch]').first()).toBeVisible();
}

// The strokes a hatch lays in a ring, as world-foot segments.
const strokes = (page, ring, scale, k = 20) => page.evaluate(([ring, scale, k]) => {
  const c = document.createElement('canvas');
  c.width = 2000; c.height = 2000;
  const g = c.getContext('2d');
  const segs = [];
  let at = null;
  const move = g.moveTo, line = g.lineTo;
  g.moveTo = function (x, y) { at = [x / k, y / k]; return move.call(this, x, y); };
  g.lineTo = function (x, y) { segs.push([...at, x / k, y / k]); at = [x / k, y / k]; return line.call(this, x, y); };
  window.DraftRender2D.shapeHatchFill2D(g, p => ({ x: p.x * k, y: p.z * k }),
    ring.map(([x, z]) => ({ x: x * k, y: z * k })), 'diagonal', '#000000', scale);
  return segs;
}, [ring, scale, k]);

test('the lines run at 45 degrees, the spacing apart, and stop at the shape\'s edge', async ({ page }) => {
  await open(page, drawing([S('s1', square(0, 0, 10, 8))]));
  const box = [[1, 1], [9, 1], [9, 7], [1, 7]];
  const gaps = segs => {
    const at = segs.map(([x, y]) => (x + y) / Math.SQRT2).sort((a, b) => a - b);
    return at.slice(1).map((v, i) => (v - at[i]) * 12);
  };
  const six = await strokes(page, box, 1);
  expect(six.length).toBeGreaterThan(10);
  six.forEach(([x0, y0, x1, y1]) => {
    expect(Math.abs((x1 - x0) + (y1 - y0)), 'at 45 degrees').toBeLessThan(1e-6);
    [[x0, y0], [x1, y1]].forEach(([x, y]) => {
      const edge = Math.min(Math.abs(x - 1), Math.abs(x - 9), Math.abs(y - 1), Math.abs(y - 7));
      expect(edge, 'each end is on the edge').toBeLessThan(1e-6);
      expect(x > 0.999 && x < 9.001 && y > 0.999 && y < 7.001).toBe(true);
    });
  });
  gaps(six).forEach(g => expect(g, '6" apart').toBeCloseTo(6, 4));
  gaps(await strokes(page, box, 1 / 3, 60)).forEach(g => expect(g, '2" apart').toBeCloseTo(2, 4));
  // THE SAME LINES AT ANOTHER ZOOM: they are the drawing's, not the glass's.
  expect(await strokes(page, box, 1, 40)).toHaveLength(six.length);
  // A NOTCH IS LEFT BARE: an L-shape's lines break where the corner is cut out.
  const ell = await strokes(page, [[0, 0], [9, 0], [9, 3], [3, 3], [3, 9], [0, 9]], 1);
  ell.forEach(([x0, y0, x1, y1]) => {
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    expect(mx > 3.001 && my > 3.001, 'no line crosses the notch').toBe(false);
  });
  expect(ell.some(([x0, y0]) => ell.some(([a, b]) => Math.abs((a + b) - (x0 + y0)) < 1e-6 && Math.abs(a - x0) > 1)),
    'one line in two pieces').toBe(true);
});

test('DIAGONAL is picked in OBJ / PROP, HATCH SPACING takes a length, is saved and is one UNDO', async ({ page }) => {
  await open(page, drawing([S('s1', square(0, 0, 10, 8))]));
  const { at } = await zoomTo(page, 40);
  await selectShape(page, at, 5, 4);
  await expect(page.locator('[data-shape-hatch-scale]')).toHaveCount(1);
  await page.locator('[data-shape-hatch="diagonal"]').click();
  await expect(page.locator('[data-shape-hatch-scale]'), 'one box, not two').toHaveCount(0);
  const field = page.locator('[data-shape-hatch-spacing] input');
  await expect(field).toHaveValue('6');
  const inked = () => page.evaluate(() => {
    const was = ctx.lineTo; let n = 0;
    ctx.lineTo = function (x, y) { n += 1; return was.call(this, x, y); };
    window.DraftRender2D.drawShape2D(ctx, toS, drawing.shapes[0], {}, { shapeColor: '#000000', isPrinting: true, outlineAreaSqFt: () => 0 });
    delete ctx.lineTo;
    return n;
  });
  const wide = await inked();
  expect(wide).toBeGreaterThan(15);
  await field.fill('1 1/2');
  await field.press('Enter');
  await page.waitForTimeout(80);
  await expect(field).toHaveValue('1 1/2');
  expect(await inked(), 'a quarter the gap, about four times the lines').toBeGreaterThan(wide * 3);
  const d = await saved(page);
  expect([d.shapes[0].hatch, d.shapes[0].hatchScale]).toEqual(['diagonal', 0.25]);
  await undo(page);
  expect('hatchScale' in (await saved(page)).shapes[0]).toBe(false);
  // THE FILE READ BACK KEEPS IT.
  await open(page, d, { keepStorage: true });
  const again = await zoomTo(page, 40);
  await selectShape(page, again.at, 5, 4);
  await expect(page.locator('[data-shape-hatch="diagonal"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-shape-hatch-spacing] input')).toHaveValue('1 1/2');
  // Feet and inches read too, and a size out of range is refused.
  await page.locator('[data-shape-hatch-spacing] input').fill(`1'-6"`);
  await page.locator('[data-shape-hatch-spacing] input').press('Enter');
  expect((await saved(page)).shapes[0].hatchScale).toBe(3);
});
