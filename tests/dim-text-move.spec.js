// A DIMENSION'S TEXT MOVED BY HAND, ITS OWN TEXT SIZE, AND FIGURES UNDER A
// FOOT IN INCHES ALONE (jb, 30 Nov 2026).
//
// "can we make it so the user can click on dim text that is in a bad spot
// and move the text to a better location (am maybe change text scale in OBJ
// PROP ?" -- "or delete dims too. i don't need all the 2x4 walls measured"
// -- "for the dims of 3 1/2" and 5 1/2" can you take off the (0'-) part".
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center' });
const DIM = (id, a, b, extra = {}) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', layer: 'A-DIMS-HAND', auto: false, ...extra });
const drawing = dims => ({
  version: 1, board: 'drafting', units: 'imperial',
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0, nextDrawingItemId: 20,
  walls: [W('w1', [0, 0], [10, 0]), W('w2', [10, 0], [10, 6])],
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: dims,
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
});
// A 10' piece and the 3 1/2" piece beside it, the small one's figure stepped
// outboard over its own two ticks.
const TWO = () => [DIM(7, [0, -3], [10, -3]), DIM(8, [10, -3], [10 + 3.5 / 12, -3])];

async function open(page, f) {
  await h.openEditor(page, { drawing: f, bucket: BUCKET, url: '/MODEL.html?left=1&lpane=drafting', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('s');
  await page.locator('#objprop-tab').click();
}
const plate = (page, id) => page.evaluate(i => {
  const p = dimTextPlates.find(q => q.dimension.id === i);
  return p ? { x: p.cx, y: p.cy } : null;
}, id);
// ONE PIECE IS A SHIFT-CLICK (jb, 21 Dec 2026): a plain click on a
// dimension takes its whole chain (dim-click-whole-line.spec.js).
async function pickOne(page, xy) {
  await page.keyboard.down('Shift');
  await page.mouse.click(...xy);
  await page.keyboard.up('Shift');
}
async function client(page, p) {
  const box = await page.locator('#plan').boundingBox();
  return [box.x + p.x, box.y + p.y];
}

test('a figure under a foot reads in inches alone; feet stay on the rest', async ({ page }) => {
  await open(page, drawing(TWO()));
  const said = await page.evaluate(() => {
    const F = window.DraftFormatters;
    return [3.5 / 12, 5.5 / 12, 0.5 / 12, 1, 9].map(f => F.formatDimension(f, 'imperial'))
      .concat([F.formatDimension(5.5 / 12, 'imperial', 'both'), F.formatDimension(5.5 / 12, 'metric')]);
  });
  expect(said).toEqual(['3 1/2"', '5 1/2"', '1/2"', '1\'-0"', '9\'-0"', '5 1/2" / 0.140 m', '0.140 m']);
});

test('a click on the small figure takes the dimension, not a DIM POINT, and DELETE takes it', async ({ page }) => {
  await open(page, drawing(TWO()));
  const p = await plate(page, 8);
  expect(p).not.toBeNull();
  await pickOne(page, await client(page, p));
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => selection.map(s => [s.type, s.item.id, s.point || null]))).toEqual([['dimension', 8, null]]);
  await page.keyboard.press('Delete');
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => drawing.dimensions.map(d => d.id))).toEqual([7]);
});

