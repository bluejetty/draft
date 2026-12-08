// HIP ROOF OFF A PICKED SHAPE (jb, 8 Dec 2026).
//
// "for making a HIP roof, can we make it so the user can pick a line shape
// that the user wants the roof to take dimensions of". At HIP ROOF 1/2 the
// first press ON a SHAPE's edge, ON a line of a ring of LINES meeting end to
// end, or inside a SHAPE, takes that loop whole as the WALL line (jb: "the
// outline will be for the WALL line - overhang will need to be added"). The
// shape or lines stay (jb: "allow the user to do what he needs to with it").
// A press on empty ground still starts a clicked outline (tests/hip-roof).
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const W = (id, a, b, levelId) => ({ id, levelId, view: 'plan', wallType: 'stud_2x6', refLine: 'center',
  baseHeight: 0, topHeight: 8, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const box = (p, x0, x1, z0, z1, lv) => [W(`${p}1`, [x0, z0], [x1, z0], lv), W(`${p}2`, [x1, z0], [x1, z1], lv),
  W(`${p}3`, [x1, z1], [x0, z1], lv), W(`${p}4`, [x0, z1], [x0, z0], lv)];
const LEVELS = [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
  { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }];
const P = (x, z) => ({ x, y: 0, z });
const L = (id, a, b) => ({ id, levelId: 7, view: 'plan', start: P(...a), end: P(...b) });
// jb's screenshot: a box with a small jog in its left side, on the ROOF plan.
const JOG = [[0, 0], [20, 0], [20, 24], [1, 24], [1, 10], [0, 10]];
const drawing = extra => ({
  version: 1, board: 'drafting', levels: LEVELS, activeLevelIdx: 1, nextDrawingItemId: 50,
  roofPitch: 3, roofSideOverhang: 1, autoRoof: false,
  walls: box('m', 0, 20, 0, 24, 3),
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], fixtures: [],
  boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
  ...extra,
});

async function open(page, extra) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openEditor(page, { drawing: drawing(extra), bucket: BUCKET, url: '/MODEL.html?level=7&lpane=build&left=1', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const strip = page => page.locator('#strip-message');
async function press(page, at, x, z) {
  await page.mouse.click(...at(x, z));
  await page.waitForTimeout(80);
}
const r2 = v => Math.round(v * 100) / 100;
const roofsNow = page => page.evaluate(() => (drawing.roofs || []).map(r => ({
  id: r.id, edges: r.edges.slice(), edgeOverhang: r.edgeOverhang.slice(), follows: r.follows,
  points: r.points.map(p => [p.x, p.z]), footprint: (r.footprint || []).map(p => [p.x, p.z]) })))
  .then(list => list.map(r => ({ ...r, points: r.points.map(p => p.map(r2)), footprint: r.footprint.map(p => p.map(r2)) })));
// The same loop either way round, from any corner.
const sameLoop = (got, want) => {
  const key = ring => ring.map(p => `${r2(p[0])},${r2(p[1])}`);
  const g = key(got), w = key(want);
  if (g.length !== w.length) return false;
  const rot = list => list.map((_, i) => list.slice(i).concat(list.slice(0, i)).join(' '));
  return rot(w).includes(g.join(' ')) || rot(w.slice().reverse()).includes(g.join(' '));
};
async function startHip(page) {
  await page.locator('[data-tool-key="roof"]').click();
  await expect(page.locator('#roof-pick')).toBeVisible();
  await page.locator('[data-roof-kind="hip"]').click();
  await expect(strip(page)).toContainText('HIP ROOF 1/2');
  await expect(strip(page)).toContainText('click a SHAPE or a ring of LINES');
}

test('a press ON a SHAPE takes it whole as the wall line: overhang added, footprint = the shape, shape kept', async ({ page }) => {
  const { at } = await open(page, { shapes: [{ id: 'shape-9', levelId: 7, points: JOG.map(p => P(...p)) }] });
  await startHip(page);
  await press(page, at, 20, 12);
  await expect(strip(page)).toContainText('HIP ROOF on the picked SHAPE as the wall line, 6 corners');
  await page.keyboard.press('Enter');
  await expect(strip(page)).toContainText('HIP ROOF made at 3/12, every edge an eave');
  const [roof] = await roofsNow(page);
  expect(sameLoop(roof.footprint, JOG), `footprint ${JSON.stringify(roof.footprint)}`).toBe(true);
  expect(sameLoop(roof.points, [[-2, -2], [22, -2], [22, 26], [-1, 26], [-1, 12], [-2, 12]]),
    `pushed out 2 ft: ${JSON.stringify(roof.points)}`).toBe(true);
  expect(roof.edges.every(e => e === 'eave')).toBe(true);
  expect(roof.follows, 'a hand roof like any other').toBe('none');
  expect(await page.evaluate(() => drawing.shapes.map(s => s.id))).toEqual(['shape-9']);
});

test('a press inside a SHAPE takes it too; then a gable end is pressed as usual', async ({ page }) => {
  const { at } = await open(page, { shapes: [{ id: 'shape-9', levelId: 7, points: JOG.map(p => P(...p)) }] });
  await startHip(page);
  await press(page, at, 10, 12);
  await expect(strip(page)).toContainText('HIP ROOF on the picked SHAPE');
  // The right side, pushed out to x = 22, made a GABLE end (SIDE OVERHANG 1).
  await press(page, at, 22, 12);
  await expect(strip(page)).toContainText('1 GABLE end');
  await page.keyboard.press('Enter');
  const [roof] = await roofsNow(page);
  expect(roof.edges.filter(e => e === 'gable').length).toBe(1);
  const g = roof.edges.indexOf('gable');
  expect(roof.edgeOverhang[g]).toBe(1);
  const a = roof.points[g], b = roof.points[(g + 1) % roof.points.length];
  expect([a[0], b[0]]).toEqual([21, 21]);
});

test('a press ON a ring of LINES takes the ring: a split straight run is one edge, a spur is left out, the lines stay', async ({ page }) => {
  const lines = [
    L('l1', [0, 0], [10, 0]), L('l2', [10, 0], [20, 0]), // one straight side in two lines
    L('l3', [20, 0], [20, 24]), L('l4', [1, 24], [20, 24]), // drawn the other way round
    L('l5', [1, 24], [1, 10]), L('l6', [1, 10], [0, 10]), L('l7', [0, 10], [0, 0]),
    L('spur', [20, 12], [30, 12]), // a dead end off the right side
  ];
  const { at } = await open(page, { lines });
  await startHip(page);
  await press(page, at, 0.5, 5);
  await expect(strip(page)).toContainText('HIP ROOF on the picked LINES as the wall line, 6 corners');
  await page.keyboard.press('Enter');
  const [roof] = await roofsNow(page);
  expect(sameLoop(roof.footprint, JOG), `footprint ${JSON.stringify(roof.footprint)}`).toBe(true);
  expect(await page.evaluate(() => drawing.lines.length)).toBe(8);
});

test('two rooms of lines sharing a wall: a press on an outside line takes the room it bounds, and an open run of lines is no ring', async ({ page }) => {
  const lines = [
    L('a1', [0, 0], [10, 0]), L('a2', [10, 0], [20, 0]), L('a3', [20, 0], [20, 10]),
    L('a4', [20, 10], [10, 10]), L('a5', [10, 10], [0, 10]), L('a6', [0, 10], [0, 0]),
    L('mid', [10, 0], [10, 10]),
    L('o1', [0, 20], [10, 20]), L('o2', [10, 20], [10, 30]),
  ];
  const { at } = await open(page, { lines });
  await startHip(page);
  await press(page, at, 15, 0);
  await expect(strip(page)).toContainText('4 corners');
  await page.keyboard.press('Enter');
  const [roof] = await roofsNow(page);
  expect(sameLoop(roof.footprint, [[10, 0], [20, 0], [20, 10], [10, 10]]), JSON.stringify(roof.footprint)).toBe(true);
  // An open run: the press puts down a corner of a clicked outline instead.
  await page.evaluate(() => setTool('select'));
  await startHip(page);
  await press(page, at, 5, 20);
  await expect(strip(page)).toContainText('HIP ROOF 1/2');
  expect(await page.evaluate(() => shedRoof.corners.length)).toBe(1);
});
