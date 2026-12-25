// A SUITE'S PIECE ON ITS OUTSIDE WALL STAYS WHEN THE SHELL TAKES THE WALL (jb,
// 24 Dec 2026: "the sink isn't showing" -- the care room's vanity, on the wall
// that lined up with the shell's, went with the wall).
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const P = (x, z) => ({ x, y: 0, z });
const LEVELS = [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 }, { id: 3, name: 'MAIN FL', elev: 0 }];
const W = (id, a, b, type = 'stud_2x4') => ({ id, start: P(...a), end: P(...b), levelId: 3, view: 'plan', wallType: type,
  refLine: 'center', baseHeight: 0, topHeight: 8 });
const FX = (id, kind, wallId, offset, width, side, depth = 2) => ({ id, wallId, levelId: 3, view: 'plan', kind, layer: 'A-FIXT', offset, width, depth, side });
const EMPTY = { version: 1, board: 'drafting', levels: LEVELS, lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [] };
// The room: its east wall is the shell's, the other three its own.
const SUITE = { ...EMPTY, suiteKind: 'residential',
  walls: [W('e', [10, 0], [10, 8], 'stud_2x6'), W('n', [0, 0], [10, 0]), W('w', [0, 0], [0, 8]), W('s', [0, 8], [10, 8])],
  fixtures: [FX('van', 'vanity', 'e', 4, 5, 1), FX('cab', 'cabinet', 'w', 4, 3, -1)] };
const holo = (over = {}) => ({ id: 'h1', name: 'CARE', mode: 'suite', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, source: SUITE, ...over });
const shell = holograms => ({ ...EMPTY, activeLevelIdx: 2, holograms,
  walls: [W('se', [10, -20], [10, 30], 'stud_2x6'), W('sw', [-30, -20], [-30, 30], 'stud_2x6'), W('sn', [-30, -20], [10, -20], 'stud_2x6'), W('ss', [-30, 30], [10, 30], 'stud_2x6')] });

// What the plan's fixture painter is handed, by id.
async function painted(page, drawing) {
  page.__errors = [];
  page.on('pageerror', e => page.__errors.push(String(e)));
  await h.openEditor(page, { drawing, bucket: 'model-drawing', url: '/MODEL.html?level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  return page.evaluate(() => {
    const H = window.DraftHologram;
    const c = document.createElement('canvas'); c.width = 900; c.height = 900;
    const ctx = c.getContext('2d');
    const toS = p => ({ x: 450 + p.x * 20, y: 200 + p.z * 20 });
    H.paint(ctx, toS, drawing, 3, { view: 'plan', paperColor: '#ffffff' });
    // Dark ink inside a box in feet: the vanity's front edge is 2 ft off the wall.
    const ink = (x0, z0, x1, z1) => {
      const a = toS({ x: x0, z: z0 }), b = toS({ x: x1, z: z1 });
      const d = ctx.getImageData(a.x, a.y, b.x - a.x, b.y - a.y).data;
      let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 60 && d[i] + d[i + 1] + d[i + 2] < 600) n += 1;
      return n;
    };
    return { vanity: ink(7.4, 2, 9.6, 6), cabinet: ink(0.4, 2.6, 2.6, 5.4), wall: ink(9.7, 7.0, 10.3, 7.4) };
  });
}
test.afterEach(({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

test('the vanity on the wall the shell took is drawn, and the wall is not', async ({ page }) => {
  const got = await painted(page, shell([holo()]));
  expect(got.wall, 'the shell draws that wall').toBe(0);
  expect(got.cabinet).toBeGreaterThan(40);
  expect(got.vanity, 'the sink still shows').toBeGreaterThan(40);
});

test('off the shell its own wall and vanity are drawn as ever', async ({ page }) => {
  const s = shell([holo()]);
  s.walls = s.walls.map(w => (w.id === 'se' ? W('se', [14, -20], [14, 30], 'stud_2x6') : w));
  const got = await painted(page, s);
  expect(got.wall).toBeGreaterThan(5);
  expect(got.vanity).toBeGreaterThan(40);
});

test('and inside a phase brought into another drawing', async ({ page }) => {
  const phase = { ...shell([holo()]) };
  const got = await painted(page, { ...EMPTY, activeLevelIdx: 2, walls: [W('far', [-60, 60], [-50, 60])],
    holograms: [{ id: 'p', name: 'PHASE', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, source: phase }] });
  expect(got.cabinet).toBeGreaterThan(40);
  expect(got.vanity).toBeGreaterThan(40);
});
