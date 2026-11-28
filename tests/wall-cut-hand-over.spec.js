// WHAT RIDES A WALL STAYS PUT WHEN THE WALL IS CUT (jb, 28 Nov 2026).
//
// The audit of the fireplace and the SPECIAL finish shapes: a BREAK 12' along
// the TIMBERHOUSE window wall lost two windows, threw the fireplace back on
// to the short piece, and slid a brick SPECIAL 12' along the wall. jb: "all
// looks good go ahead". Doors, windows, fixtures and wall devices are booked
// to a wall by an offset from its start, and a SPECIAL's points by `s` from
// its start; when the wall is cut each must land on the piece it stands on,
// measured from that piece's start, and a SPECIAL across the cut is cut too.
// TRIM had the same blind spot for fixtures and SPECIAL shapes (it already
// moved the doors and windows). One UNDO puts everything back.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b, t, extra = {}) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: t, refLine: 'center', ...extra });
const house = (extra, { fenestrations = [], fixtures = [] } = {}) => ({
  version: 1, planTurn: 0, board: 'drafting',
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 20,
  walls: [
    W('wall-1', [0, 0], [20, 0], 'stud_2x6'), W('wall-2', [20, 0], [20, 14], 'stud_2x6'),
    W('wall-3', [20, 14], [0, 14], 'stud_2x6'), W('wall-4', [0, 14], [0, 0], 'stud_2x6'),
    ...extra,
  ],
  lines: [], floors: [], roofs: [], fenestrations, fixtures, dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
const T6 = 5.5 / 12;
const RECT = (id, s0, s1, h0 = 0, h1 = 3) => ({ id, finishId: 'brick',
  pts: [{ s: s0, h: h0 }, { s: s1, h: h0 }, { s: s1, h: h1 }, { s: s0, h: h1 }] });
const door = (id, wallId, offset) => ({ id, wallId, levelId: 3, view: 'plan', type: 'door',
  layer: 'A-DOOR', offset, width: 2.5, sillHeight: 0, headHeight: 6.6667, doorType: 'int', doorStyle: 'single' });
const fireplace = (id, wallId, offset) => ({ id, wallId, levelId: 3, view: 'plan', kind: 'fireplace', layer: 'A-FIXT',
  offset, width: 5, depth: 19 / 12, side: 1 });

async function open(page, drawing) {
  await h.openEditor(page, { drawing, bucket: h.STORAGE_BUCKET, url: '/MODEL.html?theme=rough&mode=day&level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
}
async function press(page, x, z) {
  const [cx, cy] = (await h.planFrame(page)).at(x, z);
  await page.mouse.move(cx, cy);
  await page.mouse.click(cx, cy);
  await page.waitForTimeout(120);
}
async function saved(page) {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
}
const r3 = v => Math.round(v * 1000) / 1000;
const box = sp => sp && [r3(Math.min(...sp.pts.map(p => p.s))), r3(Math.max(...sp.pts.map(p => p.s)))];
const wallOf = (d, id) => d.walls.find(w => w.id === id);
const onZ = (d, z) => d.walls.filter(w => Math.abs(w.start.z - z) < 1e-6 && Math.abs(w.end.z - z) < 1e-6);

test('BREAK: the door, the fireplace and the SPECIAL shapes past the break go on to the new piece, where they stood; UNDO puts them back', async ({ page }) => {
  // A partition 2' -> 18' along z = 7; broken at x = 8, 6' along it.
  await open(page, house([W('wall-5', [2, 7], [18, 7], 'stud_2x4', { finishSpecials: [RECT('sp1', 1, 9), RECT('sp2', 10, 12)] })],
    { fenestrations: [door('fenestration-1', 'wall-5', 10)], fixtures: [fireplace('fp', 'wall-5', 14)] }));
  await press(page, 4, 7);
  await page.locator('#model-break').click();
  await press(page, 8, 7);
  await page.keyboard.press('Enter');
  let d = await saved(page);
  const pieces = onZ(d, 7);
  expect(pieces.length, 'two pieces').toBe(2);
  const near = wallOf(d, 'wall-5'), far = pieces.find(w => w.id !== 'wall-5');
  expect([near.end.x, far.start.x].map(r3)).toEqual([8, 8]);
  const dr = d.fenestrations.find(f => f.id === 'fenestration-1');
  expect([dr.wallId, r3(dr.offset)], 'the door: still at x = 12, now 4\' along the new piece').toEqual([far.id, 4]);
  const fp = d.fixtures.find(f => f.id === 'fp');
  expect([fp.wallId, r3(fp.offset)], 'the fireplace: still at x = 16').toEqual([far.id, 8]);
  // sp1 ran across the break: cut there. sp2 lay past it: moved over whole.
  expect((near.finishSpecials || []).map(box), 'the near piece keeps the part of sp1 before the break').toEqual([[1, 6]]);
  expect((far.finishSpecials || []).map(sp => [sp.id, ...box(sp)]), 'the far piece takes the rest, from its own start')
    .toEqual([['sp1', 0, 3], ['sp2', 4, 6]]);

  await page.keyboard.press('Control+z');
  d = await saved(page);
  expect(onZ(d, 7).length, 'one wall again').toBe(1);
  expect(r3(wallOf(d, 'wall-5').end.x)).toBe(18);
  expect(wallOf(d, 'wall-5').finishSpecials.map(box)).toEqual([[1, 9], [10, 12]]);
  const dr2 = d.fenestrations.find(f => f.id === 'fenestration-1');
  const fp2 = d.fixtures.find(f => f.id === 'fp');
  expect([dr2.wallId, r3(dr2.offset), fp2.wallId, r3(fp2.offset)]).toEqual(['wall-5', 10, 'wall-5', 14]);
});

test('TRIM out the middle: a SPECIAL is cut at both edges of the gap, the far part measured from the far piece; UNDO makes it whole', async ({ page }) => {
  await open(page, house([W('wall-5', [-3, 7], [23, 7], 'stud_2x4', { finishSpecials: [RECT('sp1', 0, 26)] })]));
  await page.keyboard.press('q');
  await press(page, 10, 7);
  let d = await saved(page);
  const near = wallOf(d, 'wall-5'), far = onZ(d, 7).find(w => w.id !== 'wall-5');
  const stub = r3(3 - T6 / 2);
  expect(near.finishSpecials.map(box), 'the near piece: up to where it now stops').toEqual([[0, stub]]);
  expect(far.finishSpecials.map(box), 'the far piece: from its own start').toEqual([[0, stub]]);
  await page.keyboard.press('Control+z');
  d = await saved(page);
  expect(onZ(d, 7).length).toBe(1);
  expect(wallOf(d, 'wall-5').finishSpecials.map(box)).toEqual([[0, 26]]);
});

test('EXTEND at the start end: the fireplace and the SPECIAL stay where they stood; UNDO puts them back', async ({ page }) => {
  // Runs from 2' short of the front wall's inside face, north; EXTEND at that
  // end runs its START on 2' to the face.
  const z0 = T6 / 2 + 2;
  await open(page, house([W('wall-5', [8, z0], [8, 13], 'stud_2x4', { finishSpecials: [RECT('sp1', 1, 3)] })],
    { fixtures: [fireplace('fp', 'wall-5', 6)] }));
  await page.keyboard.press('x');
  await press(page, 8, z0 + 0.3);
  let d = await saved(page);
  expect(r3(wallOf(d, 'wall-5').start.z), 'the start ran on 2\'').toBe(r3(T6 / 2));
  expect(r3(d.fixtures[0].offset), 'the fireplace measured from the new start: 2\' more').toBe(8);
  expect(wallOf(d, 'wall-5').finishSpecials.map(box), 'and the SPECIAL').toEqual([[3, 5]]);
  await page.keyboard.press('Control+z');
  d = await saved(page);
  expect(r3(d.fixtures[0].offset)).toBe(6);
  expect(wallOf(d, 'wall-5').finishSpecials.map(box)).toEqual([[1, 3]]);
});
