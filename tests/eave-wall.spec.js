// EAVE WALL/BEAM: A WALL UNDER AN EAVE EDGE, LIKE A GABLE WALL (jb, 4 Dec 2026).
//
// jb's porch roof (0.5:12 on MAIN FL) has gables at its two short ends and
// an EAVE across the front. "i want the gable to go all 3 edges (even flat
// one" -- named by jb: "EAVE WALL/BEAM because it will be easy for a user
// to visuallize where it would be located". OFF to start; ON stands a wall
// under the eave, SET BACK from the roof edge (the roof stays), BUST,
// BOTTOM HEIGHT, THICKNESS, its top the roof.
//
// TIMBERHOUSE's porch roof (roof-64) made like jb's: its front edge 2 at
// x = 2 (z -13 to 0) an EAVE, the ends gables.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const ROOT = path.join(__dirname, '..');
const PORCH = (wall = null) => {
  const f = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));
  f.planTurn = 0;
  const r = f.roofs.find(x => x.id === 'roof-64');
  r.edges = ['joint', 'gable', 'eave', 'gable'];
  r.pitch = 0.5;
  r.fascia = 12;
  if (wall) r.edgeGableWall = wall;
  return f;
};
async function open(page, drawing) {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing, url: '/MODEL.html?level=7&left=1&lpane=drafting' });
  await page.keyboard.press('0');
  await page.waitForTimeout(300);
  return h.planFrame(page);
}
const porch = page => page.evaluate(() => {
  const r = drawing.roofs.find(roof => roof.id === 'roof-64');
  return { points: r.points.map(p => [Math.round(p.x * 1000) / 1000, Math.round(p.z * 1000) / 1000]), edges: r.edges.slice(), edgeOverhang: r.edgeOverhang.slice(),
    edgeGableWall: r.edgeGableWall ? r.edgeGableWall.map(e => (e ? { ...e } : null)) : null };
});
const frontBands = page => page.evaluate(() => gableWallBands()
  .filter(b => b.roof.id === 'roof-64' && b.eave)
  .map(b => [b.index, ...[b.a.x, b.a.z, b.b.x, b.b.z].map(v => Math.round(v * 1000) / 1000)]));

