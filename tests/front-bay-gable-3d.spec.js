// THE FRONT GABLE AND THE BAY IN 3D (jb, 21 Dec 2026).
//
// jb's two-storey house with a 1 ft front bay (proto/repro-jb-front-bay-gable
// .draft, the geometry only): "the front gable is no longer hatched and
// colored and the walls are doing something funny poking through the roof".
//
//  - The main front gable stands on the 1 ft jog wall (wall-30, gable SHAKE)
//    but its middle falls over the bay's wall a foot in front (wall-32,
//    gable STUCCO). 3D took the nearest wall under the middle and dressed it
//    white stucco; E1 dresses it from the wall in its own plane, shake. Now
//    3D picks as E1 does. The bay's own gable stays the bay wall's stucco.
//  - The main roof's RAISE HEEL lifted the bay's front wall (a foot out past
//    the main gable end, under the bay's own lower roof) and the last half
//    foot of the side wall past the main roof's edge: both stood up through
//    the bay roof at its eaves. A wall outside a raised edge no longer climbs
//    under it, and a wall climbs only along the stretch the edge runs over.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const HOUSE = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-front-bay-gable.draft'), 'utf8'));

const open = async page => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
};

test('the main front gable wears the jog wall\'s shake, as E1 does; the bay gable keeps its stucco', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const faces = window.DraftHouseMesh.build(saved).faces.filter(f => f.kind === 'gable' && f.finish);
    const at = (lo, hi) => [...new Set(faces.filter(f => f.pts.every(q => q.x > lo && q.x < hi) && f.pts.some(q => q.y > 24))
      .map(f => (f.finish && f.finish.id) || f.finish))];
    return { main: at(-38.6, -38.0), bay: at(-39.6, -39.0) };
  }, HOUSE);
  expect(r.main).toEqual(['shake']);
  expect(r.bay).toEqual(['stucco']);
});

test('no wall stands up through the bay roof: the bay wall stays at its plate, the side wall climbs only under the main roof', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const faces = window.DraftHouseMesh.build(saved).faces.filter(f => f.kind === 'wall' || f.kind === 'finish');
    const top = fs => Math.max(...fs.flatMap(f => f.pts.map(q => q.y)));
    // The bay's front wall (x = -39.5 .. -39.04, between the 1 ft columns).
    const bay = faces.filter(f => f.pts.every(q => q.x < -39.0 && q.x > -39.6 && q.z < -7.6 && q.z > -18.4));
    // The side wall's last half foot past the main roof's edge (x -39).
    const sideEnd = faces.filter(f => f.pts.every(q => q.x < -39.01 && q.x > -39.6 && q.z < -19.0 && q.z > -19.6));
    // And on along the side under the main roof.
    const side = faces.filter(f => f.pts.every(q => q.x > -38.9 && q.z < -19.0 && q.z > -19.6));
    return { bay: top(bay), sideEnd: top(sideEnd), side: top(side) };
  }, HOUSE);
  expect(r.bay).toBeCloseTo(19.42, 1);       // 2ND FL plate
  expect(r.sideEnd).toBeCloseTo(19.42, 1);
  expect(r.side).toBeCloseTo(20.42, 1);      // up a foot to the raised heel
});

// THE CORNERS ABOVE THE BAY ROOF (jb, 21 Dec 2026: "the little extra wall
// and different color wall showing in little triangle areas above the 2nd
// front roof ... it would be better if the main wall siding hatch filled in
// these areas", "on the left the wall pops up above the roof"). The main
// gable's wall line (x -38.5) has no wall over the bay, so the heel band
// there stood open; it is now the jog wall's siding, plate to raised plate.
// The side wall's tail out over the bay roof (x -39 .. -38.5) stays at plate.
test('the main wall\'s siding runs on over the bay, plate to heel, and the side wall stops climbing at the main wall line', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const faces = window.DraftHouseMesh.build(saved).faces;
    const outer = faces.filter(f => f.kind === 'finish' && f.pts.every(q => Math.abs(q.x + 38.54) < 0.02)
      && f.pts.every(q => q.z < -6.4 && q.z > -19.6) && f.pts.every(q => q.y > 19.4 && q.y < 20.45));
    const zs = outer.flatMap(f => f.pts.map(q => q.z)), ys = outer.flatMap(f => f.pts.map(q => q.y));
    const tail = faces.filter(f => (f.kind === 'wall' || f.kind === 'finish')
      && f.pts.every(q => q.x < -38.45 && q.x > -39.6 && q.z < -19.0 && q.z > -19.6) && f.pts.some(q => q.x < -39.2));
    return { ids: [...new Set(outer.map(f => (f.finish && f.finish.id) || f.finish))],
      z: [Math.min(...zs), Math.max(...zs)], y: [Math.min(...ys), Math.max(...ys)],
      tailTop: Math.max(...tail.flatMap(f => f.pts.map(q => q.y))) };
  }, HOUSE);
  expect(r.ids).toEqual(['siding_h']);
  expect(r.z[0]).toBeCloseTo(-19.5, 1);
  expect(r.z[1]).toBeCloseTo(-6.5, 1);
  expect(r.y[0]).toBeCloseTo(19.42, 1);
  expect(r.y[1]).toBeCloseTo(20.42, 1);
  expect(r.tailTop).toBeCloseTo(19.42, 1);
});
