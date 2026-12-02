// A WALL SEEN BEYOND THE CUT (jb, 2 Dec 2026, TIMBER S4).
//
// "the deck, and stub walls and roof in the distance don't show". A section
// drew only the walls it slices. Now every wall past the cut that the cut
// does not slice is drawn as seen -- floor to its top, light line -- where
// no nearer wall of its storey stands in front of it.
const { test, expect } = require('@playwright/test');

const P = (x, z) => ({ x, y: 0, z });
const wall = (id, a, b, levelId, view, more = {}) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'center', ...more });
const ring = (prefix, levelId, view) => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => wall(`${prefix}-${i}`, a, c[(i + 1) % 4], levelId, view));
};
const FILE = (extra = []) => ({
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true }, { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation'), ...extra],
  fenestrations: [], fixtures: [],
  lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [{ id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521,
    points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] }],
});
// Across the house at z = -12, looking toward the front wall (z = 0).
const CUT = { id: 9, name: 'S9', startPt: { x: -34, z: -12 }, endPt: { x: 4, z: -12 }, dirVec: { x: 0, z: -1 }, levelId: 3 };

const seen = (page, saved) => page.evaluate(({ s, cut }) => {
  const env = window.DraftCutViewEnv.buildCutViewEnv(s, s.levels);
  const canvas = document.createElement('canvas');
  canvas.width = 1600; canvas.height = 1000;
  window.DraftCutView.drawCutView(env, canvas.getContext('2d'), 1600, 1000, cut, { pxPerFt: 40 });
  return JSON.parse(canvas.getAttribute('data-section-walls-beyond') || 'null');
}, { s: saved, cut: CUT });

test.beforeEach(async ({ page }) => {
  await page.goto('/MODEL.html');
  await page.waitForFunction(() => window.DraftCutView && window.DraftCutViewEnv);
});

test('the front wall the section looks at is drawn as seen; walls the cut slices are not', async ({ page }) => {
  const got = await seen(page, FILE());
  const ids = got.map(w => w.id).sort();
  expect(ids).toContain('m-0');
  // m-1 and m-3 run through the cut; m-2 is behind the viewer.
  expect(ids).not.toContain('m-1');
  expect(ids).not.toContain('m-2');
  expect(ids).not.toContain('m-3');
});

test('a partition hides what it stands in front of; a stub wall stands at its own height', async ({ page }) => {
  // A partition at z = -6 from x = -20 to x = -10, a 4 ft stub further on at z = -3.
  const part = wall('p', P(-20, -6), P(-10, -6), 3, 'plan', { wallType: 'stud_2x4' });
  const stub = wall('s', P(-18, -3), P(-12, -3), 3, 'plan', { wallType: 'stud_2x4', topHeight: 4 });
  const stubFree = wall('t', P(-8, -3), P(-4, -3), 3, 'plan', { wallType: 'stud_2x4', topHeight: 4 });
  const got = await seen(page, FILE([part, stub, stubFree]));
  const ids = got.map(w => w.id);
  expect(ids).toContain('p');
  expect(ids, 'the stub wholly behind the partition').not.toContain('s');
  const t = got.find(w => w.id === 't');
  expect(t.top - t.bottom).toBeCloseTo(4, 3);
  // The front wall shows only where the partition does not stand before it.
  const front = got.find(w => w.id === 'm-0');
  expect(front.spans.length, 'split around the partition').toBeGreaterThan(1);
  const hidden = (front.hi - front.lo) - front.spans.reduce((n, [lo, hi]) => n + hi - lo, 0);
  expect(hidden).toBeGreaterThan(9.5);
  expect(hidden).toBeLessThan(10.6);
});

// THE DECK AND THE ROOF IN THE DISTANCE (same message): a deck the line
// never reaches, out past the end of the house, and a lean-to roof over it.
const attr = (page, saved, name) => page.evaluate(({ s, cut, name }) => {
  const env = window.DraftCutViewEnv.buildCutViewEnv(s, s.levels);
  const canvas = document.createElement('canvas');
  canvas.width = 1600; canvas.height = 1000;
  window.DraftCutView.drawCutView(env, canvas.getContext('2d'), 1600, 1000, cut, { pxPerFt: 40 });
  return JSON.parse(canvas.getAttribute(name) || 'null');
}, { s: saved, cut: CUT, name });

test('a deck and a roof wholly past the cut are drawn as seen; behind the house wall they are not', async ({ page }) => {
  const side = { id: 'deckS', levelId: 3, view: 'floor', structure: 'floor', deck: true,
    points: [P(0, -2), P(8, -2), P(8, -10), P(0, -10)] };
  const front = { id: 'deckF', levelId: 3, view: 'floor', structure: 'floor', deck: true,
    points: [P(-20, 0), P(-10, 0), P(-10, 6), P(-20, 6)] };
  const roof = { id: 'lean', levelId: 7, points: [P(0, -2), P(8, -2), P(8, -10), P(0, -10)],
    edges: ['gable', 'eave', 'gable', 'joint'], overhang: 0, edgeOverhang: [0, 0, 0, 0], pitch: 4, fascia: 5.5 };
  const saved = { ...FILE(), roofs: [roof] };
  saved.floors = [...saved.floors, side, front];
  const decks = await attr(page, saved, 'data-section-decks-beyond');
  expect(decks.map(d => d.id)).toEqual(['deckS']);
  const d = decks[0];
  expect(d.hi - d.lo).toBeCloseTo(8, 3);
  const roofs = await attr(page, saved, 'data-section-roofs-beyond');
  expect(roofs.map(r => r.id)).toEqual(['lean']);
});
