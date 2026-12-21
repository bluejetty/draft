// A SHAPE'S OUTLINE: ITS THICKNESS AND COLOUR (jb, 21 Dec 2026).
//
// "on the SHAPE i'd like to be able to change the line thickness and color
// .. the outline of the shape line". The SHAPE panel offers LINE WEIGHT (the
// LINE's six) and LINE COLOUR (a picker and DEFAULT); a pick is saved, read
// back, drawn, one UNDO takes it back, and a shape that never had one draws
// the 1.5 px outline in the page's shape colour as before.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const square = (x, z, w, d) => [{ x, z }, { x: x + w, z }, { x: x + w, z: z + d }, { x, z: z + d }];
const S = (id, pts, extra = {}) => ({ id, points: pts, levelId: 3, layer: 'SHAPE', ...extra });
const drawing = (shapes = []) => ({
  version: 1, board: 'drafting', planTurn: 0, levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0,
  nextDrawingItemId: 50,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes, surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
});
const URL = '/MODEL.html?mode=day&level=3&left=1&lpane=drafting';

async function open(page, f, { keepStorage = false } = {}) {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, f, keep }) => {
    if (!keep) { try { localStorage.setItem('draft-skin', JSON.stringify({ tsquare: false, footLight: false })); } catch { /* fine */ } }
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f, keep: keepStorage });
  await page.goto(URL);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
async function zoomTo(page, target) {
  const box = await page.locator('#plan').boundingBox();
  const { scale } = await h.planFrame(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -Math.log(target / scale) / 0.0015);
  await page.waitForTimeout(120);
  const frame = await h.planFrame(page);
  expect(Math.abs(frame.scale - target)).toBeLessThan(target * 0.05);
  return frame;
}
const saved = async page => {
  await page.keyboard.press('Escape');
  await expect(page.locator('#save')).toBeEnabled({ timeout: 4000 });
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
};
const undo = async page => { await page.keyboard.press('Escape'); await page.locator('#model-undo').click(); await page.waitForTimeout(80); };
// Pick a shape by pressing inside it with SELECT, and wait for its panel.
async function selectShape(page, at, x, z) {
  await page.keyboard.press('Escape');
  await page.keyboard.press('s');
  await page.mouse.click(...at(x, z));
  await page.waitForTimeout(120);
  await expect(page.locator('[data-shape-hatch]').first()).toBeVisible();
}
// THE INK INSIDE: the pixels of a box around a world point, as a count of
// those that are dark (under 90 on every channel), light (over 220 on every
// channel), and the average of the middle pixel. The page's ground is
// sampled well away from everything for the TRANSPARENT check.
const inside = (page, x, z, half) => page.evaluate(([wx, wz, hw]) => {
  const c = document.getElementById('plan');
  const [cx, cz, scale] = c.getAttribute('data-view').trim().split(/\s+/).map(Number);
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  const px = Math.round(((wx - cx) * scale + r.width / 2) * dpr);
  const py = Math.round(((wz - cz) * scale + r.height / 2) * dpr);
  const g = c.getContext('2d');
  const size = Math.round(hw * dpr);
  const d = g.getImageData(px - size, py - size, size * 2 + 1, size * 2 + 1).data;
  const ground = g.getImageData(4, Math.round(r.height * dpr) - 4, 1, 1).data;
  let dark = 0, light = 0, n = 0, same = 0, ink = 0;
  for (let i = 0; i < d.length; i += 4) {
    n += 1;
    ink += 1 - (d[i] + d[i + 1] + d[i + 2]) / (3 * 255);
    if (d[i] < 90 && d[i + 1] < 90 && d[i + 2] < 90) dark += 1;
    if (d[i] > 220 && d[i + 1] > 220 && d[i + 2] > 220) light += 1;
    if (Math.abs(d[i] - ground[0]) + Math.abs(d[i + 1] - ground[1]) + Math.abs(d[i + 2] - ground[2]) < 12) same += 1;
  }
  const mid = (size * (size * 2 + 1) + size) * 4;
  // `tone` is the mean darkness, 0 for white paper and 1 for solid black:
  // the figure a quarter-ink screen is a quarter of.
  return { dark: dark / n, light: light / n, same: same / n, tone: ink / n, mid: [d[mid], d[mid + 1], d[mid + 2]] };
}, [x, z, half]);


