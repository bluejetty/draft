// A FASCIA AND THE WALLS UNDER IT IN ONE FINISH ARE ONE SURFACE, IN 3D.
//
// jb, 1 Dec 2026, TIMBER's front entry, ROUGH 3D on the PLAIN painter: "the
// DARK STUCCO - isn't blending propertly - the fascia is DARK STUCCO and the
// 2 stub walls i have all DARK STUCCO but they look differnt colors and there
// are lines not blending".
//
// Three causes, all in viewer/house-mesh.js:
//  - the front of each 1 FT stub wall (an end no other wall meets) was bare
//    wall body, the tan of the raw walls, not stucco: wearFreeEnds wraps the
//    finish round it now, a skin's thickness deep;
//  - the fascia board wore the finish's grey flat, with no finish id and no
//    stipple, so it shaded unlike the textured walls and blendSeams always
//    kept the line between them: it wears the finish and its texture now;
//  - the board's face stood half an inch behind the walls' stucco skin, so
//    the skin's top edge drew a line across it: a board in a wall finish
//    stands out by the finish (and a hair), and blendSeams takes the two as
//    flush.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TIMBER = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-dark-entry.draft'), 'utf8'));

const open = async page => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
};

test('the stub walls\' fronts wear dark stucco, flush with the stucco fascia over them, and no line between', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const M = window.DraftHouseMesh;
    const faces = M.build(saved).faces;
    const out = M.fasciaStandOutFt(saved.roofs.find(x => x.id === 'roof-64'));
    // Looking at the entry from the front (-x): the stubs stand x -39.5 to
    // -41.5, z -6.5 to -7.5 and -18.5 to -19.5, up past the second floor.
    const front = faces.filter(f => M.normalOf(f.pts).x < -0.99 && f.pts.every(q => q.x < -41.4 && q.x > -41.6)
      && f.pts.some(q => q.y > 9.5) && f.pts.every(q => q.z < -6.3 && q.z > -19.7));
    const stub = front.filter(f => f.kind !== 'fascia' && f.pts.every(q => q.y < 19.8 && (q.z > -7.6 || q.z < -18.4)));
    const board = front.filter(f => f.kind === 'fascia' && !f.drip);   // (the board, not its drip edge)
    const planeX = fs => [...new Set(fs.map(f => f.pts[0].x.toFixed(3)))];
    // Each stub front face's edges along its top (where the fascia comes
    // down over it) are not inked.
    const topLines = stub.filter(f => f.pts.some(q => q.y > 19.7)).map(f => f.pts.filter((q, i) => {
      const n = f.pts[(i + 1) % f.pts.length];
      return q.y > 19.7 && n.y > 19.7 && !(f.seams && f.seams[i]);
    }).length);
    return {
      stubKinds: [...new Set(stub.map(f => `${f.kind}:${f.finish}`))],
      stubColours: [...new Set(stub.map(f => f.colour.join(',')))],
      textured: stub.every(f => !!f.tex) && board.every(f => !!f.tex),
      boardFinish: [...new Set(board.map(f => f.finish))],
      boardColours: [...new Set(board.map(f => f.colour.join(',')))],
      stubX: planeX(stub), boardX: planeX(board), out,
      topLines,
    };
  }, TIMBER);
  // The fronts are dark stucco skin, not bare wall.
  expect(r.stubKinds).toEqual(['finish:stucco_dark']);
  // The board is the same finish, the same colour, both textured.
  expect(r.boardFinish).toEqual(['stucco_dark']);
  expect(r.boardColours).toEqual(r.stubColours);
  expect(r.textured).toBe(true);
  // The board stands out by the stucco's 1/2" and a hair: flush with the
  // stub's skin, which stands 1/2" out from the wall's end at x -41.5.
  expect(r.out).toBeCloseTo(0.5 / 12 + 0.01, 4);
  expect(r.stubX).toEqual([(-41.5 - 0.5 / 12).toFixed(3)]);
  expect(r.boardX).toEqual([(-41.5 - r.out).toFixed(3)]);
  // No line along the top of either stub's front.
  expect(r.topLines.length).toBeGreaterThan(0);
  expect(r.topLines.every(n => n === 0)).toBe(true);
});

