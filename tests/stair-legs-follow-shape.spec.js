// THE FLIGHTS ABOVE ARE WIDENED FOR THE SHAPE THEY HAVE NOW (jb, 29 Nov 2026).
//
// "one of the flights of the U stairs isn't going to 44\" wide (at the
// bottom)", "bottom landing not a square". jb's file: the basement flight an
// L with EXT. WALL on its two legs (8" left); the 2ND FL flight over it made
// a U with 10 risers between its landings. Its legs had been worked out when
// it was another shape and never again, so the 8" sat on its short top
// flight and its bottom flight -- over the basement's second leg -- stayed
// 36", the lower landing 36" x 45". Now any change to a flight of the stack
// works them out again, and a file opened is drawn with the right ones.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const MAIN_FL = 3, SECOND = 5;
// jb's two flights, as saved.
const base = () => ({ id: 1, levelId: MAIN_FL, view: 'plan', start: { x: -13.375, z: -17.041666666666664 },
  end: { x: -5.041666666666667, y: 0, z: -17.041666666666664 }, widthFt: 3, riseFt: 8.979166666666666, risers: 14,
  rail: 'left', shape: 'L', turn: 'right', winders: 0, matchStack: false,
  extLegs: [{ in: 8, side: 'left' }, { in: 8, side: 'left' }, { in: 9, side: 'off' }], splitTreads: 10 });
const upper = (extra = {}) => ({ id: 2, levelId: SECOND, view: 'plan', start: { x: -13.458333333333334, z: -14.458333333333334 },
  end: { x: -13.458333333333334, y: 0, z: -22.79166666666667 }, widthFt: 3, riseFt: 9.322916666666666, risers: 15,
  rail: 'left', shape: 'U', turn: 'right', winders: 0, matchStack: false,
  legWiden: [{ in: 8, side: 'left' }, { in: 8, side: 'left' }, null], splitTreads: 1,
  holdEnd: 'lower', holdUV: { u: 0.8333333333333339, v: 12 }, midRisers: 10, landExtraU: 1, auto: false, ...extra });
const file = (stairs = [base(), upper()]) => ({
  version: 1,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
    { id: SECOND, name: '2ND FL', elev: 9 }, { id: MAIN_FL, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 2,
  walls: [], lines: [], roofs: [], fenestrations: [], dimensions: [], shapes: [], notes: [], roomTags: [], columns: [],
  beams: [], boneyardOutlines: [], boneyardShelves: [], groups: [], levelLocks: [], underlays: [], floors: [], surfaceOpenings: [],
  outlines: [{ id: 'O', levelId: MAIN_FL, view: 'plan', points: [{ x: -20, z: -24 }, { x: 4, z: -24 }, { x: 4, z: -4 }, { x: -20, z: -4 }] }],
  stairs,
});
async function open(page, f = file()) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: f, bucket: 'model-drawing', url: `/MODEL.html?left=1&lpane=build&right=1&level=${SECOND}`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(300);
}
const drawn = page => page.evaluate(() => {
  const SG = window.DraftStairGeometry;
  const st = drawing.stairs.find(s => s.id === 2);
  const p = SG.stairPlanParts(st, SG.stairCurrentLayout(st, stairLevels()));
  const size = poly => { const xs = poly.map(q => q.x), zs = poly.map(q => q.z);
    return [Math.round((Math.max(...xs) - Math.min(...xs)) * 12), Math.round((Math.max(...zs) - Math.min(...zs)) * 12)]; };
  const xs = p.landing.poly.map(q => q.x);
  return { legWiden: st.legWiden, widths: p.runs.map(r => Math.round(r.widthFt * 12)),
    lower: size(p.landings[1].poly), west: Math.min(...xs), east: Math.max(...xs) };
});

test("jb's file: the bottom flight is 44\" like the basement leg under it, the short top flight 36\"; the locked landing's edges stay", async ({ page }) => {
  // jb's file as drawn at a 10" tread run (before 14 Dec 2026).
  await h.pinStairStandards(page, { treadRunIn: 10 });
  await open(page);
  const d = await drawn(page);
  expect(d.legWiden).toEqual([null, { in: 8, side: 'left' }, { in: 8, side: 'left' }]);
  expect(d.widths, 'top flight, bottom flight').toEqual([36, 44]);
  expect(d.lower, 'lower landing 44" across, 45" long (its LANDING LENGTH)').toEqual([44, 45]);
  // LOWER LANDING locked: the stair's outside edges are where jb had them.
  expect(d.west).toBeCloseTo(-15.625, 4);
  expect(d.east).toBeCloseTo(-1.4583, 3);
});

test('a flight above made a U from an L has its legs worked out again', async ({ page }) => {
  // jb's flight as an L, before it was made a U.
  await open(page, file([base(), upper({ shape: 'L', midRisers: undefined, holdEnd: undefined, holdUV: undefined, splitTreads: undefined })]));
  await page.evaluate(() => {
    selection = [{ type: 'stair', item: drawing.stairs.find(s => s.id === 2) }];
    showSelectionProps();
  });
  const legs = () => page.evaluate(() => {
    const st = drawing.stairs.find(s => s.id === 2), b = drawing.stairs.find(s => s.id === 1);
    return { have: JSON.stringify(st.legWiden || null), want: JSON.stringify(stairLegWidenFor(st, b)) };
  });
  const level = await legs();
  expect(level.have).toBe(level.want);
  await page.locator('[data-prop-row="shape"] [data-prop-value="U"]').first().click();
  const now = await legs();
  expect(now.want, JSON.stringify([level, now])).not.toBe(level.want);
  expect(now.have, 'worked out again').toBe(now.want);
  // One UNDO takes the shape and the legs back together.
  await page.locator('#model-undo').click();
  const back = await legs();
  expect(back.have).toBe(back.want);
});
