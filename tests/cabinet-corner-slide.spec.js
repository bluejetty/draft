// A CABINET SLIDES UP TO THE CORNER, CLEAR OF THE ONE BELOW (jb, 10 Dec
// 2026): "I WOULD LIKE TO MOVE THE 5' CABINET UP A BIT BUT IT IS sticking
// about 6" in on the lower 18" cabinet" -- "seems to not want to push past
// the inside corner of the wall". On the outside of an L the cabinet was
// held at its wall's middle line, short of the corner, and every let go put
// the run a half inch off the far face of the wall turning the corner --
// which only the 18" below could follow, so it crept further in each time.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const CAB = (id, offset, width, side) => ({ id, wallId: 'p', levelId: 3, view: 'plan', kind: 'cabinet', offset, width, depth: 2, side });
// A partition 'p' down from the corner, the wall 't' turning off to the
// right only: side 1 is the corner's outside, side -1 its inside.
const drawing = side => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('p', [10, 0], [10, 16]), W('t', [10, 0], [24, 0]), W('b', [0, 16], [24, 16])],
  fixtures: [CAB('c5', 2.5, 5, side), CAB('c18', 5.25, 1.5, side)],
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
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

// Each piece's ends along z, and its stored offset.
const spans = page => page.evaluate(() => Object.fromEntries(drawing.fixtures.map(f => {
  const g = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, f);
  const zs = g.corners.map(p => p.z);
  return [f.id, { lo: Math.min(...zs), hi: Math.max(...zs), offset: Number(f.offset) }];
})));
async function dragUp(page, at, ft) {
  const c = await page.evaluate(() => window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, drawing.fixtures[0]).center);
  const from = at(c.x, c.z);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0], from[1] - 3, { steps: 2 });
  await page.mouse.move(...at(c.x, c.z - ft), { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(60);
}

test('outside the corner: the 5\' slides up to the corner\'s face, the 18" below never moves', async ({ page }) => {
  const { at } = await open(page, drawing(1));
  const was = await spans(page);
  const c = await page.evaluate(() => window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, drawing.fixtures[0]).center);
  await page.keyboard.press('s');
  await page.mouse.click(...at(c.x, c.z));
  // The far face of 't' (a 2x4, 3 1/2"), where 'p's left face ends.
  const corner = await page.evaluate(() => {
    const FG = window.DraftFixtureGeometry;
    return FG.pieceEnds(drawing.walls, drawing.walls[0], 1)[0];
  });
  expect(corner).toBeLessThan(-0.1);
  for (let k = 0; k < 4; k++) await dragUp(page, at, 0.5);
  const now = await spans(page);
  expect(now.c5.lo, 'up to the corner').toBeCloseTo(corner, 3);
  expect(now.c5.offset, 'drawn where it is kept').toBeCloseTo(corner + 2.5, 3);
  expect(now.c18, 'the 18" stays put').toEqual(was.c18);
});

test('inside the corner: the 5\' holds its half inch off the wall, and the 18" never moves', async ({ page }) => {
  const { at } = await open(page, drawing(-1));
  const was = await spans(page);
  // Stood the half inch off the near face of 't' as the file opens.
  expect(was.c5.lo).toBeCloseTo(1.75 / 12 + 0.5 / 12, 3);
  const c = await page.evaluate(() => window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, drawing.fixtures[0]).center);
  await page.keyboard.press('s');
  await page.mouse.click(...at(c.x, c.z));
  for (let k = 0; k < 3; k++) await dragUp(page, at, 0.5);
  const now = await spans(page);
  expect(now.c5).toEqual(was.c5);
  expect(now.c18).toEqual(was.c18);
});

test('the half inch off a crossing wall is taken from its near face, never its far one', async ({ page }) => {
  await open(page, drawing(1));
  const out = await page.evaluate(() => {
    const FG = window.DraftFixtureGeometry;
    // A wall crossing 'p' both ways, a cabinet 1" into its face.
    const walls = [{ id: 'p', levelId: 3, wallType: 'stud_2x4', refLine: 'center', start: { x: 10, y: 0, z: 0 }, end: { x: 10, y: 0, z: 16 } },
      { id: 'x', levelId: 3, wallType: 'stud_2x4', refLine: 'center', start: { x: 0, y: 0, z: 0 }, end: { x: 24, y: 0, z: 0 } }];
    const cab = { id: 'k', wallId: 'p', levelId: 3, kind: 'cabinet', offset: 1.75 / 12 - 1 / 12 + 1.5, width: 3, depth: 2, side: 1 };
    return FG.settleWallGaps(walls, [cab]).map(e => e.offset - 1.5);
  });
  expect(out.length).toBe(1);
  expect(out[0]).toBeCloseTo(1.75 / 12 + 0.5 / 12, 4);
});