test('dragging the figure moves only the text, with a leader; UNDO, TEXT BACK, save and open keep it right', async ({ page }) => {
  await open(page, drawing(TWO()));
  const p = await plate(page, 7);
  const from = await client(page, p);
  // The first click picks it; the drag is on a picked dimension's figure.
  await pickOne(page, from);
  await page.waitForTimeout(150);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 20, from[1] + 30, { steps: 4 });
  await page.mouse.move(from[0] + 40, from[1] + 60, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  const after = await page.evaluate(() => {
    const d = drawing.dimensions.find(q => q.id === 7);
    return { start: d.start, end: d.end, textAt: d.textAt, picked: selection.map(s => s.item.id) };
  });
  expect(after.start).toEqual({ x: 0, y: 0, z: -3 });
  expect(after.end).toEqual({ x: 10, y: 0, z: -3 });
  expect(after.textAt).toBeTruthy();
  expect(after.picked).toEqual([7]);
  const moved = await plate(page, 7);
  expect(moved.x - p.x).toBeCloseTo(40, 0);
  expect(moved.y - p.y).toBeCloseTo(60, 0);
  // Its own feet: the walls moved, the figure rides along by the same.
  // UNDO puts it back on its line.
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => drawing.dimensions.find(q => q.id === 7).textAt ?? null)).toBeNull();
  // REDO by dragging again, then TEXT BACK in OBJ / PROP.
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 40, from[1] + 60, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  await expect(page.locator('[data-dim-text-back]')).toBeEnabled();
  // Save and open: the record carries it.
  await page.keyboard.press('Escape');
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const saved = await h.savedDrawing(page);
  expect(saved.dimensions.find(q => q.id === 7).textAt).toBeTruthy();
  // TEXT BACK.
  await pickOne(page, await client(page, await plate(page, 7)));
  await page.waitForTimeout(150);
  await page.locator('[data-dim-text-back]').click();
  expect(await page.evaluate(() => drawing.dimensions.find(q => q.id === 7).textAt ?? null)).toBeNull();
});

test('TEXT size steps per dimension, and the format keeps it off the default only', async ({ page }) => {
  await open(page, drawing(TWO()));
  await pickOne(page, await client(page, await plate(page, 7)));
  await page.waitForTimeout(150);
  await page.locator('[data-dim-text-size="1"]').click();
  await page.locator('[data-dim-text-size="1"]').click();
  expect(await page.evaluate(() => drawing.dimensions.map(d => d.textSize ?? null))).toEqual([1.5, null]);
  await expect(page.locator('[data-dim-text-size-shown]')).toHaveText('150%');
  await page.locator('[data-dim-text-size="-1"]').click();
  await page.locator('[data-dim-text-size="-1"]').click();
  expect(await page.evaluate(() => drawing.dimensions[0].textSize ?? null)).toBeNull();
  const read = await page.evaluate(() => {
    const D = (extra) => ({ id: 1, start: { x: 0, y: 0, z: 0 }, end: { x: 5, y: 0, z: 0 }, levelId: 3, view: 'plan', ...extra });
    const out = window.DraftDrawingFormat.dimensions([D({ textSize: 1, textAt: { along: 'x', off: 1 } }),
      { ...D({ textSize: 2, textAt: { along: 1.5, off: -2 } }), id: 2 }], new Set([3]));
    return out.map(d => [d.textSize ?? null, d.textAt ?? null]);
  });
  expect(read).toEqual([[null, null], [2, { along: 1.5, off: -2 }]]);
});

test('a hand-put figure on an AUTO piece comes back after AUTO DIMS lays the level again', async ({ page }) => {
  await open(page, drawing([]));
  const ids = await page.evaluate(() => {
    const r = placeAutoDims(3, 'plan');
    return r === -1 ? null : r.placed.length;
  });
  test.skip(!ids, 'nothing to string on this little plan');
  const kept = await page.evaluate(() => {
    const d = drawing.dimensions.find(q => q.auto);
    d.textAt = { along: 1, off: 2 };
    d.textSize = 1.5;
    const ends = [d.start, d.end].map(p => [p.x, p.z]);
    placeAutoDims(3, 'plan');
    const again = drawing.dimensions.find(q => q.auto && Math.abs(q.start.x - ends[0][0]) < 1e-6
      && Math.abs(q.start.z - ends[0][1]) < 1e-6 && Math.abs(q.end.x - ends[1][0]) < 1e-6);
    return again ? { textAt: again.textAt, textSize: again.textSize } : null;
  });
  expect(kept).toEqual({ textAt: { along: 1, off: 2 }, textSize: 1.5 });
});

