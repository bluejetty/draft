// A DW INTO AN ISLAND, OR BESIDE A CABINET (jb, 2 Dec 2026): "having a hard
// time placing a dishwasher. can we make it so a user can place it into a 2'
// wide area on the island (2ft default) or if they place it where there is
// no island it will get a countertop that blends to the adjacent cabinets
// etc" -- "good idea to slide the sink" -- "don't increase the width, if it
// doesn't fit give them a note". Before this a DW pressed on an island
// dropped loose on top of it, back to the top of the sheet, over the sink.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8 });
const NEW = { overhang: { front: 13.5 / 12, back: 1 / 12, left: 1 / 12, right: 1 / 12 }, kneeWall: true };
const F = (id, kind, offset, width, extra = {}) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind, layer: 'A-FIXT',
  offset, width, depth: 2, side: 1, ...extra });
// A 20' counter wall along z = 0, a cabinet, the stove and a cabinet on it;
// a new 6' island (x 6..12) with its double sink 5'-6" off it; a short 4'
// island with a sink further along; a loose cabinet out in the room.
const drawing = () => ({
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 20,
  walls: [W('a', [0, 0], [30, 0]), W('b', [0, 0], [0, 14])],
  fixtures: [F('c1', 'cabinet', 4, 3), F('st', 'stove', 6.75, 2.5, { depth: 2.17 }), F('c2', 'cabinet', 10, 3),
    F('isl', 'island', 9, 6, { standoff: 5.5, ...NEW, sink: 'double' }),
    F('short', 'island', 20, 4, { standoff: 5.5, ...NEW, sink: 'double' }),
    { id: 'loose', wallId: null, levelId: 3, view: 'plan', kind: 'cabinet', layer: 'A-FIXT', offset: 2, width: 3, depth: 2, side: 1,
      host: { id: 'free:loose', start: { x: 14, y: 0, z: 12 }, end: { x: 18, y: 0, z: 12 }, wallType: 'stud_2x4', refLine: 'center', levelId: 3, view: 'plan' } }],
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
async function open(page) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: drawing(), bucket: 'model-drawing', url: '/MODEL.html?left=1&lpane=build&level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  await page.locator('[data-fixture-kind="dish"]').click();
}
const press = async (page, x, z) => {
  const fr = await h.planFrame(page);
  await page.mouse.click(...fr.at(x, z));
  await page.waitForTimeout(150);
};
// The middle of an island's cabinet across, world z.
const islandMidZ = page => page.evaluate(() => {
  const isl = drawing.fixtures.find(f => f.id === 'isl');
  const g = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, isl);
  return (g.backOff + g.frontOff) / 2;
});
const dishes = page => page.evaluate(() => drawing.fixtures.filter(f => f.kind === 'dish')
  .map(f => ({ wallId: f.wallId, offset: f.offset, width: f.width, side: f.side, standoff: f.standoff || 0, host: f.host ? f.host.id : null })));
const island = (page, id = 'isl') => page.evaluate(k => {
  const f = drawing.fixtures.find(x => x.id === k);
  return { offset: f.offset, width: f.width, sinkShift: f.sinkShift, span: window.DraftFixtureGeometry.islandSinkSpan(f) };
}, id);
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

test('a DW pressed on an island goes into it, 2\' wide at the nearer end, the sink slid over beside it; one UNDO takes both back', async ({ page }) => {
  await open(page);
  const z = await islandMidZ(page);
  await press(page, 11, z);
  const [dw] = await dishes(page);
  // On the island's own line, as far off it, so the island holds it.
  expect(dw).toEqual({ wallId: 'a', offset: 11, width: 2, side: 1, standoff: 5.5, host: null });
  expect(await page.evaluate(() => {
    const all = drawing.fixtures;
    return window.DraftFixtureGeometry.islandHolding(all, all.find(f => f.kind === 'dish'))?.id;
  })).toBe('isl');
  // No room beside the centred 33" sink: it slid over, tight against the DW.
  const isl = await island(page);
  expect(isl.width).toBe(6);
  expect(isl.span[1]).toBeCloseTo(10, 6);
  expect(isl.sinkShift).toBeCloseTo(-0.375, 6);
  await expect(page.locator('#strip-message')).toContainText('sink slid over');
  // One UNDO: the DW out and the sink back in the middle.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect(await dishes(page)).toEqual([]);
  expect((await island(page)).sinkShift).toBeUndefined();
});

test('pressed near the low end it goes there; a DW in the island stops at the sink when slid', async ({ page }) => {
  await open(page);
  const z = await islandMidZ(page);
  await press(page, 6.8, z);
  const [dw] = await dishes(page);
  expect(dw.offset).toBeCloseTo(7, 6);
  const isl = await island(page);
  expect(isl.span[0]).toBeCloseTo(8, 6);
  // Slid toward the sink with SELECT, it stops against it.
  await page.keyboard.press('Escape');
  await h.armFromRail(page, 'select');
  const fr = await h.planFrame(page);
  await page.mouse.move(...fr.at(7, z));
  await page.mouse.down();
  await page.mouse.move(...fr.at(9, z), { steps: 6 });
  await page.mouse.move(...fr.at(10.5, z), { steps: 6 });
  await page.mouse.up();
  const [slid] = await dishes(page);
  expect(slid.offset).toBeCloseTo(7, 6);
});

