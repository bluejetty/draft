// A PIECE SLIDES ON PAST A WALL JOINT (jb, 24 Dec 2026): "i am trying to move
// this shower so it is back against the hallway wall (to the left) but it is
// getting stuck where the 2x4 wall meets the 2x6 wall can you look at that and
// make it so it can go past that point". The bathroom's bottom is one flat
// face drawn as two walls -- a 2x4 partition, and a 1' jog of the 2x6 hallway
// wall -- and the shower was held to the 2x4 it stands on.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, wallType, refLine, a, b) => ({ id, levelId: 3, view: 'plan', wallType, refLine,
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const T6 = 5.5 / 12, INNER = T6;            // the hallway wall's inside face, x
const PART = z => W('part', 'stud_2x4', 'left', [1 + T6, 10 - T6 - z], [9, 10 - T6 - z]);
const drawing = (fixtures, { step = 0, flip = false } = {}) => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('hall', 'stud_2x6', 'right', [0, 0], [0, 10]),
    flip ? W('jog', 'stud_2x6', 'left', [1, 10], [0, 10]) : W('jog', 'stud_2x6', 'right', [0, 10], [1, 10]),
    W('down', 'stud_2x6', 'right', [1, 10], [1, 17]), PART(step), W('top', 'stud_2x6', 'left', [0, 0], [9, 0])],
  fixtures, fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});
const F = (id, kind, wallId, offset, width, depth, side, extra = {}) => ({ id, wallId, levelId: 3, view: 'plan', kind, offset, width, depth, side, ...extra });
const SHOWER = F('s', 'shower', 'part', 3, 6, 3, -1, { attach: 'right' });
async function open(page, d) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openEditor(page, { drawing: d, url: '/MODEL.html?level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  await page.keyboard.press('s');
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const box = (page, id) => page.evaluate(i => {
  const f = drawing.fixtures.find(q => q.id === i);
  const c = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, f).corners;
  const r = k => [Math.min(...c.map(p => p[k])), Math.max(...c.map(p => p[k]))].map(v => Math.round(v * 1e4) / 1e4);
  return { x: r('x'), z: r('z'), wallId: f.wallId, offset: f.offset };
}, id);
async function slide(page, at, id, dx) {
  const b = await box(page, id);
  const cx = (b.x[0] + b.x[1]) / 2 + 0.3, cz = (b.z[0] + b.z[1]) / 2 + 0.3;
  await page.mouse.click(...at(cx, cz));
  await page.waitForTimeout(80);
  await page.mouse.move(...at(cx, cz));
  await page.mouse.down();
  await page.mouse.move(...at(cx + dx / 4, cz), { steps: 3 });
  await page.mouse.move(...at(cx + dx, cz), { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(80);
}

test('the shower slides past the 2x4 / 2x6 joint, up to its half inch off the hallway wall; UNDO puts it back', async ({ page }) => {
  const { at } = await open(page, drawing([SHOWER]));
  const was = await box(page, 's');
  expect(was.x[0]).toBeGreaterThan(1);
  await slide(page, at, 's', -5);
  const now = await box(page, 's');
  expect(now.x[0], 'the half inch off the inside face').toBeCloseTo(INNER + 0.5 / 12, 2);
  expect(now.z, 'still flat on the same face').toEqual(was.z);
  expect(now.offset).toBeGreaterThanOrEqual(0);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  expect((await h.savedDrawing(page)).fixtures.length).toBe(1);
  await page.keyboard.press('Control+z');
  expect(await box(page, 's')).toEqual(was);
});

for (const flip of [false, true]) {
  test(`a 12" cabinet goes all the way on to the next wall and is that wall's, drawn ${flip ? 'the other way' : 'the same way'}`, async ({ page }) => {
    const { at } = await open(page, drawing([F('t', 'cabinet', 'part', 3, 1, 2, -1)], { flip }));
    const was = await box(page, 't');
    await slide(page, at, 't', -6);
    const now = await box(page, 't');
    expect(now.x[0]).toBeCloseTo(INNER + 0.5 / 12, 2);
    expect(now.z).toEqual(was.z);
    expect(now.wallId).toBe('jog');
    expect(now.offset).toBeGreaterThanOrEqual(0);
    await page.locator('#save').click();
    await h.waitForSaved(page);
    expect((await h.savedDrawing(page)).fixtures.map(f => f.wallId)).toEqual(['jog']);
  });
}

test('it stops at a piece already on the next wall, and at a joint whose faces are not flush', async ({ page }) => {
  const { at } = await open(page, drawing([SHOWER, F('k', 'toilet', 'jog', INNER + 0.25, 3, 2, -1)]));
  const k = await box(page, 'k');
  await slide(page, at, 's', -5);
  expect((await box(page, 's')).x[0]).toBeGreaterThanOrEqual(k.x[1] - 0.001);
  const stepped = await page.evaluate(d => window.DraftFixtureGeometry.pieceEnds(d.walls, d.walls[3], -1, { inside: true })[0],
    drawing([], { step: 0.25 }));
  expect(stepped).toBeGreaterThan(-0.5);
});
