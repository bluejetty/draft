// THE FENS ROW LOCATES OPENINGS FROM THE EXTERIOR CORNERS (jb, 1 Dec 2026, on
// the TIMBER entry: "the FENS layer of dimensions should also identify the EXT
// CORNER walls too - see where the dim is 13' - should be 6'6 on each side I
// think"). The opening row used to run corner of the house -> opening centres
// -> far corner, straight past a jog or a short wall standing out between
// them. It now stops at the side's jogs and at any wall standing out from the
// side, so each opening reads from the corner nearest it.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const V = (x, z) => ({ x, y: 0, z });
const W = (id, a, b, extra = {}) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: V(...a), end: V(...b), ...extra });
const BOX = (walls, fenestrations) => ({
  version: 1, board: 'drafting',
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  walls, fenestrations,
  outlines: [{ id: 'o1', levelId: 3, points: [V(0, 0), V(30, 0), V(30, 20), V(0, 20)] }],
  dimensions: [], lines: [], floors: [], roofs: [], shapes: [], surfaceOpenings: [], stairs: [],
  notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
const HOUSE = [W('n', [0, 0], [30, 0]), W('e', [30, 0], [30, 20]), W('s', [30, 20], [0, 20]), W('w', [0, 20], [0, 0])];

// Each W/N row as its points along the string, by layer.
const rowsOn = (page, side) => page.evaluate(side => {
  regenerateAutoDims(3, 'plan');
  const by = {};
  dimensions().filter(d => d.auto && Number(d.levelId) === 3 && autoDimSide(d) === side).forEach(d => {
    const k = side === 'W' || side === 'E' ? 'z' : 'x';
    (by[d.layer] = by[d.layer] || new Set()).add(+d.start[k].toFixed(3)).add(+d.end[k].toFixed(3));
  });
  return Object.fromEntries(Object.entries(by).map(([k, v]) => [k, [...v].sort((a, b) => a - b)]));
}, side);

test('jb\'s TIMBER entry: the door row stops at the corner wall and reads 6\'-6" each side', async ({ page }) => {
  const saved = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-main-end-out.draft'), 'utf8'));
  // The sidelight door centred in its 13' wall, as jb has it now.
  saved.fenestrations.forEach(f => { if (f.wallId === 'wall-19') f.offset = 6.5; });
  await h.openEditor(page, { drawing: saved, url: '/MODEL.html?level=3', webgl: false });
  const rows = await rowsOn(page, 'W');
  expect(rows['A-DIMS-FENS']).toEqual([-19.5, -13, -6.5, 0]);
});

test('a wall standing out from the side joins the row; a partition, a free wall and a side with no opening do not', async ({ page }) => {
  const walls = [...HOUSE,
    W('stub', [0, 4], [-2, 4]),        // stands out west from the west face
    W('part', [0, 14], [8, 14]),       // partition inside: the INT row's
    W('free', [-6, 16], [-3, 16]),     // clear of the house: not a corner of it
    W('nstub', [20, 0], [20, -2]),     // stands out north, on a side with no opening
  ];
  const fen = [{ id: 'f1', wallId: 'w', levelId: 3, view: 'plan', type: 'door', offset: 10, width: 3, headHeight: 6.67 }];
  await h.openEditor(page, { drawing: BOX(walls, fen), url: '/MODEL.html?level=3', webgl: false });
  const west = await rowsOn(page, 'W');
  expect(west['A-DIMS-FENS']).toEqual([0, 4, 10, 20]);
  const north = await rowsOn(page, 'N');
  expect(north['A-DIMS-FENS']).toBeUndefined();
});

test('a jog in the footprint is a corner the openings are located from', async ({ page }) => {
  const saved = BOX([W('n', [0, 0], [30, 0]), W('e', [30, 0], [30, 20]), W('s', [30, 20], [2, 20]),
    W('j1', [2, 20], [2, 12]), W('j2', [2, 12], [0, 12]), W('w', [0, 12], [0, 0])],
  [{ id: 'f1', wallId: 'w', levelId: 3, view: 'plan', type: 'window', offset: 6, width: 4, sillHeight: 3, headHeight: 6.67 }]);
  saved.outlines[0].points = [V(0, 0), V(30, 0), V(30, 20), V(2, 20), V(2, 12), V(0, 12)];
  await h.openEditor(page, { drawing: saved, url: '/MODEL.html?level=3', webgl: false });
  const west = await rowsOn(page, 'W');
  expect(west['A-DIMS-FENS']).toEqual([0, 6, 12, 20]);
});
