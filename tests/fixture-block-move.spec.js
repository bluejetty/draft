// PICKED FIXTURES MOVE AS ONE BLOCK (jb, 1 Dec 2026): "i'd like to be able to
// select these 2 items and them move them as a group" -- "if i could select
// them and move as a block but keep them 'UNASSEMBLED' i'd like that" -- and
// "the ASSEMBLY works, but even when its assembles just the wall seems to move
// and the cabinets stay where they are".
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
// Two 36" cabinets side by side on the top wall, 5' to 8' and 8' to 11'.
const CAB = (id, offset) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind: 'cabinet', offset, width: 3, depth: 2, side: 1 });
const drawing = (more = {}) => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('a', [0, 0], [20, 0]), W('b', [0, 0], [0, 12]), W('c', [20, 0], [20, 12]), W('d', [0, 12], [20, 12])],
  fixtures: [CAB('c1', 6.5), CAB('c2', 9.5)],
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  ...more,
});

async function open(page, d = drawing()) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), d);
  await page.goto('/MODEL.html?level=3');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  // The cabinets' middle, across the wall.
  const z = await page.evaluate(d => window.DraftFixtureGeometry.fixtureGeometry(d.walls, d.fixtures[0]).center.z, drawing());
  return { ...(await h.planFrame(page)), z };
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

const pieces = page => page.evaluate(() => drawing.fixtures.map(f => ({ id: f.id, offset: f.offset, wallId: f.wallId,
  centre: window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, f).center })));
async function drag(page, from, to) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 4, from[1] + 4, { steps: 2 });
  await page.mouse.move(...to, { steps: 10 });
  await page.mouse.up();
}
async function pickBoth(page, at, z) {
  await page.keyboard.press('s');
  await page.mouse.click(...at(6.5, z));
  await page.keyboard.down('Shift');
  await page.mouse.click(...at(9.5, z));
  await page.keyboard.up('Shift');
  expect(await page.evaluate(() => selection.map(e => e.item.id))).toEqual(['c1', 'c2']);
}

test('two picked cabinets, not assembled, slide along their wall together under MOVE; one UNDO puts both back', async ({ page }) => {
  const { at, z } = await open(page);
  await pickBoth(page, at, z);
  await page.keyboard.press('m');
  // Pressed off the pieces: MOVE goes by the travel, wherever it starts.
  await drag(page, at(14, z + 3), at(16, z + 3.3));
  await expect(page.locator('#strip-message')).toContainText('2 pieces slid along their wall together');
  const after = await pieces(page);
  expect(after.map(p => p.wallId)).toEqual(['a', 'a']);
  expect(after[0].offset).toBeCloseTo(8.5, 1);
  expect(after[1].offset - after[0].offset, 'the gap kept').toBeCloseTo(3, 6);
  expect(await page.evaluate(() => drawing.groups.length), 'still not assembled').toBe(0);
  await page.keyboard.press('Control+z');
  expect((await pieces(page)).map(p => p.offset)).toEqual([6.5, 9.5]);
});

test('a SELECT drag on one of the two picked takes both', async ({ page }) => {
  const { at, z } = await open(page);
  await pickBoth(page, at, z);
  await drag(page, at(6.5, z), at(4.5, z));
  const after = await pieces(page);
  expect(after[0].offset).toBeCloseTo(4.5, 1);
  expect(after[1].offset).toBeCloseTo(7.5, 1);
  expect(await page.evaluate(() => selection.map(e => e.item.id)), 'still both picked').toEqual(['c1', 'c2']);
});

test('they stay inside the wall, together', async ({ page }) => {
  const { at, z } = await open(page);
  await pickBoth(page, at, z);
  await page.keyboard.press('m');
  await drag(page, at(10, z + 3), at(-4, z + 3));
  const after = await pieces(page);
  // The half inch off the side wall's near face (jb, 10 Dec 2026): the
  // slide stops there, not in the wall to be put back on the release.
  expect(after[0].offset, 'the left one stops the half inch off the side wall').toBeCloseTo(1.5 + 1.75 / 12 + 0.5 / 12, 3);
  expect(after.map(p => p.wallId)).toEqual(['a', 'a']);
  expect(after[1].offset - after[0].offset).toBeCloseTo(3, 6);
});

