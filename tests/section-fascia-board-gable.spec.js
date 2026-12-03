// THE FASCIA AS A 3/4" x 5 1/2" BOARD, AND THE GABLE END TIDIED (jb, 3 Dec
// 2026, TIMBER S4).
//
// "for sections can we make the fascia board a 1/6" -- "sounds good 3/4"
// fascia": every roof edge on a section hangs a board 3/4" thick, the roof's
// own fascia deep. "gable wall i made a mark for an extra horizontal line we
// should cut": the bottom chord's upper line ran on through the gable wall
// that climbs to the roof and out across the rake; it now stops at the
// wall's inside face. "the background of the gable wall lets make it a little
// darker": the rake's underside between the wall and the board, seen beyond,
// takes a light tone.
const { test, expect } = require('@playwright/test');

const P = (x, z) => ({ x, y: 0, z });
const wall = (id, a, b, levelId, view) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8 });
const ring = (prefix, levelId, view) => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => wall(`${prefix}-${i}`, a, c[(i + 1) % 4], levelId, view));
};
const ROOF = { id: 'r', levelId: 7, points: [P(0.5, 0.5), P(-30.5, 0.5), P(-30.5, -20.5), P(0.5, -20.5)],
  edges: ['eave', 'gable', 'eave', 'gable'], overhang: 0.5, edgeOverhang: [0.5, 0.5, 0.5, 0.5], pitch: 8, fascia: 5.5 };
const FILE = (roof = ROOF) => ({
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true }, { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation')],
  fenestrations: [], fixtures: [],
  lines: [], outlines: [], groups: [], roofs: [roof], dimensions: [], cuts: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [{ id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521,
    points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] }],
});
const WITH_RIDGE = { id: 9, name: 'S9', startPt: { x: -34, z: -7 }, endPt: { x: 4, z: -7 }, dirVec: { x: 0, z: -1 }, levelId: 3 };
const ACROSS = { id: 9, name: 'S9', startPt: { x: -12, z: 4 }, endPt: { x: -12, z: -24 }, dirVec: { x: 1, z: 0 }, levelId: 3 };

const draw = (page, saved, cut) => page.evaluate(({ s, cut }) => {
  const env = window.DraftCutViewEnv.buildCutViewEnv(s, s.levels);
  const canvas = document.createElement('canvas');
  canvas.width = 1600; canvas.height = 1000;
  window.DraftCutView.drawCutView(env, canvas.getContext('2d'), 1600, 1000, cut, { pxPerFt: 40 });
  const read = name => JSON.parse(canvas.getAttribute(`data-section-${name}`) || 'null');
  return { boards: read('fascia-boards'), gables: read('gable-walls'), strips: read('gable-strips'), tops: read('chord-tops') };
}, { s: saved, cut });

test.beforeEach(async ({ page }) => {
  await page.goto('/MODEL.html');
  await page.waitForFunction(() => window.DraftCutView && window.DraftCutViewEnv);
});

for (const [name, cut] of [['with the ridge', WITH_RIDGE], ['across the ridge', ACROSS]]) {
  test(`a cut ${name}: each roof edge hangs a 3/4" x 5 1/2" board`, async ({ page }) => {
    const { boards } = await draw(page, FILE(), cut);
    expect(boards.length).toBe(2);
    boards.forEach(b => {
      expect(Math.abs(b.inner - b.u)).toBeCloseTo(0.75 / 12, 3);
      expect(b.top - b.foot).toBeCloseTo(5.5 / 12, 3);
    });
    // Both boards stand inward off the edge.
    const [lo, hi] = [...boards].sort((a, b) => a.u - b.u);
    expect(lo.inner).toBeGreaterThan(lo.u);
    expect(hi.inner).toBeLessThan(hi.u);
  });
}

test('a deeper fascia keeps the board 3/4" thick and grows down', async ({ page }) => {
  const { boards } = await draw(page, FILE({ ...ROOF, fascia: 10 }), WITH_RIDGE);
  boards.forEach(b => {
    expect(Math.abs(b.inner - b.u)).toBeCloseTo(0.75 / 12, 3);
    expect(b.top - b.foot).toBeCloseTo(10 / 12, 3);
  });
});

test('with the ridge: the chord line stops at each gable wall, the rake underside is toned', async ({ page }) => {
  const { gables, strips, tops, boards } = await draw(page, FILE(), WITH_RIDGE);
  expect(gables.length).toBe(2);
  const [gl, gr] = [...gables].sort((a, b) => a.u - b.u);
  // The chord's upper line runs inside face to inside face, never through a wall.
  expect(tops.length).toBe(1);
  expect(tops[0].lo).toBeCloseTo(gl.hi, 3);
  expect(tops[0].hi).toBeCloseTo(gr.lo, 3);
  // One strip each end, from the board's inside face to the wall's outside
  // face, soffit (the eave's fascia foot, here the plate) up to the roof's
  // underside.
  const [bl, br] = [...boards].sort((a, b) => a.u - b.u);
  expect(strips.length).toBe(2);
  const [sl, sr] = [...strips].sort((a, b) => a.u0 - b.u0);
  expect(sl.u0).toBeCloseTo(bl.inner, 3);
  expect(sl.u1).toBeCloseTo(gl.lo, 3);
  expect(sr.u0).toBeCloseTo(gr.hi, 3);
  expect(sr.u1).toBeCloseTo(br.inner, 3);
  [sl, sr].forEach(s => {
    expect(s.bottom).toBeCloseTo(gl.plate, 2);
    expect(s.top).toBeGreaterThan(s.bottom + 1);
  });
});

test('across the ridge: eaves only, no strip, the chord line stops at the heels as before', async ({ page }) => {
  const { strips, tops, boards } = await draw(page, FILE(), ACROSS);
  expect(strips).toEqual([]);
  expect(tops.length).toBe(1);
  const [bl, br] = [...boards].sort((a, b) => a.u - b.u);
  // Heel inside the 6" overhang plus the 3 1/2" chord.
  expect(tops[0].lo).toBeCloseTo(bl.u + 0.5 + 3.5 / 12, 2);
  expect(tops[0].hi).toBeCloseTo(br.u - 0.5 - 3.5 / 12, 2);
});

test('a gable wall switched off: no strip and no stop at that end', async ({ page }) => {
  const { strips, tops, boards } = await draw(page, FILE({ ...ROOF, edgeOpen: [false, true, false, false] }), WITH_RIDGE);
  expect(strips.length).toBe(1);
  const ends = [...boards].sort((a, b) => a.u - b.u).map(b => b.u);
  expect(tops[0].lo === Number(ends[0].toFixed(4)) || tops[0].hi === Number(ends[1].toFixed(4))).toBe(true);
});
