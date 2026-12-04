// THE FLOOR OVER A STAIR HIDES IT (jb, 1 Dec 2026).
//
// "i need to cut off showing the bottom of the upper flight under the '2nd
// floor' (where the bedroom is on this one (maybe use the FLOOR LAYOUT to make
// the cut". On a level's plan the stair going DN from it, and any stair wholly
// under it, shows only through the openings in that level's floor layout:
// stair-geometry stairCoversOn finds the floor and its holes, render-2d's
// drawStairs2D drops every line on the floor and off the holes
// (clipSegToCover2D), on MODEL and on the LAYOUT sheets alike.
const { test, expect } = require('@playwright/test');

const point = (x, z) => ({ x, y: 0, z });
const rect = (x0, z0, x1, z1) => [point(x0, z0), point(x1, z0), point(x1, z1), point(x0, z1)];
const wallsOf = (levelId, startId, pts) => pts.map((pt, i) => ({
  id: startId + i, start: pt, end: pts[(i + 1) % pts.length], levelId, view: 'plan',
  wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left',
}));
// jb's TIMBER house: a U from 2ND FL down to MAIN whose return flight's foot
// runs on under the 2nd floor (BEDROOM 1), and a basement L under it.
const TIMBER_DN = {
  id: 11, levelId: 3, view: 'plan', start: point(-25.5, -2.625), end: point(-33.833333, -2.625),
  widthFt: 3, riseFt: 8.979166666666666, risers: 14, treadRunIn: 10, rail: 'left', shape: 'L', turn: 'right',
  winders: 0, matchStack: false, splitTreads: 10, landExtraV: 2,
  extLegs: [{ in: 3, side: 'right' }, { in: 3, side: 'left' }, { in: 9, side: 'off' }],
};
const TIMBER_UP = {
  id: 12, levelId: 5, view: 'plan', start: point(-23.916667, -5.208333), end: point(-23.916667, -4.375),
  widthFt: 3.6666666666666665, riseFt: 9.322916666666666, risers: 16, riserCount: 16, treadRunIn: 10,
  rail: 'left', shape: 'U', turn: 'right', winders: 0, matchStack: false, splitTreads: 1, holdEnd: 'lower',
  holdUV: { u: 0.833333333333333, v: 14.125 }, midRisers: 10, landExtraU: 0, uGapIn: 96,
  legWiden: [null, { in: 3, side: 'right' }, { in: 3, side: 'left' }], flightShift: [-4, 3, 0.5],
};
// jb's 2ND FLOOR opening, as drawn on his floor layout.
const OPENING_2ND = [[-22.37, -5.42], [-22.37, -0.42], [-38.08, -0.42], [-38.08, -4.83], [-34.08, -4.83],
  [-34.08, -4.42], [-26.12, -4.42], [-26.12, -5.42]].map(([x, z]) => point(x, z));
const BOX = rect(-40, -10, 0, 6);
const timber = ({ opening = true } = {}) => ({
  version: 1,
  levels: [
    { id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 }, { id: 5, name: '2ND FL', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -10 },
  ],
  activeLevelIdx: 2,
  walls: [...wallsOf(5, 200, BOX), ...wallsOf(3, 100, BOX), ...wallsOf(1, 300, BOX)],
  outlines: [{ id: 1, levelId: 3, points: BOX }, { id: 2, levelId: 5, points: BOX }],
  stairs: [TIMBER_DN, TIMBER_UP],
  floors: [
    { id: 'f3', levelId: 3, view: 'floor', structure: 'floor', garage: false, thickness: 1.05, points: BOX },
    { id: 'f5', levelId: 5, view: 'floor', structure: 'floor', garage: false, thickness: 1.05, points: BOX },
  ],
  surfaceOpenings: opening
    ? [{ id: 'o5', levelId: 5, hostType: 'floor', hostId: 'f5', stairId: 12, points: OPENING_2ND }] : [],
  lines: [], roofs: [], fenestrations: [], dimensions: [], shapes: [], notes: [], roomTags: [], columns: [],
  beams: [], boneyardOutlines: [], boneyardShelves: [], groups: [], levelLocks: [], underlays: [],
  layout: { auto: true },
});

async function openLayout(page) {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
}

