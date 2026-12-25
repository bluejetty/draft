// K WHILE A MOVE IS IN HAND LEAVES A COPY BEHIND (jb, 24 Dec 2026: "in
// archicad if i press C (copy i can MOVE and item and leave one behind in the
// original position").
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8 });
const base = over => ({ version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0,
  nextDrawingItemId: 50, nextGroupId: 2, walls: [], lines: [], floors: [], roofs: [], fenestrations: [], fixtures: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [], ...over });
async function open(page, over) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openEditor(page, { drawing: base(over), bucket: 'model-drawing', url: '/MODEL.html', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  await page.keyboard.press('s');
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
async function drag(page, from, to, keys = []) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 });
  for (const k of keys) await page.keyboard.press(k);
  await page.mouse.move(...to, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(150);
}
const picks = page => page.evaluate(() => selection.map(s => s.type).join());
const r = n => Math.round(n * 10) / 10;
const lines = page => page.evaluate(() => drawing.walls.map(w => [w.start.x, w.start.z, w.end.x, w.end.z]))
  .then(ws => ws.map(w => w.map(r)));

test('M, drag, K: a wall stays with its door, the copy lands with a door of its own, one UNDO', async ({ page }) => {
  const { at } = await open(page, { walls: [W('a', [0, 0], [10, 0]), W('b', [0, 0], [0, 8])],
    fenestrations: [{ id: 'd', wallId: 'a', levelId: 3, view: 'plan', type: 'door', offset: 5, width: 3, headHeight: 6.67 }] });
  await page.mouse.click(...at(2, 0));
  expect(await picks(page)).toBe('wall');
  await page.keyboard.press('m');
  await drag(page, at(2, 0), at(2, 5), ['k']);
  const ws = await lines(page);
  expect(ws.length).toBe(3);
  expect(ws[0]).toEqual([0, 0, 10, 0]);
  expect(ws[1], 'the wall joined to it never moved').toEqual([0, 0, 0, 8]);
  expect(Math.abs(ws[2][1] - 5)).toBeLessThan(0.6);
  const doors = await page.evaluate(() => ({ list: drawing.fenestrations.map(o => [o.wallId, o.offset]), copy: drawing.walls[2].id }));
  expect(doors.list).toEqual([['a', 5], [doors.copy, 5]]);
  expect(doors.copy).not.toBe('a');
  expect(await page.evaluate(() => selection.some(s => s.item === drawing.walls[2]))).toBe(true);
  await page.keyboard.press('Control+z');
  expect(await lines(page)).toEqual([[0, 0, 10, 0], [0, 0, 0, 8]]);
  expect(await page.evaluate(() => drawing.fenestrations.length)).toBe(1);
});

test('K twice, or no K, is a plain move; a drag that goes nowhere copies nothing', async ({ page }) => {
  const { at } = await open(page, { walls: [W('a', [0, 0], [10, 0]), W('z', [0, 12], [10, 12])] });
  await page.mouse.click(...at(2, 0));
  await page.keyboard.press('m');
  await drag(page, at(2, 0), at(2, 5), ['k', 'k']);
  let ws = await lines(page);
  expect(ws.length).toBe(2);
  expect(Math.abs(ws[0][1] - 5)).toBeLessThan(0.6);
  await page.keyboard.press('Control+z');
  await drag(page, at(2, 0), at(2, 5));
  expect((await lines(page)).length).toBe(2);
});

test('R and a length typed with it in hand: the copy lands exactly that far', async ({ page }) => {
  const { at } = await open(page, { walls: [W('a', [0, 0], [10, 0]), W('z', [0, 14], [10, 14])] });
  await page.keyboard.press('t');
  await page.mouse.click(...at(2, 0));
  await page.keyboard.press('m');
  await page.mouse.move(...at(2, 0));
  await page.mouse.down();
  await page.mouse.move(...at(2, 4), { steps: 6 });
  await page.keyboard.press('k');
  await page.keyboard.press('r');
  await page.keyboard.type('6');
  await page.mouse.up();
  await page.waitForTimeout(150);
  const zs = await page.evaluate(() => drawing.walls.map(w => w.start.z));
  expect(zs.length).toBe(3);
  expect(zs[0]).toBeCloseTo(0, 6);
  expect(Math.abs(zs[2])).toBeCloseTo(6, 6);
});

