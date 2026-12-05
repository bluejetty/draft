// jb, 4 Dec 2026, TIMBER's porch roof (0.5:12, front EAVE WALL/BEAM set
// back 6", end gables set back 6", all with their bottoms dropped): "the
// gables and fascias are looking funny in 3D". Two causes, both on his own
// file (proto/repro-jb-timber-eave-wall-3d.draft):
//  - the front-left corner sat 0.004 ft off the squared face the roof is
//    solved as, so the eave board and eave wall began a foot along the edge;
//  - the eave wall ran on to the roof's corners and the gables on past it
//    to the fascia, each stepping out past the other's face.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-eave-wall-3d.draft');

test('jb\'s porch in 3D: the eave board runs corner to corner, the eave wall and end gables meet square on their wall lines', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=webgl');
  await page.waitForSelector('body[data-ready="1"]');
  const got = await page.evaluate(text => {
    const faces = window.DraftHouseMesh.build(JSON.parse(text)).faces;
    const span = (list, k) => [Math.min(...list.flatMap(f => f.pts.map(p => p[k]))), Math.max(...list.flatMap(f => f.pts.map(p => p[k])))];
    // The porch's eave board: faces in x -45.5 .. -45.38, along z.
    const board = faces.filter(f => f.kind === 'fascia' && f.pts.every(p => p.x <= -45.37 && p.x >= -45.53 && p.y > 8 && p.y < 10)
      && Math.max(...f.pts.map(p => p.z)) - Math.min(...f.pts.map(p => p.z)) > 5);
    // The eave wall: x -45.0 .. -44.54 (set back 6", 5 1/2" thick).
    const eaveWall = faces.filter(f => f.kind === 'gable' && f.pts.every(p => p.x <= -44.5 && p.x >= -45.01 && p.y < 10));
    // The end gables: z about -6.5 .. -6.96 and -19.04 .. -19.5.
    const front = faces.filter(f => f.kind === 'gable' && f.pts.every(p => p.z <= -6.49 && p.z >= -6.97 && p.y < 10));
    const back = faces.filter(f => f.kind === 'gable' && f.pts.every(p => p.z <= -19.03 && p.z >= -19.51 && p.y < 10));
    return { board: span(board, 'z'), eaveWall: span(eaveWall, 'z'), front: span(front, 'x'), back: span(back, 'x'), n: [board.length, eaveWall.length, front.length, back.length] };
  }, fs.readFileSync(FILE, 'utf8'));
  got.n.forEach(c => expect(c).toBeGreaterThan(0));
  // The board from the front corner (z -6) to the back (z -20).
  expect(got.board[1]).toBeGreaterThan(-6.2);
  expect(got.board[0]).toBeLessThan(-19.9);
  // The eave wall between the gables' outside faces, no further.
  expect(got.eaveWall[1]).toBeCloseTo(-6.5, 2);
  expect(got.eaveWall[0]).toBeCloseTo(-19.5, 2);
  // Each gable out to the eave wall's outside face, not on to the fascia.
  expect(got.front[0]).toBeCloseTo(-45.0, 2);
  expect(got.back[0]).toBeCloseTo(-45.0, 2);
});
