// AN EXTERIOR DOOR SEEN BEYOND THE CUT (jb, 2 Dec 2026).
//
// TIMBER S3: "the EXTERIOR door is showing on the section at the back wall
// section but it doesn't show the door going out the side that i dropped
// down 14"". The back wall's door is cut; the side door is in the wall the
// section looks at, and a section drew no door it only saw. Now a door in
// an OUTSIDE wall facing the cut is drawn where it stands -- FROM FLOOR and
// all -- unless a wall of its storey stands between it and the cut. Outside
// by the house floor (one side on it, one off), not by EXT / INT: TIMBER
// hangs EXT doors in 2x4 partitions, and old files carry no type at all.
const { test, expect } = require('@playwright/test');

const P = (x, z) => ({ x, y: 0, z });
const DROP = -14 / 12;
const HEAD = 6 + 8 / 12;
const wall = (id, a, b, levelId, view) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8 });
const ring = (prefix, levelId, view) => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => wall(`${prefix}-${i}`, a, c[(i + 1) % 4], levelId, view));
};
const door = (id, wallId, offset, more = {}) => ({ id, wallId, levelId: 3, view: 'plan', type: 'door',
  offset, width: 3, sillHeight: 0, headHeight: HEAD, doorType: 'ext', doorStyle: 'single', ...more });
const FILE = (extraWalls = [], extraDoors = []) => ({
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true }, { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation'), wall('q', P(-6, -5), P(-2, -5), 3, 'plan'), ...extraWalls],
  // On the front wall (z = 0): the side door set 14" down at 10 ft along, a
  // plain exterior door at 20 ft, and an old one with no type at 25 1/2 ft.
  // An EXT-typed door in a partition (x = -6..-2, z = -5) faces the cut too.
  fenestrations: [door('down', 'm-0', 10, { fromFloor: DROP }), door('flat', 'm-0', 20),
    door('old', 'm-0', 25.5, { doorType: undefined }), door('part', 'q', 2, { width: 2.5 }), ...extraDoors],
  lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [{ id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521,
    points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] }],
});
// Across the house at z = -10, looking at the front wall.
const ALONG = { id: 9, name: 'S9', startPt: { x: -34, z: -10 }, endPt: { x: 4, z: -10 }, dirVec: { x: 0, z: -1 }, levelId: 3 };
// Front to back at x = -10: it slices the front wall right through the dropped door.
const THROUGH = { id: 9, name: 'S9', startPt: { x: -10, z: 4 }, endPt: { x: -10, z: -24 }, dirVec: { x: 1, z: 0 }, levelId: 3 };

const seen = (page, saved, cut) => page.evaluate(({ s, cut }) => {
  const env = window.DraftCutViewEnv.buildCutViewEnv(s, s.levels);
  const canvas = document.createElement('canvas');
  canvas.width = 1600; canvas.height = 1000;
  window.DraftCutView.drawCutView(env, canvas.getContext('2d'), 1600, 1000, cut, { pxPerFt: 40 });
  return JSON.parse(canvas.getAttribute('data-section-doors-beyond') || 'null');
}, { s: saved, cut });

for (const pageName of ['MODEL.html', 'LAYOUT.html']) {
  test(`${pageName}: the exterior doors in the wall the section looks at are drawn, the dropped one 14" lower`, async ({ page }) => {
    await page.goto(`/${pageName}`);
    await page.waitForFunction(() => window.DraftCutView && window.DraftCutViewEnv);
    const got = await seen(page, FILE(), ALONG);
    expect(got.map(d => d.id).sort(), 'the outside wall\'s three and the partition\'s (jb, 2 Dec: partition doors too)').toEqual(['down', 'flat', 'old', 'part']);
    const down = got.find(d => d.id === 'down'), flat = got.find(d => d.id === 'flat');
    expect(down.bottom - flat.bottom).toBeCloseTo(DROP, 3);
    expect(down.top - flat.top).toBeCloseTo(DROP, 3);
    expect(flat.bottom).toBeCloseTo(0.5 / 12, 3);
    expect(flat.top - flat.bottom).toBeCloseTo(HEAD - 0.5 / 12, 3);
    expect(Math.abs(down.hi - down.lo)).toBeCloseTo(3, 3);
  });
}

test('a partition between the door and the cut hides it; a door the cut slices is not drawn as seen', async ({ page }) => {
  await page.goto('/MODEL.html');
  await page.waitForFunction(() => window.DraftCutView && window.DraftCutViewEnv);
  // A partition at z = -5 from x = -14 to x = -6, in front of the dropped door only.
  const hidden = await seen(page, FILE([wall('p', P(-14, -5), P(-6, -5), 3, 'plan')]), ALONG);
  expect(hidden.map(d => d.id).sort()).toEqual(['flat', 'old', 'part']);
  const cutThrough = await seen(page, FILE(), THROUGH);
  expect(cutThrough).toEqual([]);
});
