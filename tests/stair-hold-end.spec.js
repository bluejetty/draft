// STAIR LOCK: WHICH END STAYS PUT (jb, 29 Nov 2026).
//
// "oh when it changes the tops of the stairs appear locked, but i should
// have had the bottoms locked because they aren't alligned now", then "can
// we have a lock for top and bottom in OBJ PROP where the 2 are locked
// together or free", and "make top default but allow user to change it for
// cases like this. 2 ok lets try it" (a held bottom holds when the risers
// change under it too).
//
// jb's stair: a U on 2ND FL turning right, adding STEPS BETWEEN LANDINGS.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const MAIN_FL = 3, SECOND = 5;
const STAIR_ID = 8801;

const rect = (wide = 40, deep = 32) => [
  { x: -wide / 2, y: 0, z: -deep / 2 }, { x: wide / 2, y: 0, z: -deep / 2 },
  { x: wide / 2, y: 0, z: deep / 2 }, { x: -wide / 2, y: 0, z: deep / 2 },
];
const uStair = (extra = {}) => ({
  id: STAIR_ID, levelId: SECOND, view: 'plan', layer: 'A-STR',
  start: { x: -4, y: 0, z: -10 }, end: { x: 1, y: 0, z: -10 },
  widthFt: 3, riseFt: 9, rail: 'left', shape: 'U', turn: 'right', winders: 0, auto: false, ...extra,
});
const house = (stair = uStair()) => ({
  version: 1,
  levels: [
    { id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: SECOND, name: '2ND FL', elev: 9 }, { id: MAIN_FL, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 },
  ],
  activeLevelIdx: 2,
  walls: [], lines: [], roofs: [], fenestrations: [], dimensions: [], shapes: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [],
  groups: [], levelLocks: [], underlays: [], surfaceOpenings: [],
  outlines: [
    { id: 'o-main', levelId: MAIN_FL, garage: false, points: rect() },
    { id: 'o-2nd', levelId: SECOND, garage: false, points: rect() },
  ],
  floors: [MAIN_FL, SECOND].map(levelId => ({
    id: `f-${levelId}`, levelId, view: 'plan', structure: 'floor', garage: false,
    slopeInPerFt: 0, thickness: 0.9583333333333334, thickenedEdge: false, points: rect(),
  })),
  stairs: [stair],
});

async function open(page, file = house()) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: file, bucket: BUCKET, url: `/MODEL.html?left=1&lpane=build&right=1&level=${SECOND}`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(300);
  // Its well, cut as the STAIR tool cuts one.
  await page.evaluate(id => {
    const st = drawing.stairs.find(s => Number(s.id) === id);
    const ring = stairOpeningFootprint(st);
    drawing.surfaceOpenings.push({ id: 'well-1', levelId: st.levelId, view: 'plan', mode: 'flush', auto: false,
      stairId: st.id, points: ring.map(p => ({ x: p.x, z: p.z })) });
    paint();
  }, STAIR_ID);
}
const r3 = v => Math.round(v * 1000) / 1000 + 0;
// The top nosing, and the middle of the last flight's bottom riser.
const ends = page => page.evaluate(id => {
  const SG = window.DraftStairGeometry;
  const st = drawing.stairs.find(s => Number(s.id) === id);
  const parts = SG.stairPlanParts(st, SG.stairCurrentLayout(st, stairLevels()));
  const run = parts.runs[parts.runs.length - 1];
  const well = drawing.surfaceOpenings.find(o => Number(o.stairId) === id);
  return {
    top: { x: st.start.x, z: st.start.z },
    foot: { x: run.start.x + run.dir.x * run.lenFt, z: run.start.z + run.dir.z * run.lenFt },
    way: { x: run.dir.x, z: run.dir.z },
    well: well ? { x: Math.min(...well.points.map(p => p.x)), z: Math.min(...well.points.map(p => p.z)) } : null,
    holdEnd: st.holdEnd ?? null,
  };
}, STAIR_ID);
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 1e-3;
async function pick(page) {
  const { at } = await h.planFrame(page);
  const [sx, sy] = at(-2, -10);
  await page.mouse.move(sx, sy);
  await expect(page.locator('#hover-name')).toHaveText('STAIR', { timeout: 4000 });
  await page.mouse.click(sx, sy);
  await page.waitForTimeout(100);
}
const lockChip = (page, end) => page.locator(`[data-prop-row="lock"] [data-stair-hold="${end}"]`).first();
const stepsMore = page => page.locator('[data-prop-row="steps between"] [data-stair-step="steps between-more"]').first();
const strip = page => page.locator('#strip-message');

