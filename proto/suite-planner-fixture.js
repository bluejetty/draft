// A SMALL BUILDING OF SUITES, for the SUITE PLANNER's checks (suites/,
// jb 17 Dec 2026). Built here rather than saved as a .draft so every number
// the checks expect can be read off the lines below.
//
// THE SHELL: a 120' x 62' ICF box on MAIN FL, 2ND FL and the FOUNDATION,
// drawn round so each wall's body lies inside its line ('left' reference).
//
// THE SUITES, two types, each one floor drawn on MAIN FL (level 3):
//   1BD  26' x 30': an ICF wall along its front (z = 0), 2x6 round the rest,
//        one 2x4 inside.
//   2BD  36' x 30', the same make-up.
// Placed as holograms with mode 'suite', the way MODEL places them:
//   h1   1BD on MAIN FL, slid 10' along: stands 10..36 x 0..30.
//   h2   1BD on MAIN FL, slid 40':       stands 40..66 x 0..30.
//   h3   1BD exactly on h2 -- the same suite twice, STACKED.
//   h4   2BD on 2ND FL (levelMap 3 -> 5), mirrored and turned 180 about its
//        middle, slid to the back wall: stands 60..96 x 32..62.
//   h5   2BD, hidden -- not on the plan, not counted.
//   h6   an ordinary blue hologram (an existing house) -- not a suite.
//
// buildCompiled (at the bottom) brings two of these in whole, as a compiled
// site plan does.
const ICF = 'icf', S6 = 'stud_2x6', S4 = 'stud_2x4';
const LEVELS = [
  { id: 8, name: 'SITE', elev: 0, visible: true },
  { id: 7, name: 'ROOF', elev: 18, visible: true },
  { id: 5, name: '2ND FL', elev: 9, visible: true },
  { id: 3, name: 'MAIN FL', elev: 0, visible: true },
  { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
];
const P = (x, z) => ({ x, y: 0, z });
let seq = 0;
const wall = (a, b, wallType, levelId, refLine = 'left') => ({
  id: `wall-${++seq}`, start: P(...a), end: P(...b), levelId, view: 'plan', wallType,
  baseHeight: 0, topHeight: 8, refLine,
});

const shellWalls = levelId => [
  wall([0, 0], [120, 0], ICF, levelId),
  wall([120, 0], [120, 62], ICF, levelId),
  wall([120, 62], [0, 62], ICF, levelId),
  wall([0, 62], [0, 0], ICF, levelId),
];

const suite = (name, w) => ({
  version: 1, levels: LEVELS.map(l => ({ ...l })), activeLevelIdx: 3, suiteKind: 'residential',
  walls: [
    wall([0, 0], [w, 0], ICF, 3),
    wall([w, 0], [w, 30], S6, 3),
    wall([w, 30], [0, 30], S6, 3),
    wall([0, 30], [0, 0], S6, 3),
    wall([w / 2, 0.94], [w / 2, 20], S4, 3, 'center'),
  ],
  fenestrations: [], fixtures: [], dimensions: [], notes: [], name,
});

const holo = (id, name, source, extra) => ({
  id, name, x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, hidden: false, flip: false,
  mode: 'suite', source, layer: 'HOLOGRAM', ...extra,
});

function buildDrawing() {
  seq = 0;
  const one = suite('1BD', 26), two = suite('2BD', 36);
  const house = { version: 1, levels: LEVELS.map(l => ({ ...l })), walls: [wall([0, 0], [20, 0], S6, 3)] };
  return {
    version: 1,
    levels: LEVELS.map(l => ({ ...l })),
    activeLevelIdx: 3,
    planTurn: 0,
    walls: [...shellWalls(3), ...shellWalls(5), ...shellWalls(1)],
    fenestrations: [], fixtures: [], dimensions: [], notes: [],
    holograms: [
      holo('h1', '1BD', one, { x: 10, pivotX: 13, pivotZ: 15 }),
      holo('h2', '1BD', one, { x: 40, pivotX: 13, pivotZ: 15 }),
      holo('h3', '1BD', one, { x: 40, pivotX: 13, pivotZ: 15 }),
      holo('h4', '2BD', two, { x: 60, z: 32, angleDeg: 180, flip: true, pivotX: 18, pivotZ: 15, levelMap: { 3: 5 } }),
      holo('h5', '2BD', two, { x: 0, z: 32, hidden: true, pivotX: 18, pivotZ: 15 }),
      { ...holo('h6', 'OLD HOUSE', house, { x: 200 }), mode: undefined },
    ],
  };
}

// A COMPILED PLAN (jb, 17 Dec 2026): a site with two phases brought in
// whole, each one the building above with its suites inside it.
//   P1   PHASE1, turned 90 and slid 300' along x: a point (x, z) of the
//        building lands at (300 - z, x). Its h1 stands 270..300 x 10..36;
//        its h4 (2ND FL) 238..268 x 60..96.
//   P2   PHASE2, slid 200' along z, with its h1 switched off inside it.
function buildCompiled() {
  return {
    version: 1,
    levels: LEVELS.map(l => ({ ...l })),
    activeLevelIdx: 3,
    planTurn: 0,
    walls: [], fenestrations: [], fixtures: [], dimensions: [], notes: [],
    holograms: [
      holo('P1', 'PHASE1', buildDrawing(), { x: 300, angleDeg: 90 }),
      holo('P2', 'PHASE2', buildDrawing(), { z: 200, hiddenInside: ['h1'] }),
    ],
  };
}

module.exports = { buildDrawing, buildCompiled };
