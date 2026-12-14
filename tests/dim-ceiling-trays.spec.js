// A TRAY CEILING'S EDGES CATCH THE DIMENSION, AND HOLD IT (jb, 14 Dec
// 2026: "i can't dimension the tray ceiling very easy the dim isn't
// landing on the edge of the tray ceiling"). On the CEILING plan a DROP
// EDGES tray's dashed band was ink only; on the top floor's plan and the
// ROOF plan the dotted outlines and bands caught nothing. Their corners
// and edges catch the DIMENSION tool now (model/07 ceilingLoopsShown), a
// corner taken is held (ref kind 'shape', a band corner numbered from 100),
// and the dimension follows when the tray is reshaped. On the CEILING plan
// the faded top-floor walls hold an end too.
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const h = require('./helpers');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-movie-2storey-garage.draft');
const sq = (x0, z0, x1, z1) => [{ x: x0, y: 0, z: z0 }, { x: x1, y: 0, z: z0 }, { x: x1, y: 0, z: z1 }, { x: x0, y: 0, z: z1 }];
const FILE = () => {
  const d = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  const roofAt = d.levels.findIndex(l => Number(l.id) === 7);
  d.levels.splice(roofAt + 1, 0, { id: 6, name: 'CEILING', elev: d.levels[roofAt].elev, visible: true });
  d.shapes = [
    { id: 'tray', levelId: 6, points: sq(-25, 5, -15, 15), layer: 'SHAPE', ceiling: { kind: 'tray', edges: 'raise', riseIn: 12 } },
    { id: 'drop', levelId: 6, points: sq(12, 3, 22, 13), layer: 'SHAPE', ceiling: { kind: 'tray', edges: 'drop', bandIn: 24, dropIn: 12 } },
  ];
  return d;
};

async function arm(page) {
  await page.evaluate(() => document.activeElement?.blur?.());
  const key = page.locator('[data-tool-key="dimension"]');
  if (await key.getAttribute('aria-pressed') !== 'true') await page.keyboard.press('d');
  await expect(key).toHaveAttribute('aria-pressed', 'true');
}
async function dim(page, at, a, b, stand) {
  await arm(page);
  for (const pt of [a, b]) {
    await page.mouse.move(...at(...pt));
    await page.waitForTimeout(60);
    await page.mouse.click(...at(...pt));
    await page.waitForTimeout(60);
  }
  await page.keyboard.press('Enter');
  await page.mouse.click(...at(...stand));
  await page.waitForTimeout(60);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
}
const handDims = page => page.evaluate(() => drawing.dimensions.filter(d => d.layer === 'A-DIMS-HAND')
  .map(d => ({ xs: [d.start.x, d.end.x].sort((m, n) => m - n), lvl: d.levelId,
    refs: [d.startRef, d.endRef].map(r => (r ? (r.kind ? `${r.kind}:${r.id}:${r.end}` : `wall:${r.wallId}`) : null)).sort() })));

