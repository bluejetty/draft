// THE TOP PLATE ON AN ICF WALL, ONE OR TWO. jb, 27 Dec 2026, North Point:
// "i should make it so its all drawn how it is with the 3" rather than 1.5""
// -- a choice on PROJECT, SINGLE 1 1/2" or DOUBLE 3", that leaves the block
// count alone, puts the wall (and the roof on it) up 1 1/2", and is drawn on
// the PROJECT section and on every section cut through the wall.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const HOUSE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-movie-2storey-garage.draft'), 'utf8'));
const box = (page, name) => page.locator(`[data-detail-input="${name}"]`);
const row = (page, key) => page.locator(`[data-sched-row="${key}"]`);
const stored = page => page.evaluate(async () => {
  const file = await window.SharedFileStore.loadSharedFile('model-drawing');
  return file ? JSON.parse(await file.text()) : null;
});
const type = async (page, name, text) => { await box(page, name).fill(text); await box(page, name).press('Enter'); };

test('DOUBLE puts the wall up 1 1/2" and leaves the blocks alone, SINGLE takes it back', async ({ page }) => {
  await page.goto('/PROJECT.html?type=bungalow');
  await expect(box(page, 'wallType-3')).toBeVisible({ timeout: 10000 });
  await page.locator('#family-row button', { hasText: /^1 STOREY$/ }).first().click();
  await expect(box(page, 'wallType-5')).toBeHidden();
  await expect(row(page, 'topPlate-3'), 'studs are not asked').toBeHidden();
  await box(page, 'fdnWallType').selectOption('icf_13');
  await box(page, 'wallType-3').selectOption('icf');
  await type(page, 'icfBlocks-1', '3');
  await type(page, 'icfBlocks-3', '6');
  await expect(box(page, 'topPlate-3')).toHaveValue('1');
  await expect(box(page, 'wallHeight-3')).toHaveValue('8\'-11 1/4"');

  await box(page, 'topPlate-3').selectOption('2');
  await expect(box(page, 'wallHeight-3')).toHaveValue('9\'-0 3/4"');
  await expect(box(page, 'icfBlocks-3')).toHaveValue('6');
  await expect(page.locator('[data-detail-chip="icfWallBlocks"]')).toHaveText('9');
  await expect.poll(async () => (await stored(page))?.levelAssemblies?.[3]?.topPlates).toBe(2);
  // A count typed now is still blocks, the plates on top of them.
  await type(page, 'icfBlocks-3', '7');
  await expect(box(page, 'wallHeight-3')).toHaveValue('10\'-6 3/4"');
  await type(page, 'icfBlocks-3', '6');
  await expect(box(page, 'wallHeight-3')).toHaveValue('9\'-0 3/4"');
  // THE SAVE IS IN before the page is thrown away: on a busy machine the
  // reload beat it, and the 7 typed above came back.
  await expect.poll(async () => (await stored(page))?.levelAssemblies?.[3]?.wallHeightFt).toBeCloseTo(9.0625, 3);

  await page.reload();
  await expect(box(page, 'topPlate-3')).toHaveValue('2', { timeout: 10000 });
  await expect(box(page, 'wallHeight-3')).toHaveValue('9\'-0 3/4"');
  await box(page, 'topPlate-3').selectOption('1');
  await expect(box(page, 'wallHeight-3')).toHaveValue('8\'-11 1/4"');
  await expect(box(page, 'icfBlocks-3')).toHaveValue('6');
});

test('it is asked on the storey the roof lands on, not the one under it', async ({ page }) => {
  await page.goto('/PROJECT.html?type=bungalow');
  await page.locator('#family-row button', { hasText: /^2 STOREY$/ }).first().click();
  await expect(box(page, 'wallType-5')).toBeVisible({ timeout: 10000 });
  await box(page, 'wallType-3').selectOption('icf');
  await box(page, 'wallType-5').selectOption('icf');
  await expect(box(page, 'topPlate-5')).toBeVisible();
  await expect(row(page, 'topPlate-3')).toBeHidden();
});