// ON A REAL STRING: a 30 x 20 house with 2x4 partitions, AUTO DIMS laid.
// The 3 1/2" figure of a partition's thickness is clicked and DELETEd: that
// piece alone comes off, and AUTO DIMS run again keeps it off.
const V = (x, z) => ({ x, y: 0, z });
const HW = (id, a, b, extra = {}) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: V(...a), end: V(...b), ...extra });
const HOUSE = () => ({
  ...drawing([]),
  walls: [HW('n', [0, 0], [30, 0]), HW('e', [30, 0], [30, 20]), HW('s', [30, 20], [0, 20]), HW('w', [0, 20], [0, 0]),
    HW('p', [0, 8], [12, 8], { wallType: 'stud_2x4' }), HW('q', [12, 0], [12, 20], { wallType: 'stud_2x4' })],
});
test('on an AUTO string the 3 1/2" figure is clicked and DELETEd alone, and stays off', async ({ page }) => {
  await open(page, HOUSE());
  await page.evaluate(() => { pressAutoDims(); });
  await page.waitForTimeout(200);
  const thin = () => page.evaluate(() => dimensions().filter(d => d.auto
    && Math.abs(Math.hypot(d.end.x - d.start.x, d.end.z - d.start.z) - 3.5 / 12) < 1e-3).map(d => d.id));
  const ids = await thin();
  expect(ids.length).toBeGreaterThan(0);
  const target = ids[0];
  const count = await page.evaluate(() => dimensions().filter(d => d.auto).length);
  const label = await page.evaluate(i => {
    const d = dimensions().find(q => q.id === i);
    return window.DraftFormatters.formatDimension(Math.hypot(d.end.x - d.start.x, d.end.z - d.start.z), 'imperial');
  }, target);
  expect(label).toBe('3 1/2"');
  await pickOne(page, await client(page, await plate(page, target)));
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => selection.map(s => [s.type, s.item.id, s.point || null]))).toEqual([['dimension', target, null]]);
  await page.keyboard.press('Delete');
  await page.waitForTimeout(150);
  const afterIds = await thin();
  expect(afterIds.length).toBe(ids.length - 1);
  expect(await page.evaluate(() => dimensions().filter(d => d.auto).length)).toBe(count - 1);
  await page.evaluate(() => { pressAutoDims(); });
  await page.waitForTimeout(150);
  expect((await thin()).length).toBe(ids.length - 1);
});

// jb, 27 Dec 2026: "change the little 'tick' marks and the length of the
// lines ... or maybe change the text and dims at the same time".
test('TICKS and LINES step on their own, ALL TOGETHER steps text with them; saved, and UNDO is one press', async ({ page }) => {
  await open(page, drawing(TWO()));
  await pickOne(page, await client(page, await plate(page, 7)));
  await page.waitForTimeout(150);
  const now = () => page.evaluate(() => { const d = drawing.dimensions[0]; return [d.textSize ?? null, d.tickSize ?? null, d.lineLen ?? null]; });
  const press = name => page.locator(`[data-dim-part="${name}"]`).click();
  await press('tickSize-1');
  await press('lineLen-1'); await press('lineLen-1');
  expect(await now()).toEqual([null, 0.875, 0.75]);
  await expect(page.locator('[data-dim-part-shown="lineLen"]')).toHaveText('75%');
  await expect(page.locator('[data-dim-part-shown="all"]')).toHaveText('DIFFER');
  await press('all-1');
  expect(await now()).toEqual([0.875, 0.875, 0.875]);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const saved = (await h.savedDrawing(page)).dimensions[0];
  expect([saved.textSize, saved.tickSize, saved.lineLen]).toEqual([0.875, 0.875, 0.875]);
  const read = await page.evaluate(d => window.DraftDrawingFormat.dimensions([d, { ...d, id: 99, tickSize: 1, lineLen: 50 }], new Set([3]))
    .map(o => [o.tickSize ?? null, o.lineLen ?? null]), saved);
  expect(read).toEqual([[0.875, 0.875], [null, null]]);
  await page.locator('[data-model-undo]').click();
  expect(await now(), 'one UNDO for the three').toEqual([null, 0.875, 0.75]);
  expect(await page.evaluate(() => drawing.dimensions[1].tickSize ?? null), 'the other dimension is left alone').toBeNull();
});
