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
