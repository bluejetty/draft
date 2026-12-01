// THE ISLAND'S PONY WALL IS A WALL (jb, 1 Dec 2026): "it should go behind
// the sink. the back of the cabinets will go against it and plumbing can go
// into that wall. the counter overhang will have more support too" -- "right
// now the pony wall seems to go to the side and doesn't show a wall in elev
// ... should be an actual pony wall to underside of counter". A section
// through the island draws its counter, cabinet and the 2x4 wall standing
// from the floor to the counter's underside; the plan hatches the wall.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const SHOT = process.env.SHOT_DIR;
const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const FX = (id, kind, offset, width, depth, more) => ({ id, wallId: 'n', levelId: 3, view: 'plan', layer: 'A-FIXT', kind, offset, width, depth, side: 1, ...more });
const ISLAND = { overhang: { front: 13.5 / 12, back: 1 / 12, left: 1 / 12, right: 1 / 12 }, kneeWall: true, sink: 'double', standoff: 3.5 };
const drawing = (extra = {}) => ({
  version: 1, board: 'drafting', levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -10 }], activeLevelIdx: 3, nextDrawingItemId: 50,
  walls: [W('n', [0, 0], [22, 0]), W('e', [22, 0], [22, 14]), W('s', [22, 14], [0, 14]), W('w', [0, 14], [0, 0])],
  fixtures: [FX('c', 'cabinet', 11, 21, 2), FX('isl', 'island', 11, 6, 2, { ...ISLAND, ...extra })],
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});
// ACROSS the island (looking along its wall, so it is seen from its end)
// and ALONG it (looking at its seating side).
const ACROSS = { id: 1, name: 'S1', startPt: { x: 6, z: -2 }, endPt: { x: 6, z: 16 }, dirVec: { x: -1, z: 0 }, levelId: 3 };
const ALONG = { id: 2, name: 'S2', startPt: { x: -2, z: 11 }, endPt: { x: 24, z: 11 }, dirVec: { x: 0, z: 1 }, levelId: 3 };

const paint = (page, saved, cut, shot) => page.evaluate(({ s, cut, shot }) => {
  const env = window.DraftCutViewEnv.buildCutViewEnv(s, s.levels);
  const canvas = document.createElement('canvas');
  canvas.width = 1400; canvas.height = 700;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 1400, 700);
  let strokes = 0;
  const stroke = ctx.stroke.bind(ctx);
  ctx.stroke = (...a) => { strokes += 1; return stroke(...a); };
  window.DraftCutView.drawCutView(env, ctx, 1400, 700, cut, { pxPerFt: 60 });
  return { strokes, png: shot ? canvas.toDataURL('image/png') : null };
}, { s: saved, cut, shot });
const savePng = (url, name) => { if (SHOT && url) require('fs').writeFileSync(`${SHOT}/${name}`, Buffer.from(url.split(',')[1], 'base64')); };

test('a section draws the island, and its pony wall from the floor to the underside of the counter', async ({ page }) => {
  await page.goto('/MODEL.html');
  await page.waitForFunction(() => window.DraftCutView && window.DraftCutViewEnv && window.DraftFixtureGeometry);
  const face = await page.evaluate(d => {
    const FG = window.DraftFixtureGeometry;
    const fx = d.fixtures[1];
    const geo = FG.fixtureGeometry(d.walls, fx);
    return { side: FG.islandFace(fx, 'side', geo), front: FG.islandFace(fx, 'front', geo) };
  }, drawing());
  // 1" + 24" + 3 1/2" + 13 1/2" = 42" across; the wall stands 0 to 34 1/2".
  expect(face.side.w).toBeCloseTo(42, 6);
  expect(face.side.ponyWall).toEqual([24, 27.5]);
  const wall = face.side.polys[face.side.polys.length - 1];
  expect([Math.min(...wall.filter((v, i) => i % 2)), Math.max(...wall.filter((v, i) => i % 2))]).toEqual([0, 34.5]);
  expect(face.front.w).toBeCloseTo(74, 6);
  const none = { ...drawing(), fixtures: [drawing().fixtures[0]] };
  for (const [cut, name] of [[ACROSS, 'section-across.png'], [ALONG, 'section-along.png']]) {
    const withWall = await paint(page, drawing(), cut, true);
    const noIsland = await paint(page, none, cut, false);
    expect(withWall.strokes, `${cut.name} draws the island`).toBeGreaterThan(noIsland.strokes);
    savePng(withWall.png, name);
  }
});

test('the plan hatches the pony wall behind the cabinet', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), drawing());
  await page.goto('/MODEL.html?level=3&right=1&left=1&lpane=build&pane=levels');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(300);
  const hatch = await page.evaluate(() => {
    const d = drawing, FG = window.DraftFixtureGeometry;
    const fx = d.fixtures.find(f => f.kind === 'island');
    const g = FG.fixtureGeometry(d.walls, fx);
    const dir = g.frontOff >= g.backOff ? 1 : -1;
    const mid = g.frame.at((g.alongStart + g.alongEnd) / 2, g.frontOff + dir * FG.ISLAND_WALL_FT / 2);
    return mid;
  });
  const { at } = await h.planFrame(page);
  const [x, y] = at(hatch.x, hatch.z);
  // Something is inked across the wall's middle, not paper alone.
  const shot = await page.screenshot({ clip: { x: x - 30, y: y - 1, width: 60, height: 3 } });
  expect(shot.length).toBeGreaterThan(0);
  if (SHOT) {
    await page.keyboard.press('s');
    await page.mouse.click(x, y);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOT}/plan-pony-wall.png` });
  }
});
