// CABINETS AGAINST THE BASEMENT'S CONCRETE (jb, 4 Dec 2026): "the 28
// cabinet corner is working nice but this base drawers is not snapping in
// proper spot in corner" -- "fridge not snapping in right spot either". On
// the BASEMENT plan the room's walls are the FOUNDATION walls it draws under
// its own, and a piece let go against one stood "ON NO WALL". Now it goes on
// that wall as on any other: its back to the face, the half inch off the
// wall at its end, its side against the piece beside it.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
// The foundation ring, 8" concrete drawn on its outside line, clockwise: its
// room face 8" in. The back wall along z = 0, the side wall along x = 0.
const F = (id, a, b) => ({ id, levelId: 1, view: 'foundation', wallType: 'concrete_8', refLine: 'left',
  baseHeight: 0, topHeight: 8, start: P(...a), end: P(...b) });
const IN = 1 / 12, FACE = 8 * IN, GAP = 0.5 * IN;
const FILE = fixtures => ({
  version: 1, board: 'drafting', nextDrawingItemId: 50,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0, visible: true }, { id: 1, name: 'FOUNDATION', elev: -9, visible: true }],
  activeLevelIdx: 1,
  walls: [F('back', [0, 0], [20, 0]), F('right', [20, 0], [20, 14]), F('front', [20, 14], [0, 14]), F('side', [0, 14], [0, 0])],
  fixtures, fenestrations: [], lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [], shapes: [], surfaceOpenings: [],
  stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [], floors: [],
});
// A FREE PIECE, its back on a line running +x at z.
const free = (id, kind, x, z, width, depth) => ({ id, wallId: null, levelId: 1, view: 'plan', kind, layer: 'A-FIXT',
  host: { id: `free:${id}`, start: P(x - width, z), end: P(x + width, z), wallType: 'stud_2x4', refLine: 'center', levelId: 1, view: 'plan' },
  offset: width, width, depth, side: 1 });

async function open(page, fixtures) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await page.setViewportSize({ width: 1000, height: 700 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), FILE(fixtures));
  await page.goto('/MODEL.html?level=1&view=plan');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

// Drag piece `id` by its middle so its middle ends at `to`.
async function drag(page, at, id, to) {
  const c = await page.evaluate(id => window.DraftFixtureGeometry
    .fixtureGeometry(drawing.walls, drawing.fixtures.find(f => f.id === id)).center, id);
  await page.keyboard.press('s');
  const from = at(c.x, c.z);
  await page.mouse.click(...from);
  await page.waitForTimeout(100);
  await page.mouse.down();
  await page.mouse.move(from[0] + 5, from[1] + 5, { steps: 2 });
  await page.mouse.move(...at(to.x, to.z), { steps: 12 });
  await page.waitForTimeout(80);
  await page.mouse.up();
  await page.waitForTimeout(200);
  return page.evaluate(id => drawing.fixtures.find(f => f.id === id), id);
}

test('DRAWERS let go against the foundation wall go on it, back to the face, shown on the BASEMENT plan', async ({ page }) => {
  const { at } = await open(page, [free('d', 'drawerbase', 6, 5, 2, 2)]);
  const got = await drag(page, at, 'd', { x: 6, z: FACE + 0.1 + 1 });
  expect(got.wallId).toBe('back');
  await expect(page.locator('#strip, [data-strip]').first()).not.toContainText('ON NO WALL', { ignoreCase: true });
  const geo = await page.evaluate(() => {
    const g = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, drawing.fixtures[0]);
    return { back: Math.min(...g.corners.map(p => p.z)), shown: fixtures().some(f => f.id === 'd') };
  });
  expect(geo.back, 'the half inch off the concrete face').toBeCloseTo(FACE + GAP, 3);
  expect(geo.shown).toBe(true);
});

test('DRAWERS let go 2" short of the corner sit the half inch off the side foundation wall', async ({ page }) => {
  const { at } = await open(page, [free('d', 'drawerbase', 6, 5, 2, 2)]);
  const got = await drag(page, at, 'd', { x: FACE + 2 * IN + 1, z: FACE + 0.1 + 1 });
  expect(got.wallId).toBe('back');
  expect(got.offset).toBeCloseTo(FACE + GAP + 1, 3);
});

test('a FRIDGE let go beside the DRAWERS on the foundation wall stands against their side', async ({ page }) => {
  const DRAW = { id: 'd', wallId: 'back', levelId: 1, view: 'plan', kind: 'drawerbase', layer: 'A-FIXT', offset: 4, width: 2, depth: 2, side: 1 };
  const { at } = await open(page, [DRAW, free('r', 'fridge', 12, 6, 3, 2.5)]);
  // Its left side 1" off the drawers' right side, its back near the wall.
  const got = await drag(page, at, 'r', { x: 5 + IN + 1.5, z: FACE + 0.1 + 1.25 });
  expect(got.wallId).toBe('back');
  expect(got.offset - got.width / 2, 'against the drawers').toBeCloseTo(5, 2);
});
