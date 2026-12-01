// CORNERS CATCH CORNERS AS FIXTURES MOVE (jb, 1 Dec 2026): "i'm trying to
// move cabinets and corner snaps don't seem to work when i try too" -- his
// new ISLAND, counter overhanging, moved up to the wall cabinets' corner.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const CAB = (id, offset) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind: 'cabinet', offset, width: 3, depth: 2, side: 1 });
// A seating island 6' long, 5' off the top wall, counter 1" past its ends and
// back, 13 1/2" past its seating side.
const ISLAND = { id: 'isl', wallId: 'a', levelId: 3, view: 'plan', kind: 'island', offset: 6, width: 6, depth: 2, side: 1, standoff: 5,
  overhang: { front: 13.5 / 12, back: 1 / 12, left: 1 / 12, right: 1 / 12 }, kneeWall: true };
const LINE = (id, a, b) => ({ id, levelId: 3, view: 'plan', start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const drawing = (more = {}) => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('a', [0, 0], [24, 0]), W('b', [0, 0], [0, 16]), W('c', [24, 0], [24, 16]), W('d', [0, 16], [24, 16])],
  fixtures: [CAB('c1', 14.5), CAB('c2', 17.5)],
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  ...more,
});

async function open(page, d) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), d);
  await page.goto('/MODEL.html?level=3');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

// Every corner a piece shows (its box, an island's counter too), world feet.
const cornersOf = (page, id) => page.evaluate(id => {
  const FG = window.DraftFixtureGeometry;
  const f = drawing.fixtures.find(x => x.id === id);
  const geo = FG.fixtureGeometry(drawing.walls, f);
  return [...geo.corners, ...(f.kind === 'island' ? FG.islandCounterRing(f, geo) : [])].map(p => [p.x, p.z]);
}, id);
const centreOf = (page, id) => page.evaluate(id => window.DraftFixtureGeometry
  .fixtureGeometry(drawing.walls, drawing.fixtures.find(x => x.id === id)).center, id);
const shares = (a, b) => a.some(p => b.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6));
const magnet = async page => JSON.parse(await page.locator('#plan').getAttribute('data-snap-magnet') || 'null');
async function dragHeld(page, from, to) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 4, from[1] + 4, { steps: 2 });
  await page.mouse.move(...to, { steps: 10 });
  await page.waitForTimeout(80);
}

test('the island\'s counter corner catches a wall cabinet\'s front corner, ring lit, under MOVE', async ({ page }) => {
  const { at } = await open(page, drawing({ fixtures: [CAB('c1', 14.5), CAB('c2', 17.5), ISLAND] }));
  const cab = await cornersOf(page, 'c1');
  const isl = await cornersOf(page, 'isl');
  // The counter's top-right corner, and the cabinet's front-left one.
  const counterTR = isl.slice(4).reduce((b, p) => (p[0] - p[1] > b[0] - b[1] ? p : b));
  const cabFL = cab.reduce((b, p) => (p[1] - p[0] > b[1] - b[0] ? p : b));
  const c = await centreOf(page, 'isl');
  await page.keyboard.press('s');
  await page.mouse.click(...at(c.x, c.z));
  await page.keyboard.press('m');
  // The hand takes the island to an inch and a bit short of that corner.
  const want = { x: cabFL[0] - counterTR[0] - 0.09, z: cabFL[1] - counterTR[1] + 0.07 };
  expect(await page.evaluate(() => tsquareLive()), 'T-SQUARE off in this file').toBe(false);
  await dragHeld(page, at(c.x, c.z), at(c.x + want.x, c.z + want.z));
  const lit = await magnet(page);
  await page.mouse.up();
  const after = await cornersOf(page, 'isl');
  expect(shares(after, [cabFL]), 'a counter corner sits on the cabinet\'s corner').toBe(true);
  expect(lit?.at?.[0]).toBeCloseTo(cabFL[0], 6);
});

test('a cabinet slid along its wall puts its front corner on a node', async ({ page }) => {
  const d = drawing();
  const { at } = await open(page, d);
  const cab = await cornersOf(page, 'c1');
  const front = Math.max(...cab.map(p => p[1]));
  // A line out in the room ending at x = 10, on the cabinets' front line.
  await page.evaluate(([f]) => { drawing.lines.push({ id: 'L', levelId: 3, view: 'plan', start: { x: 10, y: 0, z: f + 4 }, end: { x: 10, y: 0, z: f } }); paint(); }, [front]);
  const c = await centreOf(page, 'c1');
  await page.keyboard.press('s');
  await page.mouse.click(...at(c.x, c.z));
  // SELECT drag: its left side (13) to just short of 10 -- 1" over.
  await dragHeld(page, at(c.x, c.z), at(c.x - 3 + 1 / 12, c.z));
  await page.mouse.up();
  const after = await cornersOf(page, 'c1');
  expect(Math.min(...after.map(p => p[0])), 'its left side on the line\'s end').toBeCloseTo(10, 6);
});

test('two picked cabinets pulled into the room as a block catch a corner too', async ({ page }) => {
  const d = drawing();
  const { at } = await open(page, d);
  await page.evaluate(() => { drawing.lines.push({ id: 'L', levelId: 3, view: 'plan', start: { x: 8, y: 0, z: 10 }, end: { x: 8, y: 0, z: 6 } }); paint(); });
  const c1 = await cornersOf(page, 'c1');
  const left = Math.min(...c1.map(p => p[0])), back = Math.min(...c1.map(p => p[1]));
  await page.keyboard.press('s');
  const m = await centreOf(page, 'c1');
  await page.mouse.click(...at(m.x, m.z));
  await page.keyboard.down('Shift');
  await page.mouse.click(...at(m.x + 3, m.z));
  await page.keyboard.up('Shift');
  await page.keyboard.press('m');
  // Their back-left corner to an inch off the line's end at (8, 6).
  await dragHeld(page, at(m.x, m.z), at(m.x + (8 - left) + 0.08, m.z + (6 - back) - 0.06));
  await page.mouse.up();
  const after = await cornersOf(page, 'c1');
  expect(shares(after, [[8, 6]]), 'the corner sits on the line\'s end').toBe(true);
  const c2 = await cornersOf(page, 'c2');
  expect(Math.min(...c2.map(p => p[0])) - Math.min(...after.map(p => p[0])), 'still side by side').toBeCloseTo(3, 6);
});
