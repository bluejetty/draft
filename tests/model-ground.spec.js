// THE GROUND ON SITE (jb, 29 Nov 2026): "for the house i have a grass and
// dirt, but i never actually drew it... i should make an actual GROUND /
// GRASS object maybe like floor? i'd like it to fill in the site area and
// leave a hole for the house location" -- "then i can move it up and down as
// a block" -- and "we should designate a special SITE PLAN line so that its
// easy to determine". model/24-ground.js, ground.js.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const BUCKET = 'model-drawing';
const SITE = 8;
const HOUSE = [[0, 0], [32, 0], [32, 40], [0, 40]];
const LOT = [[-20, -30], [60, -30], [60, 90], [-20, 90]];
const pts = list => list.map(([x, z]) => ({ x, y: 0, z }));
const file = ({ lot = true, ground } = {}) => ({
  version: 1, planTurn: 0, board: 'drafting',
  levels: [{ id: SITE, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 0,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [{ id: 'house', levelId: 3, closed: true, points: pts(HOUSE) },
    ...(lot ? [{ id: 'lot', levelId: SITE, site: true, points: pts(LOT) }] : [])],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
  ...(ground ? { ground } : {}),
});
async function openOnSite(page, f) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await h.openEditor(page, { drawing: f, bucket: BUCKET, url: `/MODEL.html?left=1&level=${SITE}`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(200);
  return errors;
}
const press = async (page, x, z) => {
  const [sx, sy] = (await h.planFrame(page)).at(x, z);
  await page.mouse.click(sx, sy);
  await page.waitForTimeout(120);
};
const saved = async page => {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
};

test('the GROUND fills the property line, a press on the green picks it, and the house is its hole', async ({ page }) => {
  const errors = await openOnSite(page, file());
  await page.screenshot({ path: test.info().outputPath('site.png') });
  // On the green, between the house and the lot line.
  await press(page, 45, 60);
  expect(await page.evaluate(() => selection.map(e => e.type))).toEqual(['ground']);
  await expect(page.locator('[data-ground-panel]').first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('picked.png') });
  // Inside the house: not the ground.
  await page.keyboard.press('Escape');
  await press(page, 16, 20);
  expect(await page.evaluate(() => selection.map(e => e.type))).not.toContain('ground');
  // Outside the lot: nothing.
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});

test('OBJ / PROP: HEIGHT - / + moves the whole ground, DIRT sets its depth, OWN SHAPE gives it corners, each one UNDO', async ({ page }) => {
  const errors = await openOnSite(page, file());
  await press(page, 45, 60);
  await page.locator('#objprop-tab').click();
  const win = page.locator('#objprop');
  await expect(win.locator('[data-ground-panel]')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('objprop.png') });
  await win.locator('[data-ground-step="up"]').click();
  await win.locator('[data-ground-step="up"]').click();
  expect(await page.evaluate(() => drawing.ground.heightIn)).toBe(2);
  await win.locator('[data-ground-height]').fill('-1 1/2');
  await win.locator('[data-ground-height]').press('Enter');
  expect(await page.evaluate(() => drawing.ground.heightIn)).toBe(-1.5);
  await win.locator('[data-roof-field="dirt, ft"]').fill('5');
  await win.locator('[data-roof-field="dirt, ft"]').press('Enter');
  expect(await page.evaluate(() => drawing.ground.dirtFt)).toBe(5);
  await win.locator('[data-ground-shape="own"]').click();
  const own = await page.evaluate(() => drawing.ground.points.map(p => [p.x, p.z]));
  expect(own).toEqual([[-20, -30], [60, -30], [60, 90], [-20, 90]]);
  // ITS CORNER DRAGS, as a floor's does.
  const [ax, ay] = (await h.planFrame(page)).at(60, 90);
  const [bx, by] = (await h.planFrame(page)).at(50, 80);
  await page.mouse.move(ax, ay); await page.mouse.down();
  await page.mouse.move((ax + bx) / 2, (ay + by) / 2, { steps: 4 });
  await page.mouse.move(bx, by, { steps: 4 });
  await page.mouse.up();
  const dragged = await page.evaluate(() => drawing.ground.points[2]);
  expect(Math.round(dragged.x)).toBe(50);
  expect(Math.round(dragged.z)).toBe(80);
  // UNDO, step by step, back to the start.
  for (let i = 0; i < 6; i += 1) await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => ({ ...drawing.ground }))).toEqual({});
  expect(errors).toEqual([]);
});

