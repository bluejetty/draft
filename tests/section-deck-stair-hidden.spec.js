// A DECK STAIR BEHIND THE HOUSE (jb, 2 Dec 2026, TIMBER S2).
//
// "the back deck stairs are showing in the section". A deck stair wholly
// past the cut was drawn as seen wherever the cut sliced nothing, so a stair
// out the far side of the house showed through its walls. Now it shows only
// where no wall of the house -- storey or foundation, each over its own
// height -- stands between it and the cut.
const { test, expect } = require('@playwright/test');

const P = (x, z) => ({ x, y: 0, z });
const wall = (id, a, b, levelId, view) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8 });
const ring = (prefix, levelId, view) => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => wall(`${prefix}-${i}`, a, c[(i + 1) % 4], levelId, view));
};
const FILE = {
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true }, { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation')],
  fenestrations: [], fixtures: [], lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [
    { id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521,
      points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] },
    // Off the +x end, 8 ft out, 12 ft wide; its stair goes on out +x.
    { id: 'deck-e', levelId: 3, view: 'floor', structure: 'floor', deck: true, thickness: 10 / 12,
      points: [P(0, -16), P(8, -16), P(8, -4), P(0, -4)] },
  ],
  deckStairs: [{ id: 'deckstair-1', levelId: 3, deckId: 'deck-e', start: { x: 8, z: -10 }, dir: { x: 1, z: 0 }, widthIn: 42 }],
};

const seen = (page, cut) => page.evaluate(({ s, cut }) => {
  const env = window.DraftCutViewEnv.buildCutViewEnv(s, s.levels);
  const canvas = document.createElement('canvas');
  canvas.width = 1600; canvas.height = 1000;
  window.DraftCutView.drawCutView(env, canvas.getContext('2d'), 1600, 1000, cut, { pxPerFt: 40 });
  return JSON.parse(canvas.getAttribute('data-section-deck-stairs') || 'null');
}, { s: FILE, cut });

test.beforeEach(async ({ page }) => {
  await page.goto('/MODEL.html');
  await page.waitForFunction(() => window.DraftCutView && window.DraftCutViewEnv);
});

test('a deck stair out the far side of the house is hidden by its walls', async ({ page }) => {
  // Across the house at x = -15, looking +x: the stair is past the x = 0 walls.
  const got = await seen(page, { id: 2, name: 'S2', startPt: { x: -15, z: 4 }, endPt: { x: -15, z: -24 }, dirVec: { x: -1, z: 0 }, levelId: 3 });
  expect(got, 'the section drew its deck stairs').not.toBeNull();
  expect(got.find(s => s.id === 'deckstair-1')).toBeUndefined();
});

test('the same stair seen from out past the house end still shows', async ({ page }) => {
  // Along the house at z = -2, looking back: the stair stands off the end
  // of the house, nothing between it and the line.
  const got = await seen(page, { id: 3, name: 'S3', startPt: { x: -34, z: -2 }, endPt: { x: 20, z: -2 }, dirVec: { x: 0, z: 1 }, levelId: 3 });
  const st = got.find(s => s.id === 'deckstair-1');
  expect(st).toBeTruthy();
  expect(st.seen).toBeGreaterThan(3);
});
