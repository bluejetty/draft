// LINES ON A SECTION: held, moved by an end, and trimmed (jb, 22 Dec 2026):
// "when i select construction line the blue thick line is too big and
// awkward, can we make it not so big, and might need to adjust the line but
// there is no node at the end of the construction line ... also the Q / cut
// line / doesn't seem to work on the construction lines".
//
// cut-view.js draws a held construction line at the construction stroke's own
// width with a node at each end; model/13 elevLineEndAt / elevTrimPress move
// an end and trim or extend a line against the other lines and the building.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const wall = (id, levelId, view, sx, sz, ex, ez) => ({ id, start: P(sx, sz), end: P(ex, ez), levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', refLine: 'left', baseHeight: 0, topHeight: 8 });
const ring = (base, levelId, view) => [wall(base + 1, levelId, view, 0, 0, 30, 0), wall(base + 2, levelId, view, 30, 0, 30, 20),
  wall(base + 3, levelId, view, 30, 20, 0, 20), wall(base + 4, levelId, view, 0, 20, 0, 0)];
// S1 runs east-west through a 30 x 20 house; along it `u` runs -30..0.
const HOUSE = marks => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'BASEMENT', elev: -9 }],
  activeLevelIdx: 0, nextDrawingItemId: 500, walls: [...ring(100, 3, 'plan'), ...ring(200, 1, 'foundation')],
  floors: [], lines: [{ id: 900, levelId: 3, view: 'plan', start: P(2, 2), end: P(28, 2) }],
  roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [], surfaceOpenings: [],
  stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
  cuts: [{ id: 1, name: 'S1', levelId: 3, startPt: { x: -5, z: 10 }, endPt: { x: 35, z: 10 }, dirVec: { x: 0, z: -1 } }],
  elevationMarks: marks,
});
const line = (id, a, b, extra = {}) => ({ id, cut: 'S1', kind: 'line', a: { u: a[0], e: a[1] }, b: { u: b[0], e: b[1] }, ...extra });

const open = async (page, marks) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing: HOUSE(marks), url: '/MODEL.html?left=1&level=3&view=cut:1', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
};
// A point in the view's feet, as a page press.
const press = async (page, u, e, opts = {}) => {
  const box = await page.locator('#plan').boundingBox();
  const p = await page.evaluate(({ u, e }) => elevPx({ u, e }), { u, e });
  if (opts.shift) await page.keyboard.down('Shift');
  await page.mouse.click(box.x + p.x, box.y + p.y);
  if (opts.shift) await page.keyboard.up('Shift');
};
const mark = (page, id) => page.evaluate(id => {
  const m = drawing.elevationMarks.find(x => x.id === id);
  return m ? { a: m.a, b: m.b, arrows: m.arrows } : null;
}, id);
const round = p => ({ u: Math.round(p.u * 1000) / 1000, e: Math.round(p.e * 1000) / 1000 });

test('a held construction line is drawn thin, with a node at each end, however far in the view is zoomed', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page, [line('c1', [-25, 3], [-5, 3], { constructionLine: true, weight: 'medium' })]);
  // Zoomed well in: the WEIGHT of a line grows with the sheet's ink.
  const box = await page.locator('#plan').boundingBox();
  const mid = await page.evaluate(() => elevPx({ u: -15, e: 3 }));
  await page.mouse.move(box.x + mid.x, box.y + mid.y);
  for (let i = 0; i < 8; i += 1) { await page.mouse.wheel(0, -120); await page.waitForTimeout(40); }
  await press(page, -15, 3);
  await expect.poll(() => page.evaluate(() => elevSelected)).toBe('c1');
  const strokes = await page.evaluate(() => {
    const out = [];
    const was = CanvasRenderingContext2D.prototype.stroke;
    CanvasRenderingContext2D.prototype.stroke = function (...r) {
      if (this.canvas.id === 'plan') out.push({ w: this.lineWidth, c: String(this.strokeStyle), dash: this.getLineDash().length });
      return was.apply(this, r);
    };
    try { paint(); } finally { CanvasRenderingContext2D.prototype.stroke = was; }
    return out;
  });
  const pick = await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('2d');
    c.strokeStyle = skin['draw-selected'] || '#2f6fd6';
    return String(c.strokeStyle);
  });
  const blue = strokes.filter(s => s.c === pick);
  expect(blue.length, 'the held line and its two nodes are drawn in the pick blue').toBeGreaterThanOrEqual(3);
  blue.forEach(s => expect(s.w).toBeLessThanOrEqual(2));
  expect(blue.some(s => s.dash > 0), 'the held construction line keeps its dashes').toBe(true);
  expect(errors).toEqual([]);
});

