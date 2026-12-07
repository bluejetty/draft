// FLIP ON A FIXTURE THAT STANDS ON A WALL (jb, 1 Dec 2026: "can i make it
// so the FLIP works ... on the tub i mean ... other cabinets too probably and
// fixtures etc"). A piece on a wall has no points of its own, so FLIP used to
// refuse it ("doors, windows and fixtures flip with their walls"). jb's
// ruling: the button that runs ALONG its wall swaps its hand where it stands
// (a tub's tap end, a CORNER's leg, a run end for end, LEFT/RIGHT names); the
// button ACROSS its wall takes it to the wall's other face. One UNDO each.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
// A 12' x 9' room, wall a along the top of the sheet; and a 5' alcove in its
// top-left corner closed by partition e at x = 5.
const ROOM = [W('a', [0, 0], [12, 0]), W('b', [12, 0], [12, 9]), W('c', [12, 9], [0, 9]), W('d', [0, 9], [0, 0])];
const ALCOVE = W('e', [5 + 3.5 / 24 + 0.5 / 12, 0], [5 + 3.5 / 24 + 0.5 / 12, 2.6]);
const piece = (id, kind, wallId, offset, extra = {}) => ({ id, wallId, levelId: 3, view: 'plan', kind,
  offset, width: 3, depth: 2, side: 1, ...extra });
const drawing = (fixtures, walls = ROOM) => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls, fixtures,
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});
async function open(page, fixtures, walls) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openEditor(page, { webgl: false, drawing: drawing(fixtures, walls), url: '/MODEL.html?level=3' });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const pick = (page, ids) => page.evaluate(list => {
  selection.length = 0;
  list.forEach(id => selection.push({ type: 'fixture', item: drawing.fixtures.find(f => f.id === id) }));
  paint();
}, ids);
const now = (page, id) => page.evaluate(fid => {
  const f = drawing.fixtures.find(x => x.id === fid);
  const g = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, f);
  const c = g.corners;
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  const tap = g.faucetAlong != null ? g.frame.at(g.faucetAlong, (g.backOff + g.frontOff) / 2) : mid(c[1], c[2]);
  const r = v => Math.round(v * 1000) / 1000;
  return { ...JSON.parse(JSON.stringify(f)), cx: r(g.center.x), cz: r(g.center.z), tapX: r(tap.x),
    xs: c.map(p => r(p.x)), zs: c.map(p => r(p.z)) };
}, id);
async function flip(page, axis) {
  if (await page.locator('#model-flip').isVisible()) await page.locator('#model-flip').click();
  await page.locator(`[data-flip-axis="${axis}"]`).click();
  await page.waitForTimeout(120);
}
async function undo(page) {
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
}

test('L/R on an alcove tub swaps its tap end to the partition, in place; UNDO puts it back', async ({ page }) => {
  await open(page, [{ id: 't', wallId: 'a', levelId: 3, view: 'plan', kind: 'tub', offset: 0, width: 5, depth: 2.5,
    side: 1, endWallId: 'd', dir: 1 }], [...ROOM, ALCOVE]);
  await pick(page, ['t']);
  const was = await now(page, 't');
  expect(was.tapX).toBeLessThan(was.cx);
  await flip(page, 'x');
  await expect(page.locator('#strip-message')).toContainText('Flipped end for end');
  const t = await now(page, 't');
  expect(t.endWallId).toBe('e');
  expect(t.dir).toBe(-1);
  expect(t.tapX).toBeGreaterThan(t.cx);
  expect([t.cx, t.cz]).toEqual([was.cx, was.cz]);
  await undo(page);
  const back = await now(page, 't');
  expect(back.endWallId).toBe('d');
  expect(back.tapX).toBeCloseTo(was.tapX, 3);
});

test('L/R on a corner tub with no wall at its far end stands it plain, tap at that end, same place', async ({ page }) => {
  await open(page, [{ id: 't', wallId: 'a', levelId: 3, view: 'plan', kind: 'tub', offset: 0, width: 5, depth: 2.5,
    side: 1, endWallId: 'd', dir: 1 }]);
  await pick(page, ['t']);
  const was = await now(page, 't');
  await flip(page, 'x');
  const t = await now(page, 't');
  expect(t.endWallId).toBeUndefined();
  expect(t.tapX).toBeGreaterThan(t.cx);
  expect(t.xs.slice().sort()).toEqual(was.xs.slice().sort());
  expect(t.zs.slice().sort()).toEqual(was.zs.slice().sort());
  // AND BACK AGAIN: its tap at the near end, tapStart said.
  await flip(page, 'x');
  const t2 = await now(page, 't');
  expect(t2.tapStart).toBe(true);
  expect(t2.tapX).toBeLessThan(t2.cx);
  expect([t2.cx, t2.cz]).toEqual([was.cx, was.cz]);
});

