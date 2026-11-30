// A DECK'S CORNERS AND EDGES CATCH ON THE WALLS PLAN (jb, 30 Nov 2026).
//
// "when i grab the colum snap i try to place it at the corner of the floor,
// but a snap isn't appearing there (corner of deck floor)". The walls plan
// draws a deck's outline (model/01 paintDeckEdges) but only as ink; its
// corners are now nodes and its edges faces there (model/07 deckEdgesShown),
// as they already are on the deck's own floor layout.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'center', baseHeight: 0, topHeight: 8 });
const CORNER = { x: -8, z: 10 };
const drawing = () => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 2, nextDrawingItemId: 40, nextRoomTagId: 1,
  walls: [W('n', [0, 0], [20, 0]), W('e', [20, 0], [20, 16]), W('s', [20, 16], [0, 16]), W('w', [0, 16], [0, 0])],
  lines: [], roofs: [], fenestrations: [], dimensions: [], fixtures: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [], roomTags: [],
  floors: [{ id: 'floor-1', levelId: 3, view: 'floor', structure: 'floor', deck: true,
    points: [{ x: 0, y: 0, z: 2 }, { x: -8, y: 0, z: 2 }, { x: -8, y: 0, z: 10 }, { x: 0, y: 0, z: 10 }] }],
  beams: [],
  columns: [{ id: 901, point: { x: -5, y: 0, z: 7 }, levelId: 3, view: 'plan', footing: 'efoot' }],
  boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});

async function open(page) {
  await h.openEditor(page, { drawing: drawing(), bucket: BUCKET, url: '/MODEL.html?level=3&view=plan', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  return h.planFrame(page);
}

test('MOVE: a post dragged near the deck corner on the walls plan lands on it', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const { at } = await open(page);
  await expect(page.locator('#plan')).toHaveAttribute('data-deck-edges', 'floor-1');
  await page.evaluate(() => { setSelection([{ type: 'column', item: drawing.columns[0] }]); paint(); });
  await page.locator('#model-move').click();
  await page.mouse.move(...at(-5, 7));
  await page.mouse.down();
  // A hair short of the corner, 1/8" off each way.
  await page.mouse.move(...at(CORNER.x + 0.01, CORNER.z - 0.01), { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  const p = await page.evaluate(() => drawing.columns[0].point);
  expect([p.x, p.z].map(n => Math.round(n * 1e4) / 1e4)).toEqual([CORNER.x, CORNER.z]);
  expect(errors).toEqual([]);
});

test('the deck outline is caught, never picked, on the walls plan', async ({ page }) => {
  const { at } = await open(page);
  // A press on the deck's edge picks nothing of it.
  await page.mouse.click(...at(-4, 2));
  const picked = await page.evaluate(() => (selection || []).map(e => e.type));
  expect(picked).not.toContain('floor');
});
