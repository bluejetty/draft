// WHAT A NEARER WALL HIDES ON A SECTION (jb, 2 Dec 2026, TIMBER S4).
//
// "the island is showing through the walls in the section and the door from
// staircase to the kitchen isn't showing on the section". Two faults:
//  - a fixture was shown whole or not at all, from one sight line through its
//    middle, and it was painted over the walls the cut slices;
//  - a door seen beyond the cut was drawn only in an OUTSIDE wall.
// Now a fixture or a door is looked at across its width, and only the
// stretches no nearer wall stands in front of are drawn, never over what the
// cut slices; and a door in a partition is drawn like any other.
const { test, expect } = require('@playwright/test');

const P = (x, z) => ({ x, y: 0, z });
const wall = (id, a, b, levelId, view, wallType) => ({ id, start: a, end: b, levelId, view,
  wallType: wallType || (view === 'foundation' ? 'concrete_8' : 'stud_2x6'), baseHeight: 0, topHeight: 8 });
const ring = (prefix, levelId, view) => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => wall(`${prefix}-${i}`, a, c[(i + 1) % 4], levelId, view));
};
// A 6 ft island centred at x = -14, its cabinet's back on z = -4 (one foot
// off its free host line at z = -3), seating side toward the cut.
const ISLAND = { id: 'isl', wallId: null, levelId: 3, view: 'plan', kind: 'island', layer: 'A-FIXT',
  host: { id: 'free:isl', start: P(-20, -3), end: P(-8, -3), wallType: 'stud_2x4', refLine: 'center', levelId: 3, view: 'plan' },
  offset: 6, width: 6, depth: 2, side: 1, standoff: 1 };
const FILE = ({ walls = [], doors = [], fixtures = [ISLAND] } = {}) => ({
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true }, { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation'), ...walls],
  fenestrations: doors,
  fixtures,
  lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [{ id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521,
    points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] }],
});
// Across the house at z = -12, looking toward the front wall (z = 0): u runs with x.
const CUT = { id: 9, name: 'S9', startPt: { x: -34, z: -12 }, endPt: { x: 4, z: -12 }, dirVec: { x: 0, z: -1 }, levelId: 3 };

const draw = (page, saved) => page.evaluate(({ s, cut }) => {
  const env = window.DraftCutViewEnv.buildCutViewEnv(s, s.levels);
  const canvas = document.createElement('canvas');
  canvas.width = 1600; canvas.height = 1000;
  const ctx = canvas.getContext('2d');
  window.DraftCutView.drawCutView(env, ctx, 1600, 1000, cut, { pxPerFt: 40 });
  const img = ctx.getImageData(0, 0, 1600, 1000).data;
  return {
    fixtures: JSON.parse(canvas.getAttribute('data-section-fixtures') || '[]'),
    doors: JSON.parse(canvas.getAttribute('data-section-doors-beyond') || '[]'),
    pixels: Array.from(img),
  };
}, { s: saved, cut: CUT });

// Pixel columns, on any row, where two drawings differ.
const differ = (a, b) => {
  const cols = new Set();
  for (let i = 0; i < a.length; i += 4) {
    if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) cols.add((i / 4) % 1600);
  }
  return cols;
};

test.beforeEach(async ({ page }) => {
  await page.goto('/MODEL.html');
  await page.waitForFunction(() => window.DraftCutView && window.DraftCutViewEnv && window.DraftFixtureGeometry);
});

test('an island half behind a partition is drawn only where it is seen', async ({ page }) => {
  const whole = (await draw(page, FILE())).fixtures.find(f => f.id === 'isl');
  expect(whole, 'nothing in front: drawn').toBeTruthy();
  expect(whole.spans.length).toBe(1);
  const [lo, hi] = whole.spans[0];
  // The counter, overhangs and all: a little over its 6 ft cabinet.
  expect(hi - lo).toBeGreaterThan(6);
  expect(hi - lo).toBeLessThan(6.5);
  // A partition at z = -8 from x = -14 to x = -2, between the cut and the
  // island's right half: its middle is behind the partition's end. What is
  // left is the counter's other end to x = -14, about 3 ft.
  const half = (await draw(page, FILE({ walls: [wall('p', P(-14, -8), P(-2, -8), 3, 'plan', 'stud_2x4')] })))
    .fixtures.find(f => f.id === 'isl');
  expect(half.spans.length).toBe(1);
  const [a, b] = half.spans[0];
  expect(Math.abs(a - lo) < 1e-3 || Math.abs(b - hi) < 1e-3).toBe(true);
  expect(b - a).toBeGreaterThan(2.8);
  expect(b - a).toBeLessThan(3.3);
  // Wholly behind it: not drawn.
  const none = (await draw(page, FILE({ walls: [wall('p', P(-20, -8), P(-2, -8), 3, 'plan', 'stud_2x4')] })))
    .fixtures.find(f => f.id === 'isl');
  expect(none).toBeUndefined();
});

