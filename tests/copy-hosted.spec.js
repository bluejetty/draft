// ELEVATORS, SIGNS, WINDOW WELLS, DECK STAIRS AND HAND-CUT HOLES COPY (jb,
// 25 Dec 2026: "do the snapping copying arrow key fixes"). model/42 says
// where each lands.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const RING = [[0, 0], [40, 0], [40, 24], [0, 24]];
const W = (p, i, levelId, view, wallType, extra = {}) => ({ id: `${p}${i}`, levelId, view, wallType, baseHeight: 0, topHeight: 8,
  start: { x: RING[i][0], y: 0, z: RING[i][1] }, end: { x: RING[(i + 1) % 4][0], y: 0, z: RING[(i + 1) % 4][1] }, ...extra });
const ring = (...a) => [0, 1, 2, 3].map(i => W(a[0], i, ...a.slice(1)));
const box = (x0, z0, x1, z1) => [{ x: x0, y: 0, z: z0 }, { x: x1, y: 0, z: z0 }, { x: x1, y: 0, z: z1 }, { x: x0, y: 0, z: z1 }];
const FILE = {
  version: 1, planTurn: 0, activeLevelIdx: 3, nextDrawingItemId: 90,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 }, { id: 5, name: '2ND FL', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  walls: [...ring('m', 3, 'plan', 'stud_2x6'), ...ring('u', 5, 'plan', 'stud_2x6'),
    ...ring('f', 1, 'foundation', 'wt_stock_conc8_bsmt', { widthIn: 14, refLine: 'left' })],
  floors: [{ id: 'fl', levelId: 3, view: 'floor', structure: 'floor', thickness: 1, points: box(0, 0, 40, 24) },
    { id: 'deck', levelId: 3, view: 'floor', structure: 'floor', thickness: 10 / 12, points: box(40, 2, 48, 22) }],
  elevators: [{ id: 'elevator-1', levelId: 3, at: { x: 12, z: 12 } }],
  signs: [{ id: 'sign-1', levelId: 3, wallId: 'm0', alongFt: 10, side: -1 }],
  windowWells: [{ id: 'windowwell-1', levelId: 1, wallId: 'f1', alongFt: 8, side: -1 }],
  deckStairs: [{ id: 'deckstair-1', levelId: 3, deckId: 'deck', start: { x: 48, z: 8 }, dir: { x: 1, z: 0 }, widthIn: 42 }],
  surfaceOpenings: [{ id: 'opening-1', hostType: 'floor', hostId: 'fl', levelId: 3, layer: 'A-FL', points: box(20, 4, 24, 8) }],
  lines: [], roofs: [], dimensions: [], fixtures: [], fenestrations: [], outlines: [], shapes: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], groups: [], boneyardOutlines: [], levelLocks: [], underlays: [],
};
async function open(page, level, view, file = FILE) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), file);
  await page.goto(`/MODEL.html?level=${level}&view=${view}`);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const list = (page, key) => page.evaluate(k => JSON.parse(JSON.stringify(drawing[k])), key);
const pick = (page, type, key, i = 0) => page.evaluate(([t, k, i]) => { setSelection([{ type: t, item: drawing[k][i] }]); paint(); }, [type, key, i]);
const copyPaste = async page => { await page.keyboard.press('Control+c'); await page.keyboard.press('Control+v'); };
const strip = page => page.evaluate(() => String(stripNotice));

test('an ELEVATOR pastes beside the first, clear of it, serves the same floors, and is still there after a reload', async ({ page }) => {
  await open(page, 5, 'plan');
  await pick(page, 'elevator', 'elevators');
  await copyPaste(page);
  let e = await list(page, 'elevators');
  expect(e).toHaveLength(2);
  expect(e[1].levelId).toBe(3);
  expect(e[1].at.z).toBe(12);
  expect(e[1].at.x).toBeGreaterThan(18);
  await page.keyboard.press('Control+v');
  e = await list(page, 'elevators');
  expect(Math.abs(e[2].at.x - e[1].at.x), 'a second paste is not on the first').toBeGreaterThan(5);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect(await list(page, 'elevators')).toHaveLength(1);
  await page.keyboard.press('Control+v');
  await page.locator('#save').click();
  await h.waitForSaved(page);
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  expect(await list(page, 'elevators')).toHaveLength(2);
  await h.waitForSaved(page).catch(() => {});
});

test('a SIGN pastes along its wall, and onto the wall above it on the next floor', async ({ page }) => {
  await open(page, 3, 'plan');
  await page.evaluate(() => { drawing.signs[0].text = 'OPEN'; });
  await pick(page, 'sign', 'signs');
  await copyPaste(page);
  let s = await list(page, 'signs');
  expect(s).toHaveLength(2);
  expect(s[1]).toMatchObject({ wallId: 'm0', side: -1, text: 'OPEN' });
  expect(Math.abs(s[1].alongFt - 10)).toBeGreaterThan(2);
  await page.evaluate(() => goToLevel(5));
  await page.keyboard.press('Control+v');
  s = await list(page, 'signs');
  expect(s[2]).toMatchObject({ levelId: 5, wallId: 'u0', side: -1 });
  expect(s[2].alongFt).toBeCloseTo(10, 2);
});

