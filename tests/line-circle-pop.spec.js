// @ts-check
// THE LINE AND SHAPE KEYS' POP-UP (jb, 8 Dec 2026: "ok can we have a 'scoll
// over buttons with circle in it also"). Hovering LINE or SHAPE shows
// STRAIGHT / ARC / 3-POINT ARC / CIRCLE beside the key; a choice arms that
// tool in that mode (model/19-line-arcs.js). A plain press is the plain tool.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const V = (x, z) => ({ x, y: 0, z });
const FIXTURE = {
  version: 1,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0,
  walls: [
    ['w-n', V(-10, -10), V(10, -10)], ['w-e', V(10, -10), V(10, 10)],
    ['w-s', V(10, 10), V(-10, 10)], ['w-w', V(-10, 10), V(-10, -10)],
  ].map(([id, start, end]) => ({ id, start, end, levelId: 3, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' })),
  lines: [], floors: [], shapes: [], beams: [], columns: [], notes: [], dimensions: [], roomTags: [],
  roofs: [], fenestrations: [], outlines: [], surfaceOpenings: [], stairs: [],
  boneyardOutlines: [], boneyardShelves: [], groups: [], levelLocks: [], underlays: [],
  board: 'drafting',
};

async function open(page) {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, file }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(file)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, file: FIXTURE });
  await page.goto('/MODEL.html?left=1');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('s');
}
const at = async (page, x, z) => {
  const box = await page.locator('#plan').boundingBox();
  const scale = await page.evaluate(() => Number(
    /scale ([\d.]+) px\/ft/.exec(document.getElementById('readout').textContent)[1]));
  return [box.x + box.width / 2 + x * scale, box.y + box.height / 2 + z * scale];
};
const key = (page, id) => page.locator(`[data-tool-key="${id}"]`);

test('hovering LINE shows STRAIGHT / ARC / 3-POINT ARC / CIRCLE beside the key', async ({ page }) => {
  await open(page);
  const pop = page.locator('#arc-pop');
  await expect(pop).toBeHidden();
  await key(page, 'line').hover();
  await expect(pop).toBeVisible();
  await expect(pop.locator('[data-arc-pop-choice]')).toHaveText(['STRAIGHT', 'ARC', '3-POINT ARC', 'CIRCLE']);
  // It sits wholly on screen, beside the key, not over it.
  const vp = page.viewportSize();
  const p = await pop.boundingBox();
  const k = await key(page, 'line').boundingBox();
  expect(p.x).toBeGreaterThanOrEqual(0);
  expect(p.x + p.width).toBeLessThanOrEqual(vp.width);
  expect(p.y + p.height).toBeLessThanOrEqual(vp.height);
  expect(p.x >= k.x + k.width || p.x + p.width <= k.x).toBe(true);
  // Leaving both shuts it.
  await page.mouse.move(5, vp.height - 5);
  await expect(pop).toBeHidden();
});

test('CIRCLE from the LINE pop-up arms LINE in CIRCLE: centre, then radius draws a circle', async ({ page }) => {
  await open(page);
  await key(page, 'line').hover();
  await page.locator('#arc-pop [data-arc-pop-choice="circle"]').click();
  await expect(page.locator('#arc-pop')).toBeHidden();
  expect(await page.evaluate(() => [activeTool, lineArcState.mode])).toEqual(['line', 'circle']);
  await expect(key(page, 'line')).toHaveAttribute('data-arc-choice', 'circle');
  await page.mouse.click(...await at(page, 0, 0));
  await page.mouse.click(...await at(page, 3, 0));
  const lines = await page.evaluate(() => drawing.lines.map(l => Math.abs(l.bulge || 0)));
  expect(lines.length).toBe(2);
  lines.forEach(b => expect(b).toBeCloseTo(6, 3));
  // Hovered again, CIRCLE is the lit one.
  await key(page, 'line').hover();
  await expect(page.locator('#arc-pop [data-arc-pop-choice="circle"]')).toHaveClass(/lit/);
  await expect(page.locator('#arc-pop [data-arc-pop-choice="straight"]')).not.toHaveClass(/lit/);
});

test('CIRCLE from the SHAPE pop-up commits a round SHAPE', async ({ page }) => {
  await open(page);
  await key(page, 'shape').hover();
  await expect(page.locator('#arc-pop')).toBeVisible();
  await page.locator('#arc-pop [data-arc-pop-choice="circle"]').click();
  expect(await page.evaluate(() => [activeTool, lineArcState.mode])).toEqual(['shape', 'circle']);
  await page.mouse.click(...await at(page, 0, 0));
  await page.mouse.click(...await at(page, 2, 0));
  const shapes = await page.evaluate(() => drawing.shapes.map(s => s.points.filter(p => p.bulge).length));
  expect(shapes).toEqual([4]);
});

test('a plain press on LINE is still plain STRAIGHT LINE; another tool puts CIRCLE down', async ({ page }) => {
  await open(page);
  await key(page, 'line').hover();
  await page.locator('#arc-pop [data-arc-pop-choice="circle"]').click();
  await page.keyboard.press('s');
  expect(await page.evaluate(() => lineArcState.mode)).toBe('straight');
  await expect(key(page, 'line')).not.toHaveAttribute('data-arc-choice', /./);
  await key(page, 'line').click();
  expect(await page.evaluate(() => [activeTool, lineArcState.mode])).toEqual(['line', 'straight']);
});

test('iPad size: a touch on LINE opens the pop-up and fits at 1366x768', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, hasTouch: true });
  const page = await ctx.newPage();
  await open(page);
  const k = await key(page, 'line').boundingBox();
  await page.touchscreen.tap(k.x + k.width / 2, k.y + k.height / 2);
  const pop = page.locator('#arc-pop');
  await expect(pop).toBeVisible();
  const p = await pop.boundingBox();
  expect(p.x + p.width).toBeLessThanOrEqual(1366);
  expect(p.y + p.height).toBeLessThanOrEqual(768);
  expect(p.y).toBeGreaterThanOrEqual(0);
  await pop.locator('[data-arc-pop-choice="circle"]').tap();
  expect(await page.evaluate(() => [activeTool, lineArcState.mode])).toEqual(['line', 'circle']);
  await ctx.close();
});
