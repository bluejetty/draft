// A WINDOW ON ITS FLOOR IS DRAWN ON ITS FLOOR (jb, 2 Dec 2026).
//
// "trying to change the window to 36 height but it isn't working" -- "its
// staying long on the elevation and then i go back to the plan and its long
// again on the plan too". His TIMBERHOUSE windows had been placed as doors and
// switched to WINDOW in OBJ/PROP, which kept the door's 0" sill. The plan tag
// read the record (W 36 X 80), but the elevations and 3D read any 0" sill as
// "unset" and drew it at 3'-0" (W 36 x 56 on the main floor), so the two views
// never agreed and whichever one he fixed, the other still looked long.
//
// Three rules, one test each:
//   1. A window's 0" sill is a real sill: 3D and the elevation draw it there.
//   2. A window record with NO sill at all still opens at the old 3'-0".
//   3. Switching a door to WINDOW gives it a window's sill under the same head
//      (model-html-object-props.spec.js, beside the window-to-door switch).
const { test, expect } = require('@playwright/test');

const loop = [['n', [0, 0], [20, 0]], ['e', [20, 0], [20, 16]], ['s', [20, 16], [0, 16]], ['w', [0, 16], [0, 0]]];
const M = (id, a, b) => ({ id: 'm' + id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'left', baseHeight: 0, topHeight: 9 });
const drawing = opening => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 2, nextDrawingItemId: 40,
  walls: loop.map(([i, a, b]) => M(i, a, b)),
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [],
  fenestrations: [{ id: 'w1', wallId: 'mn', levelId: 3, view: 'plan', type: 'window',
    offset: 8, width: 3, headHeight: 6 + 8 / 12, ...opening }],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});

async function viewer(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  return errors;
}

// The glass's bottom and top, in feet off the main floor's top.
const glassSpan = (page, saved) => page.evaluate(saved => {
  const built = window.DraftHouseMesh.build(saved);
  const floorTop = built.stack.floors.find(l => l.id === 3).floorTop;
  const glass = built.faces.filter(f => f.kind === 'glass'
    && Math.min(...f.pts.map(p => p.x)) > 6 && Math.max(...f.pts.map(p => p.x)) < 10);
  const ys = glass.flatMap(f => f.pts.map(p => p.y));
  return { lo: Math.min(...ys) - floorTop, hi: Math.max(...ys) - floorTop, n: glass.length };
}, saved);

test('a window with a 0" sill is drawn down to its floor, as its tag says', async ({ page }) => {
  const errors = await viewer(page);
  const got = await glassSpan(page, drawing({ sillHeight: 0 }));
  expect(got.n, 'the window has glass').toBeGreaterThan(0);
  // The old rule drew this at 3'-0": glass from 3' to 6'-8", a 44" window
  // under a tag that read 80.
  expect(got.lo, 'the glass starts at the floor, not at 3\'-0"').toBeLessThan(0.5);
  expect(got.hi).toBeGreaterThan(6);
  // And the elevation draws it from the same rule.
  const sill = await page.evaluate(() => window.DraftCutView.windowSillFt(
    { type: 'window', sillHeight: 0, headHeight: 6 + 8 / 12 }));
  expect(sill).toBe(0);
  expect(errors).toEqual([]);
});

test('a window record with no sill at all still opens at 3\'-0"', async ({ page }) => {
  const errors = await viewer(page);
  const norm = await page.evaluate(() => window.DraftDrawingFormat.fenestrations([
    { id: 'a', wallId: 'w', levelId: 3, type: 'window', offset: 4, width: 3, headHeight: 7 },
    { id: 'b', wallId: 'w', levelId: 3, type: 'window', offset: 4, width: 3, headHeight: 7, sillHeight: 0 },
    { id: 'c', wallId: 'w', levelId: 3, type: 'door', offset: 4, width: 3, headHeight: 7 },
  ], new Set([3])).map(f => f && f.sillHeight));
  expect(norm).toEqual([3, 0, 0]);
  const got = await glassSpan(page, drawing({}));
  expect(got.lo).toBeGreaterThan(2.9);
  expect(errors).toEqual([]);
});
