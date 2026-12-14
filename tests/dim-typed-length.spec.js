// A DIMENSION'S NEXT POINT BY A TYPED LENGTH (jb, 14 Dec 2026: "allow dims
// to be made in a second way by clicking on first location and moving in the
// direction you want ... then press R or L and enter a length i want the dim
// to extend and mark"). With the DIMENSION tool and a point down, R (or a
// digit) opens the LENGTH box; ENTER puts the next point that far along the
// way the hand points, marked. The string then ends and places as ever.
// model/15 dimTypable / dimTypedPress, model/14 commitTypedLength.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const M = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' });
const BOX = [[[0, 0], [30, 0]], [[30, 0], [30, 20]], [[30, 20], [0, 20]], [[0, 20], [0, 0]]];
const drawing = () => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 40,
  walls: BOX.map(([a, b], i) => M(`m${i}`, a, b)),
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [], fenestrations: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});

async function open(page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: drawing(), url: '/MODEL.html?left=1&right=1&level=3&view=plan&mode=day', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press('d');
  await expect(page.locator('[data-tool-key="dimension"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#dim-pop [data-dim-mode="h"]').click();
  return h.planFrame(page);
}
const hand = page => page.evaluate(() => drawing.dimensions.filter(d => d.layer === 'A-DIMS-HAND')
  .map(d => ({ s: [d.start.x, d.start.z], e: [d.end.x, d.end.z],
    len: Math.hypot(d.end.x - d.start.x, d.end.z - d.start.z) })));
async function typeLength(page, text, opener = 'r') {
  await page.keyboard.press(opener);
  if (opener === 'r') await expect(page.locator('#frozen-length')).toBeFocused();
  await page.keyboard.type(opener === 'r' ? text : text.slice(1));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(60);
}
async function place(page, f, stand) {
  await page.keyboard.press('Enter');           // ends the points
  await page.mouse.click(...f.at(...stand));    // places the line
  await page.waitForTimeout(60);
  await page.keyboard.press('Enter');           // done
}

test('click a corner, aim right, R 12-6 ENTER: a 12\'-6" dimension from the corner, the spot marked', async ({ page }) => {
  const f = await open(page);
  await page.mouse.move(...f.at(0, 0));
  await page.mouse.click(...f.at(0, 0));
  await page.mouse.move(...f.at(6, 0.3));
  await page.waitForTimeout(60);
  await expect(page.locator('#frozen-length')).toBeEnabled();
  await typeLength(page, '12-6');
  const pts = await page.evaluate(() => dimPoints.map(p => ({ x: p.x, z: p.z, typed: !!p.typed })));
  expect(pts.length).toBe(2);
  expect(pts[1].typed).toBe(true);
  expect(pts[1].x).toBeCloseTo(12.5, 6);
  expect(pts[1].z).toBeCloseTo(pts[0].z, 6);
  await place(page, f, [6, 4]);
  const dims = await hand(page);
  expect(dims.length, JSON.stringify(dims)).toBe(1);
  expect(dims[0].len).toBeCloseTo(12.5, 6);
});

test('HORIZ lit, aimed down the sheet: the typed point goes square down and the dim turns VERT', async ({ page }) => {
  const f = await open(page);
  await page.mouse.move(...f.at(0, 0));
  await page.mouse.click(...f.at(0, 0));
  await page.mouse.move(...f.at(0.8, 7));
  await page.waitForTimeout(60);
  await typeLength(page, '8');
  await expect(page.locator('#dim-pop [data-dim-mode="v"]')).toHaveAttribute('aria-pressed', 'true');
  await place(page, f, [4, 4]);
  const dims = await hand(page);
  expect(dims.length).toBe(1);
  expect(dims[0].len).toBeCloseTo(8, 6);
  expect(dims[0].s[0]).toBeCloseTo(dims[0].e[0], 6);
});

test('typed lengths chain and mix with clicks: 5 then a digit-opened 3 then a clicked corner make three dims', async ({ page }) => {
  const f = await open(page);
  await page.mouse.move(...f.at(0, 0));
  await page.mouse.click(...f.at(0, 0));
  await page.mouse.move(...f.at(4, 0));
  await page.waitForTimeout(60);
  await typeLength(page, '5');
  await page.mouse.move(...f.at(9, 0));
  await page.waitForTimeout(60);
  await typeLength(page, '3', '3');
  await page.mouse.move(...f.at(30, 0));
  await page.mouse.click(...f.at(30, 0));
  await place(page, f, [15, 4]);
  const lens = (await hand(page)).map(d => Math.round(d.len * 1e6) / 1e6).sort((a, b) => a - b);
  expect(lens).toEqual([3, 5, 22]);
});

test('Esc in the LENGTH box keeps the point; L stays the LINE key', async ({ page }) => {
  const f = await open(page);
  await page.mouse.move(...f.at(0, 0));
  await page.mouse.click(...f.at(0, 0));
  await page.mouse.move(...f.at(4, 0));
  await page.waitForTimeout(60);
  await page.keyboard.press('r');
  await expect(page.locator('#frozen-length')).toBeFocused();
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.activeElement?.blur?.());
  expect(await page.evaluate(() => dimPoints.length)).toBe(1);
  await page.keyboard.press('l');
  await expect(page.locator('[data-tool-key="line"]')).toHaveAttribute('aria-pressed', 'true');
});
