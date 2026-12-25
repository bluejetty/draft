// SNAPS WHILE A DOOR OR WINDOW SLIDES (jb, 29 Nov 2026): "when i start to
// move the door the SNAPS stop working, can you make them work when i'm
// moving the doors and windows". An opening only goes along its wall, so a
// catch puts one of its three marks -- either jamb or its centre -- across
// from the target: the node or corner under the hand first, else what
// stands in the wall itself (a crossing wall's face, a dimension's
// midpoint on the wall's string). Both the SELECT drag and MOVE.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const P = (x, z) => ({ x, y: 0, z });
const W = (id, a, b, wallType = 'stud_2x6') => ({ id, start: P(...a), end: P(...b), levelId: 3, view: 'plan',
  wallType, refLine: 'center', baseHeight: 0, topHeight: 8 });
// The wall runs x = -10 to 10, so offset = x + 10. A 2x4 partition tees in
// at x = 2: its faces stand at 2 -/+ 1 3/4".
const FACE = 2 - 1.75 / 12;
const DOOR = { id: 'd', wallId: 'w', levelId: 3, view: 'plan', type: 'door', offset: 6, width: 3, headHeight: 6 + 8 / 12 };
const WIN = { id: 'win', wallId: 'w', levelId: 3, view: 'plan', type: 'window', offset: 6, width: 3,
  sillHeight: 3, headHeight: 6 + 8 / 12 };
const drawing = (extra = {}) => ({
  version: 1, board: 'drafting',
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('w', [-10, 0], [10, 0]), W('p', [2, 0], [2, -8], 'stud_2x4')],
  lines: [], floors: [], roofs: [], fenestrations: [DOOR], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
  ...extra,
});

async function open(page, f = drawing()) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openEditor(page, { drawing: f, bucket: BUCKET, url: '/MODEL.html', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  await page.keyboard.press('s');
  const { at } = await h.planFrame(page);
  await page.waitForTimeout(150);
  await page.mouse.click(...at(-4, 0));
  await expect.poll(() => page.evaluate(() => selection.map(s => s.type).join())).toBe('fenestration');
  return at;
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
async function drag(page, from, to, { look = null } = {}) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 6, from[1], { steps: 2 });
  await page.mouse.move(...to, { steps: 12 });
  const seen = look ? await look() : null;
  await page.mouse.up();
  return seen;
}
const offset = (page, id = 'd') => page.evaluate(i => drawing.fenestrations.find(f => f.id === i).offset, id);
const magnet = page => page.evaluate(() => JSON.parse(document.querySelector('#plan')?.getAttribute('data-snap-magnet') || 'null'));

test('a door slid by SELECT puts its jamb on the crossing wall\'s face', async ({ page }) => {
  const at = await open(page);
  // The hand well out in the room, where nothing is under it: the right
  // jamb comes within a hair of the partition's face and catches it.
  const seen = await drag(page, at(-4, 0), at(FACE - 1.5 - 0.04, 1.5), { look: () => magnet(page) });
  expect(seen, 'the ring is lit while it holds').not.toBeNull();
  expect(await offset(page)).toBeCloseTo(10 + FACE - 1.5, 6);
  await page.keyboard.press('Control+z');
  expect(await offset(page)).toBeCloseTo(6, 6);
});

test('the hand on a dimension\'s midpoint out in the room puts the door\'s centre across from it', async ({ page }) => {
  // A hand dimension 3 ft out, x = -6 to 0: midpoint at x = -3.
  const at = await open(page, drawing({ dimensions: [{ id: 9, start: P(-6, 3), end: P(0, 3), levelId: 3,
    view: 'plan', layer: 'A-DIMS-HAND', auto: false }] }));
  const seen = await drag(page, at(-4, 0), at(-3.05, 3), { look: () => magnet(page) });
  expect(seen?.kind).toBe('node');
  expect(seen.guide, 'a dashed guide out to the dimension').toBeTruthy();
  expect(await offset(page)).toBeCloseTo(7, 6);
});

test('with nothing near, it slides where the hand puts it', async ({ page }) => {
  const at = await open(page);
  const seen = await drag(page, at(-4, 0), at(-2.5, 1.5), { look: () => magnet(page) });
  expect(seen).toBeNull();
  expect(await offset(page)).toBeCloseTo(7.5, 1);
});

test('Ctrl held, nothing catches', async ({ page }) => {
  const at = await open(page);
  await page.keyboard.down('Control');
  await drag(page, at(-4, 0), at(FACE - 1.5 - 0.04, 1.5));
  await page.keyboard.up('Control');
  expect(Math.abs(await offset(page) - (10 + FACE - 1.5))).toBeGreaterThan(0.01);
});

test('a window under MOVE catches the crossing wall\'s face too', async ({ page }) => {
  await open(page, drawing({ fenestrations: [WIN] }));
  const { at } = await h.planFrame(page);
  await expect.poll(() => page.evaluate(() => selection.map(s => s.type).join())).toBe('fenestration');
  if (await page.locator('#model-move').getAttribute('aria-pressed') !== 'true') await page.locator('#model-move').click();
  await expect(page.locator('#model-move')).toHaveAttribute('aria-pressed', 'true');
  // MOVE goes by the travel, pressed out in the room: the right jamb
  // starts at x = -2.5 and is carried to a hair short of the face.
  const seen = await drag(page, at(-4, 1.5), at(-4 + (FACE - (-2.5)) - 0.04, 1.5), { look: () => magnet(page) });
  expect(seen).not.toBeNull();
  expect(await offset(page, 'win')).toBeCloseTo(10 + FACE - 1.5, 6);
});

// ── THE 1' LIGHT (jb, 24 Dec 2026): "the 1' button doesn't work for when i
// move windows i noticed (it slides at 1/16" rate when its clicked)".
const light = (page, inches) => page.evaluate(n => { footOn = true; footStepIn = n; }, inches);

test('with the 1\' light lit a window slides by whole feet, and by the step picked', async ({ page }) => {
  const at = await open(page, drawing({ fenestrations: [WIN] }));
  await light(page, 12);
  // Grabbed off its middle: the travel is what is stepped, not the hand's spot.
  await drag(page, at(-4.6, 0), at(-6.75, 1.5));
  expect(await offset(page, 'win')).toBeCloseTo(4, 6);
  await page.keyboard.press('Control+z');
  expect(await offset(page, 'win')).toBeCloseTo(6, 6);
  await light(page, 6);
  await drag(page, at(-4, 0), at(-5.4, 1.5));
  expect(await offset(page, 'win')).toBeCloseTo(4.5, 6);
  await light(page, 1);
  await drag(page, at(-5.5, 0), at(-4.2, 1.5));
  const inches = (await offset(page, 'win')) * 12;
  expect(Math.abs(inches - Math.round(inches))).toBeLessThan(1e-6);
});

test('MOVE goes by the light too, and a crossing wall still catches', async ({ page }) => {
  const at = await open(page, drawing({ fenestrations: [WIN] }));
  await light(page, 12);
  await drag(page, at(-4, 0), at(FACE - 1.5 - 0.04, 1.5));
  expect(await offset(page, 'win'), 'the catch wins').toBeCloseTo(10 + FACE - 1.5, 6);
  await page.keyboard.press('Control+z');
  await page.locator('#model-move').click();
  await expect(page.locator('#model-move')).toHaveAttribute('aria-pressed', 'true');
  await drag(page, at(-4, 1.5), at(-6.2, 1.5));
  expect(await offset(page, 'win')).toBeCloseTo(4, 6);
});