const icfHouse = plates => {
  const d = JSON.parse(JSON.stringify(HOUSE));
  d.walls.forEach(w => { if ((w.view || 'plan') === 'plan' && w.levelId > 1) w.wallType = 'icf'; });
  d.levelAssemblies = { ...(d.levelAssemblies || {}), 3: { wallType: 'icf' }, 5: { wallType: 'icf', ...(plates ? { topPlates: plates } : {}) } };
  return d;
};
// What a section through the house says it plated, and the drawing itself.
const cutOf = (page, saved, pxPerFt = 30) => page.evaluate(([s, px]) => {
  const env = window.DraftCutViewEnv.buildCutViewEnv(s, window.DraftDrawingFormat.levels(s.levels));
  const cut = { id: 9, name: 'S9', startPt: { x: -36, z: 15 }, endPt: { x: -20, z: 15 }, dirVec: { x: 0, z: 1 }, levelId: 3 };
  const cv = document.createElement('canvas'); cv.width = 1400; cv.height = 1100;
  const ctx = cv.getContext('2d');
  let strokes = 0;
  const real = ctx.strokeRect.bind(ctx);
  ctx.strokeRect = (x, y, w, tall) => { if (Math.abs(tall - px * 1.5 / 12) < 1e-6 && Math.abs(w - px * 11.25 / 12) < 0.5) strokes += 1; real(x, y, w, tall); };
  window.DraftCutView.drawCutView(env, ctx, 1400, 1100, cut, { pxPerFt: px });
  return { says: JSON.parse(cv.getAttribute('data-section-top-plates') || 'null'), strokes };
}, [saved, pxPerFt]);

test('a section draws one plate or two on the top storey\'s ICF, none on the storey under it or on studs', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => !!window.DraftCutView && !!window.DraftCutViewEnv);
  const levelOf = id => HOUSE.walls.find(w => w.id === id).levelId;
  const one = await cutOf(page, icfHouse()), two = await cutOf(page, icfHouse(2));
  expect(one.says.length).toBeGreaterThan(0);
  one.says.forEach(p => { expect(p.count).toBe(1); expect(levelOf(p.id)).toBe(5); });
  two.says.forEach(p => expect(p.count).toBe(2));
  expect(one.strokes).toBe(one.says.length);
  expect(two.strokes).toBe(2 * two.says.length);
  expect((await cutOf(page, HOUSE)).says, 'stud walls').toEqual([]);
  // Zoomed out to where 1 1/2" is under two dots, nothing is smudged on.
  expect((await cutOf(page, icfHouse(2), 6)).strokes).toBe(0);
});

test('the PROJECT section draws them at the top of the wall, inside its height', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => !!window.DraftProjectPage && !!window.DraftWallSection);
  const plates = saved => page.evaluate(s => {
    const parts = window.DraftProjectPage.buildWallSection(window.DraftWallSection.wallSectionValues(s)).parts;
    return parts.filter(p => p.kind === 'rect' && p.x === 0 && Math.abs(p.h - 0.125) < 1e-9 && Math.abs(p.w - 11.25 / 12) < 1e-6).map(p => p.y).sort((a, b) => a - b);
  }, saved);
  const one = await plates(icfHouse()), two = await plates(icfHouse(2));
  expect(two.length).toBe(one.length + 1);
  expect(two.at(-1)).toBeCloseTo(one.at(-1), 6);
  expect(two.at(-1) - two.at(-2)).toBeCloseTo(0.125, 6);
});

// jb, 27 Dec 2026: a wall typed taller than its storey (North Point's
// one-storey end, meeting Phase 1) is cut at its own height.
test('a wall typed taller than its storey is cut at its own top, wearing the second plate', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => !!window.DraftCutView && !!window.DraftCutViewEnv);
  const saved = icfHouse();
  const before = await cutOf(page, saved);
  const id = before.says[0].id;
  const up = (by, view = icfHouse()) => { const w = view.walls.find(x => x.id === id); w.topHeight = one + by; return view; };
  const one = 8 + 1.125 / 12;   // the storey, 8'-1 1/8"
  const at = (cut, wall = id) => cut.says.find(p => p.id === wall);
  const plate = await cutOf(page, up(0.125)), block = await cutOf(page, up(1.5)), low = await cutOf(page, up(-1));
  expect(at(plate).top).toBeCloseTo(at(before).top + 0.125, 3);
  expect(at(plate).count).toBe(2);
  expect(at(block).top).toBeCloseTo(at(before).top + 1.5, 3);
  expect(at(block).count, 'a whole block more is still one plate').toBe(1);
  expect(at(low).top, 'only ever up').toBeCloseTo(at(before).top, 3);
});