for (const verb of [true, false]) {
  test(`a door slid along its wall leaves one behind on that wall${verb ? ', by MOVE' : ', by a SELECT drag'}`, async ({ page }) => {
    const { at } = await open(page, { walls: [W('a', [0, 0], [20, 0])],
      fenestrations: [{ id: 'd', wallId: 'a', levelId: 3, view: 'plan', type: 'door', offset: 4, width: 3, headHeight: 6.67 }] });
    await page.mouse.click(...at(4, 0));
    expect(await picks(page)).toBe('fenestration');
    if (verb) await page.keyboard.press('m');
    await drag(page, at(4, 0), at(13, 0), ['k']);
    const got = await page.evaluate(() => drawing.fenestrations.map(o => [o.id, o.wallId, o.offset]));
    expect(got.length).toBe(2);
    expect(got[0]).toEqual(['d', 'a', 4]);
    expect(got[1][1]).toBe('a');
    expect(Math.abs(got[1][2] - 13)).toBeLessThan(0.6);
    await page.keyboard.press('Control+z');
    expect(await page.evaluate(() => drawing.fenestrations.map(o => o.offset))).toEqual([4]);
  });
}

test('a fixture leaves one behind on its wall', async ({ page }) => {
  const { at } = await open(page, { walls: [W('a', [0, 0], [20, 0])],
    fixtures: [{ id: 'f', wallId: 'a', levelId: 3, view: 'plan', kind: 'cabinet', offset: 4, width: 3, depth: 2, side: 1 }] });
  await page.mouse.click(...at(4, 1.2));
  expect(await picks(page)).toBe('fixture');
  await page.keyboard.press('m');
  await drag(page, at(4, 1.2), at(13, 1.2), ['k']);
  const got = await page.evaluate(() => drawing.fixtures.map(o => [o.wallId, o.offset]));
  expect(got.length).toBe(2);
  expect(got[0]).toEqual(['a', 4]);
  expect(got[1][0]).toBe('a');
  expect(Math.abs(got[1][1] - 13)).toBeLessThan(0.8);
});

test('an assembly leaves an assembly behind, and the copy is one too', async ({ page }) => {
  const { at } = await open(page, { walls: [W('a', [0, 0], [8, 0]), W('b', [8, 0], [8, 6])],
    groups: [{ id: 'group-1', name: 'WC 1', fixed: true, stretchBehavior: 'rigid', members: [{ type: 'wall', id: 'a' }, { type: 'wall', id: 'b' }] }] });
  await page.mouse.click(...at(4, 0));
  await drag(page, at(4, 0), at(4, 10), ['k']);
  const got = await page.evaluate(() => ({ walls: drawing.walls.map(w => String(w.id)), groups: drawing.groups.map(g => [g.id, g.members.map(m => String(m.id))]) }));
  expect(got.walls.length).toBe(4);
  expect(got.groups.length).toBe(2);
  expect(got.groups[0]).toEqual(['group-1', ['a', 'b']]);
  expect(got.groups[1][1]).toEqual(got.walls.slice(2));
  expect((await lines(page)).slice(0, 2)).toEqual([[0, 0, 8, 0], [8, 0, 8, 6]]);
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => [drawing.walls.length, drawing.groups.length])).toEqual([2, 1]);
});

test('a SUITE on the plan: M, drag, K puts down another of it, the first where it was', async ({ page }) => {
  const { at } = await open(page, { walls: [W('a', [0, 0], [60, 0]), W('b', [60, 0], [60, 40]), W('c', [60, 40], [0, 40]), W('e', [0, 40], [0, 0])],
    holograms: [{ id: 'h1', name: 'care', mode: 'suite', x: 5, z: 5, angleDeg: 0, pivotX: 7, pivotZ: 5,
      source: base({ walls: [W('s1', [0, 0], [14, 0]), W('s2', [14, 0], [14, 10]), W('s3', [14, 10], [0, 10]), W('s4', [0, 10], [0, 0])] }) }] });
  await page.mouse.click(...at(19, 10));
  expect(await picks(page)).toBe('hologram');
  await page.keyboard.press('m');
  await drag(page, at(19, 10), at(45, 22), ['k']);
  const got = await page.evaluate(() => drawing.holograms.map(o => [o.id, o.name, o.x, o.z]));
  expect(got.length).toBe(2);
  expect(got[0]).toEqual(['h1', 'care', 5, 5]);
  expect(got[1][1]).toBe('care');
  expect(got[1][0]).not.toBe('h1');
  expect(Math.abs(got[1][2] - 31)).toBeLessThan(1);
  expect(Math.abs(got[1][3] - 17)).toBeLessThan(1);
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => drawing.holograms.map(o => [o.x, o.z]))).toEqual([[5, 5]]);
});
