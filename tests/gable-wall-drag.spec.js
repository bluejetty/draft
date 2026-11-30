// A GABLE WALL DRAGGED ON THE ROOF PLAN, AND SHOWN ON THE CEILING PLAN
// (jb, 30 Nov 2026).
//
// "i'd like to be able to edit the 'gablewall' on the roof plan (and maybe
// show it on the ceiling plan too)" -- "so i can align it with below, or
// move it out if i need too". jb's picks ("go as you have it"): dragged out
// past the roof edge, the edge comes with it; it lines up on the OUTSIDE
// FACE of the wall below; on the CEILING plan it is shown only.
//
// TIMBERHOUSE's porch roof (roof-64): its gable edge out at the deck's edge
// (x = 2), the 2nd floor wall's outside face at x = 0.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const ROOT = path.join(__dirname, '..');
const TIMBER = () => {
  const f = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));
  f.planTurn = 0;
  return f;
};

async function open(page, drawing, level = 7) {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing, url: `/MODEL.html?level=${level}&left=1&lpane=drafting` });
  await page.keyboard.press('0');
  await page.waitForTimeout(300);
  return h.planFrame(page);
}
const porch = page => page.evaluate(() => {
  const r = drawing.roofs.find(roof => roof.id === 'roof-64');
  return { points: r.points.map(p => [p.x, p.z]), edgeOverhang: r.edgeOverhang };
});
const drag = async (page, at, from, to) => {
  await page.mouse.move(...at(...from));
  await page.mouse.down();
  const [x1, y1] = at(...from), [x2, y2] = at(...to);
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8);
  }
  await page.mouse.up();
  await page.waitForTimeout(150);
};

test('dragged in, the porch gable catches the outside face of the wall below; the roof edge stays', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER());
  const before = await porch(page);
  // Pick the porch roof's gable edge, then drag its wall line in.
  await page.mouse.click(...at(2, -6.5));
  await page.waitForTimeout(120);
  await expect(page.locator('[data-roof-wall="gable"]')).toHaveText('GABLE WALL');
  await drag(page, at, [1.77, -6.5], [-0.08, -6.5]);
  const now = await porch(page);
  expect(now.points, 'the roof edge stays put').toEqual(before.points);
  expect(now.edgeOverhang, 'on the wall face at x = 0').toEqual([0, 0, 2, 0]);
  await expect(page.locator('[data-prop-field="set back from roof edge"]')).toHaveValue(`2'-0"`);
  // ONE UNDO puts it back.
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect((await porch(page)).edgeOverhang).toEqual([0, 0, 0, 0]);
  expect(errors).toEqual([]);
});

test('the porch gable is drawn on the ROOF plan where 3D stands it, and one press-and-drag moves it back', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER());
  // Three gable walls drawn: the main roof's two ends and the porch's.
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-walls', '3');
  const bands = await page.evaluate(() => gableWallBands().map(b => [b.roof.id, b.index, b.a.x, b.b.x]));
  expect(bands).toContainEqual(['roof-64', 2, 2, 2]);
  // Nothing picked: press on the porch gable band (just inside its edge) and drag back.
  await page.mouse.click(...at(-20, -30));
  await page.waitForTimeout(120);
  await drag(page, at, [1.77, -6.5], [-0.1, -6.5]);
  expect((await porch(page)).edgeOverhang).toEqual([0, 0, 2, 0]);
  expect(await page.evaluate(() => [selection.map(e => e.item.id), roofEdgeIdx])).toEqual([['roof-64'], 2]);
  await expect(page.locator('[data-roof-wall="gable"]')).toHaveText('GABLE WALL');
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-wall-picked', 'roof-64:2');
  // A press that never travels just picks it.
  await page.mouse.click(...at(-20, -30));
  await page.mouse.click(...at(-1.15, -16));
  await page.waitForTimeout(120);
  expect(await page.evaluate(() => [selection.map(e => e.item.id), roofEdgeIdx])).toEqual([['roof-61'], 3]);
  expect(errors).toEqual([]);
});

