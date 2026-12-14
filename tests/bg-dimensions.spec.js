// THE BG LAYER'S DIMENSIONS, FADED BEHIND, AND A ROW SLID ONTO THEIR LINE.
//
// jb, 14 Dec 2026, the 2ND FL PLAN (WALLS) lit as BG behind the MAIN FL
// walls plan: "can you show the DIMENSIONS in background layer so i can line
// up the dimensions floor to floor". The background drew the other floor's
// walls, fixtures and stairs but none of its strings.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const W = (id, a, b, levelId) => ({ id, levelId, view: 'plan', wallType: 'stud_2x6', refLine: 'center',
  baseHeight: 0, topHeight: 8, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const box = (p, x0, x1, z0, z1, lv) => [W(`${p}1`, [x0, z0], [x1, z0], lv), W(`${p}2`, [x1, z0], [x1, z1], lv),
  W(`${p}3`, [x1, z1], [x0, z1], lv), W(`${p}4`, [x0, z1], [x0, z0], lv)];
const V = (x, z) => ({ x, y: 0, z });
const LEVELS = [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
  { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }];
// The 2ND FL's row stands at z = 26.1 (off the 3" step a slide takes), the
// MAIN FL's at z = 24 (both 30 ft).
// A short 2ND FL string at z = 29 measures only x 0..10, where the main
// floor has none -- the spot to look for the background's ink.
const drawing = () => ({
  version: 1, board: 'drafting', levels: LEVELS, activeLevelIdx: 3, nextDrawingItemId: 50,
  walls: [...box('m', 0, 30, 0, 20, 3), ...box('u', 0, 30, 0, 20, 5)],
  dimensions: [
    { id: 901, levelId: 5, view: 'plan', layer: 'A-DIMS-HAND', start: V(0, 26.1), end: V(30, 26.1) },
    { id: 902, levelId: 5, view: 'plan', layer: 'A-DIMS-HAND', start: V(0, 29), end: V(10, 29) },
    { id: 903, levelId: 3, view: 'plan', layer: 'A-DIMS-HAND', start: V(0, 24), end: V(30, 24) },
  ],
  lines: [], floors: [], roofs: [], fenestrations: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], fixtures: [],
  boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});

async function open(page, lit) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, f, lit }) => {
    localStorage.setItem('draft-bg-layers', JSON.stringify(lit));
    localStorage.removeItem('model.dimsHidden');
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f: drawing(), lit });
  await page.goto('/MODEL.html?level=3&view=plan');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

// Ink along the 2ND FL's short string at z = 29, x 2..4 (clear of its figure).
const inkAlong = (page, at) => page.evaluate(([a, b]) => {
  const c = document.getElementById('plan');
  const r = c.getBoundingClientRect();
  const k = c.width / r.width;
  const ctx = c.getContext('2d');
  const bg = ctx.getImageData(5, 5, 1, 1).data;
  let n = 0;
  for (let x = a[0]; x <= b[0]; x += 2) {
    for (let dy = -3; dy <= 3; dy += 1) {
      const p = ctx.getImageData(Math.round((x - r.left) * k), Math.round((a[1] + dy - r.top) * k), 1, 1).data;
      if (Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]) > 24) n += 1;
    }
  }
  return n;
}, [at(1.5, 29), at(4, 29)]);

test('the 2nd floor lit as BG draws its dimensions behind the main floor', async ({ page }) => {
  const off = await open(page, []);
  const without = await inkAlong(page, off.at);
  const on = await open(page, ['5:plan']);
  const withBg = await inkAlong(page, on.at);
  expect(without, 'nothing there with BG off').toBeLessThan(4);
  expect(withBg, 'the 2nd floor string shows behind').toBeGreaterThan(without + 10);
});

test('the background dimensions are not picked', async ({ page }) => {
  const { at } = await open(page, ['5:plan']);
  await page.mouse.click(...at(2, 29));
  await page.waitForTimeout(150);
  const picked = await page.evaluate(() => selection.map(e => e.type));
  expect(picked).not.toContain('dimension');
});

// Pick the main floor's row, then slide it out to a hair short of the 2nd
// floor's row at z = 26.1.
async function slideRow(page, at, toZ) {
  // At x = 8, clear of the figure in the middle (a press there carries the
  // number alone).
  await page.mouse.click(...at(8, 24));
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => selection.map(e => e.type))).toContain('dimension');
  await page.mouse.move(...at(8, 24));
  await page.mouse.down();
  for (const z of [24.4, 25, 25.5, toZ]) { await page.mouse.move(...at(8, z)); await page.waitForTimeout(40); }
  await page.mouse.up();
  await page.waitForTimeout(100);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const d = await h.savedDrawing(page);
  return d.dimensions.find(x => x.id === 903).start.z;
}

test('a row slid by the background row lands on its line', async ({ page }) => {
  const { at } = await open(page, ['5:plan']);
  // 26.0 is 1.2" short of the line: inside the 2" reach; the 3" step alone
  // would stop at 26.0.
  const z = await slideRow(page, at, 26);
  expect(Number(z.toFixed(4))).toBe(26.1);
});

test('with BG off the same slide keeps its 3" step', async ({ page }) => {
  const { at } = await open(page, []);
  const z = await slideRow(page, at, 26);
  expect(Number(z.toFixed(4))).toBe(26);
});
