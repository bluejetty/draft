// RAILINGS AND DECK STAIRS ON THE CONSTRUCTION SHEETS (the full audit, 25 Dec
// 2026): MODEL drew them on its plans and no sheet did, only the elevations.
const { test, expect } = require('@playwright/test');

const V = (x, z) => ({ x, y: 0, z });
const wall = (id, a, b) => ({ id, start: V(...a), end: V(...b), levelId: 3, view: 'plan', wallType: 'stud_2x6', baseHeight: 0, topHeight: 9 });
const FILE = {
  version: 1, planTurn: 0, nextDrawingItemId: 60, activeLevelIdx: 2,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -9 }],
  walls: [wall('a', [0, 0], [30, 0]), wall('b', [30, 0], [30, 20]), wall('c', [30, 20], [0, 20]), wall('d', [0, 20], [0, 0])],
  floors: [{ id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1, points: [V(0, 0), V(30, 0), V(30, 20), V(0, 20)] },
    { id: 'deck', deck: true, levelId: 3, view: 'floor', structure: 'floor', thickness: 1, points: [V(8, 20), V(20, 20), V(20, 30), V(8, 30)] }],
  outlines: [{ id: 'ol', levelId: 3, view: 'plan', points: [V(0, 0), V(30, 0), V(30, 20), V(0, 20)] }],
  railings: [{ id: 'railing-1', levelId: 3, view: 'plan', start: { x: 8, z: 30 }, end: { x: 20, z: 30 }, kind: 'guard', style: 'wood' }],
  deckStairs: [{ id: 'deckstair-1', levelId: 3, deckId: 'deck', start: { x: 20, z: 25 }, dir: { x: 1, z: 0 }, widthIn: 48, gradeIn: 0 }],
  lines: [], roofs: [], dimensions: [], fixtures: [], fenestrations: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [], columns: [],
  beams: [], boneyardOutlines: [], levelLocks: [], underlays: [], groups: [], roomTags: [],
};

const inkOf = (page, levelId, view, { off = [], ...file } = {}) => page.evaluate(({ saved, levelId, view, off }) => {
  const c = document.createElement('canvas');
  c.width = c.height = 600;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 600, 600);
  window.DraftLayoutPlan.drawPlan(ctx, p => ({ x: 40 + p.x * 14, y: 40 + p.z * 14 }), saved, levelId,
    { view, paperColor: '#ffffff', inkScale: 1, padFt: 0.5 / 12, pif: 0.125, layersOff: new Set(off) });
  // Dark marks in a box of the plan, in feet.
  const inBox = (x0, z0, x1, z1) => {
    const d = ctx.getImageData(40 + x0 * 14, 40 + z0 * 14, (x1 - x0) * 14, (z1 - z0) * 14).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 150) n += 1;
    return n;
  };
  return { rail: inBox(9, 29.5, 19, 30.5), stair: inBox(20.5, 22.5, 26, 27.5), deckEdge: inBox(7.8, 21, 8.2, 29) };
}, { saved: { ...FILE, ...file }, levelId, view, off });

test.beforeEach(async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => window.DraftLayoutPlan && window.DraftDeckStairs && window.DraftRailings);
});

for (const view of ['plan', 'floor']) {
  test(`the ${view === 'plan' ? 'FLOOR PLAN' : 'FLOOR LAYOUT'} sheet draws the railing and the deck stair`, async ({ page }) => {
    const none = await inkOf(page, 3, view, { railings: [], deckStairs: [] });
    const both = await inkOf(page, 3, view);
    expect(none.stair).toBe(0);
    expect(both.rail).toBeGreaterThan(none.rail + 50);
    expect(both.stair).toBeGreaterThan(100);
    // SHOW LAYERS: they go off with the stairs.
    const off = await inkOf(page, 3, view, { off: ['A-STR'] });
    expect(off.stair).toBe(0);
    expect(off.rail).toBe(none.rail);
  });
}

test('the SITE PLAN sheet draws the deck\'s outline and its stair', async ({ page }) => {
  const none = await inkOf(page, 8, 'plan', { deckStairs: [], floors: [FILE.floors[0]] });
  const both = await inkOf(page, 8, 'plan');
  expect(none.stair + none.deckEdge).toBe(0);
  expect(both.stair).toBeGreaterThan(100);
  expect(both.deckEdge).toBeGreaterThan(50);
});