test('DELETE takes the ground off and the GROUND chip puts it back; the save carries it', async ({ page }) => {
  const errors = await openOnSite(page, file({ ground: { heightIn: -6 } }));
  await press(page, 45, 60);
  await page.keyboard.press('Delete');
  expect(await page.evaluate(() => drawing.ground.off)).toBe(true);
  expect(await page.evaluate(() => selection.length)).toBe(0);
  await press(page, 45, 60);
  expect(await page.evaluate(() => selection.map(e => e.type))).not.toContain('ground');
  await page.locator('[data-ground-chip]').click();
  expect(await page.evaluate(() => drawing.ground.off)).toBeUndefined();
  const d = await saved(page);
  expect(d.ground).toEqual({ heightIn: -6 });
  expect(errors).toEqual([]);
});

test('FENESTRATION with the ground picked cuts a hole in it by hand', async ({ page }) => {
  const errors = await openOnSite(page, file());
  await press(page, 45, 60);
  await page.keyboard.press('e');
  for (const [x, z] of [[40, 60], [50, 60], [50, 70], [40, 70], [40, 60]]) await press(page, x, z);
  const holes = await page.evaluate(() => drawing.surfaceOpenings.filter(o => o.hostType === 'ground'));
  expect(holes.length).toBe(1);
  expect(holes[0].hostId).toBe('ground');
  expect(holes[0].levelId).toBe(8);
  await page.keyboard.press('Escape');
  await page.keyboard.press('s');
  // Inside the hole is not the ground.
  await press(page, 45, 65);
  expect(await page.evaluate(() => selection.map(e => e.type))).toEqual(['hole']);
  expect(errors).toEqual([]);
});

test('the PROPERTY LINE chip draws the lot, marked as the lot, in the old one\'s place; a SITE shape becomes one and back', async ({ page }) => {
  const errors = await openOnSite(page, file({ lot: false }));
  await page.locator('[data-property-line-tool]').click();
  for (const [x, z] of [[-10, -10], [50, -10], [50, 48], [-10, 48], [-10, -10]]) await press(page, x, z);
  let lots = await page.evaluate(() => drawing.outlines.filter(o => o.site === true).map(o => o.points.length));
  expect(lots).toEqual([4]);
  expect(await page.evaluate(() => window.DraftGround.source(drawing))).toBe('lot');
  // A plain SHAPE on SITE (drawn with SHAPE earlier, say), made the lot
  // with its panel's chip.
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const shape = { id: 'sh1', levelId: 8, sourceLevelId: null, flooring: null, layer: 'SHAPE',
      points: [[-20, -20], [60, -20], [60, 44], [-20, 44]].map(([x, z]) => ({ x, y: 0, z })) };
    drawing.shapes.push(shape);
    setSelection([{ type: 'shape', item: shape }]);
  });
  await page.locator('#objprop-tab').click();
  await page.locator('#objprop [data-property-line]').click();
  lots = await page.evaluate(() => drawing.outlines.filter(o => o.site === true).map(o => o.points.map(p => p.x)));
  expect(lots).toEqual([[-20, 60, 60, -20]]);
  expect(await page.evaluate(() => drawing.shapes.length)).toBe(0);
  // And back: the lot a plain shape again.
  await page.locator('#objprop [data-property-line]').click();
  expect(await page.evaluate(() => drawing.outlines.filter(o => o.site === true).length)).toBe(0);
  expect(await page.evaluate(() => drawing.shapes.length)).toBe(1);
  expect(errors).toEqual([]);
});
