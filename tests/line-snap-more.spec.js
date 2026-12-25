// A LINE CATCHES A BEAM'S END, A CABINET'S CORNER AND A ROOM TAG'S AREA
// CORNER (jb, 25 Dec 2026: "do the snapping", off the audit's list).
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const FILE = {
  version: 1, board: 'drafting', levels: [{ id: 1, name: 'FOUNDATION', elev: -9 }, { id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('a', [0, 0], [40, 0]), W('b', [0, 0], [0, 30]), W('c', [40, 0], [40, 30]), W('d', [0, 30], [40, 30])],
  fixtures: [
    { id: 'c1', wallId: 'a', levelId: 3, view: 'plan', kind: 'cabinet', offset: 30, width: 3, depth: 2, side: 1 },
    { id: 'free', wallId: null, host: { id: 'free:x', start: { x: 24, y: 0, z: 20 }, end: { x: 34, y: 0, z: 20 }, wallType: 'stud_2x4', refLine: 'center', levelId: 3, view: 'plan' },
      levelId: 3, view: 'plan', kind: 'cabinet', offset: 5, width: 3, depth: 2, side: 1 },
  ],
  beams: [{ id: 1, levelId: 1, view: 'foundation', mode: 'flush', start: { x: 8, y: 0, z: 10 }, end: { x: 18, y: 0, z: 10 } }],
  roomTags: [{ id: 'rt', levelId: 3, view: 'plan', name: 'DEN', areaSqFt: 0, at: { x: 10, z: 21 },
    points: [{ x: 6, z: 18 }, { x: 14, z: 18 }, { x: 14, z: 24 }, { x: 6, z: 24 }] }],
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], columns: [], boneyardOutlines: [], levelLocks: [], underlays: [],
};
async function open(page, url = '/MODEL.html?level=3') {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), FILE);
  await page.goto(url);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

// A line drawn from open floor to an inch and a bit off `want`: where it ends.
async function lineTo(page, at, from, want) {
  await page.keyboard.press('l');
  await page.mouse.click(...at(...from));
  const p = at(want[0] + 0.12, want[1] + 0.1);
  await page.mouse.move(p[0] - 3, p[1] - 3);
  await page.mouse.move(...p, { steps: 3 });
  await page.mouse.click(...p);
  await page.keyboard.press('Escape');
  return page.evaluate(() => { const l = drawing.lines.at(-1); return l && [l.end.x, l.end.z]; });
}
const frontCorner = (page, id) => page.evaluate(id => {
  const geo = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, drawing.fixtures.find(f => f.id === id));
  const c = geo.corners.reduce((b, p) => (p.z - p.x > b.z - b.x ? p : b));
  return [c.x, c.z];
}, id);
const lands = (got, want) => {
  expect(got).toBeTruthy();
  expect(got[0]).toBeCloseTo(want[0], 6);
  expect(got[1]).toBeCloseTo(want[1], 6);
};

test('a beam\'s end', async ({ page }) => {
  const { at } = await open(page, '/MODEL.html?level=1&view=foundation');
  lands(await lineTo(page, at, [21.3, 14.7], [18, 10]), [18, 10]);
});
test('a room tag\'s area corner', async ({ page }) => {
  const { at } = await open(page);
  lands(await lineTo(page, at, [18.3, 13.7], [14, 18]), [14, 18]);
});
test('a cabinet\'s front corner, on a wall and standing free', async ({ page }) => {
  const { at } = await open(page);
  for (const id of ['c1', 'free']) {
    await page.keyboard.press('s');
    const want = await frontCorner(page, id);
    lands(await lineTo(page, at, [want[0] - 4.3, want[1] + 3.7], want), want);
  }
});
test('a line on a beam\'s end keeps its own end: moving the beam leaves it', async ({ page }) => {
  const { at } = await open(page, '/MODEL.html?level=1&view=foundation');
  await lineTo(page, at, [21.3, 14.7], [18, 10]);
  const [shared, x] = await page.evaluate(() => [drawing.lines.at(-1).end === drawing.beams[0].end, drawing.lines.at(-1).end.x]);
  expect(x).toBeCloseTo(18, 6);
  expect(shared).toBe(false);
});
