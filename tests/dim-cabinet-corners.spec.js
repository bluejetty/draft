// A DIMENSION SNAPS TO A CABINET'S CORNERS (jb, 8 Dec 2026: "can you make the
// corners of the cabinets (and peninsula ... so i can snap a dimension to
// it"): with the DIMENSION tool up, every corner of a piece's box, of a
// peninsula's corner deck, and of the counter as drawn (its overhang, where
// it turns over the deck, where it meets the wall) catches a point as a wall
// end does -- and the dimension holds the piece, so sliding it along its
// wall takes the dimension's end with it.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8 });
const F = (id, kind, offset, width, extra = {}) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind, layer: 'A-FIXT',
  offset, width, depth: 2, side: 1, ...extra });
// A 30' wall along z = 0, the room on +z; two cabinets on it ending at x 6.5.
const drawing = () => ({
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 20,
  walls: [W('a', [0, 0], [30, 0]), W('b', [0, 0], [0, 14]), W('c', [30, 0], [30, 14])],
  fixtures: [F('c1', 'cabinet', 2, 3), F('c2', 'cabinet', 5, 3)],
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
async function open(page, url = '/MODEL.html?left=1&lpane=build&level=3') {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: drawing(), bucket: 'model-drawing', url, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
}
const press = async (page, x, z) => {
  const fr = await h.planFrame(page);
  await page.mouse.move(...fr.at(x, z));
  await page.waitForTimeout(40);
  await page.mouse.click(...fr.at(x, z));
  await page.waitForTimeout(120);
};
async function armDimension(page) {
  await page.evaluate(() => document.activeElement?.blur?.());
  const key = page.locator('[data-tool-key="dimension"]');
  if (await key.getAttribute('aria-pressed') !== 'true') await page.keyboard.press('d');
  await expect(key).toHaveAttribute('aria-pressed', 'true');
}
// The corners the DIMENSION tool catches now, rounded.
const corners = page => page.evaluate(() => fixtureDimCorners().map(c => ({ x: +c.x.toFixed(4), z: +c.z.toFixed(4),
  id: c.fixture ? c.fixture.id : null, end: c.end })));
const near = (list, x, z) => list.find(c => Math.abs(c.x - x) < 1e-3 && Math.abs(c.z - z) < 1e-3);
const hand = page => page.evaluate(() => (drawing.dimensions || []).filter(d => d.layer === 'A-DIMS-HAND')
  .map(d => ({ start: d.start, end: d.end, startRef: d.startRef || null, endRef: d.endRef || null })));
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

test('the DIMENSION tool catches the box corners and the counter\'s outside corners, not the joint in line', async ({ page }) => {
  await open(page);
  // Not while some other tool is up.
  expect(await page.evaluate(() => fixtureNodes().length)).toBe(0);
  await armDimension(page);
  const list = await corners(page);
  const face = 1.75 / 12, inch = 1 / 12;
  const front = await page.evaluate(() => window.DraftFixtureGeometry.COUNTER_OVERHANG_FT);
  // The cabinets' boxes: half an inch off the wall face, 2' deep.
  const g = await page.evaluate(() => {
    const FG = window.DraftFixtureGeometry;
    const c = FG.fixtureGeometry(drawing.walls, drawing.fixtures.find(f => f.id === 'c2')).corners;
    return { x1: Math.max(...c.map(p => p.x)), z1: Math.max(...c.map(p => p.z)) };
  });
  expect(near(list, g.x1, g.z1)).toBeTruthy();
  // The counter's front corner out past the box by the overhang, at the run's end.
  const counterFront = near(list, g.x1, g.z1 + front);
  expect(counterFront, JSON.stringify(list)).toBeTruthy();
  expect(counterFront.end).toBeGreaterThanOrEqual(100);
  // ... and where the counter's end meets the wall face.
  expect(near(list, g.x1, face)).toBeTruthy();
  // Where the two cabinets' tops run on in line (x 5) is no corner of the counter.
  const lx = await page.evaluate(() => {
    const FG = window.DraftFixtureGeometry;
    const c = FG.fixtureGeometry(drawing.walls, drawing.fixtures.find(f => f.id === 'c1')).corners;
    return Math.max(...c.map(p => p.x));
  });
  expect(list.filter(c => Math.abs(c.x - lx) < 1e-3 && Math.abs(c.z - (g.z1 + front)) < 1e-3 && c.end >= 100)).toEqual([]);
  expect(inch).toBeGreaterThan(0);
});

test('a dimension put on two counter corners lands on them, holds them, and follows the cabinet slid along its wall', async ({ page }) => {
  // No BUILD rail over the run's left end.
  await open(page, '/MODEL.html?level=3');
  await armDimension(page);
  const list = await corners(page);
  const front = Math.max(...list.map(c => c.z));
  const xs = list.filter(c => Math.abs(c.z - front) < 1e-3).map(c => c.x).sort((a, b) => a - b);
  const [x0, x1] = [xs[0], xs[xs.length - 1]];
  // A hair off each corner, inside the 2" catch.
  await press(page, x0 + 0.06, front + 0.05);
  await press(page, x1 - 0.06, front + 0.05);
  await page.keyboard.press('Enter');
  await press(page, (x0 + x1) / 2, front + 2);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  const [d] = await hand(page);
  expect(d).toBeTruthy();
  expect(Math.abs(Math.abs(d.end.x - d.start.x) - (x1 - x0))).toBeLessThan(1e-4);
  expect(d.startRef?.kind).toBe('fixture');
  expect(d.endRef?.kind).toBe('fixture');
  // Slide the right-hand cabinet a foot along its wall: its end goes with it.
  const right = d.startRef.id === 'c2' ? 'start' : 'end';
  await page.evaluate(() => { drawing.fixtures.find(f => f.id === 'c2').offset += 1; });
  await page.mouse.move(5, 5);
  await page.mouse.move(400, 400);
  await page.waitForTimeout(250);
  const [after] = await hand(page);
  expect(Math.abs(after[right].x - d[right].x - 1)).toBeLessThan(1e-4);
  // Saved and opened again, the refs stay.
  const out = await page.evaluate(() => window.DraftDrawingFormat.dimensions(JSON.parse(JSON.stringify(drawing.dimensions)),
    new Set(drawing.levels.map(l => l.id))));
  expect(JSON.stringify(out)).toContain('"kind":"fixture"');
  // DELETE the cabinet and the dimension goes with it.
  const gone = await page.evaluate(() => {
    drawing.fixtures = drawing.fixtures.filter(f => f.id !== 'c2');
    return sweepDimsOfTheGone().length;
  });
  expect(gone).toBe(1);
});

test('a peninsula\'s box, deck and the counter turning over the deck all catch', async ({ page }) => {
  await open(page);
  await page.locator('[data-fixture-kind="peninsula"]').click();
  await press(page, 8, 1);
  await page.keyboard.press('Escape');
  await armDimension(page);
  const list = await corners(page);
  const p = await page.evaluate(() => {
    const FG = window.DraftFixtureGeometry;
    const f = drawing.fixtures.find(x => FG.peninsulaOf(x));
    const g = FG.fixtureGeometry(drawing.walls, f);
    return { id: f.id, deck: g.decks[0].map(q => [q.x, q.z]), box: g.corners.map(q => [q.x, q.z]),
      ring: FG.islandCounterRing(f, g).map(q => [q.x, q.z]) };
  });
  p.box.concat(p.deck).forEach(([x, z]) => expect(near(list, x, z), `box/deck ${x},${z}`).toBeTruthy());
  // Every corner of the peninsula's top that stands off the wall.
  // (Its corner where it runs on in line with the run's front is no corner.)
  p.ring.filter(([x, z]) => z > 0.2 && x > 6.6).forEach(([x, z]) => {
    const c = near(list, x, z);
    expect(c, `counter ${x},${z}`).toBeTruthy();
    expect(c.id).toBe(p.id);
  });
  // Where the top turns in over the deck: the inside corner too.
  expect(near(list, 6.75, p.ring[1][1])).toBeTruthy();
});