test('pulled more than 3 ft off the wall, the block comes off whole and is not turned onto the wall its fronts meet', async ({ page }) => {
  const { at, z } = await open(page);
  await pickBoth(page, at, z);
  await page.keyboard.press('m');
  // Down the room until their fronts meet the bottom wall: they keep the
  // way they are turned (jb, 9 Dec 2026), so they stand free there, side
  // by side as they were -- not turned round with their backs to it.
  await drag(page, at(8, z), at(8, z + 9.5));
  const after = await pieces(page);
  expect(after.map(p => p.wallId), 'both still free').toEqual([null, null]);
  expect(Math.abs(after[1].centre.x - after[0].centre.x), 'still side by side, 3 ft apart').toBeCloseTo(3, 1);
  expect(after[0].centre.z).toBeCloseTo(after[1].centre.z, 6);
  await page.keyboard.press('Control+z');
  const back = await pieces(page);
  expect(back.map(p => [p.wallId, p.offset])).toEqual([['a', 6.5], ['a', 9.5]]);
});

test('let go out in the room, the block stands free, and goes back on its wall with one UNDO', async ({ page }) => {
  const { at, z } = await open(page);
  await pickBoth(page, at, z);
  await page.keyboard.press('m');
  await drag(page, at(8, z), at(8, z + 4.5));
  await expect(page.locator('#strip-message')).toContainText('standing free');
  const after = await pieces(page);
  expect(after.map(p => p.wallId)).toEqual([null, null]);
  expect(after[0].centre.z).toBeCloseTo(z + 4.5, 0);
  expect(after[1].centre.x - after[0].centre.x).toBeCloseTo(3, 6);
  await page.keyboard.press('Control+z');
  expect((await pieces(page)).map(p => [p.wallId, p.offset])).toEqual([['a', 6.5], ['a', 9.5]]);
});

// An assembly holding a wall the cabinets do not stand on (here the short
// stub 'x' out in the room): dragging that wall took only the wall.
test('an assembly of a wall and cabinets on another wall moves whole -- the cabinets keep up', async ({ page }) => {
  const d = drawing({ walls: [...drawing().walls, W('x', [14, 4], [14, 8])],
    groups: [{ id: 'g1', name: 'ASSEMBLY 1', fixed: true, stretchBehavior: 'rigid',
      members: [{ type: 'wall', id: 'x' }, { type: 'fixture', id: 'c1' }, { type: 'fixture', id: 'c2' }] }], nextGroupId: 2 });
  const { at, z } = await open(page, d);
  await page.keyboard.press('s');
  await page.mouse.click(...at(14, 6));
  expect((await page.evaluate(() => selection.map(e => e.item.id))).sort()).toEqual(['c1', 'c2', 'x']);
  // Along the top wall: the wall goes 2 ft over, the cabinets slide 2 ft on theirs.
  await drag(page, at(14, 6), at(16, 6));
  const after = await pieces(page);
  const x = await page.evaluate(() => drawing.walls.find(w => w.id === 'x').start.x);
  expect(x).toBeCloseTo(16, 1);
  expect(after.map(p => p.wallId), 'still on their wall').toEqual(['a', 'a']);
  expect(after[0].offset).toBeCloseTo(6.5 + (x - 14), 6);
  expect(after[1].offset).toBeCloseTo(9.5 + (x - 14), 6);
  await page.keyboard.press('Control+z');
  expect((await pieces(page)).map(p => [p.wallId, p.offset])).toEqual([['a', 6.5], ['a', 9.5]]);
  expect(await page.evaluate(() => drawing.walls.find(w => w.id === 'x').start.x)).toBeCloseTo(14, 6);
});

test('MOVE of a picked wall and cabinets on another wall takes the cabinets too', async ({ page }) => {
  const d = drawing({ walls: [...drawing().walls, W('x', [14, 4], [14, 8])] });
  const { at, z } = await open(page, d);
  await pickBoth(page, at, z);
  await page.keyboard.down('Shift');
  await page.mouse.click(...at(14, 6));
  await page.keyboard.up('Shift');
  await page.keyboard.press('m');
  await drag(page, at(12, 6), at(14, 6));
  const after = await pieces(page);
  const x = await page.evaluate(() => drawing.walls.find(w => w.id === 'x').start.x);
  expect(x).toBeGreaterThan(15);
  expect(after.map(p => p.wallId)).toEqual(['a', 'a']);
  expect(after[0].offset).toBeCloseTo(6.5 + (x - 14), 6);
  await page.keyboard.press('Control+z');
  expect((await pieces(page)).map(p => [p.wallId, p.offset])).toEqual([['a', 6.5], ['a', 9.5]]);
});