test('LOCK sits under SHAPE with TOP lit by default: STEPS BETWEEN moves the bottom, the top stays (as before)', async ({ page }) => {
  await open(page);
  await pick(page);
  await expect(lockChip(page, 'top')).toHaveAttribute('aria-pressed', 'true');
  await expect(lockChip(page, 'bottom')).toHaveAttribute('aria-pressed', 'false');
  const was = await ends(page);
  await stepsMore(page).click();
  const now = await ends(page);
  expect(near(now.top, was.top), 'the top stays').toBe(true);
  expect(near(now.foot, was.foot), 'the bottom moved').toBe(false);
});

test('BOTTOM locked: STEPS BETWEEN and FLIGHTS keep the foot where it was; the top and its well move; one UNDO each', async ({ page }) => {
  await open(page);
  await pick(page);
  await lockChip(page, 'bottom').click();
  await lockChip(page, 'top').click();
  const st0 = await ends(page);
  expect(st0.holdEnd).toBe('bottom');
  await expect(lockChip(page, 'bottom')).toHaveAttribute('aria-pressed', 'true');
  await expect(lockChip(page, 'top')).toHaveAttribute('aria-pressed', 'false');

  for (let i = 0; i < 3; i += 1) await stepsMore(page).click();
  await expect(strip(page)).toContainText('its bottom held, the top and its well moved');
  const st1 = await ends(page);
  expect(near(st1.foot, st0.foot), `foot held: ${JSON.stringify([st0.foot, st1.foot])}`).toBe(true);
  expect([r3(st1.way.x), r3(st1.way.z)], 'same way').toEqual([r3(st0.way.x), r3(st0.way.z)]);
  expect(near(st1.top, st0.top), 'the top took up the change').toBe(false);
  // The well is cut where the top now is.
  expect(await page.evaluate(id => {
    const st = drawing.stairs.find(s => Number(s.id) === id);
    const well = drawing.surfaceOpenings.find(o => Number(o.stairId) === id);
    const ring = stairOpeningFootprint(st);
    return ring.length === well.points.length
      && ring.every((p, i) => Math.hypot(p.x - well.points[i].x, p.z - well.points[i].z) < 1e-6);
  }, STAIR_ID), 'well re-cut at the new top').toBe(true);
  expect(near(st1.well, st0.well)).toBe(false);

  await page.locator('[data-prop-row="flights"] [data-stair-step="flights-less"]').first().click();
  expect(near((await ends(page)).foot, st0.foot)).toBe(true);

  await page.keyboard.press('Escape');
  await page.locator('#model-undo').click();
  await page.locator('#model-undo').click();
  await page.locator('#model-undo').click();
  await page.locator('#model-undo').click();
  const back = await ends(page);
  expect(near(back.top, st0.top), 'UNDO puts the top back').toBe(true);
  expect(near(back.foot, st0.foot)).toBe(true);
});

test('BOTH locked: a change that would move the bottom is refused and said; FREE is the old behaviour', async ({ page }) => {
  await open(page);
  await pick(page);
  await lockChip(page, 'bottom').click();
  await expect(lockChip(page, 'top')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-stair-hold-said]').first()).toHaveText('BOTH ENDS HELD');
  const was = await ends(page);
  expect(was.holdEnd).toBe('both');
  await stepsMore(page).click();
  await expect(strip(page)).toContainText('TOP and BOTTOM are both locked');
  const now = await ends(page);
  expect(near(now.top, was.top) && near(now.foot, was.foot)).toBe(true);
  expect(await page.evaluate(id => drawing.stairs.find(s => Number(s.id) === id).midRisers ?? 0, STAIR_ID)).toBe(0);
  // The rail moves neither end: it goes through.
  await page.locator('[data-prop-row="rail"] [data-prop-value="both"]').first().click();
  expect(await page.evaluate(id => drawing.stairs.find(s => Number(s.id) === id).rail, STAIR_ID)).toBe('both');

  await lockChip(page, 'top').click();
  await lockChip(page, 'bottom').click();
  expect((await ends(page)).holdEnd).toBe('free');
  await expect(page.locator('[data-stair-hold-said]').first()).toHaveText('FREE');
  await stepsMore(page).click();
  const free = await ends(page);
  expect(near(free.top, was.top)).toBe(true);
  expect(near(free.foot, was.foot)).toBe(false);
});