test('an eave edge: OBJ/PROP EAVE WALL/BEAM, OFF to start; ON stands a band on the plan; SET BACK moves it in, the roof stays', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, PORCH());
  await page.mouse.click(...at(1.98, -6.5));
  await page.waitForTimeout(150);
  await page.evaluate(() => { roofEdgeIdx = 2; renderObjProp(); });
  await expect(page.locator('[data-roof-wall="eave"]')).toHaveText('EAVE WALL/BEAM');
  const row = page.locator('[data-prop-row="eave wall/beam"]');
  await expect(row.locator('[data-prop-value="off"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await frontBands(page)).toEqual([]);
  const before = await porch(page);
  await row.locator('[data-prop-value="on"]').click();
  await page.waitForTimeout(150);
  expect((await porch(page)).edgeGableWall).toEqual([null, null, { on: true }, null]);
  expect(await frontBands(page)).toEqual([[2, 2, -13, 2, 0]]);
  const back = page.locator('[data-prop-field="set back from roof edge"]');
  await back.fill('1-6');
  await back.press('Enter');
  await page.waitForTimeout(150);
  const now = await porch(page);
  expect(now.points).toEqual(before.points);
  expect(now.edgeOverhang).toEqual(before.edgeOverhang);
  expect(now.edgeGableWall[2]).toEqual({ on: true, back: 1.5 });
  expect(await frontBands(page)).toEqual([[2, 0.5, -13, 0.5, 0]]);
  // The gable walls either side run out to meet it.
  const ends = await page.evaluate(() => gableWallBands().filter(b => b.roof.id === 'roof-64' && !b.eave)
    .map(b => [b.a, b.b].map(p => Math.round(p.x * 1000) / 1000)).flat());
  expect(Math.max(...ends)).toBeCloseTo(0.5, 6);
  // BOTTOM, inches off the bottom of the fascia ("if i go -12" it would
  // drop -12" from bottom of fascia"), and THICKNESS.
  const bottom = page.locator('[data-roof-field^="bottom (from bottom of fascia"]');
  await expect(bottom).toHaveAttribute('placeholder', 'AT THE PLATE');
  const fascia = await page.evaluate(() => roofFasciaBottomFt(drawing.roofs.find(r => r.id === 'roof-64'), 2));
  await bottom.fill('-12');
  await bottom.press('Enter');
  await page.waitForTimeout(150);
  const thick = page.locator('[data-roof-field="thickness, in"]');
  await thick.fill('12');
  await thick.press('Enter');
  await page.waitForTimeout(150);
  const got = (await porch(page)).edgeGableWall[2];
  expect(got.bottom).toBeCloseTo(fascia - 1, 5);
  expect({ ...got, bottom: null }).toEqual({ on: true, back: 1.5, bottom: null, thick: 12 });
  await expect(page.locator('[data-roof-field^="bottom (from bottom of fascia"]')).toHaveValue('-12');
  // A foot is a foot: -1' reads the same.
  await page.locator('[data-roof-field^="bottom (from bottom of fascia"]').fill("-1'-6");
  await page.locator('[data-roof-field^="bottom (from bottom of fascia"]').press('Enter');
  await page.waitForTimeout(150);
  expect((await porch(page)).edgeGableWall[2].bottom).toBeCloseTo(fascia - 1.5, 5);
  // OFF again: no band.
  await page.locator('[data-prop-row="eave wall/beam"] [data-prop-value="off"]').click();
  await page.waitForTimeout(150);
  expect(await frontBands(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('the file keeps it; dragged, the band slides under the eave and the roof edge stays', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, PORCH([null, null, { on: true, back: 9, bottom: 7.5 }, null]));
  const saved = await page.evaluate(() => JSON.parse(JSON.stringify(serializeDrawing({ trim: false }))).roofs.find(r => r.id === 'roof-64').edgeGableWall);
  expect(saved).toEqual([null, null, { on: true, back: 9, bottom: 7.5 }, null]);
  await page.evaluate(() => { const r = drawing.roofs.find(x => x.id === 'roof-64'); r.edgeGableWall[2].back = 0; paint(); });
  await page.evaluate(() => { snapOn = false; });
  const before = await porch(page);
  await page.mouse.move(...at(1.8, -6.5));
  await page.mouse.down();
  const [x1, y1] = at(1.8, -6.5), [x2, y2] = at(0.8, -6.5);
  for (let i = 1; i <= 8; i++) await page.mouse.move(x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8);
  await page.mouse.up();
  await page.waitForTimeout(150);
  const now = await porch(page);
  expect(now.points).toEqual(before.points);
  expect(now.edgeGableWall[2].back).toBeCloseTo(1, 1);
  expect(errors).toEqual([]);
});

test('BUST on an eave wall: a node on the eave, each piece its own; the roof stays one sheet', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, PORCH([null, null, { on: true }, null]));
  await page.mouse.click(...at(1.8, -6.5));
  await page.waitForTimeout(150);
  await expect(page.locator('[data-roof-wall="eave"]')).toHaveText('EAVE WALL/BEAM');
  await page.locator('[data-gable-wall-bust]').click();
  await page.mouse.click(...at(1.8, -9));
  await page.mouse.click(...at(1.8, -4));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  const now = await porch(page);
  expect(now.points).toEqual([[-1, 0], [-1, -13], [2, -13], [2, -9], [2, -4], [2, 0]]);
  expect(now.edges).toEqual(['joint', 'gable', 'eave', 'eave', 'eave', 'gable']);
  expect(now.edgeGableWall).toEqual([null, null, { on: true }, { on: true }, { on: true }, null]);
  // The middle piece set back 1'-0" with its own bottom; the others stay put.
  await page.evaluate(() => {
    const r = drawing.roofs.find(x => x.id === 'roof-64');
    r.edgeGableWall[3] = { on: true, back: 1, bottom: 7.5 };
    paint();
  });
  expect(await frontBands(page)).toEqual([[2, 2, -13, 2, -9], [3, 1, -9, 1, -4], [4, 2, -4, 2, 0]]);
  expect(errors).toEqual([]);
});

test('3D: an EAVE WALL/BEAM stands under the eave from its bottom up to the roof; OFF, none', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/viewer/index.html?painter=webgl');
  await page.waitForSelector('body[data-ready="1"]');
  const got = await page.evaluate(files => files.map(saved => window.DraftHouseMesh.build(saved).faces
    .filter(f => f.kind === 'gable' && f.pts.every(q => q.x > 0.9 && q.x < 2.2) && Math.min(...f.pts.map(q => q.z)) < -6.5 && Math.max(...f.pts.map(q => q.z)) > -6.5)
    .map(f => Math.min(...f.pts.map(q => q.y)))),
  [PORCH(), PORCH([null, null, { on: true, bottom: 7.5, thick: 12 }, null])]);
  expect(got[0]).toEqual([]);
  expect(got[1].length).toBeGreaterThan(0);
  expect(Math.min(...got[1])).toBeCloseTo(7.5, 3);
});