// A TYPED LENGTH FINISHES A BLOCK MOVE, AND 0 IS A DIGIT (jb, 2 Dec 2026:
// "i'm trying to select these 2 items and move them over 0.5" but it zooms
// out full screen before i finish"). The LENGTH box stayed shut after a block
// move, so the 0 of 0.5 reached the page's 0-TO-FIT; typed with the button
// still down, the refit flung the block off to wherever the hand then pointed.
const viewNow = page => page.evaluate(() => ({ cx: view.cx, cz: view.cz, scale: view.scale }));

test('after a block MOVE, 0.5" typed slides both exactly half an inch the way the drag went -- and the view stays put', async ({ page }) => {
  const { at, z } = await open(page);
  await pickBoth(page, at, z);
  await page.keyboard.press('m');
  await drag(page, at(14, z + 3), at(15, z + 3));
  const seen = await viewNow(page);
  await page.keyboard.type('0.5"');
  expect(await viewNow(page), 'no refit').toEqual(seen);
  await page.keyboard.press('Enter');
  await expect(page.locator('#strip-message')).toContainText('slid 0\'-0 1/2" along their wall together');
  const after = await pieces(page);
  expect(after[0].offset).toBeCloseTo(6.5 + 0.5 / 12, 6);
  expect(after[1].offset).toBeCloseTo(9.5 + 0.5 / 12, 6);
  expect(await viewNow(page)).toEqual(seen);
  await page.keyboard.press('Control+z');
  expect((await pieces(page)).map(p => p.offset), 'one UNDO').toEqual([6.5, 9.5]);
});

test('a length typed with the button still down finishes on the release, with no refit and no fling', async ({ page }) => {
  const { at, z } = await open(page);
  await pickBoth(page, at, z);
  await page.keyboard.press('m');
  const from = at(14, z + 3), to = at(13, z + 3);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] - 4, from[1], { steps: 2 });
  await page.mouse.move(...to, { steps: 6 });
  const seen = await viewNow(page);
  await page.keyboard.type('0.5"');
  expect(await viewNow(page), 'no refit mid-drag').toEqual(seen);
  // A strip refresh before the release (the page makes them on its own
  // time) must not shut the box and drop the typed length.
  await page.evaluate(() => stripRefresh());
  await page.mouse.up();
  const after = await pieces(page);
  expect(after.map(p => p.wallId)).toEqual(['a', 'a']);
  expect(after[0].offset).toBeCloseTo(6.5 - 0.5 / 12, 6);
  expect(after[1].offset).toBeCloseTo(9.5 - 0.5 / 12, 6);
});

test('a run already a half inch off a wall at both ends has no room: it says so and nothing moves', async ({ page }) => {
  // Two crossing walls, and the run sized to stand a half inch off each face.
  const { at, z } = await open(page, drawing({ walls: [...drawing().walls, W('x1', [4, 0], [4, 6]), W('x2', [12, 0], [12, 6])] }));
  await page.evaluate(() => {
    const FG = window.DraftFixtureGeometry;
    const wall = drawing.walls.find(w => w.id === 'a');
    const faces = FG.crossFaces(drawing.walls, wall, FG.wallFrame(wall)).flat();
    const left = Math.max(...faces.filter(f => f > 3 && f < 5));
    const right = Math.min(...faces.filter(f => f > 11 && f < 13));
    const w = (right - left - 1 / 12) / 2;
    drawing.fixtures.forEach((f, i) => { f.width = w; f.offset = left + 0.5 / 12 + w / 2 + i * w; });
    paint();
  });
  const start = (await pieces(page)).map(p => p.offset);
  await pickBoth(page, (x, zz) => at(start[x === 6.5 ? 0 : 1], zz), z);
  await page.keyboard.press('m');
  await drag(page, at(8, z + 3), at(8.3, z + 3));
  const seen = await viewNow(page);
  await page.keyboard.type('0.5"');
  await page.keyboard.press('Enter');
  await expect(page.locator('#strip-message')).toContainText('no room');
  expect((await pieces(page)).map(p => p.offset)).toEqual(start);
  expect(await viewNow(page)).toEqual(seen);
});

test('0 still fits the sheet when nothing is in hand', async ({ page }) => {
  const { at } = await open(page);
  await page.evaluate(() => { view.scale *= 3; paint(); });
  const zoomed = await viewNow(page);
  await page.keyboard.press('0');
  expect((await viewNow(page)).scale).toBeLessThan(zoomed.scale);
});