test('dragged out past the roof edge, the edge comes out with it', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER());
  await page.mouse.click(...at(2, -6.5));
  await page.waitForTimeout(120);
  await page.evaluate(() => { snapOn = false; footOn = true; });
  await drag(page, at, [1.77, -6.5], [3.87, -6.5]);
  const now = await porch(page);
  expect(now.points, 'the gable edge out 2 ft, the eaves run on to it')
    .toEqual([[-1, 0], [-1, -13], [4, -13], [4, 0]]);
  expect(now.edgeOverhang).toEqual([0, 0, 0, 0]);
  // And back in by the typed box: the edge stays where it now is.
  const box = page.locator('[data-prop-field="set back from roof edge"]');
  await box.fill('1');
  await box.press('Enter');
  await page.waitForTimeout(150);
  expect(await porch(page)).toEqual({ points: [[-1, 0], [-1, -13], [4, -13], [4, 0]], edgeOverhang: [0, 0, 1, 0] });
  expect(errors).toEqual([]);
});

test('ON THE WALL BELOW brings a gable out when the wall\'s outside face is past the roof edge', async ({ page }) => {
  const f = TIMBER();
  // The porch gable pulled in 3" short of the wall's outside face.
  const r = f.roofs.find(roof => roof.id === 'roof-64');
  r.points = [{ x: -1, y: 0, z: 0 }, { x: -1, y: 0, z: -13 }, { x: -0.25, y: 0, z: -13 }, { x: -0.25, y: 0, z: 0 }];
  const { at } = await open(page, f);
  await page.mouse.click(...at(-0.25, -6.5));
  await page.waitForTimeout(120);
  await expect(page.locator('[data-roof-wall="gable"]')).toBeVisible();
  await page.locator('[data-roof-wall-onto]').click();
  await page.waitForTimeout(150);
  const now = await porch(page);
  expect(now.points.map(p => p.map(v => Math.round(v * 1000) / 1000))).toEqual([[-1, 0], [-1, -13], [0, -13], [0, 0]]);
  expect(now.edgeOverhang).toEqual([0, 0, 0, 0]);
});

test('the CEILING plan shows each gable wall as a wall where it stands, and drags it like the ROOF plan', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER(), 6);
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-walls', '3');
  const lines = await page.evaluate(() => gableWallBands(gableWallRoofs())
    .map(l => [l.roof.id, Math.round(l.a.x * 100) / 100, Math.round(l.b.x * 100) / 100]));
  expect(lines).toContainEqual(['roof-64', 2, 2]);
  expect(lines.filter(l => l[0] === 'roof-61').length).toBe(2);
  // Each belongs to its own roof: the porch's gable moves the porch roof.
  await drag(page, at, [1.77, -6.5], [-0.1, -6.5]);
  expect((await porch(page)).edgeOverhang).toEqual([0, 0, 2, 0]);
  // The picked gable wall lights up here as on the ROOF plan.
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-wall-picked', 'roof-64:2');
  expect(errors).toEqual([]);
});

// THE GABLE END'S OVERHANG, DRAGGED (jb, 30 Nov 2026): "on the gable end of
// a roof can i select the END so that i could increase or reduce the
// overhang easily" -- "and then i can snap to the edge or enter a distance
// to add or subtract from it".
test('a gable END drags out square to itself: the overhang grows, the gable wall stays; a typed length makes it exact', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER());
  const main = () => page.evaluate(() => {
    const r = drawing.roofs.find(roof => roof.id === 'roof-61');
    return { x: r.points.map(p => Math.round(p.x * 1000) / 1000), eo: r.edgeOverhang };
  });
  // The main roof's left gable (edge 1, x = -41.5, flush): pressed just outside it.
  await page.evaluate(() => { snapOn = false; });
  await drag(page, at, [-41.6, -10], [-43.1, -10]);
  let now = await main();
  expect(now.eo[1], 'the left END out 1\'-6"').toBeCloseTo(1.5, 3);
  expect(now.x, 'the END moved, the wall line did not').toEqual([-1, -43, -43, -1]);
  expect(await page.evaluate(() => [selection.map(e => e.item.id), roofEdgeIdx, roofWallPicked])).toEqual([['roof-61'], 1, false]);
  // The gable wall still stands at x = -41.5.
  const wall = await page.evaluate(() => gableWallBands().filter(b => b.roof.id === 'roof-61' && b.index === 1).map(b => b.a.x));
  expect(wall[0]).toBeCloseTo(-41.5, 6);
  // Typed: 2 -- the END two feet out from where it began.
  const box = page.locator('#frozen-length');
  await box.fill('2');
  await box.press('Enter');
  await page.waitForTimeout(150);
  now = await main();
  expect(now.eo[1]).toBeCloseTo(2, 6);
  expect(now.x).toEqual([-1, -43.5, -43.5, -1]);
  // ONE UNDO puts the END back flush.
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect((await main()).eo[1]).toBe(0);
  expect(errors).toEqual([]);
});