test('a WINDOW WELL pastes along its wall, clear of the first', async ({ page }) => {
  await open(page, 1, 'foundation');
  await pick(page, 'windowwell', 'windowWells');
  await copyPaste(page);
  const w = await list(page, 'windowWells');
  expect(w).toHaveLength(2);
  expect(w[1]).toMatchObject({ wallId: 'f1', side: -1, levelId: 1 });
  expect(w[1].alongFt).toBeCloseTo(12, 2);
});

test('a DECK STAIR pastes along the same deck edge; with no room there, on another open edge', async ({ page }) => {
  await open(page, 3, 'floor');
  await pick(page, 'deckstair', 'deckStairs');
  await copyPaste(page);
  let d = await list(page, 'deckStairs');
  expect(d).toHaveLength(2);
  expect(d[1].start.x).toBeCloseTo(48, 6);
  expect(d[1].dir).toEqual({ x: 1, z: 0 });
  expect(Math.abs(d[1].start.z - 8)).toBeGreaterThanOrEqual(3.5);
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Control+v');
  d = await list(page, 'deckStairs');
  expect(d.some(s => Math.abs(s.dir.z) === 1), 'one went round the corner').toBe(true);
  expect(d.some(s => s.dir.x === -1), 'none against the house').toBe(false);
  d.forEach((a, i) => d.slice(i + 1).forEach(b => expect(Math.hypot(a.start.x - b.start.x, a.start.z - b.start.z)).toBeGreaterThan(3.4)));
});

test('a HAND-CUT HOLE pastes in the same floor, clear of the first; a stair\'s hole says to copy the stair', async ({ page }) => {
  await open(page, 3, 'floor');
  await pick(page, 'hole', 'surfaceOpenings');
  await copyPaste(page);
  const o = await list(page, 'surfaceOpenings');
  expect(o).toHaveLength(2);
  expect(o[1].hostId).toBe('fl');
  expect(o[1].id).not.toBe(o[0].id);
  expect(o[1].points[0].x).toBeCloseTo(25, 6);
  expect(o[1].points[2].x - o[1].points[0].x).toBeCloseTo(4, 6);
  await page.evaluate(() => { drawing.surfaceOpenings[0].stairId = 7; });
  await pick(page, 'hole', 'surfaceOpenings');
  await page.evaluate(() => { copySelection(); });
  expect(await strip(page)).toContain('copy the stair');
});

test('K while dragging leaves one behind: elevator, sign and hole', async ({ page }) => {
  let { at } = await open(page, 3, 'plan');
  const drag = async (from, to) => {
    await page.mouse.move(...at(...from));
    await page.mouse.down();
    await page.mouse.move(...at(...to), { steps: 8 });
    await page.keyboard.press('k');
    await page.mouse.up();
    await page.waitForTimeout(80);
  };
  await pick(page, 'elevator', 'elevators');
  await drag([12, 12], [28, 12]);
  const e = await list(page, 'elevators');
  expect(e.map(x => Math.round(x.at.x))).toEqual([12, 28]);
  await pick(page, 'sign', 'signs');
  const mid = await page.evaluate(() => { const F = window.DraftSigns.frame(drawing.signs[0], drawing.walls[0]); return [F.o.x, F.o.z]; });
  await drag(mid, [mid[0] + 12, mid[1]]);
  const s = await list(page, 'signs');
  expect(s).toHaveLength(2);
  expect(s[0].alongFt).toBe(10);
  expect(s[1].alongFt).toBeCloseTo(22, 0);
  ({ at } = await open(page, 3, 'floor'));
  await pick(page, 'hole', 'surfaceOpenings');
  await drag([22, 6], [30, 14]);
  const o = await list(page, 'surfaceOpenings');
  expect(o).toHaveLength(2);
  expect(o[0].points[0]).toMatchObject({ x: 20, z: 4 });
  expect(o[1].points[0].x).toBeGreaterThan(26);
  await page.keyboard.press('Control+z');
  expect(await list(page, 'surfaceOpenings')).toHaveLength(1);
});

test('ARRAY repeats an elevator, and leaves a sign on its own (it hangs on its wall)', async ({ page }) => {
  await open(page, 3, 'plan');
  const made = await page.evaluate(() => {
    setSelection([{ type: 'elevator', item: drawing.elevators[0] }]);
    const n = duplicateSelection();
    transformSelection(shiftBy(14, 0), { alone: true });
    setSelection([{ type: 'sign', item: drawing.signs[0] }]);
    return [n, duplicateSelection()];
  });
  expect(made).toEqual([1, 0]);
  expect((await list(page, 'elevators')).map(e => e.at.x)).toEqual([12, 26]);
  expect(await list(page, 'signs')).toHaveLength(1);
});
