// THE ROOF'S OWN WALLS: GABLE WALLS AND SIDE WALLS (jb, 29 Nov 2026).
//
// "the front gable on the roof plan its drawn back further over top of the
// wall below, but on 3D it shows it out near the edge" -- TIMBERHOUSE's
// porch roof (roof-64) has its own gable out at the deck's edge (x = 2),
// two feet in front of the 2nd floor wall (x = 0).
// "can we make the 'line drawn' gable on the roof plan a real editable
// 'gable wall'" -- "and the side walls too - for when the heel is raised
// (and also when not raised they will just have a 0 height)".
//
// Picked on the ROOF plan by the edge or by the gable wall's own line. A
// gable wall's SET BACK moves the wall and leaves the roof edge where it is
// (jb's pick); ON THE WALL BELOW sets it back onto the wall under the roof.
// A side wall's HEIGHT is its eave's RAISE HEEL (plus the whole roof's).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const ROOT = path.join(__dirname, '..');
const TIMBER = () => {
  const f = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));
  f.planTurn = 0;   // so planFrame's x/z land where they say
  return f;
};

async function open(page, drawing) {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing, url: '/MODEL.html?level=7&left=1&lpane=drafting' });
  await page.keyboard.press('0');
  await page.waitForTimeout(300);
  return h.planFrame(page);
}
const click = async (page, at, x, z) => {
  await page.mouse.click(...at(x, z));
  await page.waitForTimeout(120);
};
const porch = page => page.evaluate(() => {
  const r = drawing.roofs.find(roof => roof.id === 'roof-64');
  return { points: r.points.map(p => [p.x, p.z]), edgeOverhang: r.edgeOverhang, edgeHeelIn: r.edgeHeelIn || null };
});

test('the porch gable: picked on the plan, ON THE WALL BELOW sets it back 2\'-0", the roof edge stays', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER());
  const before = await porch(page);
  // The porch roof's gable edge, out at the deck's edge.
  await click(page, at, 2, -6.5);
  await expect(page.locator('[data-roof-wall="gable"]')).toHaveText('GABLE WALL');
  await expect(page.locator('[data-prop-field="set back from roof edge"]')).toHaveValue(`0'-0"`);
  // Nothing stands under it out there, so it has no finish to wear yet.
  await expect(page.locator('[data-roof-wall-no-wall]')).toBeVisible();
  await page.locator('[data-roof-wall-onto]').click();
  await page.waitForTimeout(150);
  let now = await porch(page);
  expect(now.points, 'the roof edge stays put').toEqual(before.points);
  expect(now.edgeOverhang).toEqual([0, 0, 2, 0]);
  await expect(page.locator('[data-prop-field="set back from roof edge"]')).toHaveValue(`2'-0"`);
  // Now it stands on the 2nd floor wall: its finish is that wall's GABLE finish.
  await expect(page.locator('[data-roof-wall-finish="gableFinish"]')).toBeVisible();

  // Its own line, two feet in from the edge, picks it again.
  await click(page, at, -20, -10);
  await click(page, at, 0, -6.5);
  expect(await page.evaluate(() => [selection.map(e => e.item.id), roofEdgeIdx, roofWallPicked]))
    .toEqual([['roof-64'], 2, true]);
  await expect(page.locator('[data-roof-wall="gable"]')).toBeVisible();

  // Typed: 1'-0". Still the edge stays.
  const box = page.locator('[data-prop-field="set back from roof edge"]');
  await box.fill('1');
  await box.press('Enter');
  await page.waitForTimeout(150);
  now = await porch(page);
  expect(now.points).toEqual(before.points);
  expect(now.edgeOverhang).toEqual([0, 0, 1, 0]);
  // Past the roof's far side: refused, nothing changed.
  await page.locator('[data-prop-field="set back from roof edge"]').fill('4');
  await page.locator('[data-prop-field="set back from roof edge"]').press('Enter');
  await page.waitForTimeout(150);
  expect((await porch(page)).edgeOverhang).toEqual([0, 0, 1, 0]);
  expect(errors).toEqual([]);
});

test('a side wall: its HEIGHT is the eave\'s raised heel, 0 when not raised, over the whole roof\'s raise', async ({ page }) => {
  const f = TIMBER();
  const main = f.roofs.find(r => r.id === 'roof-61');
  const { at } = await open(page, f);
  // The main roof's front eave (z = 0, x from -1 to -41.5).
  await click(page, at, -20, 0);
  await expect(page.locator('[data-roof-wall="eave"]')).toHaveText('EAVE WALL/BEAM');
  const height = page.locator('[data-roof-field="side wall height, in"]');
  await expect(height).toHaveValue('0');
  await height.fill('6');
  await height.press('Enter');
  await page.waitForTimeout(150);
  let roof = await page.evaluate(() => drawing.roofs.find(r => r.id === 'roof-61'));
  expect(roof.edgeHeelIn).toEqual([6, 0, 0, 0]);
  // The edge's own RAISE HEEL box says the same number.
  await expect(page.locator('[data-roof-field="raise heel, this edge, in"]')).toHaveValue('6');
  // With the whole roof raised 4", the side wall is 4" + its own.
  await page.evaluate(() => { drawing.roofs.find(r => r.id === 'roof-61').heelIn = 4; showSelectionProps(); });
  await expect(page.locator('[data-roof-field="side wall height, in"]')).toHaveValue('10');
  await page.locator('[data-roof-field="side wall height, in"]').fill('5');
  await page.locator('[data-roof-field="side wall height, in"]').press('Enter');
  await page.waitForTimeout(150);
  roof = await page.evaluate(() => drawing.roofs.find(r => r.id === 'roof-61'));
  expect(roof.edgeHeelIn).toEqual([1, 0, 0, 0]);
  // Under the whole roof's raise: refused.
  await page.locator('[data-roof-field="side wall height, in"]').fill('2');
  await page.locator('[data-roof-field="side wall height, in"]').press('Enter');
  await page.waitForTimeout(150);
  roof = await page.evaluate(() => drawing.roofs.find(r => r.id === 'roof-61'));
  expect(roof.edgeHeelIn).toEqual([1, 0, 0, 0]);
  void main;
});

test('3D: the porch gable set back stands on the 2nd floor wall, not out at the deck edge', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const saved = TIMBER();
  const r = await page.evaluate(s => {
    // The porch's gable faces: those over x >= -0.5 (the main roof's gable is at x = -1).
    const gableXs = built => built.faces.filter(f => f.kind === 'gable' && f.pts.every(q => q.x > -0.6))
      .flatMap(f => f.pts.map(q => q.x));
    const asDrawn = DraftViewer.loadDrawing(JSON.parse(JSON.stringify(s)), 'as-drawn');
    const set = JSON.parse(JSON.stringify(s));
    const porch = set.roofs.find(roof => roof.id === 'roof-64');
    porch.edgeOverhang = [0, 0, 2, 0];
    const back = DraftViewer.loadDrawing(set, 'set-back');
    return { before: gableXs(asDrawn), after: gableXs(back) };
  }, saved);
  expect(Math.max(...r.before), 'as drawn: out at the deck edge').toBeCloseTo(2, 1);
  expect(Math.max(...r.after), 'set back: on the wall at x = 0').toBeLessThan(0.05);
  expect(Math.min(...r.after)).toBeGreaterThan(-0.6);
});
