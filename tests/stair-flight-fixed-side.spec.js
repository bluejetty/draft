// WHICH EDGE A FLIGHT HOLDS WHEN ITS WIDTH CHANGES (jb, 20 Dec 2026).
//
// "can i have a selection for each flight that i can FIX - want to fix the
// side by the WALL so that the inner edge will move, but sometimes the edge
// may need to move on other side, so i'd like to be able to pick which
// side". FIXED in OBJ / PROP's FLIGHTS grid: WALL / WELL per flight on an L
// or U, WALL by default (jb's pick); AUTO / LEFT / RIGHT on a straight one.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const point = (x, z) => ({ x, y: 0, z });
const rect = (x0, z0, x1, z1) => [point(x0, z0), point(x1, z0), point(x1, z1), point(x0, z1)];
const wallsOf = (levelId, startId, pts, view = 'plan') => pts.map((pt, i) => ({
  id: startId + i, start: pt, end: pts[(i + 1) % pts.length], levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left',
}));
const BOX = rect(-40, -10, 0, 6);
const fixture = stairs => ({
  version: 1,
  levels: [
    { id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 }, { id: 5, name: '2ND FL', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -10 },
  ],
  activeLevelIdx: 2,
  walls: [...wallsOf(5, 200, BOX), ...wallsOf(3, 100, BOX), ...wallsOf(1, 300, BOX), ...wallsOf(1, 310, BOX, 'foundation')],
  outlines: [{ id: 1, levelId: 3, points: BOX }, { id: 2, levelId: 5, points: BOX }],
  stairs,
  lines: [], roofs: [], fenestrations: [], dimensions: [], shapes: [], notes: [], floors: [],
  roomTags: [], columns: [], beams: [], surfaceOpenings: [], boneyardOutlines: [], boneyardShelves: [],
  groups: [], levelLocks: [], underlays: [],
  layout: { auto: true },
});
// jb's TIMBER 2ND FL U: 96" between the flights, a 90" middle flight.
const ID = 12;
const U = {
  id: ID, levelId: 5, view: 'plan', start: point(-23.916667, -5.208333), end: point(-23.916667, -4.375),
  widthFt: 3.6666666666666665, riseFt: 9.322916666666666, risers: 16, riserCount: 16, treadRunIn: 10,
  rail: 'left', shape: 'U', turn: 'right', winders: 0, matchStack: false, splitTreads: 1,
  midRisers: 10, landExtraU: 0, uGapIn: 96,
};
// A plain U, the flights 4.5" apart, standing free of the walls.
const TIGHT_U = { id: ID, levelId: 5, view: 'plan', start: point(-20, -6), end: point(-20, 0),
  widthFt: 3, riseFt: 9, rail: 'left', shape: 'U', turn: 'right', winders: 0, matchStack: false };
const STRAIGHT = { id: ID, levelId: 5, view: 'plan', start: point(-20, -6), end: point(-20, 4),
  widthFt: 3, riseFt: 9, rail: 'left', shape: 'straight', turn: 'right', winders: 0, matchStack: false };

