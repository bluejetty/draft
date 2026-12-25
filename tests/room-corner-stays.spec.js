// A ROOM'S CORNER ON A WALL'S CORNER NEVER WALKS THE WALL (the full audit, 25
// Dec 2026). On a real job a suite's wall end moved by the same hair with
// every edit: the room shape's corner had been saved a hair off the wall's
// end, the file's opening joined the two into one point, and its link then
// stood it off itself, once every paint.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const V = (x, z) => ({ x, y: 0, z });
const wall = (id, a, b) => ({ id, start: V(...a), end: V(...b), levelId: 3, view: 'plan', wallType: 'stud_2x4', baseHeight: 0, topHeight: 8 });
const HAIR = 0.0009;
const FILE = {
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -9 }],
  activeLevelIdx: 2, nextDrawingItemId: 40,
  walls: [wall('a', [0, 0], [12, 0]), wall('b', [12, 0], [12, 10]), wall('c', [12, 10], [0, 10]), wall('d', [0, 10], [0, 0])],
  roomTags: [{ id: 1, at: V(6, 5), levelId: 3, view: 'plan', name: 'BED', areaShown: true, stamped: true, points: [
    { ...V(HAIR, 0), link: { wallId: 'a', end: 'start', dx: HAIR, dz: 0 } }, V(12, 0), V(12, 10),
    // And one held half a wall off its corner, as an inside corner is.
    { ...V(0.146, 9.854), link: { wallId: 'c', end: 'end', dx: 0.146, dz: -0.146 } }] }],
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [], fenestrations: [], outlines: [], shapes: [],
  surfaceOpenings: [], notes: [], stairs: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [], groups: [],
};

test('a hundred paints leave the wall where it was, and the room follows a wall that is moved', async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 850 });
  await h.openEditor(page, { drawing: FILE, url: '/MODEL.html?left=1&right=1&level=3&view=plan&mode=day', webgl: false });
  const got = await page.evaluate(() => {
    const a = drawing.walls.find(w => w.id === 'a'), pts = drawing.roomTags[0].points;
    const joined = pts[0] === a.start;
    for (let i = 0; i < 100; i += 1) paint();
    const still = a.start.x;
    setSelection(drawing.walls.map(item => ({ type: 'wall', item })));
    nudgeSelection(2, 0);
    paint(); paint();
    return { joined, still, moved: a.start.x, corner: pts[0].x, inside: pts[3].x };
  });
  expect(got.joined, 'the two are one point').toBe(true);
  expect(got.still).toBe(0);
  expect(got.moved).toBe(2);
  expect(got.corner).toBe(2);
  expect(got.inside).toBeCloseTo(2.146, 6);
});