test('pulling a held line by its end moves that end alone, and it catches the line it is dropped on; UNDO', async ({ page }) => {
  await open(page, [line('c1', [-25, 3], [-5, 3], { constructionLine: true }), line('v1', [-15, 0], [-15, 6])]);
  await press(page, -20, 3);
  await expect.poll(() => page.evaluate(() => elevSelected)).toBe('c1');
  const box = await page.locator('#plan').boundingBox();
  const from = await page.evaluate(() => elevPx({ u: -5, e: 3 }));
  const to = await page.evaluate(() => elevPx({ u: -15.05, e: 5 }));
  await page.mouse.move(box.x + from.x, box.y + from.y);
  await page.mouse.down();
  await page.mouse.move(box.x + (from.x + to.x) / 2, box.y + (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(box.x + to.x, box.y + to.y, { steps: 4 });
  await page.mouse.up();
  const after = await mark(page, 'c1');
  expect(round(after.a)).toEqual({ u: -25, e: 3 });
  // Caught onto the vertical line, not left a hair off it.
  expect(after.b.u).toBeCloseTo(-15, 3);
  expect(after.b.e).toBeCloseTo(5, 1);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => round((await mark(page, 'c1')).b)).toEqual({ u: -5, e: 3 });
});

test('TRIM on a section takes away the pressed piece of a construction line, splits it between two crossings, and leaves the plan alone', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page, [
    line('c1', [-25, 3], [-5, 3], { constructionLine: true, arrows: 'both' }),
    line('v1', [-15, 0], [-15, 6]),
    line('v2', [-10, 0], [-10, 6]),
    line('v3', [-20, 0], [-20, 6]),
  ]);
  const planBefore = await page.evaluate(() => JSON.stringify(drawing.lines));
  await page.evaluate(() => setTool('trim'));
  // Between the two crossings: the middle goes, two lines are left, each
  // keeping its own end's arrow.
  await press(page, -12.5, 3);
  await expect.poll(() => page.evaluate(() => drawing.elevationMarks.length)).toBe(5);
  const c1 = await mark(page, 'c1');
  expect(round(c1.a)).toEqual({ u: -25, e: 3 });
  expect(round(c1.b)).toEqual({ u: -15, e: 3 });
  expect(c1.arrows).toBe('start');
  const rest = await page.evaluate(() => drawing.elevationMarks.slice(-1)[0]);
  expect(round(rest.a)).toEqual({ u: -10, e: 3 });
  expect(round(rest.b)).toEqual({ u: -5, e: 3 });
  expect(rest.constructionLine).toBe(true);
  expect(rest.arrows).toBe('end');
  // An end piece: the line is shortened to the crossing.
  await press(page, -22.5, 3);
  expect(round((await mark(page, 'c1')).a)).toEqual({ u: -20, e: 3 });
  // Nothing of the hidden plan was trimmed through the view.
  expect(await page.evaluate(() => JSON.stringify(drawing.lines))).toBe(planBefore);
  // UNDO: the end trim, then the split, each in one step.
  await page.keyboard.press('Control+z');
  expect(round((await mark(page, 'c1')).a)).toEqual({ u: -25, e: 3 });
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => drawing.elevationMarks.length)).toBe(4);
  const back = await mark(page, 'c1');
  expect(round(back.b)).toEqual({ u: -5, e: 3 });
  expect(back.arrows).toBe('both');
  expect(errors).toEqual([]);
});

test('Shift with TRIM runs a section line on to the next line it meets', async ({ page }) => {
  await open(page, [line('c1', [-25, 3], [-18, 3], { constructionLine: true }), line('v1', [-15, 0], [-15, 6])]);
  await page.evaluate(() => setTool('trim'));
  await press(page, -19, 3, { shift: true });
  expect(round((await mark(page, 'c1')).b)).toEqual({ u: -15, e: 3 });
});