test('jb\'s porch on MAIN FL: 0" is the bottom of the fascia; a side elevation shows the wall end on; a bottom far under the floor is refused', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, PORCH());
  await page.mouse.click(...at(0.5, -6.5));
  await page.waitForTimeout(150);
  await page.locator('[data-prop-row="sits on"] [data-prop-value]').filter({ hasText: 'MAIN' }).first().click();
  await page.waitForTimeout(150);
  const plate = await page.evaluate(() => roofPlateElevFt(drawing.roofs.find(r => r.id === 'roof-64')));
  // Flush eave, 12" fascia: the board hangs 12" from the eave, which is the
  // 5 1/2" heel over the plate -- its bottom 6 1/2" under the plate.
  const fascia = await page.evaluate(() => roofFasciaBottomFt(drawing.roofs.find(r => r.id === 'roof-64'), 2));
  expect(fascia).toBeCloseTo(plate - 6.5 / 12, 6);
  await page.mouse.click(...at(1.98, -6.5));
  await page.waitForTimeout(150);
  await page.evaluate(() => { roofEdgeIdx = 2; renderObjProp(); });
  await page.locator('[data-prop-row="eave wall/beam"] [data-prop-value="on"]').click();
  await page.waitForTimeout(150);
  const bottom = page.locator('[data-roof-field^="bottom (from bottom of fascia"]');
  // A foot typed as feet: -1' is -12".
  await bottom.fill("-1'");
  await bottom.press('Enter');
  await page.waitForTimeout(150);
  expect((await porch(page)).edgeGableWall[2].bottom).toBeCloseTo(fascia - 1, 6);
  // -12'-0" (jb's old -12 in feet) stands it far under the floor: refused.
  await bottom.fill("-12'");
  await bottom.press('Enter');
  await page.waitForTimeout(150);
  await expect(page.locator('#strip-message')).toContainText('no lower than 4\'-0"');
  expect((await porch(page)).edgeGableWall[2].bottom).toBeCloseTo(fascia - 1, 6);
  // E1 looks at the porch's end (z = 0): the wall shows there, end on.
  await page.locator('[data-seat="E1"]').click();
  await page.waitForTimeout(800);
  expect(errors).toEqual([]);
});

test('SHIFT + click picks several walls; OBJ / PROP sets them all, one UNDO', async ({ page }) => {
  // jb, 4 Dec 2026: "can we allow the user to select mulplt gables by
  // holding the SHIFT key while selevtin".
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, PORCH([null, null, { on: true }, null]));
  // The front EAVE WALL/BEAM, then the two end gables with SHIFT.
  await page.mouse.click(...at(1.8, -6.5));
  await page.waitForTimeout(120);
  await page.keyboard.down('Shift');
  await page.mouse.click(...at(0.5, -12.85));
  await page.mouse.click(...at(0.5, -0.15));
  await page.keyboard.up('Shift');
  await page.waitForTimeout(150);
  await expect(page.locator('[data-wall-picks]')).toHaveText('3 WALLS PICKED');
  const picks = await page.evaluate(() => wallPicks.map(p => p.index).sort());
  expect(picks).toEqual([1, 2, 3]);
  const before = await porch(page);
  const bottom = page.locator('[data-roof-field^="bottom (from bottom of fascia"]');
  await expect(bottom).toHaveAttribute('placeholder', 'AT THE PLATE');
  await bottom.fill('-12');
  await bottom.press('Enter');
  await page.waitForTimeout(150);
  const zeros = await page.evaluate(() => [1, 2, 3].map(i => roofFasciaBottomFt(drawing.roofs.find(r => r.id === 'roof-64'), i)));
  let now = await porch(page);
  [1, 2, 3].forEach((i, k) => expect(now.edgeGableWall[i].bottom).toBeCloseTo(zeros[k] - 1, 5));
  const thick = page.locator('[data-roof-field="thickness, in"]');
  await thick.fill('12');
  await thick.press('Enter');
  await page.waitForTimeout(150);
  now = await porch(page);
  expect([1, 2, 3].map(i => now.edgeGableWall[i].thick)).toEqual([12, 12, 12]);
  // Still three picked, the panel kept.
  await expect(page.locator('[data-wall-picks]')).toHaveText('3 WALLS PICKED');
  // SHIFT + click again takes one off.
  await page.keyboard.down('Shift');
  await page.mouse.click(...at(0.5, -0.15));
  await page.keyboard.up('Shift');
  await page.waitForTimeout(150);
  await expect(page.locator('[data-wall-picks]')).toHaveText('2 WALLS PICKED');
  // One UNDO per change.
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  now = await porch(page);
  expect([1, 2, 3].map(i => now.edgeGableWall[i].thick || null)).toEqual([null, null, null]);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect((await porch(page)).edgeGableWall).toEqual(before.edgeGableWall);
  expect(errors).toEqual([]);
});