test('the painter keeps a line off the floor or in its opening, and drops it on the floor', async ({ page }) => {
  await openLayout(page);
  const cut = await page.evaluate(() => {
    const R = window.DraftRender2D;
    const cover = {
      floors: [[{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 }, { x: 0, y: 10 }]],
      holes: [[{ x: 5, y: 2 }, { x: 10, y: 2 }, { x: 10, y: 8 }, { x: 5, y: 8 }]],
    };
    const fix = segs => segs.map(([p, q]) => [Math.round(p.x * 100) / 100, Math.round(q.x * 100) / 100]);
    return {
      across: fix(R.clipSegToCover2D(-5, 5, 25, 5, cover)),
      onEdge: fix(R.clipSegToCover2D(6, 2, 9, 2, cover)),
      none: fix(R.clipSegToCover2D(-5, 5, 25, 5, null)),
    };
  });
  // Off the floor on the left, the opening, off the floor on the right.
  expect(cut.across).toEqual([[-5, 0], [5, 10], [20, 25]]);
  // A stringer laid right along the opening's edge stays.
  expect(cut.onEdge).toEqual([[6, 9]]);
  expect(cut.none).toEqual([[-5, 25]]);
});

test('2ND FL: the DN U is cut by the floor; MAIN FL\'s UP flight never is', async ({ page }) => {
  await openLayout(page);
  const got = await page.evaluate(file => {
    const SG = window.DraftStairGeometry;
    const VIEWS = window.DraftLayerViews;
    const LEVELS = window.DraftLevelAssembly;
    const assemblyFor = id => LEVELS.levelAssemblyFor(file.levelAssemblies, id);
    const levels = {
      floors: VIEWS.floorLevels(file.levels),
      assemblyFor,
      floorFtFor: id => LEVELS.levelFloorFt(assemblyFor(id)),
      wallTopFtFor: (id, forView) => LEVELS.levelWallTopFt(file.walls, id, forView),
      storeyFtFor: id => LEVELS.storeyWallHeightFt(file.walls, id, assemblyFor(id).wallHeightFt),
    };
    const ids = (levelId, f) => {
      const shown = SG.stairsShownOn(levelId, f.stairs, levels.floors);
      return [...SG.stairCoversOn(shown, levels, levelId, f.floors, f.surfaceOpenings).keys()].map(s => s.id).sort();
    };
    const bare = { ...file, surfaceOpenings: [] };
    return { second: ids(5, file), main: ids(3, file), noHole: ids(5, bare) };
  }, timber());
  // The basement L (11) is not drawn on 2ND FL at all (jb, 4 Dec 2026).
  expect(got.second, 'the U going DN').toEqual([12]);
  // MAIN FL has no opening in this fixture: nothing there is cut.
  expect(got.main).toEqual([]);
  // A floor with no hole over the stair leaves it whole rather than hiding it.
  expect(got.noHole).toEqual([]);
});

// The 2ND FL sheet painted at 40 px a foot: stair ink over the U's foot,
// under BEDROOM 1's floor and outside jb's opening.
const inkUnderBedroom = (page, file) => page.evaluate(saved => {
  const S = 40, X0 = -41, Z0 = -11;
  const canvas = document.createElement('canvas');
  canvas.width = 1700; canvas.height = 700;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  window.DraftLayoutPlan.drawPlan(ctx, p => ({ x: (p.x - X0) * S, y: (p.z - Z0) * S }), saved, 5, { view: 'plan' });
  const x0 = Math.round((-37.6 - X0) * S), x1 = Math.round((-34.4 - X0) * S);
  const y0 = Math.round((-6.3 - Z0) * S), y1 = Math.round((-5.0 - Z0) * S);
  const d = ctx.getImageData(x0, y0, x1 - x0, y1 - y0).data;
  let ink = 0;
  for (let i = 0; i < d.length; i += 4) if ((d[i] + d[i + 1] + d[i + 2]) / 3 < 200) ink += 1;
  return ink;
}, file);

test('the LAYOUT 2ND FL PLAN hides the U\'s foot under the bedroom floor', async ({ page }) => {
  await openLayout(page);
  expect(await inkUnderBedroom(page, timber({ opening: false })), 'no opening: drawn whole, as before').toBeGreaterThan(50);
  expect(await inkUnderBedroom(page, timber()), 'with the opening: nothing under the floor').toBe(0);
});
