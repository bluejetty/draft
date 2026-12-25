// A FIXTURE'S MIDDLE CATCHES THE MIDDLE OF ITS SPACE (jb, 24 Dec 2026: "can we
// make the sink and other cabinets and fixtures get a node in the center (like
// the walls earlier) so i can move it to the center - i'l like the outside
// edges to even out -  seems like they like to STICK to the side wall").
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8,
  start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const HALF = 1.75 / 12;        // a 2x4's face off its line
const FX = (id, kind, offset, width, more = {}) => ({ id, wallId: 'back', levelId: 3, view: 'plan', kind, layer: 'A-FIXT',
  offset, width, depth: 2, side: 1, ...more });
// A room `inside` feet between its side walls' faces, back wall along z = 0.
const drawing = (inside, fixtures) => {
  const w = inside + 2 * HALF;
  return { version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
    walls: [W('back', [0, 0], [w, 0]), W('l', [0, 0], [0, 10]), W('r', [w, 0], [w, 10]), W('f', [0, 10], [w, 10])], fixtures,
    lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [], surfaceOpenings: [], stairs: [],
    notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [] };
};
async function open(page, inside, fixtures) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openEditor(page, { drawing: drawing(inside, fixtures), bucket: 'model-drawing', url: '/MODEL.html?level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  await page.keyboard.press('s');
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const offset = (page, id) => page.evaluate(i => drawing.fixtures.find(f => f.id === i).offset, id);
// Pick it by its body, then carry it `px` along its wall from its body.
async function slide(page, at, x, px, { move = false, letGo = true } = {}) {
  const [sx, sy] = at(x, 1);
  await page.mouse.click(sx, sy);
  await expect.poll(() => page.evaluate(() => selection.map(s => s.type).join())).toBe('fixture');
  if (move) await page.keyboard.press('m');
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + Math.sign(px) * 12, sy, { steps: 3 });
  await page.mouse.move(sx + px, sy, { steps: 6 });
  if (letGo) { await page.mouse.up(); await page.waitForTimeout(120); }
}

for (const move of [false, true]) {
  test(`a 66 in a 5'-8" room goes to the middle, an inch each side${move ? ', by MOVE' : ''}; pushed on, to the wall`, async ({ page }) => {
    const inside = 68 / 12, mid = HALF + inside / 2, stuck = HALF + 0.5 / 12 + 66 / 24;
    const { at } = await open(page, inside, [FX('v', 'vanity', stuck, 5.5)]);
    await slide(page, at, HALF + 1, 2, { move, letGo: false });
    const lit = JSON.parse(await page.locator('#plan').getAttribute('data-snap-magnet') || 'null');
    expect(lit?.kind, 'the orange ring, on its middle').toBe('node');
    expect(lit.at[0]).toBeCloseTo(mid, 3);
    await page.mouse.up();
    await page.waitForTimeout(120);
    expect(await offset(page, 'v'), 'an inch at each end').toBeCloseTo(mid, 6);
    // It stays there: the half inch rule does not pull it back.
    await page.locator('#save').click();
    await h.waitForSaved(page);
    await page.reload();
    await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
    expect(await offset(page, 'v')).toBeCloseTo(mid, 6);
    await page.keyboard.press('0');
    await page.waitForTimeout(200);
    await page.keyboard.press('s');
    const f2 = await h.planFrame(page);
    await slide(page, f2.at, HALF + 1, 60, { move });
    expect(await offset(page, 'v'), 'pushed well past, it goes over').toBeGreaterThan(mid + 0.03);
    await page.keyboard.press('Control+z');
    expect(await offset(page, 'v')).toBeCloseTo(mid, 6);
  });
}

test('a fridge in a wide room catches the middle by it, and only by it', async ({ page }) => {
  const mid = HALF + 5;
  const { at } = await open(page, 10, [FX('t', 'fridge', mid - 2, 3)]);
  const px = await page.evaluate(() => view.scale);
  await slide(page, at, mid - 2, 2 * px + 4);
  expect(await offset(page, 't')).toBeCloseTo(mid, 6);
  await slide(page, at, mid, px);
  expect(await offset(page, 't')).toBeCloseTo(mid + 1, 1);
});

test('the space is measured to a neighbour too, and a sink to the cabinet it sits in', async ({ page }) => {
  await open(page, 10, []);
  const got = await page.evaluate(half => {
    const FG = window.DraftFixtureGeometry, fx = (id, kind, offset, width) => ({ id, wallId: 'back', levelId: 3, view: 'plan', kind, offset, width, depth: 2, side: 1 });
    const r = s => s && [s.mid - half, s.spare, s.walls].map(v => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v));
    const cab = fx('c', 'cabinet', half + 2, 4), fr = fx('f', 'fridge', half + 6, 3), sink = fx('s', 'sink', half + 1.5, 2);
    const lone = drawing.walls.filter(w => w.id === 'back');
    return [r(FG.centreSpace(drawing.walls, [cab, fr], fr)), r(FG.centreSpace(drawing.walls, [cab, fr, sink], sink)),
      FG.centreSpace(lone, [fr], fr), FG.centreSpace(drawing.walls, [fx('r', 'rod', 4, 2)], fx('r', 'rod', 4, 2))];
  }, HALF);
  expect(got).toEqual([[7, 1.5, false], [2, 1, false], null, null]);
});

test('its centre tab, held, puts its middle on a dimension\'s midpoint', async ({ page }) => {
  const { at } = await open(page, 14, [FX('c', 'cabinet', 3, 3)]);
  await page.evaluate(() => { drawing.dimensions.push({ id: 9, start: { x: 7, y: 0, z: 4 }, end: { x: 10, y: 0, z: 4 }, levelId: 3,
    view: 'plan', layer: 'A-DIMS-HAND', auto: false }); paint(); });
  await page.mouse.click(...at(3, 1));
  await expect.poll(() => page.evaluate(() => selection.length)).toBe(1);
  const tab = await page.evaluate(() => window.DraftFixtureGeometry.centreTab(drawing.walls, drawing.fixtures[0]));
  await page.mouse.move(...at(tab.x, tab.z));
  await page.mouse.down();
  await page.mouse.move(...at(6, 3), { steps: 5 });
  await page.mouse.move(...at(8.55, 4), { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(120);
  expect(await offset(page, 'c')).toBeCloseTo(8.5, 6);
});