// How many pixels of a strong red there are in a box round a world point.
const reds = (page, x, z, half) => page.evaluate(([wx, wz, hw]) => {
  const c = document.getElementById('plan');
  const [cx, cz, scale] = c.getAttribute('data-view').trim().split(/\s+/).map(Number);
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  const px = Math.round(((wx - cx) * scale + r.width / 2) * dpr);
  const py = Math.round(((wz - cz) * scale + r.height / 2) * dpr);
  const size = Math.round(hw * dpr);
  const d = c.getContext('2d').getImageData(px - size, py - size, size * 2 + 1, size * 2 + 1).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 160 && d[i + 1] < 80 && d[i + 2] < 80) n += 1;
  return n;
}, [x, z, half]);

test('LINE WEIGHT and LINE COLOUR set the outline; saved, read back, drawn, and one UNDO takes each back', async ({ page }) => {
  await open(page, drawing([
    S('s1', square(0, 0, 10, 8), { style: 'solid' }),
    S('s2', square(12, 0, 10, 8), { style: 'solid', lineWeight: 6, lineColor: '#dd0000' }),
    S('s3', square(24, 0, 10, 8), { lineWeight: 99, lineColor: 'red' }),
  ]));
  const { at } = await zoomTo(page, 20);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  // s2 is read with its weight and colour; s3's bad values are dropped.
  let d = await saved(page);
  expect(d.shapes.find(s => s.id === 's2')).toMatchObject({ lineWeight: 6, lineColor: '#dd0000' });
  expect('lineWeight' in d.shapes.find(s => s.id === 's3')).toBe(false);
  expect('lineColor' in d.shapes.find(s => s.id === 's3')).toBe(false);
  // Drawn: s2's bottom edge (z = 8) is red, s1's is not.
  expect(await reds(page, 17, 8, 6), 'the red outline is drawn').toBeGreaterThan(20);
  expect(await reds(page, 5, 8, 6)).toBe(0);
  // THE PANEL on s1: MEDIUM is lit (the plain 1.5 px), DEFAULT colour lit.
  await selectShape(page, at, 5, 4);
  await expect(page.locator('[data-shape-line-weight]')).toHaveCount(6);
  await expect(page.locator('[data-shape-line-weight="3"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-shape-line-color-default]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-shape-line-weight="5"]').click();
  d = await saved(page);
  expect(d.shapes.find(s => s.id === 's1').lineWeight).toBe(5);
  await selectShape(page, at, 5, 4);
  await page.locator('[data-shape-line-color]').evaluate(el => {
    el.value = '#dd0000';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(80);
  d = await saved(page);
  expect(d.shapes.find(s => s.id === 's1')).toMatchObject({ lineWeight: 5, lineColor: '#dd0000' });
  const boldRed = await reds(page, 5, 8, 6);
  expect(boldRed, 'BOLD red outline drawn').toBeGreaterThan(20);
  // ONE UNDO takes the colour back, the weight stays.
  await undo(page);
  d = await saved(page);
  expect('lineColor' in d.shapes.find(s => s.id === 's1')).toBe(false);
  expect(d.shapes.find(s => s.id === 's1').lineWeight).toBe(5);
  // MEDIUM and DEFAULT on s2 take both off the record.
  await selectShape(page, at, 17, 4);
  await expect(page.locator('[data-shape-line-weight="6"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-shape-line-color]')).toHaveValue('#dd0000');
  await page.locator('[data-shape-line-weight="3"]').click();
  await selectShape(page, at, 17, 4);
  await page.locator('[data-shape-line-color-default]').click();
  d = await saved(page);
  expect('lineWeight' in d.shapes.find(s => s.id === 's2')).toBe(false);
  expect('lineColor' in d.shapes.find(s => s.id === 's2')).toBe(false);
  expect(await reds(page, 17, 8, 6)).toBe(0);
});
