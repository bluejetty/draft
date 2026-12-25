// A SUITE'S WINDOW GOES INTO THE SHELL'S WALL WHERE THE TWO LINE UP, EVEN IF
// THE REST OF ITS WALL RUNS PAST THE SHELL'S (jb, 24 Dec 2026: "the window isn't
// going into the EXT wall - can we allow the window to punch a hole in the wall
// if it is in appropriate location even if another part of the wall isn't in
// proper location" -- his care room, its washroom past the shell's corner).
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
const FEN = (id, wallId, offset, width, type = 'window') => ({ id, wallId, levelId: 3, view: 'plan', type, offset, width, height: 4, sill: 3 });
// 16 ft of outside wall: the bedroom's window at 4, the washroom from 10 on.
const suite = (fens, over = {}) => ({ ...EMPTY, suiteKind: 'residential',
  walls: [W('e', [10, 0], [10, 16], 'stud_2x6'), W('n', [0, 0], [10, 0]), W('w', [0, 0], [0, 16]), W('s', [0, 16], [10, 16]), W('p', [0, 10], [10, 10])],
  fenestrations: fens, fixtures: [FX('van', 'vanity', 'e', 13, 5, 1), FX('wc', 'toilet', 's', 2, 2, -1), FX('cab', 'cabinet', 'e', 8, 2, 1)], ...over });
const holo = (source, over = {}) => ({ id: 'h1', name: 'CARE', mode: 'suite', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, source, ...over });
// The shell's outside wall stops at z = `end`, and turns the corner east.
const shell = (holograms, end = 10, flip = false) => ({ ...EMPTY, activeLevelIdx: 2, holograms,
  walls: [flip ? W('se', [10, end], [10, -30], 'stud_2x6') : W('se', [10, -30], [10, end], 'stud_2x6'), W('turn', [10, end], [40, end], 'stud_2x6')] });

async function look(page, drawing) {
  page.__errors = [];
  page.on('pageerror', e => page.__errors.push(String(e)));
  await h.openEditor(page, { drawing, bucket: 'model-drawing', url: '/MODEL.html?level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  return page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 900;
    const ctx = c.getContext('2d');
    const toS = p => ({ x: 450 + p.x * 20, y: 200 + p.z * 20 });
    window.DraftHologram.paint(ctx, toS, drawing, 3, { view: 'plan', paperColor: '#ffffff' });
    const ink = (x0, z0, x1, z1) => {
      const a = toS({ x: x0, z: z0 }), b = toS({ x: x1, z: z1 });
      const d = ctx.getImageData(a.x, a.y, b.x - a.x, b.y - a.y).data;
      let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 60 && d[i] + d[i + 1] + d[i + 2] < 600) n += 1;
      return n;
    };
    return { cut: window.DraftHologram.hostOpenings(drawing).map(o => [o.id, o.wallId, Math.round(o.offset * 1000) / 1000]),
      on: ink(10.1, 1, 10.4, 7), past: ink(10.1, 11, 10.4, 15), vanity: ink(7.6, 11, 9.5, 15), cabinet: ink(7.6, 7.2, 9.5, 8.8),
      tile: ink(3.2, 10.5, 7, 15.5) };
  });
}
test.afterEach(({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

test('the bedroom window is cut in the shell wall; the washroom past it keeps the suite\'s wall, sink and tile', async ({ page }) => {
  const got = await look(page, shell([holo(suite([FEN('win', 'e', 4, 5)]))]));
  expect(got.cut).toEqual([['h1:win', 'se', 34]]);
  expect(got.on, 'the shared stretch is the shell\'s to draw').toBe(0);
  expect(got.past, 'the rest is the suite\'s wall').toBeGreaterThan(50);
  expect(got.vanity).toBeGreaterThan(40);
  expect(got.cabinet, 'a piece on the shared stretch still shows').toBeGreaterThan(20);
  const alone = await page.evaluate(() => { drawing.walls = []; return window.DraftHologram.hostOpenings(drawing).length; });
  expect(alone).toBe(0);
});

test('the washroom is tiled as it is off the shell', async ({ page }) => {
  const s = suite([FEN('win', 'e', 4, 5)]);
  const on = await look(page, shell([holo(s)]));
  const off = await look(page, { ...shell([holo(s)]), walls: [W('far', [80, 0], [80, 9])] });
  expect(off.tile).toBeGreaterThan(50);
  expect(on.tile).toBe(off.tile);
});

test('the shell wall drawn the other way, and a window in the washroom part staying the suite\'s', async ({ page }) => {
  const got = await look(page, shell([holo(suite([FEN('win', 'e', 4, 5), FEN('wc', 'e', 13, 2)]))], 10, true));
  expect(got.cut).toEqual([['h1:win', 'se', 6]]);
  expect(got.past).toBeGreaterThan(50);
});

test('a window across the shell wall\'s end stays whole on the suite\'s wall', async ({ page }) => {
  const got = await look(page, shell([holo(suite([FEN('win', 'e', 4, 5), FEN('mid', 'e', 10, 2)]))]));
  expect(got.cut.map(c => c[0])).toEqual(['h1:win']);
  expect(got.past).toBeGreaterThan(50);
});

test('two shell walls end to end: each takes its own windows', async ({ page }) => {
  const s = shell([holo(suite([FEN('win', 'e', 4, 5), FEN('two', 'e', 12, 2)]))], 8);
  s.walls.push(W('se2', [10, 8], [10, 16], 'stud_2x6'));
  const got = await look(page, s);
  expect(got.cut).toEqual([['h1:win', 'se', 34], ['h1:two', 'se2', 4]]);
  expect(got.past).toBe(0);
});
