// THE CORNER WHERE A RAKE MEETS AN EAVE, IN 3D.
//
// jb, 1 Dec 2026, on his TIMBERHOUSE in ROUGH 3D: "the gable wall can be seen
// at the edge where it shouldn't show", "something is poking out at the
// bottom of the eave on the corner too", and on the left where the porch roof
// meets the main gable, "the fascia trim gap".
//
// Three things were wrong, all fixed in viewer/house-mesh.js dressRoof:
//  - the gable wall ran on past the eave's wall line out to the roof's edge,
//    so its end lay in the eave board's face (a square of shake on the board);
//  - the rake board's foot climbed the slope out in the eave's overhang while
//    the eave soffit stayed level, leaving an open triangle at the corner;
//  - the porch's eave board stopped where the main roof's rake starts high
//    overhead, a gap short of the gable, and the porch's own gable end lay in
//    that board's face.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TIMBER = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-eave-corner.draft'), 'utf8'));

const open = async page => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
};

test('a rake meeting an eave is boxed: gable stops at the wall line, board drops to the eave board', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const faces = window.DraftHouseMesh.build(saved).faces;
    const pts = kind => faces.filter(f => f.kind === kind).flatMap(f => f.pts);
    const gable = pts('gable'), fascia = pts('fascia');
    // A board in a wall finish (roof-61's is Stucco, the porch's Stucco
    // Dark) stands out past the roof's edge by the finish, and runs on as
    // far again at a free corner (jb, 1 Dec 2026: one surface with the
    // wall's skin). The boards are read where they stand.
    const M = window.DraftHouseMesh;
    const out = M.fasciaStandOutFt(saved.roofs.find(r => r.id === 'roof-61'));
    const outPorch = M.fasciaStandOutFt(saved.roofs.find(r => r.id === 'roof-64'));
    // roof-61's front gable wall: x -38.5 .. -38.042, eaves' wall lines at
    // z = 0 and z = -19.5, roof edges at z = 0.5 and z = -20.
    const front = gable.filter(p => p.x > -38.51 && p.x < -38.03 && p.y > 19);
    // The front rake board (x -39 .. -38.875) out in the eaves' overhangs.
    const rakeFoot = z0 => Math.min(...fascia.filter(p => p.x > -39.01 - out && p.x < -38.87 && p.z > z0 - 0.26 - out && p.z < z0 + 0.26 + out).map(p => p.y));
    // The eave board's foot.
    const eaveFoot = Math.min(...fascia.filter(p => Math.abs(p.z - 0.5 - out) < 0.01 && p.x > 2.4).map(p => p.y));
    // The porch's eave board along z = -6.5, and the porch's own gable wall
    // (x -39.5 .. -39.042, standing 2 ft in from its edge).
    const porchBoard = fascia.filter(p => Math.abs(p.z + 6.5 - outPorch) < 0.01 && p.y < 20.3 && p.x < -38.4);
    const porchGable = gable.filter(p => p.x > -39.51 && p.x < -39.03 && p.y > 19.7);
    return {
      frontZ: [Math.min(...front.map(p => p.z)), Math.max(...front.map(p => p.z))],
      rakeFootOut: rakeFoot(0.25), rakeFootOut2: rakeFoot(-19.75), eaveFoot,
      porchBoardX: Math.max(...porchBoard.map(p => p.x)),
      porchGableZ: Math.max(...porchGable.map(p => p.z)),
    };
  }, TIMBER);
  // The gable wall stays between the eaves' wall lines.
  expect(r.frontZ[1]).toBeLessThan(0.01);
  expect(r.frontZ[0]).toBeGreaterThan(-19.51);
  // The rake board comes down to the eave board's foot over the overhang.
  expect(r.rakeFootOut).toBeCloseTo(r.eaveFoot, 2);
  expect(r.rakeFootOut2).toBeCloseTo(r.eaveFoot, 2);
  // The porch's eave board runs right up to the main gable's face.
  expect(r.porchBoardX).toBeCloseTo(-38.5, 2);
  // The porch's gable stops behind its eave board (1 1/2" in from z = -6.5).
  expect(r.porchGableZ).toBeLessThan(-6.5 - 1.5 / 12 + 1e-3);
});
