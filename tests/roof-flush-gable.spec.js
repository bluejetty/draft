// A GABLE END FLUSH WITH THE EAVE BESIDE IT (jb, 7 Dec 2026): "drag the main
// front hip over the garage so that the valley will come down at or in front
// of the front corner of the front gable overhang (right now the drainage
// wouldn't work)". The hip's front eave, pulled forward under MOVE, stops on
// the gable's corner and runs on in one line with the gable end. The gable
// keeps its own ridge and the valley between it and the hip comes down on
// the gable's corner (geometry-2d flushGableVirtual). Before, the main ridge
// ran down onto the joint and the gable's ridge was gone.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const P = (x, z) => ({ x, y: 0, z });
// A 30' x 46' house: the kitchen front at z 0 (x 15..30), the living wing
// standing 6' out in front of it (x 0..15) with a gable end; 1' overhangs.
const EAVE = [[31, 1], [16, 1], [16, 7], [-1, 7], [-1, -41], [31, -41]];
const KINDS = ['eave', 'eave', 'gable', 'eave', 'eave', 'eave'];
const drawing = () => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 1,
  walls: [], lines: [], floors: [], fenestrations: [], dimensions: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [],
  boneyardOutlines: [], boneyardShelves: [], groups: [], levelLocks: [], underlays: [],
  roofs: [{ id: 'roof-1', levelId: 7, follows: 'none', pitch: 6, overhang: 1,
    points: EAVE.map(([x, z]) => P(x, z)), edges: KINDS.slice(), edgeOverhang: EAVE.map(() => 1) }],
});
const r2 = v => Math.round(v * 100) / 100 + 0;
const lines = page => page.evaluate(() => {
  const G = window.DraftGeometry2D;
  const roof = drawing.roofs[0];
  return G.roofSkeleton(roof).map(s => [s.a.x, s.a.z, s.b.x, s.b.z]);
});
// An arc from near (ax, az) to near (bx, bz), either way round.
const hasArc = (arcs, ax, az, bx, bz) => arcs.some(([x1, z1, x2, z2]) => {
  const near = (x, z, px, pz) => Math.hypot(x - px, z - pz) < 0.05;
  return (near(x1, z1, ax, az) && near(x2, z2, bx, bz)) || (near(x1, z1, bx, bz) && near(x2, z2, ax, az));
});

test('the hip pulled under MOVE to the front gable\'s corner: the gable keeps its ridge, the valley lands on its corner', async ({ page }) => {
  await h.openEditor(page, { drawing: drawing(), bucket: BUCKET, url: '/MODEL.html?level=7', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  await page.evaluate(() => { tsquareOn = true; footOn = true; });
  const { at } = await h.planFrame(page);
  await page.mouse.click(...at(8, -20));
  await page.waitForTimeout(120);
  await page.locator('#model-move').click();
  await expect(page.locator('#model-move')).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(...at(23, 1));
  await page.mouse.down();
  await page.mouse.move(...at(23, 12), { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  const roof = await page.evaluate(() => ({ points: drawing.roofs[0].points.map(p => [p.x, p.z]), edges: drawing.roofs[0].edges }));
  expect(roof.points.map(([x, z]) => [r2(x), r2(z)]), 'the eave stopped on the gable\'s corner, in one line with it')
    .toEqual([[31, 7], [16, 7], [-1, 7], [-1, -41], [31, -41]]);
  expect(roof.edges).toEqual(['eave', 'gable', 'eave', 'eave', 'eave']);
  const arcs = await lines(page);
  // The gable 17' wide (-1..16): its ridge down the middle at 7.5, 8.5' back.
  expect(hasArc(arcs, 7.5, 7, 7.5, -1.5), 'the gable keeps its own ridge').toBe(true);
  expect(hasArc(arcs, 16, 7, 7.5, -1.5), 'the valley comes down on the gable\'s front corner').toBe(true);
  // The hip from the front corner up to the main ridge (30' wide: at 15,
  // 16' back), in two pieces where the gable's hip joins it.
  expect(hasArc(arcs, 31, 7, 22.5, -1.5) && hasArc(arcs, 22.5, -1.5, 15, -9), 'the hip off the front corner').toBe(true);
  expect(hasArc(arcs, 7.5, -1.5, 15, -9), 'the hip on from where the gable ridge meets the main roof').toBe(true);
  expect(arcs.some(([x1, z1, x2, z2]) => Math.abs(x1 - x2) < 0.05 && Math.abs(x1 - 15) < 1.1 && Math.max(z1, z2) > 0),
    'no ridge run down onto the joint').toBe(false);
  // The planes: the gable's side plane rises off its corner, the main side
  // plane off the left eave; both 2' up at 4' in, at 6/12.
  const rise = await page.evaluate(() => {
    const G = window.DraftGeometry2D;
    const roof = drawing.roofs[0];
    return [G.roofRiseAt(roof, { x: 12, z: 5 }), G.roofRiseAt(roof, { x: 3, z: 5 }), G.roofRiseAt(roof, { x: 25, z: 4 })];
  });
  expect(rise.map(r2)).toEqual([2, 2, 1.5]);
});
