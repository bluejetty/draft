// RIGID INSULATION ON A SECTION (jb, 22 Dec 2026): "i need to add 2 layers of
// 1.5" rigid insulation under the basement slab and would like to show it on
// the section ... the ext footing will need 2 layers of 2" rigid ... 4ft out
// from the footing sloped slightly ... sometimes the ext of the foundation
// wall will need a layer of two of rigid ... the under slab rigid is gaped at
// the exterior by 4ft from the foundation wall (on inside)" -- and "can we add
// another button that will not be active unless in a section (make it faded
// when its not active ...) ... when it is scrolled over they can choose which
// type of insulation ... in obj prop area allow the user to choose number of
// layers and thickness of each piece and total thickness as well as for the
// under slab will need the option for 4' gap from foundation wall".
// Then: "that interior rigid can be shown on the foundation plan as a dotted
// line 4ft in too please".
//
// cut-view.js paints the boards and reports them on the canvas as
// `data-section-rigid`; model/40-rigid-insulation.js is the key, the pop-up
// and OBJ / PROP; footing-outline.js rigidGapLines draws the dotted line on
// the FOUNDATION plan and reports `data-rigid-gap`.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const wall = (id, levelId, view, sx, sz, ex, ez) => ({ id, start: P(sx, sz), end: P(ex, ez), levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', refLine: 'left', baseHeight: 0, topHeight: 8 });
const ring = (base, levelId, view) => [wall(base + 1, levelId, view, 0, 0, 30, 0), wall(base + 2, levelId, view, 30, 0, 30, 20),
  wall(base + 3, levelId, view, 30, 20, 0, 20), wall(base + 4, levelId, view, 0, 20, 0, 0)];
// A 30 x 20 house over a 9 ft basement, S1 straight through it east-west.
const HOUSE = (extra = {}) => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'BASEMENT', elev: -9 }],
  activeLevelIdx: 0, nextDrawingItemId: 500, walls: [...ring(100, 3, 'plan'), ...ring(200, 1, 'foundation')],
  floors: [], lines: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [], surfaceOpenings: [],
  stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
  cuts: [{ id: 1, name: 'S1', levelId: 3, startPt: { x: -5, z: 10 }, endPt: { x: 35, z: 10 }, dirVec: { x: 0, z: -1 } }],
  ...extra,
});

const open = async (page, url, drawing = HOUSE()) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing, url, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
};
const boards = page => page.evaluate(() => JSON.parse(document.getElementById('plan').getAttribute('data-section-rigid') || '[]'));
const ofKind = (all, kind) => all.filter(b => b.kind === kind);

test('the RIGID key sits in BUILD, faded on a plan and an elevation, up on a section', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page, '/MODEL.html?left=1&lpane=build&level=3&view=plan');
  const key = page.locator('[data-rigid-key]');
  await expect(key).toHaveCount(1);
  await expect(key).toBeDisabled();
  // Right after WINDOW WELL.
  expect(await page.evaluate(() => document.querySelector('[data-tool-key="windowwell"]').nextElementSibling
    .hasAttribute('data-rigid-key'))).toBe(true);
  await page.evaluate(() => { params.set('view', 'cut:E1'); paint(); });
  await expect(key).toBeDisabled();
  await page.evaluate(() => { params.set('view', 'cut:1'); paint(); });
  await expect(key).toBeEnabled();
  expect(errors).toEqual([]);
});

test('hovering RIGID offers the three; UNDER SLAB goes in at 2 x 1 1/2", held in OBJ / PROP', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page, '/MODEL.html?left=1&lpane=build&level=3&view=cut:1');
  expect(await boards(page)).toEqual([]);
  await page.locator('[data-rigid-key]').hover();
  await expect(page.locator('#rigid-pop')).toBeVisible();
  await expect(page.locator('#rigid-pop [data-rigid-pop-choice]')).toHaveText(['UNDER SLAB', 'FOOTING', 'FOUNDATION WALL']);
  await page.locator('[data-rigid-pop-choice="underslab"]').click();
  await expect(page.locator('#rigid-pop')).toBeHidden();
  expect(await page.evaluate(() => drawing.rigidInsulation)).toEqual([
    { id: 'rigid-underslab', kind: 'underslab', layers: 2, layerIn: 1.5, gapFt: 0 }]);
  // Two layers under the slab, 1 1/2" each, FOOTING EDGE TO FOOTING EDGE
  // (jb, 22 Dec 2026: "it should only go to the edge of the footing (not
  // over)"): the inside of 8" concrete is 30 ft - 2 x 8" across, and each
  // 20" footing reaches 6" in past the wall's face.
  const slab = ofKind(await boards(page), 'underslab');
  expect(slab).toHaveLength(2);
  const span = slab[0].q[1].u - slab[0].q[0].u;
  expect(span).toBeCloseTo(30 - 16 / 12 - 2 * 6 / 12, 2);
  expect(slab[0].q[0].e - slab[0].q[3].e).toBeCloseTo(1.5 / 12, 3);
  expect(slab[1].q[0].e).toBeCloseTo(slab[0].q[3].e, 4);
  // OBJ / PROP: LAYERS 2, EACH 1 1/2", TOTAL 3".
  await expect(page.locator('[data-rigid-props="underslab"]')).toBeVisible();
  await expect(page.locator('[data-rigid-layers]')).toHaveText('2');
  await expect(page.locator('[data-rigid-each]')).toHaveValue('1.5');
  await expect(page.locator('[data-rigid-total]')).toHaveText('3"');
  expect(errors).toEqual([]);
});

