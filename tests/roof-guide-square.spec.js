// A CORNER A HAIR OFF SQUARE IS SQUARE (jb, 2 Dec 2026). TIMBERHOUSE's lower
// porch roof -- a shed, one eave and the rest gables -- had two corners an
// eighth of an inch off the line their neighbours stand on. The eave swept
// up to a gable leaning a degree, the corner between them shot off along it,
// and the roof's dashed guide ran a hundred feet up the SITE PLAN through
// three lots, where nothing could pick or delete it. geometry-2d
// squareRoofRing squares the ring for the trace; the stored roof is not
// touched.
const { test, expect } = require('@playwright/test');

// jb's roof-633, as saved.
const PORCH = {
  id: 'roof-633', levelId: 7, sourceLevelId: 3, drawnOn: 5, pitch: 6, fascia: 5.5, overhang: 0,
  edges: ['gable', 'gable', 'gable', 'gable', 'eave', 'gable', 'gable', 'gable'],
  edgeOverhang: [0, 0, 0, 0, 0, 0, 0, 0],
  points: [
    { x: -39.5, y: 18, z: -18.496047921139507 }, { x: -39.5, y: 18, z: -7.5 },
    { x: -41.5, y: 18, z: -7.5 }, { x: -41.4989637865053, y: 18, z: -6.958333 },
    { x: -45.5, y: 18, z: -6.958333 }, { x: -45.5, y: 18, z: -19.041667 },
    { x: -41.489400360037735, y: 18, z: -19.041667 }, { x: -41.5, y: 18, z: -18.496184 },
  ],
};

test.beforeEach(async ({ page }) => {
  await page.goto('/robots.txt');
  await page.addScriptTag({ url: '/geometry-2d.js' });
  await page.waitForFunction(() => !!window.DraftGeometry2D);
});

test('a shed roof a hair off square draws no guide out past its own edges', async ({ page }) => {
  const out = await page.evaluate(roof => {
    const G = window.DraftGeometry2D;
    const xs = roof.points.map(p => p.x), zs = roof.points.map(p => p.z);
    const box = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    const arcs = G.roofSkeleton(roof);
    const outside = arcs.filter(a => [a.a, a.b].some(p => p.x < box.x0 - 0.05 || p.x > box.x1 + 0.05
      || p.z < box.z0 - 0.05 || p.z > box.z1 + 0.05));
    const faces = G.roofFaces(roof, arcs);
    return { arcs: arcs.length, outside: outside.length, faces: faces.length,
      area: faces.reduce((s, f) => s + f.area, 0), stored: roof.points[6].x };
  }, PORCH);
  // One slope, no ridge or hip to draw -- and nothing anywhere off the roof.
  expect(out.outside).toBe(0);
  expect(out.arcs).toBe(0);
  // The plane itself is the same one plane it always was.
  expect(out.faces).toBe(1);
  expect(out.area).toBeCloseTo(70.3, 1);
  // The roof as drawn is left alone.
  expect(out.stored).toBeCloseTo(-41.489400360037735, 9);
});

test('squaring moves corners only within a quarter inch, and a square ring not at all', async ({ page }) => {
  const out = await page.evaluate(roof => {
    const G = window.DraftGeometry2D;
    const sq = G.squareRoofRing(roof);
    const moved = sq.points.map((p, i) => Math.hypot(p.x - roof.points[i].x, p.z - roof.points[i].z));
    const square = { points: [{ x: 0, z: 0 }, { x: 30, z: 0 }, { x: 30, z: 0.5 }, { x: 0, z: 0.5 }], edges: ['eave', 'gable', 'eave', 'gable'] };
    return { max: Math.max(...moved), xs: [...new Set(sq.points.map(p => p.x))].sort((a, b) => a - b),
      again: G.squareRoofRing(sq), untouched: G.squareRoofRing(square) };
  }, PORCH);
  expect(out.max).toBeLessThan(1 / 48);
  expect(out.xs).toEqual([-45.5, -41.5, -39.5]);
  // Squared once is squared: a second pass finds nothing to do.
  expect(out.again).toBeNull();
  expect(out.untouched).toBeNull();
});

test('a gable roof a hair off square keeps its ridge, inside the roof', async ({ page }) => {
  const out = await page.evaluate(() => {
    const G = window.DraftGeometry2D;
    const roof = { pitch: 6, edges: ['eave', 'gable', 'eave', 'gable'],
      points: [{ x: 0, z: 0 }, { x: 40, z: 0 }, { x: 40.01, z: 24 }, { x: 0, z: 24 }] };
    return G.roofSkeleton(roof).map(a => ({ a: a.a, b: a.b }));
  });
  expect(out.length).toBe(1);
  const [arc] = out;
  expect(arc.a.z).toBeCloseTo(12, 3);
  expect(arc.b.z).toBeCloseTo(12, 3);
  expect(Math.min(arc.a.x, arc.b.x)).toBeGreaterThanOrEqual(-0.01);
  expect(Math.max(arc.a.x, arc.b.x)).toBeLessThanOrEqual(40.02);
});
