// A DOOR SLIDES ACROSS A JOINT IN A STRAIGHT WALL (jb, 29 Nov 2026): "the
// door i can't move it all the way to the top of this wall - it gets
// stuck". The wall was two pieces joined in a straight line, and the door
// stopped a lintel's bearing short of the joint. Asked, jb: yes, it should
// carry on onto the next piece. A wall teeing in at the joint is a real
// corner, and there it still stops.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const W = (id, a, b, wallType = 'stud_2x4') => ({ id, start: P(...a), end: P(...b), levelId: 3, view: 'plan',
  wallType, refLine: 'center', baseHeight: 0, topHeight: 8 });
const DOOR = { id: 'd', wallId: 'a', levelId: 3, view: 'plan', type: 'door', offset: 5, width: 32 / 12,
  headHeight: 6 + 8 / 12, hingeFlip: false, swingFlip: false };
const drawing = walls => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0,
  nextDrawingItemId: 50, walls, lines: [], floors: [], roofs: [], fenestrations: [DOOR], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [], roomTags: [], columns: [], beams: [],
  boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
// The wall runs x = -10 to 10 in two pieces joined at x = 0; the door's
// centre starts at x = -5.
const STRAIGHT = [W('a', [-10, 0], [0, 0]), W('b', [0, 0], [10, 0])];
const REVERSED = [W('a', [-10, 0], [0, 0]), W('b', [10, 0], [0, 0])];
const TEED = [...STRAIGHT, W('p', [0, 0], [0, -6])];

async function open(page, walls) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openEditor(page, { drawing: drawing(walls), bucket: 'model-drawing', url: '/MODEL.html', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  await page.keyboard.press('s');
  const { at } = await h.planFrame(page);
  await page.waitForTimeout(150);
  await page.mouse.click(...at(-5, 0));
  await expect.poll(() => page.evaluate(() => selection.map(s => s.type).join())).toBe('fenestration');
  return at;
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
async function drag(page, from, to) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 6, from[1], { steps: 2 });
  await page.mouse.move(...to, { steps: 16 });
  await page.mouse.up();
}
const door = page => page.evaluate(() => ({ ...drawing.fenestrations[0] }));
// Where the door's centre stands, in world x.
const centreX = page => page.evaluate(() => {
  const o = drawing.fenestrations[0];
  const w = drawing.walls.find(x => String(x.id) === String(o.wallId));
  const len = Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z);
  return w.start.x + (w.end.x - w.start.x) / len * o.offset;
});

test('SELECT slides the door across the joint onto the next piece, and one UNDO puts it back', async ({ page }) => {
  const at = await open(page, STRAIGHT);
  await drag(page, at(-5, 0), at(4.63, 1.5));
  expect((await door(page)).wallId).toBe('b');
  expect(await centreX(page)).toBeCloseTo(4.63, 1);
  await page.keyboard.press('Control+z');
  const back = await door(page);
  expect(back.wallId).toBe('a');
  expect(back.offset).toBeCloseTo(5, 6);
});

test('onto a piece drawn the other way, the door hangs as it did', async ({ page }) => {
  const at = await open(page, REVERSED);
  await drag(page, at(-5, 0), at(4.63, 1.5));
  const d = await door(page);
  expect(d.wallId).toBe('b');
  expect(await centreX(page)).toBeCloseTo(4.63, 1);
  expect(d.hingeFlip, 'hinge flipped with the wall').toBe(true);
  expect(d.swingFlip, 'swing flipped with the wall').toBe(true);
  await page.keyboard.press('Control+z');
  const back = await door(page);
  expect([back.wallId, back.hingeFlip, back.swingFlip]).toEqual(['a', false, false]);
});

test('a wall teeing in at the joint is a corner: the door stops short of it', async ({ page }) => {
  const at = await open(page, TEED);
  await drag(page, at(-5, 0), at(4.63, 1.5));
  const d = await door(page);
  expect(d.wallId).toBe('a');
  expect(await centreX(page)).toBeLessThan(-1.3);
});

test('MOVE slides it across the joint too', async ({ page }) => {
  const at = await open(page, STRAIGHT);
  if (await page.locator('#model-move').getAttribute('aria-pressed') !== 'true') await page.locator('#model-move').click();
  await expect(page.locator('#model-move')).toHaveAttribute('aria-pressed', 'true');
  await drag(page, at(-5, 1.5), at(4.63, 1.5));
  expect((await door(page)).wallId).toBe('b');
  expect(await centreX(page)).toBeCloseTo(4.63, 1);
});
