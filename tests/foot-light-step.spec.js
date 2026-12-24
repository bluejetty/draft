// WHAT THE 1' LIGHT ROUNDS TO (jb, 24 Dec 2026): "when it is scrolled over
// the user can change that to the nearest 1", 6", 1'-0"". The foot until one
// is picked; the pick is kept in this browser, never in the drawing.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const drawing = () => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [['a', P(-10, -8), P(10, -8)], ['b', P(-10, 8), P(10, 8)]].map(([id, start, end]) => ({ id, start, end,
    levelId: 3, view: 'plan', wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'center' })),
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [], surfaceOpenings: [],
  notes: [], stairs: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
const tile = page => page.locator('#strip-scale');
const pop = page => page.locator('#foot-pop');
async function open(page) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openEditor(page, { drawing: drawing(), url: '/MODEL.html?level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  return (await h.planFrame(page)).at;
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const glyph = page => page.evaluate(() => [...document.querySelectorAll('#strip-scale [data-foot-glyph]')]
  .filter(g => g.style.display !== 'none').map(g => g.dataset.footGlyph).join());

test('hovering the tile offers 1", 6" and 1\'-0"; a pick lights the tile, shows on it and is kept', async ({ page }) => {
  await open(page);
  expect(await glyph(page)).toBe('12');
  await page.evaluate(() => { if (footOn) document.getElementById('strip-scale').click(); });
  await expect(tile(page)).not.toHaveClass(/lit/);
  await tile(page).hover();
  await expect(pop(page)).toBeVisible();
  await expect(pop(page).locator('button')).toHaveText(['1"', '6"', '1\'-0"']);
  await expect(page.locator('#foot-pop-12')).toHaveClass(/lit/);
  await page.locator('#foot-pop-6').click();
  await expect(pop(page)).toBeHidden();
  await expect(tile(page)).toHaveClass(/lit/);
  expect(await glyph(page)).toBe('6');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('draft-skin')).footStepIn)).toBe(6);
  // Leaving both takes it away, and a press on the tile is still on and off.
  await tile(page).hover();
  await expect(pop(page)).toBeVisible();
  await page.mouse.move(400, 500);
  await expect(pop(page)).toBeHidden();
  await tile(page).click();
  await expect(tile(page)).not.toHaveClass(/lit/);
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  expect(await glyph(page)).toBe('6');
});

// A line pressed 3'-7 1/2" or so long, and a wall dragged as far.
for (const [step, length] of [['1', 43 / 12], ['6', 3.5], ['12', 4]]) {
  test(`at ${step}" a drawn line and a dragged wall land on it`, async ({ page }) => {
    const at = await open(page);
    await tile(page).hover();
    await page.locator(`#foot-pop-${step}`).click();
    await page.evaluate(() => { if (snapOn) document.getElementById('strip-snap').click(); if (trackOn) document.getElementById('strip-track').click(); });
    await page.evaluate(() => setTool('line'));
    await page.mouse.click(...at(-6, 0));
    await page.mouse.click(...at(-6 + 43.2 / 12, 0));
    const line = await page.evaluate(() => drawing.lines[0]);
    expect(line.end.x - line.start.x).toBeCloseTo(length, 6);
    await page.keyboard.press('Escape');
    await page.keyboard.press('s');
    await page.mouse.click(...at(3, 8));
    await page.waitForTimeout(450);
    await page.mouse.move(...at(3, 8));
    await page.mouse.down();
    await page.mouse.move(...at(3, 8 - 43.2 / 12), { steps: 8 });
    await page.mouse.up();
    const z = await page.evaluate(() => drawing.walls.find(w => w.id === 'b').start.z);
    expect(8 - z).toBeCloseTo(length, 6);
    expect(await page.evaluate(() => JSON.stringify(drawing))).not.toMatch(/footStep/i);
  });
}

test('at 1" a line shorter than a foot can be drawn; at the foot it is a foot', async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => {
    const go = s => { footStepIn = s; return onTheFoot({ x: 0, z: 0 }, { x: 0.41, z: 0 }).x * 12; };
    return [1, 6, 12].map(go).map(v => Math.round(v * 1e6) / 1e6);
  })).toEqual([5, 6, 12]);
});
