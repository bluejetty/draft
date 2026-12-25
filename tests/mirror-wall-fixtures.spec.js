// MIRROR CARRIES WHAT STANDS ON A WALL (jb, 24 Dec 2026, a toilet and a vanity
// on a washroom's top wall wanted on the wall round the corner: "select the
// 1st point of the 'reflection line' (in the top left corner interior walls
// where they meet and then make a 45 line down to the right and press the
// mouse button and it mirrors to the other wall"). MIRROR used to refuse a
// fixture whose wall was not picked with it.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b, extra = {}) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] }, ...extra });
const ROOM = [W('a', [0, 0], [12, 0]), W('b', [12, 0], [12, 9]), W('c', [12, 9], [0, 9]), W('d', [0, 9], [0, 0])];
const piece = (id, kind, offset, extra = {}) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind, offset, width: 3, depth: 2, side: 1, ...extra });
const FIX = [piece('t', 'toilet', 2, { width: 1.5, depth: 2.3 }), piece('v', 'vanity', 5, { width: 3.5, depth: 1.75 })];
const drawing = (fixtures, walls = ROOM) => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls, fixtures,
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});
async function open(page, fixtures = FIX, walls = ROOM) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openEditor(page, { webgl: false, drawing: drawing(fixtures, walls), url: '/MODEL.html?level=3' });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  return (await h.planFrame(page)).at;
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const pick = (page, ids) => page.evaluate(list => {
  selection.length = 0;
  list.forEach(id => selection.push({ type: 'fixture', item: drawing.fixtures.find(f => f.id === id) }));
  paint();
}, ids);
// Every fixture: its kind, its wall, and the box it covers.
const all = page => page.evaluate(() => drawing.fixtures.map(f => {
  const c = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, f).corners;
  const r = v => Math.round(v * 100) / 100 + 0;
  const xs = c.map(p => p.x), zs = c.map(p => p.z);
  return { id: f.id, kind: f.kind, wall: f.wallId ?? null, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)].map(r) };
}));
const over = box => [box[1], box[0], box[3], box[2]];
// J, the inside corner, then down and right at 45.
const F = 3.5 / 24 + 0.5 / 12;
async function mirror45(page, at, { inPlace = false, corner = [F, F] } = {}) {
  await page.keyboard.press('j');
  if (inPlace) await page.locator('[data-mirror-keep]').click();
  await page.mouse.click(...at(...corner));
  await page.waitForTimeout(80);
  await page.mouse.move(...at(corner[0] + 5.5, corner[1] + 5.5), { steps: 4 });
  await page.mouse.click(...at(corner[0] + 6, corner[1] + 6));
  await page.waitForTimeout(150);
}
const near = (got, want, why) => got.forEach((v, i) => expect(Math.abs(v - want[i]), `${why}: ${got} for ${want}`).toBeLessThan(0.06));

test('MIRROR IN PLACE on a 45 line takes a toilet and a vanity from the top wall to the side wall; one UNDO puts them back', async ({ page }) => {
  const at = await open(page);
  const was = await all(page);
  await pick(page, ['t', 'v']);
  await mirror45(page, at, { inPlace: true });
  const now = await all(page);
  expect(now.map(f => [f.id, f.wall])).toEqual([['t', 'd'], ['v', 'd']]);
  now.forEach((f, i) => near(f.box, over(was[i].box), f.kind));
  await expect(page.locator('#strip-message')).toContainText('MIRRORED');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect(await all(page)).toEqual(was);
});

test('KEEP ORIGINAL leaves the first ones on their wall and puts copies on the other', async ({ page }) => {
  const at = await open(page);
  const was = await all(page);
  await pick(page, ['t', 'v']);
  await mirror45(page, at);
  const now = await all(page);
  expect(now).toHaveLength(4);
  expect(now.slice(0, 2), 'the originals never moved').toEqual(was);
  expect(now.slice(2).map(f => [f.kind, f.wall])).toEqual([['toilet', 'd'], ['vanity', 'd']]);
  now.slice(2).forEach((f, i) => near(f.box, over(was[i].box), f.kind));
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect(await all(page)).toEqual(was);
});