async function open(page, stair) {
  await h.pinStairStandards(page, { treadRunIn: 10 });
  await h.openEditor(page, { drawing: fixture([stair]), bucket: BUCKET, url: '/MODEL.html?left=1&right=1&level=5', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await h.pickModelLayer(page, 5, 'plan');
  await page.waitForTimeout(300);
}
// Each flight's two edges (at its start), its width and foot, in inches.
const parts = page => page.evaluate(id => {
  const SG = window.DraftStairGeometry;
  const s = drawing.stairs.find(st => Number(st.id) === id);
  const p = SG.stairPlanParts(s, SG.stairCurrentLayout(s, stairLevels()));
  const r = v => Math.round(v * 1200) / 100;
  const run = x => {
    const n = { x: -x.dir.z, z: x.dir.x }, hw = x.widthFt / 2;
    return { w: r(x.widthFt), a: [r(x.start.x + n.x * hw), r(x.start.z + n.z * hw)],
      b: [r(x.start.x - n.x * hw), r(x.start.z - n.z * hw)] };
  };
  return { runs: p.runs.map(run), middle: p.middle && run(p.middle), flightFix: s.flightFix ?? null };
}, ID);
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const same = (p, q) => dist(p, q) < 0.02;
const mid = r => [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2];
// The edge of `r` farther from point `q` -- a flight's outside edge.
const farEdge = (r, q) => (dist(r.a, q) > dist(r.b, q) ? r.a : r.b);
const nearEdge = (r, q) => (dist(r.a, q) > dist(r.b, q) ? r.b : r.a);
const edgeKept = (was, now) => [now.a, now.b].some(e => same(e, was));
const flightWidth = (page, leg, to) => page.evaluate(([id, l, v]) => {
  setStairFlightWidth(drawing.stairs.find(s => Number(s.id) === id), l, v); paint();
}, [ID, leg, to]);

test('WALL by default: the top flight wider keeps its outside edge; the well gives it up, the bottom flight stays', async ({ page }) => {
  await open(page, U);
  const was = await parts(page);
  expect(was.flightFix).toBeNull();
  const outer = farEdge(was.runs[0], mid(was.runs[1]));
  const inner = nearEdge(was.runs[0], mid(was.runs[1]));
  await flightWidth(page, 0, was.runs[0].w + 2);
  const now = await parts(page);
  expect(now.runs[0].w).toBeCloseTo(was.runs[0].w + 2, 2);
  expect(edgeKept(outer, now.runs[0]), 'the wall edge stays').toBe(true);
  expect(edgeKept(inner, now.runs[0]), 'the inner edge moves').toBe(false);
  expect(now.runs[1], 'the bottom flight exactly where it was').toEqual(was.runs[1]);
  expect(await page.evaluate(id => drawing.stairs.find(s => Number(s.id) === id).uGapIn, ID)).toBeCloseTo(94, 3);
  await expect(page.locator('#strip-message')).toContainText('WALL side held');
  await page.evaluate(() => { undoOnce(); paint(); });
  expect(await parts(page)).toEqual(was);
});

test('WALL by default: the bottom flight narrower keeps its outside edge; the top stays', async ({ page }) => {
  await open(page, U);
  const was = await parts(page);
  const outer = farEdge(was.runs[1], mid(was.runs[0]));
  await flightWidth(page, 2, was.runs[1].w - 4);
  const now = await parts(page);
  expect(now.runs[1].w).toBeCloseTo(was.runs[1].w - 4, 2);
  expect(edgeKept(outer, now.runs[1])).toBe(true);
  expect(now.runs[0]).toEqual(was.runs[0]);
});

test('WALL by default: the middle flight wider keeps the far end of the U; the flights slide back toward the top', async ({ page }) => {
  await open(page, U);
  const was = await parts(page);
  const top = mid(was.runs[0]);
  const far = farEdge(was.middle, top);
  await flightWidth(page, 1, was.middle.w + 4);
  const now = await parts(page);
  expect(now.middle.w).toBeCloseTo(was.middle.w + 4, 2);
  expect(edgeKept(far, now.middle), 'the far end stays on its wall').toBe(true);
  expect(dist(mid(now.runs[0]), top), 'the top flight moved back 4"').toBeCloseTo(4, 1);
});

test('ALL: every flight holds its own FIXED side', async ({ page }) => {
  await open(page, U);
  const was = await parts(page);
  const outerTop = farEdge(was.runs[0], mid(was.runs[1]));
  const outerBot = farEdge(was.runs[1], mid(was.runs[0]));
  await page.evaluate(id => { const s = drawing.stairs.find(st => Number(st.id) === id); setStairWidth(s, s.widthFt * 12 + 2); paint(); }, ID);
  const now = await parts(page);
  expect(now.runs[0].w).toBeCloseTo(was.runs[0].w + 2, 2);
  expect(now.runs[1].w).toBeCloseTo(was.runs[1].w + 2, 2);
  // The middle flight wider (WALL) slides the flights back toward the top,
  // so the edges are compared across the flights (x; these run N-S).
  const xs = r => [r.a[0], r.b[0]];
  expect(xs(now.runs[0]).some(x => Math.abs(x - outerTop[0]) < 0.02), 'top flight wall edge').toBe(true);
  expect(xs(now.runs[1]).some(x => Math.abs(x - outerBot[0]) < 0.02), 'bottom flight wall edge').toBe(true);
});

test('WELL on a flight: its inside edge holds and the wall edge moves, as before', async ({ page }) => {
  await open(page, { ...U, flightFix: ['well', 'wall', 'wall'] });
  const was = await parts(page);
  const inner = nearEdge(was.runs[0], mid(was.runs[1]));
  await flightWidth(page, 0, was.runs[0].w + 2);
  const now = await parts(page);
  expect(edgeKept(inner, now.runs[0])).toBe(true);
  expect(now.runs[1]).toEqual(was.runs[1]);
});

test('a U only 4.5" apart: the well runs out, the bottom flight moves out and the strip says so', async ({ page }) => {
  await open(page, TIGHT_U);
  const was = await parts(page);
  const outer = farEdge(was.runs[0], mid(was.runs[1]));
  await flightWidth(page, 0, was.runs[0].w + 6);
  const now = await parts(page);
  expect(edgeKept(outer, now.runs[0])).toBe(true);
  expect(dist(mid(now.runs[1]), mid(was.runs[1]))).toBeCloseTo(6, 1);
  await expect(page.locator('#strip-message')).toContainText('the well ran out');
});

test('OBJ/PROP: a FIXED column in the FLIGHTS grid saying WALL; a press makes BOTTOM WELL, kept, in the file too; UNDO takes it back', async ({ page }) => {
  await open(page, U);
  await page.evaluate(id => {
    selection = [{ type: 'stair', item: drawing.stairs.find(s => Number(s.id) === id) }];
    showSelectionProps();
  }, ID);
  const grid = page.locator('[data-stair-flight-grid]').first();
  await expect(grid).toContainText('FIXED');
  for (const leg of [1, 2, 3]) await expect(grid.locator(`[data-stair-fix="${leg}"]`)).toHaveText('WALL');
  // One chip per flight; a press flips it.
  await grid.locator('[data-stair-fix="3"]').click();
  await page.waitForTimeout(150);
  expect((await parts(page)).flightFix).toEqual(['wall', 'wall', 'well']);
  await expect(page.locator('[data-stair-flight-grid] [data-stair-fix="3"]').first()).toHaveText('WELL');
  const out = await page.evaluate(() => window.DraftDrawingFormat.stairs(drawing.stairs,
    new Set((drawing.levels || []).map(l => Number(l.id)))).filter(Boolean)[0]);
  expect(out.flightFix).toEqual(['wall', 'wall', 'well']);
  await page.evaluate(() => { undoOnce(); paint(); });
  expect((await parts(page)).flightFix).toBeNull();
});

test('a straight flight: FIXED SIDE AUTO grows both ways off the walls; LEFT holds the left edge looking up', async ({ page }) => {
  await open(page, STRAIGHT);
  await page.evaluate(id => {
    selection = [{ type: 'stair', item: drawing.stairs.find(s => Number(s.id) === id) }];
    showSelectionProps();
  }, ID);
  await expect(page.locator('[data-prop-row="fixed 1"] [data-stair-fix="1:auto"]').first()).toHaveAttribute('aria-pressed', 'true');
  const was = await parts(page);
  // Walking down +z, looking up is -z: the left hand there is -x (as SHIFT's
  // plus, right looking up, is +x here).
  const left = was.runs[0].a[0] < was.runs[0].b[0] ? was.runs[0].a : was.runs[0].b;
  await page.locator('[data-prop-row="fixed 1"] [data-stair-fix="1:left"]').first().click();
  await page.waitForTimeout(150);
  expect((await parts(page)).flightFix).toEqual(['left', 'auto', 'auto']);
  await page.evaluate(id => { setStairWidth(drawing.stairs.find(s => Number(s.id) === id), 42); paint(); }, ID);
  const now = await parts(page);
  expect(now.runs[0].w).toBeCloseTo(42, 2);
  expect(edgeKept(left, now.runs[0]), 'the left edge stays').toBe(true);
});
