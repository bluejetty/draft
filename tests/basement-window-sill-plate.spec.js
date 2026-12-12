// A SILL PLATE UNDER A BASEMENT WINDOW (jb, 12 Dec 2026).
//
// "where windows are installed can we show the top of the foundation wall
// under the window as a 1.5" sill plate? ... very top of conc under the
// window ... 5.5" x 1.5"". On the section, the concrete under a window in a
// foundation wall stops 1 1/2" short of the window's sill, and a 2x6 plate
// (5 1/2" x 1 1/2") lies on it, flush with the window unit's outside face.
// The window itself does not move. cut-view.js, after paintSectionWindow.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const STOCK = 'wt_stock_conc8_bsmt';
const loop = [['n', [0, 0], [20, 0]], ['e', [20, 0], [20, 16]], ['s', [20, 16], [0, 16]], ['w', [0, 16], [0, 0]]];
const F = (id, a, b) => ({ id: 'f' + id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 1, view: 'foundation', wallType: STOCK, widthIn: 14, refLine: 'left', baseHeight: 0, topHeight: 8 });
const M = (id, a, b) => ({ id: 'm' + id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'left', baseHeight: 0, topHeight: 9 });
const drawing = (withMain = true) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 4, nextDrawingItemId: 40,
  walls: [...loop.map(([i, a, b]) => F(i, a, b)), ...(withMain ? loop.map(([i, a, b]) => M(i, a, b)) : [])],
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [],
  fenestrations: [{ id: 'bw', wallId: 'fn', levelId: 1, view: 'foundation', type: 'window',
    offset: 8, width: 3, sillHeight: 5, headHeight: 7 + 4 / 12 }],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  cuts: [{ id: 1, name: 'S1', startPt: { x: 8, z: -3 }, endPt: { x: 8, z: 19 }, dirVec: { x: 1, z: 0 }, elev: 0, levelId: null }],
});

async function open(page, saved) {
  page.__errors = [];
  page.on('pageerror', e => page.__errors.push(String(e)));
  await h.openEditor(page, { drawing: saved, bucket: 'model-drawing', url: '/MODEL.html?left=1&right=1&level=3&view=cut%3A1&mode=day', webgl: false });
  const says = () => page.evaluate(() => JSON.parse(document.getElementById('plan').getAttribute('data-section-window-sill-plates') || 'null'));
  await expect.poll(says).not.toBeNull();
  return says();
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

test('a 5 1/2" x 1 1/2" plate under the basement window, the concrete stopped under it, flush with the window\'s outside face', async ({ page }) => {
  const plates = await open(page, drawing());
  expect(plates.length).toBe(1);
  const [p] = plates;
  expect(p.wall).toBe('fn');
  expect((p.hi - p.lo) * 12).toBeCloseTo(5.5, 1);
  expect((p.top - p.bottom) * 12).toBeCloseTo(1.5, 2);
  // Within the concrete, against its outside face (the north wall's outside
  // is the high end along this cut, where the drain tile lies).
  expect(p.out).toBe(1);
  expect(p.hi).toBeCloseTo(p.concHi, 3);
  expect(p.lo).toBeGreaterThan(p.concLo);
});

test('no wall over it: the plate still lies flush with the concrete\'s outside face', async ({ page }) => {
  const plates = await open(page, drawing(false));
  expect(plates.length).toBe(1);
  expect((plates[0].hi - plates[0].lo) * 12).toBeCloseTo(5.5, 1);
  expect(plates[0].hi).toBeCloseTo(plates[0].concHi, 3);
});

test('a section that misses the window draws no plate', async ({ page }) => {
  const saved = drawing();
  saved.cuts[0].startPt.x = 14; saved.cuts[0].endPt.x = 14;
  expect(await open(page, saved)).toEqual([]);
});
