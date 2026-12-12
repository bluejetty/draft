// ROOF VENTS (jb, 12 Dec 2026): "a BUILD feature that will be used on the
// roofs only when in use when the user clicks on a roof peak, will distibute
// 1ft square roof vents along the ridge on either side to be positioned 6-10
// feet apart (spaced evenly) positioned 1 ft from the ridge and min 1ft from
// the ext wall (int. line) and allow the user to delete and move them
// afterwards". Then: plain squares, no dimensions, a hip's end vents 1'-0"
// in from the ridge's end, "can make the vents 5-10 feet apart".
//
// roof-vents.js is the rules and the spacing; model/34-roof-vents.js the
// tool, the plan, the pick and the drag.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const RING = [[0, 0], [40, 0], [40, 26], [0, 26]];
// refLine 'left' on a clockwise-on-screen ring: the line is the OUTSIDE face,
// the wall's body runs in toward the house.
const M = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'left', baseHeight: 0, topHeight: 8 });
const ROOF = edges => ({ id: 'roof-1', levelId: 7, sourceLevelId: 3,
  points: [[-2, -2], [42, -2], [42, 28], [-2, 28]].map(([x, z]) => ({ x, y: 0, z })),
  edges, overhang: 2, pitch: 6, fascia: 5.5, garage: false, layer: 'A-ROOF' });
const FIXTURE = (edges, extra = {}) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 8 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 1, nextDrawingItemId: 40,
  walls: RING.map((a, i) => M(['n', 'e', 's', 'w'][i], a, RING[(i + 1) % 4])),
  lines: [], floors: [], roofs: [ROOF(edges)], dimensions: [], fixtures: [],
  fenestrations: [], outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  ...extra,
});
const GABLE = ['eave', 'gable', 'eave', 'gable'];
const HIP = ['eave', 'eave', 'eave', 'eave'];

async function open(page, drawing) {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing, url: '/MODEL.html?level=7&left=1&lpane=build' });
  await page.evaluate(() => { view.cx = 20; view.cz = 13; view.scale = 18; paint(); });
  return h.planFrame(page);
}
const vents = page => page.evaluate(() => drawing.roofVents.map(v => ({ id: v.id, x: v.point.x, z: v.point.z })));
const row = (list, z) => list.filter(v => Math.abs(v.z - z) < 1e-6).map(v => v.x).sort((a, b) => a - b);
const gaps = xs => xs.slice(1).map((x, i) => x - xs[i]);

test('ROOF VENT on a gable ridge: two rows 1\'-0" off it, evenly 5-10 ft apart, end vents 1\'-0" in from the inside wall face', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, FIXTURE(GABLE));
  const t = await page.evaluate(() => openingThicknessFt()(drawing.walls[0]));
  await page.evaluate(() => setTool('roofvent'));
  await page.mouse.click(...at(20, 13));
  const list = await vents(page);
  // Near edge 1'-0" off the ridge at z = 13: centres 1'-6" each side.
  const north = row(list, 11.5), south = row(list, 14.5);
  expect(north.length + south.length).toBe(list.length);
  expect(north).toEqual(south);
  // 40' less two walls less 1'-6" each end, at most 10' apart: 4 gaps, 5 vents.
  expect(north).toHaveLength(5);
  const g = gaps(north);
  g.forEach(v => { expect(v).toBeGreaterThanOrEqual(5); expect(v).toBeLessThanOrEqual(10); expect(Math.abs(v - g[0])).toBeLessThan(0.01); });
  // The end vents' outer edge 1'-0" in from the wall's inside face.
  expect(north[0] - 0.5).toBeCloseTo(t + 1, 1);
  expect(40 - (north[4] + 0.5)).toBeCloseTo(t + 1, 1);
  // A second click on the same ridge lays its set fresh, not twice.
  await page.mouse.click(...at(20, 13));
  expect(await vents(page)).toHaveLength(10);
  expect(errors).toEqual([]);
});

test('ROOF VENT on a hip roof: only along the ridge, end vents 1\'-0" in from the ridge\'s ends; a hip is refused', async ({ page }) => {
  const { at } = await open(page, FIXTURE(HIP));
  await page.evaluate(() => setTool('roofvent'));
  // A click on a hip lays nothing.
  await page.mouse.click(...at(5, 5));
  expect(await page.evaluate(() => (drawing.roofVents || []).length)).toBe(0);
  // The ridge runs x 13 to 27 at z 13: end centres 1'-6" in, 11' between, 2 gaps.
  await page.mouse.click(...at(20, 13));
  const list = await vents(page);
  expect(row(list, 11.5)).toEqual([14.5, 20, 25.5]);
  expect(row(list, 14.5)).toEqual([14.5, 20, 25.5]);
});

test('ROOF VENT: picked, dragged anywhere and DELETEd; UNDO puts it back', async ({ page }) => {
  const { at } = await open(page, FIXTURE(HIP));
  await page.evaluate(() => setTool('roofvent'));
  await page.mouse.click(...at(20, 13));
  await page.evaluate(() => setTool(RESTING_TOOL));
  await page.evaluate(() => { snapOn = false; });
  // Pick the middle north vent and drag it 3 ft over.
  await page.mouse.click(...at(20, 11.5));
  expect(await page.evaluate(() => selection.map(s => s.type))).toEqual(['roofvent']);
  await page.mouse.move(...at(20, 11.5));
  await page.mouse.down();
  await page.mouse.move(...at(21.5, 9), { steps: 4 });
  await page.mouse.move(...at(23, 7), { steps: 4 });
  await page.mouse.up();
  const moved = await page.evaluate(() => selection[0].item.point);
  expect(moved.x).toBeCloseTo(23, 0);
  expect(moved.z).toBeCloseTo(7, 0);
  await page.keyboard.press('Delete');
  expect(await page.evaluate(() => drawing.roofVents.length)).toBe(5);
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => drawing.roofVents.length)).toBe(6);
});

test('ROOF VENT: saved and opened again; refused off the ROOF plan', async ({ page }) => {
  const VENT = { id: 'roofvent-9', levelId: 7, point: { x: 20, z: 11.5 }, rot: 0, ridge: '13,13,27,13' };
  const { at } = await open(page, FIXTURE(HIP, { roofVents: [VENT] }));
  expect(await page.evaluate(() => drawing.roofVents)).toEqual([VENT]);
  const says = JSON.parse(await page.locator('#plan').getAttribute('data-roof-vents'));
  expect(says.map(v => v.id)).toEqual(['roofvent-9']);
  await page.mouse.click(...at(20, 11.5));
  expect(await page.evaluate(() => selection.map(s => s.type))).toEqual(['roofvent']);
});
