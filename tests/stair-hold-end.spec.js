// STAIR LOCK: WHICH PART STAYS PUT (jb, 29 Nov 2026).
//
// "oh when it changes the tops of the stairs appear locked, but i should
// have had the bottoms locked because they aren't alligned now", then "can
// we have a lock for top and bottom in OBJ PROP where the 2 are locked
// together or free", and "make top default but allow user to change it for
// cases like this. 2 ok lets try it" (a held bottom holds when the risers
// change under it too); then "if the landing is locked then i can add and
// subtract stairs and won't effect the landing" -- "lock landings LOWER /
// UPPER". One pick: TOP, UPPER LANDING, LOWER LANDING (an L: LANDING), BOTTOM.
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
    // Each landing's outside corner: the upper's first, a U's lower's last.
    lands: (parts.landings || []).map((l, i) => { const p = i === 0 ? l.poly[0] : l.poly[3]; return { x: p.x, z: p.z }; }),
    holdEnd: st.holdEnd ?? null,
  };
}, STAIR_ID);
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 1e-3;
const way = e => [r3(e.way.x), r3(e.way.z)];
async function pick(page) {
  const { at } = await h.planFrame(page);
  const [sx, sy] = at(-2, -10);
  await page.mouse.move(sx, sy);
  await expect(page.locator('#hover-name')).toHaveText('STAIR', { timeout: 4000 });
  await page.mouse.click(sx, sy);
  await page.waitForTimeout(100);
}
const lockRow = page => page.locator('[data-prop-row="lock"]').first();
const lockChip = (page, id) => lockRow(page).locator(`[data-prop-value="${id}"]`);
const lockTo = async (page, id) => { await lockChip(page, id).click(); await pick(page); };
const stepsMore = page => page.locator('[data-prop-row="steps between"] [data-stair-step="steps between-more"]').first();
const flights = (page, dir) => page.locator(`[data-prop-row="flights"] [data-stair-step="flights-${dir}"]`).first();
const turnTo = (page, id) => page.locator(`[data-prop-row="turn"] [data-prop-value="${id}"]`).first().click();
const strip = page => page.locator('#strip-message');
const wellMatches = page => page.evaluate(id => {
  const st = drawing.stairs.find(s => Number(s.id) === id);
  const well = drawing.surfaceOpenings.find(o => Number(o.stairId) === id);
  const ring = stairOpeningFootprint(st);
  return ring.length === well.points.length
    && ring.every((p, i) => Math.hypot(p.x - well.points[i].x, p.z - well.points[i].z) < 1e-6);
}, STAIR_ID);

test('LOCK is one pick under SHAPE -- TOP, UPPER LANDING, LOWER LANDING, BOTTOM on a U -- TOP lit: the top stays (as before)', async ({ page }) => {
  await open(page);
  await pick(page);
  await expect(lockRow(page).locator('[data-prop-value]')).toHaveText(['TOP', 'UPPER LANDING', 'LOWER LANDING', 'BOTTOM']);
  await expect(lockChip(page, 'top')).toHaveAttribute('aria-pressed', 'true');
  const was = await ends(page);
  await stepsMore(page).click();
  const now = await ends(page);
  expect(near(now.top, was.top), 'the top stays').toBe(true);
  expect(near(now.foot, was.foot), 'the bottom moved').toBe(false);
});

test('BOTTOM: STEPS BETWEEN and FLIGHTS keep the foot; the top and its well move; UNDO puts each back', async ({ page }) => {
  await open(page);
  await pick(page);
  await lockTo(page, 'bottom');
  await expect(lockChip(page, 'bottom')).toHaveAttribute('aria-pressed', 'true');
  const st0 = await ends(page);
  expect(st0.holdEnd).toBe('bottom');
  for (let i = 0; i < 3; i += 1) await stepsMore(page).click();
  await expect(strip(page)).toContainText('its bottom held, the top and its well moved');
  const st1 = await ends(page);
  expect(near(st1.foot, st0.foot), `foot held: ${JSON.stringify([st0.foot, st1.foot])}`).toBe(true);
  expect(way(st1)).toEqual(way(st0));
  expect(near(st1.top, st0.top), 'the top took up the change').toBe(false);
  expect(await wellMatches(page), 'well re-cut at the new top').toBe(true);
  await flights(page, 'less').click();
  expect(near((await ends(page)).foot, st0.foot)).toBe(true);
  await page.keyboard.press('Escape');
  for (let i = 0; i < 4; i += 1) await page.locator('#model-undo').click();
  const back = await ends(page);
  expect(near(back.top, st0.top) && near(back.foot, st0.foot), 'UNDO puts it back').toBe(true);
});