test('CEILING plan: a DROP EDGES band corner and the faded wall hold a dimension, and it follows the tray', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: FILE(), url: '/MODEL.html?right=1&level=6', webgl: false });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  const f = await h.planFrame(page);
  // From the band's corner (10, 1) to the tray's own corner (12, 3), each
  // pressed an inch off.
  await dim(page, f.at, [9.93, 0.93], [12.07, 3.07], [11, -1]);
  // From the faded 2ND FL wall's corner (-31, 31) to the raised tray's
  // corner (-25, 15).
  await dim(page, f.at, [-31.06, 31.06], [-25.07, 15.07], [-28, 33]);
  const dims = await handDims(page);
  expect(dims.length, JSON.stringify(dims)).toBe(2);
  const band = dims.find(d => d.refs.includes('shape:drop:100'));
  expect(band, JSON.stringify(dims)).toBeTruthy();
  expect(band.refs).toEqual(['shape:drop:0', 'shape:drop:100']);
  expect(band.xs).toEqual([10, 12]);
  const wall = dims.find(d => d.refs.includes('shape:tray:3'));
  expect(wall, JSON.stringify(dims)).toBeTruthy();
  expect(wall.refs[1]).toMatch(/^wall:/);
  expect(wall.xs).toEqual([-31, -25]);
  // The file keeps a band corner's number.
  const kept = await page.evaluate(() => window.DraftDrawingFormat.dimensions(
    drawing.dimensions.filter(d => d.layer === 'A-DIMS-HAND'), new Set([6]))
    .map(d => [d.startRef?.end, d.endRef?.end]));
  expect(kept.flat()).toContain(100);
  // The dropped tray slid 2 ft to the right: the band dim goes with it,
  // still 2'-0". The raised tray's left edge pulled out 1 ft: 5'-0".
  const after = await page.evaluate(() => {
    drawing.shapes.find(s => s.id === 'drop').points.forEach(p => { p.x += 2; });
    drawing.shapes.find(s => s.id === 'tray').points.forEach(p => { if (p.x < -20) p.x = -26; });
    modelEpoch += 1;
    paint();
    return drawing.dimensions.filter(d => d.layer === 'A-DIMS-HAND')
      .map(d => [d.start.x, d.end.x].sort((m, n) => m - n));
  });
  expect(after).toContainEqual([12, 14]);
  expect(after).toContainEqual([-31, -26]);
});

for (const [level, name] of [[5, '2ND FL plan'], [7, 'ROOF plan']]) {
  test(`${name}: the dotted tray outline and band catch the DIMENSION tool and hold it`, async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await h.openEditor(page, { drawing: FILE(), url: `/MODEL.html?right=1&level=${level}`, webgl: false });
    await page.keyboard.press('0');
    await page.waitForTimeout(200);
    const f = await h.planFrame(page);
    await dim(page, f.at, [-25.07, 4.93], [-14.93, 4.93], [-20, 3]);
    await dim(page, f.at, [9.93, 0.93], [12.07, 3.07], [11, -1]);
    const dims = await handDims(page);
    expect(dims.map(d => d.refs), JSON.stringify(dims)).toEqual([
      ['shape:tray:0', 'shape:tray:1'], ['shape:drop:0', 'shape:drop:100']]);
    expect(dims.map(d => d.xs)).toEqual([[-25, -15], [10, 12]]);
    expect(dims.every(d => d.lvl === level)).toBe(true);
    // A WALL drawn here is not pulled to the dotted outline overhead.
    const caught = await page.evaluate(() => {
      activeTool = 'wall';
      return typeof ceilingLoopsShown === 'function' ? ceilingLoopsShown().length : -1;
    });
    expect(caught).toBe(0);
  });
}

// "make the corners of the tray ceiling strong snap nodes please" (jb, 14
// Dec 2026): a tray corner catches from the full 16 px at any zoom, where
// an ordinary node catches from 2" (4 px at the least) -- and before the
// roof's face under it.
test('ROOF plan: a tray corner is a strong node, caught from 15 px off at any zoom', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: FILE(), url: '/MODEL.html?right=1&level=7', webgl: false });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  await arm(page);
  const r = await page.evaluate(() => {
    const out = [];
    [12, 40, 120].forEach(s => {
      view.scale = s;
      const o = 15 / s / Math.SQRT2;
      const p = dimPoint({ x: -15 + o, y: 0, z: 5 - o });
      out.push([s, Number(p.x.toFixed(6)), Number(p.z.toFixed(6)), p.ref ? `${p.ref.kind}:${p.ref.id}:${p.ref.end}` : null]);
      // 20 px off is past the reach.
      const far = 20 / s / Math.SQRT2;
      const q = dimPoint({ x: -15 + far, y: 0, z: 5 - far });
      out.push([s, 'far', Math.abs(q.x + 15) > 1e-6 || Math.abs(q.z - 5) > 1e-6]);
    });
    return out;
  });
  expect(r).toEqual([
    [12, -15, 5, 'shape:tray:1'], [12, 'far', true],
    [40, -15, 5, 'shape:tray:1'], [40, 'far', true],
    [120, -15, 5, 'shape:tray:1'], [120, 'far', true],
  ]);
});