test('BOTTOM locked holds when the risers change under it (a floor height elsewhere), and the lock is saved', async ({ page }) => {
  await open(page);
  await pick(page);
  await lockChip(page, 'bottom').click();
  await lockChip(page, 'top').click();
  const was = await ends(page);
  // Not through OBJ / PROP: the count the layout re-derives changes, as a
  // wall height or floor depth changed elsewhere would make it.
  await page.evaluate(id => {
    const st = drawing.stairs.find(s => Number(s.id) === id);
    const SG = window.DraftStairGeometry;
    st.riserCount = SG.stairCurrentLayout(st, stairLevels()).risers + 1;
    paint();
  }, STAIR_ID);
  const now = await ends(page);
  expect(near(now.foot, was.foot), 'foot held').toBe(true);
  expect(near(now.top, was.top), 'the top moved').toBe(false);

  await page.locator('#save').click();
  await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
  const saved = await h.savedDrawing(page);
  const st = saved.stairs.find(s => Number(s.id) === STAIR_ID);
  expect(st.holdEnd).toBe('bottom');
  expect(Number.isFinite(st.footUV.u) && Number.isFinite(st.footUV.v)).toBe(true);
});

test('BOTTOM locked, TURN RIGHT to TURN LEFT: the bottom step stays where it was, the top swings to the other side', async ({ page }) => {
  // jb: "lock the bottom and change direction of top should work i think".
  await open(page);
  await pick(page);
  await lockChip(page, 'bottom').click();
  await lockChip(page, 'top').click();
  for (let i = 0; i < 2; i += 1) await stepsMore(page).click();
  const was = await ends(page);
  await page.locator('[data-prop-row="turn"] [data-prop-value="left"]').first().click();
  const now = await ends(page);
  expect(near(now.foot, was.foot), `foot held: ${JSON.stringify([was.foot, now.foot])}`).toBe(true);
  expect([r3(now.way.x), r3(now.way.z)], 'bottom flight runs the same way').toEqual([r3(was.way.x), r3(was.way.z)]);
  expect(near(now.top, was.top), 'the top moved to the other side').toBe(false);
  // And back again: the stair is where it started.
  await page.locator('[data-prop-row="turn"] [data-prop-value="right"]').first().click();
  const back = await ends(page);
  expect(near(back.foot, was.foot) && near(back.top, was.top)).toBe(true);
});

test('BOTTOM locked, L to U: the bottom flight keeps its spot and its way; the extra turn goes to the top', async ({ page }) => {
  // jb: "so if i lock bottom and then change from L to U the extra turn will go to the top right".
  await open(page, house(uStair({ shape: 'L' })));
  await pick(page);
  await lockChip(page, 'bottom').click();
  await lockChip(page, 'top').click();
  const was = await ends(page);
  await page.locator('[data-prop-row="shape"] [data-prop-value="U"]').first().click();
  const now = await ends(page);
  expect(near(now.foot, was.foot), `foot held: ${JSON.stringify([was.foot, now.foot])}`).toBe(true);
  expect([r3(now.way.x), r3(now.way.z)], 'bottom flight runs the same way').toEqual([r3(was.way.x), r3(was.way.z)]);
  expect(near(now.top, was.top)).toBe(false);
  // L turned the other way: the bottom flight still runs as it did.
  await page.locator('[data-prop-row="shape"] [data-prop-value="L"]').first().click();
  const l = await ends(page);
  await page.locator('[data-prop-row="turn"] [data-prop-value="left"]').first().click();
  const lLeft = await ends(page);
  expect(near(lLeft.foot, l.foot)).toBe(true);
  expect([r3(lLeft.way.x), r3(lLeft.way.z)]).toEqual([r3(l.way.x), r3(l.way.z)]);
  // UNDO x3 puts it back where it began.
  await page.keyboard.press('Escape');
  for (let i = 0; i < 3; i += 1) await page.locator('#model-undo').click();
  const back = await ends(page);
  expect(near(back.top, was.top) && near(back.foot, was.foot)).toBe(true);
});