test('U/D on a tub on a top wall takes it to the wall\'s other face; UNDO brings it back', async ({ page }) => {
  await open(page, [{ id: 't', wallId: 'c', levelId: 3, view: 'plan', kind: 'tub', offset: 6, width: 5, depth: 2.5, side: 1 }]);
  await pick(page, ['t']);
  const was = await now(page, 't');
  await flip(page, 'z');
  await expect(page.locator('#strip-message')).toContainText('other face');
  const t = await now(page, 't');
  expect(t.side).toBe(-1);
  expect(Math.sign(t.cz - 9)).toBe(-Math.sign(was.cz - 9));
  expect(t.cx).toBeCloseTo(was.cx, 3);
  await undo(page);
  expect((await now(page, 't')).side).toBe(1);
});

test('L/R on a CORNER cabinet swaps its leg end; on two cabinets swaps them end for end; hand names swap', async ({ page }) => {
  await open(page, [
    piece('k', 'cornerbase', 'a', 2, { corner: 1, width: 28 / 12 }),
    piece('s', 'sinkbase', 'a', 6, { bowls: 'right', width: 4 }),
    piece('v', 'cabinet', 'a', 9, { width: 2 }),
  ]);
  await pick(page, ['k']);
  await flip(page, 'x');
  expect((await now(page, 'k')).corner).toBe(-1);
  await pick(page, ['s', 'v']);
  const s0 = await now(page, 's'), v0 = await now(page, 'v');
  await flip(page, 'x');
  const s1 = await now(page, 's'), v1 = await now(page, 'v');
  expect(s1.bowls).toBe('left');
  // The pair's span is kept; each takes the other's end of it.
  expect(Math.min(...v1.xs)).toBeCloseTo(Math.min(...s0.xs), 3);
  expect(Math.max(...s1.xs)).toBeCloseTo(Math.max(...v0.xs), 3);
  expect(v1.cx).toBeLessThan(s1.cx);
  await undo(page);
  const s2 = await now(page, 's');
  expect(s2.bowls).toBe('right');
  expect(s2.cx).toBeCloseTo(s0.cx, 3);
});

// THE BACK WALL STOPS SHORT OF THE CORNER (jb, 7 Dec 2026: "when i flip
// this tub it moves over a bit into the wall"). The tub's back wall starts
// past the side wall's inside face, so the tub with its tap at the partition
// was cut off at the back wall's start, FLIP found no alcove there, and the
// plain tub it made was held inside the back wall and set over into the
// partition. Now the alcove runs face to face either way and FLIP leaves the
// tub exactly where it stood, both ways round.
test('L/R on a corner tub whose back wall stops short of the corner keeps its footprint', async ({ page }) => {
  const walls = [
    W('top', [0.65, 0], [8, 0]),
    { ...W('left', [0, 9], [0, -3]), wallType: 'stud_2x6', refLine: 'left' },
    W('right', [5 + 0.2917 + 3.5 / 24, 0], [5 + 0.2917 + 3.5 / 24, 9]),
  ];
  await open(page, [{ id: 't', wallId: 'top', levelId: 3, view: 'plan', kind: 'tub', offset: 0, width: 5, depth: 32 / 12,
    side: 1, endWallId: 'left', dir: 1 }], walls);
  await pick(page, ['t']);
  const was = await now(page, 't');
  expect(was.tapX).toBeLessThan(was.cx);
  await flip(page, 'x');
  const t = await now(page, 't');
  expect(t.endWallId).toBe('right');
  expect(t.tapX).toBeGreaterThan(t.cx);
  expect(t.xs.slice().sort()).toEqual(was.xs.slice().sort());
  expect(t.zs.slice().sort()).toEqual(was.zs.slice().sort());
  await flip(page, 'x');
  const t2 = await now(page, 't');
  expect(t2.endWallId).toBe('left');
  expect(t2.xs.slice().sort()).toEqual(was.xs.slice().sort());
});
