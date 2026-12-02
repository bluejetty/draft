// A WINDOW RUN UP INTO THE WALL ABOVE (jb, 2 Dec 2026).
//
// "in this case i need to move the window up for the stairs and will go
// into the upper adjacent wall surface, can we allow the window to cut an
// opening for that adjacent wall in cases where the window moves onto 2
// adjacent surfaces up or down". Asked: any wall on another level over the
// same spot counts, with tolerance for offset walls; as many walls as it
// crosses; the FLOOR BAND between them stays ("the user will deal with it").
//
// cut-view.js stackedWindowPieces is the one rule; the elevation
// (paintFace + the foundation faces), the section (drawSectionWall +
// paintSectionWindow) and the 3D viewer (house-mesh holesFor) draw from it.
const { test, expect } = require('@playwright/test');

const STOCK = 'wt_stock_conc8_bsmt';
const loop = [['n', [0, 0], [20, 0]], ['e', [20, 0], [20, 16]], ['s', [20, 16], [0, 16]], ['w', [0, 16], [0, 0]]];
const F = (id, a, b) => ({ id: 'f' + id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 1, view: 'foundation', wallType: STOCK, widthIn: 14, refLine: 'left', baseHeight: 0, topHeight: 8 });
const M = (id, a, b, more) => ({ id: 'm' + id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'left', baseHeight: 0, topHeight: 9, ...more });
// The basement window on the back foundation wall: 36" wide at x 8, its
// sill 6' and head 10'-8" off the wall's foot -- run up past the concrete
// into the main floor wall.
const drawing = (sill = 6, head = 10 + 8 / 12, mainMore = {}) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 4, nextDrawingItemId: 40,
  walls: [...loop.map(([i, a, b]) => F(i, a, b)), ...loop.map(([i, a, b]) => M(i, a, b, i === 'n' ? mainMore : {}))],
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [],
  fenestrations: [{ id: 'bw', wallId: 'fn', levelId: 1, view: 'foundation', type: 'window',
    offset: 8, width: 3, sillHeight: sill, headHeight: head }],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});

async function viewer(page) {
  page.__errors = [];
  page.on('pageerror', e => page.__errors.push(String(e)));
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

const pieces = (page, saved) => page.evaluate(saved => {
  const env = window.DraftHouseMesh.envFor ? window.DraftHouseMesh.envFor(saved) : null;
  return env;
}, saved);

test('the rule: the window keeps its piece in the concrete and cuts the main floor wall over it, and nothing else', async ({ page }) => {
  await viewer(page);
  const got = await page.evaluate(saved => {
    const built = window.DraftHouseMesh.build(saved);
    const glass = built.faces.filter(f => f.kind === 'glass');
    const box = f => ({ x0: Math.min(...f.pts.map(p => p.x)), x1: Math.max(...f.pts.map(p => p.x)),
      y0: Math.min(...f.pts.map(p => p.y)), y1: Math.max(...f.pts.map(p => p.y)),
      z0: Math.min(...f.pts.map(p => p.z)), z1: Math.max(...f.pts.map(p => p.z)) });
    return { glass: glass.map(box), windows: built.counts.windows, stack: {
      fdnTop: built.stack.foundation.wallTop, main: built.stack.floors.find(l => l.id === 3).floorTop } };
  }, drawing());
  // Two pieces of glass, both at x 6.5..9.5 on the back (z near 0): one in
  // the concrete up to its top, one in the main floor wall from its floor.
  const back = got.glass.filter(b => b.z1 < 1.5 && b.x0 > 6 && b.x1 < 10);
  expect(back.length).toBeGreaterThanOrEqual(2);
  const ys = back.map(b => [b.y0, b.y1]).sort((a, b) => a[0] - b[0]);
  expect(ys[0][1]).toBeLessThanOrEqual(got.stack.fdnTop + 0.01);
  expect(ys[ys.length - 1][0]).toBeGreaterThanOrEqual(got.stack.main - 0.01);
  expect(ys[ys.length - 1][1]).toBeGreaterThan(got.stack.main + 0.5);
  // The floor band between stays: no glass between the concrete's top and
  // the main floor.
  expect(back.some(b => b.y0 < got.stack.main - 0.2 && b.y1 > got.stack.fdnTop + 0.2)).toBe(false);
});

test('a window that stays in its wall cuts nothing above it, and a wall set well off the line is not cut', async ({ page }) => {
  await viewer(page);
  const count = saved => page.evaluate(saved => window.DraftHouseMesh.build(saved).faces
    .filter(f => f.kind === 'glass' && Math.max(...f.pts.map(p => p.y)) > 0.5).length, saved);
  expect(await count(drawing(3, 7 + 8 / 12))).toBe(0);
  // The main wall 2' inside the foundation line: too far to be the wall above.
  const off = drawing();
  off.walls = off.walls.map(w => (w.id === 'mn' ? { ...w, start: { ...w.start, z: 2 }, end: { ...w.end, z: 2 } } : w));
  expect(await count(off)).toBe(0);
  // Set off 3" (an offset wall): still the wall above.
  const near = drawing();
  near.walls = near.walls.map(w => (w.id === 'mn' ? { ...w, start: { ...w.start, z: 0.25 }, end: { ...w.end, z: 0.25 } } : w));
  expect(await count(near)).toBeGreaterThan(0);
});