test('layers, thickness and the 4\'-0" gap change the drawing, save with it, and UNDO', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page, '/MODEL.html?left=1&lpane=build&level=3&view=cut:1');
  await page.locator('[data-rigid-key]').hover();
  await page.locator('[data-rigid-pop-choice="underslab"]').click();
  await page.locator('[data-rigid-layers-up]').click();
  await expect(page.locator('[data-rigid-layers]')).toHaveText('3');
  await expect(page.locator('[data-rigid-total]')).toHaveText('4 1/2"');
  expect(ofKind(await boards(page), 'underslab')).toHaveLength(3);
  await page.locator('[data-rigid-each]').selectOption('2');
  await expect(page.locator('[data-rigid-total]')).toHaveText('6"');
  // THE ENGINEER'S FIGURE, typed.
  await page.locator('[data-rigid-each-typed]').fill('2.5');
  await page.locator('[data-rigid-each-typed]').press('Enter');
  await expect(page.locator('[data-rigid-total]')).toHaveText('7 1/2"');
  const wide = ofKind(await boards(page), 'underslab')[0];
  await page.locator('[data-rigid-gap]').click();
  await expect(page.locator('[data-rigid-gap]')).toHaveText('ON');
  const gapped = ofKind(await boards(page), 'underslab')[0];
  // 4 ft in at each end, measured from the WALL's inside face -- the
  // ungapped boards already start 6" in, at the footing's edge.
  expect(gapped.q[0].u - wide.q[0].u).toBeCloseTo(4 - 0.5, 2);
  expect(wide.q[1].u - gapped.q[1].u).toBeCloseTo(4 - 0.5, 2);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  await expect.poll(async () => (await h.savedDrawing(page))?.rigidInsulation)
    .toEqual([{ id: 'rigid-underslab', kind: 'underslab', layers: 3, layerIn: 2.5, gapFt: 4 }]);
  // UNDO walks it back a step at a time, and the add itself last.
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => drawing.rigidInsulation[0] && drawing.rigidInsulation[0].layers)).toBe(2);
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => drawing.rigidInsulation.length)).toBe(0);
  expect(await boards(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('a press on a board holds it, DELETE takes it off, UNDO brings it back, Esc lets go', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page, '/MODEL.html?left=1&lpane=build&level=3&view=cut:1', HOUSE({
    rigidInsulation: [{ kind: 'wall', layers: 2, layerIn: 2 }] }));
  const plate = await page.evaluate(() => elevRigidPlates.find(p => p.kind === 'wall'));
  expect(plate).toBeTruthy();
  const box = await page.locator('#plan').boundingBox();
  await page.mouse.click(box.x + plate.x + plate.w / 2, box.y + plate.y + plate.h / 2);
  await expect.poll(() => page.evaluate(() => window.ModelRigid.held())).toBe('wall');
  await expect(page.locator('[data-rigid-props="wall"]')).toBeVisible();
  await expect(page.locator('[data-rigid-total]')).toHaveText('4"');
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.ModelRigid.held())).toBe(null);
  await page.mouse.click(box.x + plate.x + plate.w / 2, box.y + plate.y + plate.h / 2);
  await expect.poll(() => page.evaluate(() => window.ModelRigid.held())).toBe('wall');
  await page.keyboard.press('Delete');
  await expect.poll(() => page.evaluate(() => drawing.rigidInsulation.length)).toBe(0);
  expect(await boards(page)).toEqual([]);
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => drawing.rigidInsulation.length)).toBe(1);
  expect(ofKind(await boards(page), 'wall')).toHaveLength(4);
  expect(errors).toEqual([]);
});

test('FOOTING wings run 4 ft out from the footing and fall away; WALL boards climb the outside face', async ({ page }) => {
  await open(page, '/MODEL.html?left=1&lpane=build&level=3&view=cut:1', HOUSE({
    rigidInsulation: [{ kind: 'footing', layers: 2, layerIn: 2, reachFt: 4, slopeInPerFt: 0.5 }, { kind: 'wall', layers: 1, layerIn: 2 }] }));
  const all = await boards(page);
  const wings = ofKind(all, 'footing');
  // Two layers each side.
  expect(wings).toHaveLength(4);
  wings.forEach(w => {
    expect(Math.abs(w.q[1].u - w.q[0].u)).toBeCloseTo(4, 3);
    // 1/2" per foot over 4 ft = 2" lower at the far end.
    expect(w.q[0].e - w.q[1].e).toBeCloseTo(2 / 12, 3);
  });
  const walls = ofKind(all, 'wall');
  expect(walls).toHaveLength(2);
  walls.forEach(w => {
    expect(Math.abs(w.q[1].u - w.q[0].u)).toBeCloseTo(2 / 12, 3);
    expect(w.q[0].e - w.q[3].e).toBeGreaterThan(7);
  });
});

test('the FOUNDATION plan draws the under-slab gap dotted, 4 ft in, only while the gap is on', async ({ page }) => {
  await open(page, '/MODEL.html?left=1&level=1&view=foundation', HOUSE({
    rigidInsulation: [{ kind: 'underslab', layers: 2, layerIn: 1.5, gapFt: 4 }] }));
  await expect.poll(() => page.evaluate(() => Number(document.getElementById('plan').getAttribute('data-rigid-gap') || 0))).toBe(4);
  await page.evaluate(() => { drawing.rigidInsulation[0].gapFt = 0; paint(); });
  await expect.poll(() => page.evaluate(() => Number(document.getElementById('plan').getAttribute('data-rigid-gap') || 0))).toBe(0);
});