test('UPPER LANDING: steps between and treads either side leave the upper landing where it is', async ({ page }) => {
  await open(page);
  await pick(page);
  await lockTo(page, 'upper');
  const st0 = await ends(page);
  expect(st0.holdEnd).toBe('upper');
  for (let i = 0; i < 3; i += 1) await stepsMore(page).click();
  await expect(strip(page)).toContainText('its upper landing held');
  const st1 = await ends(page);
  expect(near(st1.lands[0], st0.lands[0]), `upper landing held: ${JSON.stringify([st0.lands[0], st1.lands[0]])}`).toBe(true);
  expect(near(st1.top, st0.top), 'a step off the upper flight moves the top').toBe(false);
  await flights(page, 'more').click();
  const st2 = await ends(page);
  expect(near(st2.lands[0], st0.lands[0])).toBe(true);
  expect(await wellMatches(page)).toBe(true);
});

test('LOWER LANDING: steps between leave the lower landing and the flight below it where they are', async ({ page }) => {
  await open(page);
  await pick(page);
  await lockTo(page, 'lower');
  const st0 = await ends(page);
  for (let i = 0; i < 3; i += 1) await stepsMore(page).click();
  const st1 = await ends(page);
  const low0 = st0.lands[st0.lands.length - 1], low1 = st1.lands[st1.lands.length - 1];
  expect(near(low1, low0), `lower landing held: ${JSON.stringify([low0, low1])}`).toBe(true);
  expect(near(st1.foot, st0.foot), 'the flight below it did not change').toBe(true);
  expect(way(st1)).toEqual(way(st0));
  expect(near(st1.top, st0.top), 'the top took up the change').toBe(false);
});

test('an L shows LANDING; locked, FLIGHTS moves a tread across and the landing stays', async ({ page }) => {
  await open(page, house(uStair({ shape: 'L' })));
  await pick(page);
  await expect(lockRow(page).locator('[data-prop-value]')).toHaveText(['TOP', 'LANDING', 'BOTTOM']);
  await lockTo(page, 'upper');
  await expect(strip(page)).toContainText('STAIR LOCK -- LANDING');
  const st0 = await ends(page);
  await flights(page, 'more').click();
  await flights(page, 'more').click();
  const st1 = await ends(page);
  expect(near(st1.lands[0], st0.lands[0]), 'the landing held').toBe(true);
  expect(near(st1.top, st0.top) || near(st1.foot, st0.foot), 'both ends moved').toBe(false);
});

test('BOTTOM, TURN and L to U: the bottom flight keeps its spot and its way; the turn goes to the top', async ({ page }) => {
  // jb: "lock the bottom and change direction of top should work", "if i
  // lock bottom and then change from L to U the extra turn will go to the top".
  await open(page, house(uStair({ shape: 'L' })));
  await pick(page);
  await lockTo(page, 'bottom');
  const was = await ends(page);
  await page.locator('[data-prop-row="shape"] [data-prop-value="U"]').first().click();
  const u = await ends(page);
  expect(near(u.foot, was.foot)).toBe(true);
  expect(way(u), 'bottom flight runs the same way').toEqual(way(was));
  expect(near(u.top, was.top)).toBe(false);
  await turnTo(page, 'left');
  const left = await ends(page);
  expect(near(left.foot, was.foot) && way(left).join() === way(was).join()).toBe(true);
  await turnTo(page, 'right');
  const right = await ends(page);
  expect(near(right.top, u.top), 'and back again').toBe(true);
  await page.keyboard.press('Escape');
  for (let i = 0; i < 3; i += 1) await page.locator('#model-undo').click();
  const back = await ends(page);
  expect(near(back.top, was.top) && near(back.foot, was.foot)).toBe(true);
});

test('a held part holds when the risers change under it (a floor height elsewhere), and the lock is saved', async ({ page }) => {
  await open(page);
  await pick(page);
  await lockTo(page, 'bottom');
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
  expect(Number.isFinite(st.holdUV.u) && Number.isFinite(st.holdUV.v)).toBe(true);
});
