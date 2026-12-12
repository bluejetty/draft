// THE MAIN FLOOR'S BEAM AND POSTS SHOW ON THE 2ND FL LAYOUT (jb, 26 Nov 2026:
// "also the main floor beam and column should show on the 2nd floor layout
// with lighter shading (like how it shows the foundation beam and columns on
// the main floor layout").
//
// AUTO BEAM files a storey's beam on its FLOOR view and the floor layout above
// already drew those. A beam drawn with the BEAM tool or PASTEd on the 1 MAIN
// FL PLAN (WALLS) is filed on 'plan' (model/08 pasteHeld), and the 2ND FL
// LAYOUT never looked there: on jb's file the ENGD LVL BEAM by the stair, and
// its two posts, showed on the main floor plan and not on the layout above.
// Either view of the level under is now structure under the floor (model/01
// paintBeamsBelow, layout-plan heldByUnder) -- on MAIN FL that is FOUNDATION
// and BASEMENT (WALLS) both.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const BOX = [[-20, -16], [20, -16], [20, 16], [-20, 16]].map(([x, z]) => P(x, z));
const drawing = (extraBeams = []) => ({
  version: 1, board: 'drafting',
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 20,
  walls: [], lines: [], floors: [], roofs: [], dimensions: [], fenestrations: [],
  outlines: [{ id: 'o3', levelId: 3, garage: false, points: BOX },
    { id: 'o5', levelId: 5, garage: false, points: BOX }],
  shapes: [], surfaceOpenings: [], notes: [], stairs: [], roomTags: [],
  beams: [
    // AUTO BEAM's foundation row, and a hand beam on BASEMENT (WALLS).
    { id: 1, start: P(-20, 0), end: P(20, 0), levelId: 1, view: 'foundation', mode: 'flush', auto: true },
    { id: 2, start: P(-20, -8), end: P(0, -8), levelId: 1, view: 'plan', mode: 'flush' },
    // The main floor's, drawn (or pasted) on its walls plan.
    { id: 3, start: P(-10, 6), end: P(10, 6), levelId: 3, view: 'plan', mode: 'flush' },
    ...extraBeams,
  ],
  columns: [
    { id: 1, point: P(0, 0), levelId: 1, view: 'foundation', footing: 'pad36', auto: true },
    { id: 2, point: P(-10, -8), levelId: 1, view: 'plan', footing: 'pad24' },
    { id: 3, point: P(-10, 6), levelId: 3, view: 'plan', footing: 'pad24' },
    { id: 4, point: P(10, 6), levelId: 3, view: 'plan', footing: 'pad24' },
  ],
  boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});

async function open(page, url, extraBeams = []) {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing');
  }, drawing(extraBeams));
  await page.goto(url);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}

test('the 2ND FL LAYOUT draws the main floor beam and posts drawn on its walls plan, lighter', async ({ page }) => {
  await open(page, '/MODEL.html?level=5&view=floor');
  const plan = page.locator('#plan');
  await expect(plan).toHaveAttribute('data-beams-below', '1');
  await expect(plan).toHaveAttribute('data-posts-below', '2');
});

test('the 1 MAIN FL LAYOUT draws FOUNDATION\'s and BASEMENT (WALLS)\'s, not its own walls plan\'s', async ({ page }) => {
  await open(page, '/MODEL.html?level=3&view=floor');
  const plan = page.locator('#plan');
  await expect(plan).toHaveAttribute('data-beams-below', '2');
  await expect(plan).toHaveAttribute('data-posts-below', '2');
});

test('the main floor walls plan keeps its beam as its own, nothing borrowed below', async ({ page }) => {
  await open(page, '/MODEL.html?level=3&view=plan');
  await expect(page.locator('#plan')).toHaveAttribute('data-beams-below', '0');
  const own = await page.evaluate(() => beams().map(b => b.id));
  expect(own).toEqual([3]);
});

