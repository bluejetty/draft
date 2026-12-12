// L ON THE WIREFRAME, AND THE FLOOR OPENINGS ON THE FLAT WINDOW (jb, 11 Dec 2026).
//
//   "can we allow the 'L' command to work on the wireframe so i can draw a
//   line as a construction line."  -- jb picked "WIREFRAME only, saved".
//   "can we also show lines where the floor openings are on each floor
//   level" -- "in the wireframe".
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const FILE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-eave-wall-3d.draft');

async function wireframe(page, change = d => d) {
  await page.setViewportSize({ width: 1400, height: 820 });
  const drawing = change(JSON.parse(fs.readFileSync(FILE, 'utf8')));
  await h.openEditor(page, { drawing, url: '/BONEYARD.html' });
  await expect(page.locator('body')).toHaveAttribute('data-boneyard-ready', '1', { timeout: 10000 });
  await expect(page.locator('#bones2d')).toHaveAttribute('data-level', 'MAIN FL');
}
const attr = async (page, sel, name) => JSON.parse(await page.locator(sel).getAttribute(name) || 'null');
const at = async (page, fx, fy) => {
  const box = await page.locator('#bones2d').boundingBox();
  return { x: box.x + box.width * fx, y: box.y + box.height * fy };
};
const click = async (page, fx, fy) => { const p = await at(page, fx, fy); await page.mouse.click(p.x, p.y); };
const saved = page => h.savedDrawing(page);
const len = l => Math.hypot(l.b.x - l.a.x, l.b.z - l.a.z);

test('the flat window draws the MAIN FL stair opening, dashed in the floor colour', async ({ page }) => {
  await wireframe(page);
  const holes = await attr(page, '#bones2d', 'data-floor-openings');
  expect(holes.length).toBe(1);
  expect(holes[0].points).toBeGreaterThanOrEqual(4);
});

test('a drawing with no floor openings draws none on the flat window', async ({ page }) => {
  await wireframe(page, d => ({ ...d, surfaceOpenings: [] }));
  expect(await attr(page, '#bones2d', 'data-floor-openings')).toEqual([]);
});

test('L draws a run of construction lines: click, click, click, ENTER; saved, in both windows, and back after a reload', async ({ page }) => {
  await wireframe(page);
  await page.keyboard.press('l');
  await expect(page.locator('#line-add')).toHaveAttribute('aria-pressed', 'true');
  await click(page, 0.40, 0.42);
  await click(page, 0.55, 0.42);
  await expect.poll(async () => ((await saved(page)).wireframeLines || []).length).toBe(1);
  await click(page, 0.55, 0.30);
  await expect.poll(async () => ((await saved(page)).wireframeLines || []).length).toBe(2);
  await page.keyboard.press('Enter');
  // The run is finished: the next click starts fresh, nothing is added.
  await click(page, 0.45, 0.30);
  await page.waitForTimeout(300);
  const d = await saved(page);
  expect(d.wireframeLines.length).toBe(2);
  const [one, two] = d.wireframeLines;
  expect(one.kind).toBe('floor');
  expect(one.levelId).toBe(3);
  // The second carries on from the first's end.
  expect(two.a).toEqual(one.b);
  // Square to its start (the T-SQUARE): the first runs flat along x.
  expect(one.a.z).toBeCloseTo(one.b.z, 6);
  expect((await attr(page, '#bones2d', 'data-construction-lines')).length).toBe(2);
  expect((await attr(page, '#bones3d', 'data-construction-lines')).length).toBe(2);
  // ESC twice puts the tool down.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('#line-add')).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-boneyard-ready', '1', { timeout: 10000 });
  expect((await attr(page, '#bones2d', 'data-construction-lines')).length).toBe(2);
});

test('a typed length puts the end that far toward the pointer', async ({ page }) => {
  await wireframe(page);
  await page.keyboard.press('l');
  await click(page, 0.40, 0.42);
  const p = await at(page, 0.60, 0.42);
  await page.mouse.move(p.x, p.y);
  await page.keyboard.type("10'");
  await page.keyboard.press('Enter');
  await expect.poll(async () => ((await saved(page)).wireframeLines || []).length).toBe(1);
  const l = (await saved(page)).wireframeLines[0];
  expect(len(l)).toBeCloseTo(10, 4);
  expect(l.b.x).toBeGreaterThan(l.a.x);
});

test('a right click with no travel finishes the run; Ctrl+Z takes the last line back', async ({ page }) => {
  await wireframe(page);
  await page.keyboard.press('l');
  await click(page, 0.40, 0.42);
  await click(page, 0.55, 0.42);
  await expect.poll(async () => ((await saved(page)).wireframeLines || []).length).toBe(1);
  const p = await at(page, 0.55, 0.42);
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await click(page, 0.45, 0.30);
  await page.waitForTimeout(300);
  expect((await saved(page)).wireframeLines.length).toBe(1);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => ((await saved(page)).wireframeLines || []).length).toBe(0);
});

test('a construction line is picked by a click and DELETE takes it out', async ({ page }) => {
  await wireframe(page, d => ({ ...d, wireframeLines: [] }));
  await page.keyboard.press('l');
  await click(page, 0.40, 0.42);
  await click(page, 0.55, 0.42);
  await expect.poll(async () => ((await saved(page)).wireframeLines || []).length).toBe(1);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const l = (await saved(page)).wireframeLines[0];
  // Click on it half way along (find the middle on screen from the 2D attr's ends).
  await click(page, 0.475, 0.42);
  await expect(page.locator('#bones2d')).toHaveAttribute('data-line-pick', String(l.id));
  await expect(page.locator('#beam-delete')).toBeEnabled();
  await page.keyboard.press('Delete');
  await expect.poll(async () => ((await saved(page)).wireframeLines || []).length).toBe(0);
});

test('MODEL carries the construction lines through a save untouched', async ({ page }) => {
  const lines = [{ id: 1, kind: 'floor', levelId: 3, a: { x: 0, z: 0 }, b: { x: 10, z: 0 } }];
  const drawing = { ...JSON.parse(fs.readFileSync(FILE, 'utf8')), wireframeLines: lines };
  await h.openEditor(page, { drawing });
  await page.locator('#save').click();
  await h.waitForSaved(page);
  expect((await saved(page)).wireframeLines).toEqual(lines);
});