test('an island beyond a wall the cut slices is not painted over that wall', async ({ page }) => {
  // A 2x4 partition running from the cut toward the island, cut at x = -14.
  const cross = wall('c', P(-14, -16), P(-14, -7), 3, 'plan', 'stud_2x4');
  const bare = await draw(page, FILE({ fixtures: [] }));
  const walled = await draw(page, FILE({ walls: [cross], fixtures: [] }));
  const both = await draw(page, FILE({ walls: [cross] }));
  const wallCols = differ(bare.pixels, walled.pixels);
  const islandCols = differ(walled.pixels, both.pixels);
  expect(wallCols.size).toBeGreaterThan(0);
  expect(islandCols.size).toBeGreaterThan(0);
  // Inside the wall's band (its antialiased edge pixels aside), nothing of the island.
  const inside = [...wallCols].filter(c => wallCols.has(c - 2) && wallCols.has(c + 2));
  expect(inside.length).toBeGreaterThan(3);
  expect(inside.filter(c => islandCols.has(c))).toEqual([]);
});

test('a door in a partition facing the cut is drawn, and hidden by a nearer partition', async ({ page }) => {
  // A 2x4 partition at z = -2 from x = -28 to x = -22 with a door in it,
  // well clear of the island.
  const part = wall('q', P(-28, -2), P(-22, -2), 3, 'plan', 'stud_2x4');
  const door = { id: 'dq', wallId: 'q', levelId: 3, view: 'plan', type: 'door', offset: 3, width: 2.5,
    sillHeight: 0, headHeight: 6 + 8 / 12, doorType: 'int', doorStyle: 'single' };
  const seen = (await draw(page, FILE({ walls: [part], doors: [door], fixtures: [] }))).doors;
  expect(seen.map(d => d.id)).toEqual(['dq']);
  expect(Math.abs(seen[0].hi - seen[0].lo)).toBeCloseTo(2.5, 3);
  const front = wall('n', P(-29, -6), P(-21, -6), 3, 'plan', 'stud_2x4');
  const hidden = (await draw(page, FILE({ walls: [part, front], doors: [door], fixtures: [] }))).doors;
  expect(hidden).toEqual([]);
});

// A PANTRY INSIDE A CLOSET (jb, 5 Dec 2026, TIMBER S2: "the shelf should be
// in the closet (and we won't see it)"). The closet's near wall was drawn on
// its INSIDE face, its studs toward the cut, and the pantry's end stood on
// that drawn line: the sight test took a wall to be only its drawn line, so
// nothing stood between and the shelf was drawn in the open. A wall hides
// with its whole thickness.
test('a pantry behind a closet wall drawn on its inside face is hidden', async ({ page }) => {
  // The pantry hangs on a wall running away from the cut (x = -14, z = -2 to
  // -6), its run reaching the closet's near wall at z = -6.
  const host = wall('host', P(-14, -2), P(-14, -6), 3, 'plan', 'stud_2x4');
  const PANTRY = { id: 'pan', wallId: 'host', levelId: 3, view: 'plan', kind: 'pantryshelf', layer: 'A-FIXT',
    offset: 2, width: 4, depth: 1, side: -1 };
  // The closet's near wall, on z = -6, drawn on its inside face: 'right'
  // puts its 2x4 on the cut side of the line (z -6.3 to -6).
  const near = { ...wall('closet', P(-17, -6), P(-14, -6), 3, 'plan', 'stud_2x4'), refLine: 'right' };
  const seen = async walls => (await draw(page, FILE({ walls, fixtures: [PANTRY] }))).fixtures.find(f => f.id === 'pan');
  expect(await seen([host]), 'no closet wall: the pantry shows end-on').toBeTruthy();
  expect(await seen([host, near]), 'the closet wall\'s studs stand between: hidden').toBeFalsy();
});

// AND A WALL SEEN DOWN ITS LENGTH (jb, 6 Dec 2026, TIMBER S4: "a few inches
// of the side of a cabinet poking through where it shouldn't"). The sight
// line from the corner cabinet's end ran between the two faces of a closet
// wall pointing at the cut and crossed neither; the wall's ends hide too.
test('a cabinet end behind a wall seen end-on is hidden', async ({ page }) => {
  const host = wall('host', P(-20, -4), P(-14, -4), 3, 'plan', 'stud_2x4');
  // A 2 ft cabinet facing the cut on a wall at z = -4, its end at x = -14 ...
  const CAB = { id: 'cab', wallId: 'host', levelId: 3, view: 'plan', kind: 'cabinet', layer: 'A-FIXT',
    offset: 5, width: 2, depth: 2, side: -1 };
  const seen = async walls => (await draw(page, FILE({ walls, fixtures: [CAB] }))).fixtures.find(f => f.id === 'cab');
  const open = await seen([host]);
  expect(open, 'nothing in front: drawn').toBeTruthy();
  // ... and a 2x4 between, running toward the cut, whose line is x = -14.2,
  // its studs from x = -14.2 to -13.9: the cabinet's last 2" stand behind it.
  const side = { ...wall('side', P(-14.2, -7), P(-14.2, -10), 3, 'plan', 'stud_2x4'), refLine: 'left' };
  const behind = await seen([host, side]);
  expect(behind, 'the rest of the cabinet still shows').toBeTruthy();
  const across = f => f.spans.reduce((n, [lo, hi]) => n + hi - lo, 0);
  expect((across(open) - across(behind)) * 12, 'the 2" behind the wall are not drawn').toBeCloseTo(2.25, 1);
});