// ── EACH FLOOR LAYOUT SHOWS THE BEAM HOLDING THAT FLOOR UP (jb, 12 Dec 2026:
// "can we show the main floor beam on the foundation and on the main floor
// layout, and then show the 2nd floor beam on the 2nd floor layout"). The
// structure under a floor is the layout's own now: full weight, picked like
// any beam. The level's own floor-view beam (AUTO BEAM's, which holds up the
// floor ABOVE) is the next layout's, not this one's -- the LAYOUT sheets'
// rule (layout-plan structureUnder).
const SECOND_FL_BEAM = { id: 4, start: P(-10, -6), end: P(10, -6), levelId: 3, view: 'floor', mode: 'flush', auto: true };

// Which beams one repaint draws, and whether any was drawn as faint context.
const beamsPainted = page => page.evaluate(() => {
  const R = window.DraftRender2D;
  const seen = [];
  window.DraftRender2D = { ...R, drawBeam2D: (ctx, toS, beam, opts, env) => {
    seen.push({ id: beam.id, below: !!(opts && opts.below), above: !!(opts && opts.above) });
    return R.drawBeam2D(ctx, toS, beam, opts, env);
  } };
  try { paint(); } finally { window.DraftRender2D = R; }
  return seen;
});

test('MAIN FL LAYOUT: the main floor beam is its own, full weight; the 2nd floor beam is not on it', async ({ page }) => {
  await open(page, '/MODEL.html?level=3&view=floor', [SECOND_FL_BEAM]);
  expect((await page.evaluate(() => beams().map(b => b.id))).sort()).toEqual([1, 2]);
  const painted = await beamsPainted(page);
  expect(painted.map(b => b.id).sort()).toEqual([1, 2]);
  expect(painted.every(b => !b.below && !b.above), 'drawn full weight').toBe(true);
  expect((await page.evaluate(() => columns().map(c => c.id))).sort()).toEqual([1, 2]);
});

test('2ND FL LAYOUT: the 2nd floor beam (filed on MAIN FL) is its own, full weight', async ({ page }) => {
  await open(page, '/MODEL.html?level=5&view=floor', [SECOND_FL_BEAM]);
  expect((await page.evaluate(() => beams().map(b => b.id))).sort()).toEqual([3, 4]);
  const painted = await beamsPainted(page);
  expect(painted.map(b => b.id).sort()).toEqual([3, 4]);
  expect(painted.every(b => !b.below && !b.above), 'drawn full weight').toBe(true);
  await expect(page.locator('#plan')).toHaveAttribute('data-beams-below', '2');
});

test('FOUNDATION and the MAIN FL walls plan are as they were', async ({ page }) => {
  await open(page, '/MODEL.html?level=1&view=foundation', [SECOND_FL_BEAM]);
  expect(await page.evaluate(() => beams().map(b => b.id))).toEqual([1]);
  await open(page, '/MODEL.html?level=3&view=plan', [SECOND_FL_BEAM]);
  await expect(page.locator('#plan')).toHaveAttribute('data-beams-above', '1');
});

test('a beam drawn on a floor layout is filed as holding that floor up', async ({ page }) => {
  await open(page, '/MODEL.html?level=5&view=floor');
  const on2nd = await page.evaluate(() => {
    beamPress({ x: -5, z: 10 }); const b = beamPress({ x: 5, z: 10 });
    return { levelId: b.levelId, view: b.view, shown: beams().includes(b) };
  });
  expect(on2nd).toEqual({ levelId: 3, view: 'plan', shown: true });
  await open(page, '/MODEL.html?level=3&view=floor');
  const onMain = await page.evaluate(() => {
    beamPress({ x: -5, z: 10 }); const b = beamPress({ x: 5, z: 10 });
    return { levelId: b.levelId, view: b.view, shown: beams().includes(b) };
  });
  expect(onMain).toEqual({ levelId: 1, view: 'foundation', shown: true });
});