test('an island too short even with its sink slid over says so and changes nothing', async ({ page }) => {
  await open(page);
  const z = await islandMidZ(page);
  const was = await island(page, 'short');
  await press(page, 21, z);
  expect(await dishes(page)).toEqual([]);
  expect(await island(page, 'short')).toEqual(was);
  await expect(page.locator('#strip-message')).toContainText('No room');
});

test('a DW in an island draws no counter across the aisle and no uppers over the island', async ({ page }) => {
  await open(page);
  const z = await islandMidZ(page);
  await press(page, 11, z);
  // Every counter and upper edge the plan draws, in world feet: none lies in
  // the aisle between the wall counter (2'-1") and the island (5'-6").
  const segs = await page.evaluate(() => {
    const FG = window.DraftFixtureGeometry, R = window.DraftRender2D;
    const out = [];
    const ctx = new Proxy({}, { get: (t, k) => (k === 'moveTo' || k === 'lineTo' ? (x, y) => out.push({ x, z: y })
      : typeof k === 'string' && /^(save|restore|beginPath|stroke|setLineDash)$/.test(k) ? () => {} : t[k]),
    set: (t, k, v) => { t[k] = v; return true; } });
    R.drawCounters2D(ctx, p => ({ x: p.x, y: p.z }), drawing.fixtures, {
      fixtureGeometry: f => FG.fixtureGeometry(drawing.walls, f), wallFrame: w => FG.wallFrame(w), walls: drawing.walls,
      COUNTER_OVERHANG_FT: FG.COUNTER_OVERHANG_FT, FIXTURE_COLOR: '#000',
      hasUppers: f => !!window.DraftFixtureKinds.hasUppers(f),
    });
    return out;
  });
  expect(segs.length).toBeGreaterThan(0);
  expect(segs.filter(p => p.x > 6 && p.x < 12 && p.z > 2.3 && p.z < 5.4)).toEqual([]);
  // Nothing of the uppers (12" off the wall) drawn over the island either.
  expect(segs.filter(p => p.x > 6 && p.x < 12 && Math.abs(p.z - (5.5 + 1 / 24 + 1)) < 0.05)).toEqual([]);
});

test('a DW pressed beside a wall cabinet lands flush against it, not against the DW in the island', async ({ page }) => {
  await open(page);
  const z = await islandMidZ(page);
  await press(page, 11, z);
  await press(page, 12.6, 1.2);
  const onWall = (await dishes(page)).find(d => !d.standoff);
  expect(onWall).toEqual({ wallId: 'a', offset: 12.5, width: 2, side: 1, standoff: 0, host: null });
});

test('a DW pressed beside a loose cabinet joins its run, flush, one counter over both', async ({ page }) => {
  await open(page);
  // The loose cabinet spans x 24.5..27.5 along z = 12, standing at z 12..14.
  // The loose cabinet spans x 14.5..17.5 along z = 12, standing at z 12..14.
  await press(page, 18.6, 13);
  const [dw] = await dishes(page);
  expect(dw.host).toBe('free:loose');
  expect(dw.wallId).toBeNull();
  expect(dw.offset).toBeCloseTo(4.5, 6);
  await expect(page.locator('#strip-message')).toContainText('one counter over both');
});

test('3D: the DW in an island shows its door on the island\'s door side, the island\'s doors stop at it, the sink slid', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const d = drawing();
  d.fixtures = d.fixtures.filter(f => f.id === 'isl' || f.id === 'c2').map(f => (f.id === 'isl' ? { ...f, sinkShift: -0.375 } : f));
  d.fixtures.push(F('dw', 'dish', 11, 2, { standoff: 5.5 }));
  await page.setInputFiles('#file', { name: 'dw.draft', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) });
  await page.waitForFunction(() => document.body.dataset.loaded);
  const r = await page.evaluate(() => {
    const s = DraftViewer.state, FG = window.DraftFixtureGeometry, C = window.DraftFixtures3D.COLOURS;
    const isl = s.saved.fixtures.find(f => f.id === 'isl');
    const g = FG.fixtureGeometry(s.saved.walls, isl);
    const same = (a, b) => a && b && a.every((v, i) => v === b[i]);
    const fx = s.faces.filter(f => f.kind === 'fixture');
    const zs = col => fx.filter(f => same(f.colour, col) && f.pts.every(p => p.x > 10 && p.x < 12)).flatMap(f => f.pts.map(p => p.z));
    const frontsIn = (x0, x1) => fx.filter(f => same(f.colour, C.front) && f.pts.every(p => p.x > x0 && p.x < x1 && p.z < g.backOff + 0.01 && p.z > g.backOff - 0.2)).length;
    return { back: g.backOff, steel: zs(C.steel), frontsOnDw: frontsIn(10.05, 11.95), frontsElse: frontsIn(6.05, 9.95) };
  });
  expect(errors).toEqual([]);
  expect(r.steel.length).toBeGreaterThan(0);
  // The steel door stands proud of the island's back face, never out on
  // the seating side behind the pony wall.
  expect(Math.max(...r.steel)).toBeLessThanOrEqual(r.back + 1e-6);
  expect(Math.min(...r.steel)).toBeGreaterThan(r.back - 0.1);
  expect(r.frontsOnDw).toBe(0);
  expect(r.frontsElse).toBeGreaterThan(0);
});