test('a painted fascia stays a plain board where it was, and no stub front is left bare', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const M = window.DraftHouseMesh;
    const plain = JSON.parse(JSON.stringify(saved));
    plain.roofs.forEach(x => { delete x.fasciaFinish; });
    const faces = M.build(plain).faces;
    const fascia = faces.filter(f => f.kind === 'fascia');
    return {
      // A PFM board: no finish, no texture, white, standing where it always did.
      pfmFinish: fascia.some(f => f.finish || f.tex),
      pfmColours: [...new Set(fascia.map(f => f.colour.join(',')))],
      out: M.fasciaStandOutFt(plain.roofs[0]),
      // The stubs' fronts are skinned whatever the fascia is.
      bareFront: faces.filter(f => f.kind === 'wall' && M.normalOf(f.pts).x < -0.99
        && f.pts.every(q => Math.abs(q.x + 41.5) < 1e-3)).length,
    };
  }, TIMBER);
  expect(r.pfmFinish).toBe(false);
  expect(r.pfmColours).toEqual(['255,255,255']);
  expect(r.out).toBe(0);
  expect(r.bareFront).toBe(0);
});

// A 30 x 20 box, the front (z 0) set back 2 ft between x 10 and 20, two 2 ft
// wings standing out of it at x 10 and x 20 (as tests/entry-side-face.spec.js).
const W = (id, a, b, extra = {}) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left', ...extra });
const BOX = {
  version: 1, board: 'drafting', planTurn: 0, buildType: 'bungalow', autoRoof: false,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -10 }],
  activeLevelIdx: 2, nextDrawingItemId: 50,
  walls: [
    W('w1', [0, 0], [0, -20]), W('w2', [0, -20], [30, -20]), W('w3', [30, -20], [30, 0]),
    W('w4', [30, 0], [20, 0]), W('w5', [20, 0], [20, -2]), W('w6', [20, -2], [10, -2]),
    W('w7', [10, -2], [10, 0]), W('w8', [10, 0], [0, 0]),
    W('wing-a', [10, 2], [10, 0], { finish: 'brick' }), W('wing-b', [20, 0], [20, 2]),
  ],
  lines: [], floors: [], fenestrations: [], dimensions: [], outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [], roofs: [],
};

test('only an end no wall meets is wrapped, in the wall\'s own finish; corners stay as they were', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const M = window.DraftHouseMesh;
    const faces = M.build(saved).faces;
    // Faces looking out of the house's front (+z) out at the wings' tips.
    const tips = faces.filter(f => M.normalOf(f.pts).z > 0.99 && f.pts.every(q => q.z > 1.9) && f.pts.some(q => q.y > 1));
    const at = x => tips.filter(f => f.pts.every(q => Math.abs(q.x - x) < 0.6));
    // A corner of the box (0, 0): the walls' own end faces there are body.
    const corner = faces.filter(f => f.kind === 'finish' && f.pts.every(q => Math.abs(q.x) < 0.7 && Math.abs(q.z) < 0.7)
      && Math.abs(M.normalOf(f.pts).y) < 0.5);
    return {
      a: at(10).map(f => `${f.kind}:${f.finish}`), b: at(20).map(f => `${f.kind}:${f.finish}`),
      aZ: [...new Set(at(10).map(f => f.pts[0].z.toFixed(3)))],
      bareTips: tips.filter(f => f.kind === 'wall').length,
      cornerFinishes: [...new Set(corner.map(f => f.finish))],
    };
  }, BOX);
  expect(r.bareTips).toBe(0);
  // wing-a is brick: its tip wears brick, a brick's thickness proud of z 2.
  expect([...new Set(r.a)]).toEqual(['finish:brick']);
  expect(Number(r.aZ[0])).toBeGreaterThan(2.05);
  // wing-b has no finish of its own: the house's stucco.
  expect([...new Set(r.b)]).toEqual(['finish:stucco']);
  // The box's corner is two stucco skins meeting, nothing added.
  expect(r.cornerFinishes).toEqual(['stucco']);
});

// jb, 2 Dec 2026, the same entry from the front: "the line between the back
// gable and wall showing". The set-back wall and the gable over it both wear
// Stucco. Two causes: the gable stood on the bare wall line, half an inch
// behind the wall's stucco skin; and blendSeams sorted faces into planes by
// their normals rounded to text, so a gable whose normal came out -0.000 was
// never compared with a wall at 0.000 in the very same plane.
test('the gable over the set-back wall is flush with its stucco, and no line between them', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const M = window.DraftHouseMesh;
    const faces = M.build(saved).faces;
    // Facing the front (-x), on the set-back wall between the stubs (x -39.5,
    // z -6.96 .. -19.04), at the gable's foot (the plate, 19.75).
    const front = faces.filter(f => M.normalOf(f.pts).x < -0.99 && f.pts.every(q => q.x > -39.6 && q.x < -39.45
      && q.z < -6.6 && q.z > -19.4) && f.pts.some(q => q.y > 19.7));
    const gable = front.filter(f => f.kind === 'gable');
    const skin = front.filter(f => f.kind === 'finish' && f.finish === 'stucco');
    // Inked edges lying along y 19.75 on either.
    const inked = fs => fs.reduce((n, f) => n + f.pts.filter((q, i) => {
      const p = f.pts[(i + 1) % f.pts.length];
      return Math.abs(q.y - 19.75) < 0.01 && Math.abs(p.y - 19.75) < 0.01 && Math.abs(q.z - p.z) > 0.1 && !(f.seams && f.seams[i]);
    }).length, 0);
    return {
      gableX: [...new Set(gable.map(f => f.pts[0].x.toFixed(3)))],
      skinX: [...new Set(skin.map(f => f.pts[0].x.toFixed(3)))],
      gableFinish: [...new Set(gable.map(f => f.finish))],
      skins: skin.length, inked: inked(gable) + inked(skin),
    };
  }, TIMBER);
  expect(r.gableFinish).toEqual(['stucco']);
  expect(r.skins).toBeGreaterThan(0);
  expect(r.gableX).toEqual(r.skinX);
  expect(r.inked).toBe(0);
});

