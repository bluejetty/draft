// A BALCONY DRAWN IN A SUITE SHOWS IN EVERY COPY OF IT (jb, 25 Dec 2026:
// "sure try it out"): on the walls plan, the FLOOR LAYOUT ("the Floor layout
// would need to show the balconies if they are cantilevered"), the elevations
// and the 3D view, its rails with it.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const LEVELS = [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 }, { id: 5, name: '2ND FL', elev: 9 },
  { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }];
const W = (id, a, b, levelId, type = 'stud_2x4') => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId, view: 'plan', wallType: type, refLine: 'center', baseHeight: 0, topHeight: 8 });
// 14 ft wide, its outside wall along z = 12.
const SUITE = { version: 1, suiteKind: 'residential', levels: LEVELS, nextDrawingItemId: 40,
  walls: [W('wall-1', [0, 0], [14, 0], 3), W('wall-2', [14, 0], [14, 12], 3), W('wall-3', [14, 12], [0, 12], 3, 'stud_2x6'), W('wall-4', [0, 12], [0, 0], 3)],
  fenestrations: [], lines: [], floors: [], dimensions: [], roofs: [], fixtures: [] };
const holo = (id, x) => ({ id, name: '1BD', x, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, mode: 'suite', levelMap: { 3: 5 }, source: SUITE });
const ring = (levelId, p) => [[[0, -20], [60, -20]], [[60, -20], [60, 12]], [[60, 12], [0, 12]], [[0, 12], [0, -20]]]
  .map(([a, b], i) => W(`${p}${i}`, a, b, levelId, 'stud_2x6'));
const slab = (id, levelId) => ({ id, levelId, view: 'floor', structure: 'floor', thickness: 1.05,
  points: [[0, -20], [60, -20], [60, 12], [0, 12]].map(([x, z]) => ({ x, y: 0, z })) });
const PLAN = { version: 1, board: 'drafting', planTurn: 0, levels: LEVELS, activeLevelIdx: 2, nextDrawingItemId: 7,
  walls: [...ring(3, 'm'), ...ring(5, 'u')], lines: [], floors: [slab('floor-1', 3), slab('floor-2', 5)], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], groups: [], underlays: [],
  holograms: [holo('hologram-1', 5), holo('hologram-2', 25)] };
const stored = page => page.evaluate(async () => JSON.parse(await (await window.SharedFileStore.loadSharedFile('model-drawing')).text()));
const go = async (page, view) => {
  await page.goto(`/MODEL.html?level=5&view=${view}&mode=day`);
  await expect(page.locator('#readout')).toContainText(/walls|FL|E\d/, { timeout: 10000 });
  await page.waitForFunction(() => { try { return !!drawing; } catch { return false; } });
};
// Ink off the page colour in a plan box, feet.
const ink = (page, x0, z0, x1, z1) => page.evaluate(([x0, z0, x1, z1]) => {
  view.cx = 25; view.cz = 5; view.scale = 14; paint();
  const a = toS({ x: x0, z: z0 }), b = toS({ x: x1, z: z1 }), k = canvas.width / canvas.clientWidth;
  const d = canvas.getContext('2d').getImageData(a.x * k, a.y * k, (b.x - a.x) * k, (b.y - a.y) * k).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] < 130 && d[i + 1] < 130 && d[i + 2] < 130) n += 1;
  return n;
}, [x0, z0, x1, z1]);

test('drawn once on the suite\'s shelf, saved, and in both copies everywhere', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 1400, height: 850 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), PLAN);
  await go(page, 'plan');
  expect(await ink(page, 7, 15.5, 17, 16.5)).toBe(0);
  await page.evaluate(() => { enterShelf(shelves().find(s => s.name === '1BD').id); view.cx = 7; view.cz = 10; view.scale = 20; paint(); });
  await page.evaluate(() => document.querySelector('[data-deckstair-pop-choice="cantilever"]').click());
  const f = await h.planFrame(page);
  await page.mouse.move(...f.at(7, 14));
  await page.mouse.move(...f.at(7, 15), { steps: 3 });
  await page.mouse.click(...f.at(7, 15));
  expect(await page.evaluate(() => stripNotice)).toContain('every copy of this suite');
  expect(await page.evaluate(() => [drawing.floors.filter(x => x.levelId < 0).length, drawing.railings.length,
    (drawing.beams || []).length, (drawing.columns || []).length])).toEqual([1, 3, 0, 0]);
  await page.locator('#shelf-save-suite').click();
  await h.waitForSaved(page);
  const file = await stored(page);
  // In both copies, on the suite's own floor, and left nowhere on the plan.
  file.holograms.forEach(x => {
    expect(x.source.floors.map(d => [d.levelId, d.view, d.deck, d.cantilever])).toEqual([[3, 'floor', true, true]]);
    expect(x.source.railings.map(r => [r.levelId, r.kind])).toEqual([[3, 'guard'], [3, 'guard'], [3, 'guard']]);
  });
  expect(file.floors.map(x => x.id)).toEqual(['floor-1', 'floor-2']);
  expect(file.railings || []).toEqual([]);

  for (const view of ['plan', 'floor']) {
    await go(page, view);
    expect(await ink(page, 7, 15.5, 17, 16.5), `first copy, ${view}`).toBeGreaterThan(50);
    expect(await ink(page, 27, 15.5, 37, 16.5), `second copy, ${view}`).toBeGreaterThan(50);
  }
  // THE SHELL IS HANDED THEM, once each, where the elevations look.
  const env = await page.evaluate(() => { const e = cutEnv(); return [e.floors().filter(x => x.deck && x.levelId > 0).map(x => [x.levelId, Math.min(...x.points.map(p => p.x))]), e.railings().filter(r => r.levelId > 0).length]; });
  expect(env[1]).toBe(6);
  expect(env[0].map(d => d[0])).toEqual([5, 5]);
  expect(env[0][1][1] - env[0][0][1]).toBeCloseTo(20, 6);
  const sides = [];
  for (const cut of ['E1', 'E2', 'E3', 'E4']) {
    await go(page, `cut:${cut}`);
    sides.push(await page.evaluate(() => JSON.parse(canvas.getAttribute('data-railings') || '[]').length));
  }
  expect(Math.max(...sides)).toBeGreaterThanOrEqual(6);
  // THE 3D VIEW: six guards on two decks, not twelve.
  const solid = await page.context().newPage();
  await solid.goto('/viewer/index.html?painter=plain');
  await solid.waitForFunction(() => window.DraftHouseMesh);
  const counts = await solid.evaluate(saved => { const c = DraftHouseMesh.build(saved).counts; return [c.railings, c.decks]; }, file);
  expect(counts).toEqual([6, 2]);
  await solid.close();
  // Back on the shelf when the file is opened again.
  await go(page, 'plan');
  expect(await page.evaluate(() => [drawing.floors.filter(x => x.levelId < 0).length, drawing.railings.filter(x => x.levelId < 0).length])).toEqual([1, 3]);
  expect(errors).toEqual([]);
});