test('walls of two thicknesses: a piece still lands on the face; with no wall at its back it stands free', async ({ page }) => {
  const at = await open(page, FIX, [ROOM[0], ROOM[1], ROOM[2], { ...ROOM[3], wallType: 'stud_2x6' }]);
  await pick(page, ['v']);
  await mirror45(page, at, { inPlace: true });
  expect((await all(page)).find(f => f.id === 'v').wall).toBe('d');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  // From the middle of the room: no wall where its back comes to.
  await pick(page, ['v']);
  await page.keyboard.press('j');
  await page.mouse.click(...at(5, 4));
  await page.waitForTimeout(80);
  await page.mouse.click(...at(8, 7));
  await page.waitForTimeout(150);
  expect((await all(page)).find(f => f.id === 'v').wall).toBeNull();
  await expect(page.locator('#strip-message')).toContainText('free');
});

test('what a piece calls its left is its right in the mirror', async ({ page }) => {
  const at = await open(page, [piece('s', 'sink', 5, { bowls: 'right' })]);
  await pick(page, ['s']);
  await mirror45(page, at, { inPlace: true });
  expect(await page.evaluate(() => drawing.fixtures[0].bowls)).toBe('left');
});

test('FLIP has LINE / 45: it moves the pieces round the corner, and J still keeps the original after', async ({ page }) => {
  const at = await open(page);
  await pick(page, ['t', 'v']);
  await page.locator('#model-flip').click();
  await page.locator('[data-flip-line]').click();
  expect(await page.evaluate(() => activeTool)).toBe('mirror');
  await page.mouse.click(...at(F, F));
  await page.waitForTimeout(80);
  await page.mouse.click(...at(F + 6, F + 6));
  await page.waitForTimeout(150);
  expect((await all(page)).map(f => [f.id, f.wall])).toEqual([['t', 'd'], ['v', 'd']]);
  await pick(page, ['t']);
  await page.keyboard.press('j');
  await expect(page.locator('[data-mirror-keep]')).toHaveText('KEEP ORIGINAL');
});

// jb, 24 Dec 2026: "on the new 45 FLIP i can't lock into the angle (45 or 30)
// it is just locking on on 90's still". The press read the protractor; the
// line shown on the way there read the T-SQUARE alone.
const shownDeg = page => page.evaluate(() => {
  // The guide as it is drawn: the segments from the first point to the hand.
  const from = toS(draftCmd.mirror.a), found = [];
  let pen = null;
  const move = ctx.moveTo, line = ctx.lineTo;
  ctx.moveTo = function (x, y) { pen = [x, y]; return move.call(this, x, y); };
  ctx.lineTo = function (x, y) {
    if (pen && Math.hypot(pen[0] - from.x, pen[1] - from.y) < 0.01) found.push([x - pen[0], y - pen[1]]);
    pen = [x, y];
    return line.call(this, x, y);
  };
  try { paintMirror(); } finally { delete ctx.moveTo; delete ctx.lineTo; }
  return found.map(([x, y]) => Math.round(Math.atan2(y, x) * 180 / Math.PI))[0];
});

test('the line shown locks at 45, or at 30, as the press does; LINE / 45 lights the protractor and hands the T-SQUARE back', async ({ page }) => {
  const at = await open(page);
  await page.evaluate(() => { lightInstrument('tsquare'); stripRefresh(); });
  await pick(page, ['t', 'v']);
  await page.locator('#model-flip').click();
  await page.locator('[data-flip-line]').click();
  expect(await page.evaluate(() => [protractorOn, protractorStep])).toEqual([true, 45]);
  await page.mouse.click(...at(F, F));
  await page.waitForTimeout(80);
  // The hand is off the angle; the line is on it.
  await page.mouse.move(...at(F + 5.6, F + 4.6), { steps: 4 });
  expect(await shownDeg(page)).toBe(45);
  await page.locator('[data-protractor-step]').click();
  await page.mouse.move(...at(F + 5.6, F + 3.6), { steps: 4 });
  expect(await shownDeg(page), 'the chip steps it to 30').toBe(30);
  await page.locator('[data-protractor-step]').click();
  await page.mouse.click(...at(F + 5.6, F + 4.6));
  await page.waitForTimeout(150);
  expect((await all(page)).map(f => [f.id, f.wall])).toEqual([['t', 'd'], ['v', 'd']]);
  await page.keyboard.press('s');
  expect(await page.evaluate(() => [tsquareOn, protractorOn]), 'the T-SQUARE is back').toEqual([true, false]);
});