// THE DARK BOARD STOPS WHERE ITS WALLS END (jb, 2 Dec 2026): "there are
// extra lines on the side of the front gable, opposite side doesn't have
// these lines". The entry roof's Stucco Dark eave boards run 1 ft past the
// stub walls to the house. On one side (z -6.5) that foot is over a 1 ft
// Stucco Dark wall; on the long-wall side (z -19.5) it was over the siding,
// a dark box with lines round it. jb's pick: the dark board ends at the
// stub's corner and the foot over the siding wears the siding.
test('the dark eave board ends at the stub\'s corner; over the siding the board is siding, flush; no sliver under it', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const M = window.DraftHouseMesh;
    const pick = s => {
      const faces = M.build(s).faces;
      // The eave boards' outside faces on each side of the entry.
      const side = (zLo, zHi, sign) => faces.filter(f => f.kind === 'fascia' && !f.drip && M.normalOf(f.pts).z * sign > 0.99
        && f.pts.every(q => q.z > zLo && q.z < zHi && q.x < -38.4 && q.x > -41.6 && q.y > 18.6)
        // (Not the rake board's end, 2" across, at the front corner.)
        && Math.max(...f.pts.map(q => q.x)) - Math.min(...f.pts.map(q => q.x)) > 0.5);
      const span = fs => fs.map(f => `${f.finish}:${Math.min(...f.pts.map(q => q.x)).toFixed(2)}..${Math.max(...f.pts.map(q => q.x)).toFixed(2)}`).sort();
      const skinZ = faces.filter(f => f.kind === 'finish' && f.finish === 'siding_h' && M.normalOf(f.pts).z < -0.99
        && f.pts.some(q => q.x < -39.4) && f.pts.some(q => q.y > 19)).map(f => f.pts[0].z);
      return {
        longSide: span(side(-19.6, -19.54, -1)),
        otherSide: span(side(-6.46, -6.4, 1)),
        boardZ: side(-19.6, -19.54, -1).filter(f => f.finish === 'siding_h').map(f => f.pts[0].z),
        skinZ,
        // The boards' undersides along the two eaves (standing on the walls).
        undersides: faces.filter(f => f.kind === 'fascia' && M.normalOf(f.pts).y < -0.99
          && f.pts.every(q => q.x > -41.4 && q.x < -38.6 && Math.abs(q.y - 18.72) < 0.02)).length,
      };
    };
    // A dark board over siding all along stays dark: the stubs in siding.
    const allSiding = JSON.parse(JSON.stringify(saved));
    allSiding.walls.filter(w => ['wall-69', 'wall-80', 'wall-81', 'wall-82', 'wall-18', 'wall-31'].includes(w.id))
      .forEach(w => { w.finishBands = [{ finishId: 'siding_h', lowFt: 0, toTop: true }]; delete w.sideFinishes; });
    return { timber: pick(saved), sidingStubs: pick(allSiding) };
  }, TIMBER);
  // Long-wall side: dark over the stub (to its corner at x -39.5), siding
  // over the foot of siding wall beyond it.
  expect(r.timber.longSide).toEqual(['siding_h:-39.50..-38.50', 'stucco_dark:-41.55..-39.50']);
  // Its face is flush with the siding's skin (a hair proud), so the two blend.
  r.timber.boardZ.forEach(z => expect(Math.abs(z - r.timber.skinZ[0])).toBeLessThan(0.02));
  // The other side is over the 1 ft Stucco Dark wall: one dark board, as before.
  expect(r.timber.otherSide).toEqual(['stucco_dark:-41.55..-38.50']);
  expect(r.timber.undersides).toBe(0);
  // Walls all siding under it: the board stays the dark stucco picked.
  expect(r.sidingStubs.longSide).toEqual(['stucco_dark:-41.55..-38.50']);
});
