// A BALCONY IS OUTDOORS (jb, 2 Jan 2027, off the Fallingwater model): a
// balcony walled in with low walls closed a loop, so the 3D took it for a
// room -- the house wall behind it wore drywall, and a white ceiling stood in
// the air over it. viewer/house-mesh.js openToTheSky, and the FLAT ceiling.
const { test, expect } = require('@playwright/test');

const P = (x, z) => ({ x, y: 0, z });
const box = (x0, z0, x1, z1) => [P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)];
const wall = (id, a, b, levelId, topHeight = 97.125 / 12) => ({ id, start: a, end: b, levelId, view: 'plan',
  wallType: 'stud_2x6', baseHeight: 0, topHeight });
const ring = (pre, pts, levelId, top) => pts.map((a, i) => wall(`${pre}${i}`, a, pts[(i + 1) % pts.length], levelId, top));
const HOUSE = box(0, 0, 30, 20);
const roofOver = pts => ({ id: 'r1', levelId: 7, sourceLevelId: 5, pitch: 4, overhang: 0, points: pts, edges: ['eave', 'gable', 'eave', 'gable'] });
// No wall has a finish of its own: a wall between two rooms is drywall on both
// faces, and an outside one wears the house's finish.
// A 30 x 20 two storey, its 2nd floor run 10 ft out past the front (z 20 to
// 30) as a balcony with 3'-6" walls round it.
const house = ({ roof = HOUSE, low = 3.5, balcony = true } = {}) => ({ version: 1,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 }, { id: 5, name: '2ND FL', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -9 }],
  walls: [...ring('m', HOUSE, 3), ...ring('u', HOUSE, 5),
    ...(balcony ? [wall('b0', P(30, 20), P(30, 30), 5, low), wall('b1', P(30, 30), P(0, 30), 5, low), wall('b2', P(0, 30), P(0, 20), 5, low)] : [])],
  floors: [{ id: 'f3', levelId: 3, view: 'floor', structure: 'floor', thickness: 1, points: HOUSE },
    { id: 'f5', levelId: 5, view: 'floor', structure: 'floor', thickness: 1, points: box(0, 0, 30, balcony ? 30 : 20) }],
  roofs: roof ? [roofOver(roof)] : [] });

// The L5 ceiling's area (the house is 600 sq ft, the balcony 300), and the colours
// on the balcony side of the house wall behind it (z = 20).
const look = async (page, drawing) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  return page.evaluate(d => {
    const M = window.DraftHouseMesh, faces = M.build(d).faces;
    const area = list => list.reduce((s, f) => {
      let a = 0;
      f.pts.forEach((q, i) => { const n = f.pts[(i + 1) % f.pts.length]; a += q.x * n.z - n.x * q.z; });
      return s + Math.abs(a) / 2;
    }, 0);
    const ceil = faces.filter(f => f.kind === 'ceiling' && f.group === 'L5');
    const wallFaces = faces.filter(f => f.kind === 'wall' && f.group === 'L5' && M.normalOf(f.pts).z > 0.99
      && f.pts.every(q => q.z > 19.9 && q.z < 20.6));
    const dry = M.COLOURS.drywall.join();
    return { area: Math.round(area(ceil)),
      faces: wallFaces.length, drywall: wallFaces.some(f => f.colour.join() === dry) };
  }, drawing);
};

test('an open balcony: no ceiling over it, and the house wall behind it keeps its finish', async ({ page }) => {
  const r = await look(page, house());
  expect(r.area).toBeGreaterThan(560);
  expect(r.area).toBeLessThan(605);
  expect(r.faces).toBeGreaterThan(0);
  expect(r.drywall).toBe(false);
});

test('the same walls under the roof, or at full height, are a room', async ({ page }) => {
  const roofed = await look(page, house({ roof: box(0, 0, 30, 30) }));
  expect(roofed.area).toBeGreaterThan(860);
  expect(roofed.drywall).toBe(true);
  const high = await look(page, house({ low: 97.125 / 12 }));
  expect(high.area).toBeGreaterThan(860);
  expect(high.drywall).toBe(true);
  // A roof a few feet over the edge does not make a room of it.
  const eave = await look(page, house({ roof: box(0, 0, 30, 23) }));
  expect(eave.drywall).toBe(false);
});

test('a knee-wall storey keeps its rooms, under its roof and before it has one', async ({ page }) => {
  for (const roof of [HOUSE, null]) {
    const d = house({ balcony: false, roof });
    d.walls.forEach(w => { if (w.levelId === 5) w.topHeight = 4; });
    const r = await page.goto('/viewer/index.html?painter=plain').then(() => page.waitForSelector('body[data-ready="1"]'))
      .then(() => page.evaluate(x => {
        const M = window.DraftHouseMesh, dry = M.COLOURS.drywall.join();
        const f = M.build(x).faces;
        return { dry: f.some(k => k.kind === 'wall' && k.group === 'L5' && k.colour.join() === dry), ceil: f.some(k => k.kind === 'ceiling' && k.group === 'L5') };
      }, d));
    expect(r).toEqual({ dry: true, ceil: true });
  }
});

test('a slab with no walls and no roof over it has no ceiling in the air', async ({ page }) => {
  const d = house({ balcony: false, roof: null });
  d.walls = d.walls.filter(w => w.levelId === 3);
  const r = await look(page, d);
  expect(r.area).toBe(0);
});
