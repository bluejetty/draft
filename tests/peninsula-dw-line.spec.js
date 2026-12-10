// THE SINK GOES TIGHT TO A DW IN A PENINSULA (jb, 9 Dec 2026: "sink still
// won't push up against the DW" -- "about 5" gap still"). His DW, dragged
// inside a free peninsula, had slid its own copy of the peninsula's line
// 7 1/2" rather than its offset, so the sink read the DW 7 1/2" short of
// where it was drawn and stopped at the centre. A file like his reads back
// with the DW on the peninsula's line, where it was drawn; a DW dragged
// inside the peninsula now slides its offset along the peninsula's line.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8 });
// A line up the sheet at x = 8, as jb's peninsula's runs.
const LINE = (z0) => ({ id: 'free:pen', start: { x: 8, y: 0, z: z0 }, end: { x: 8, y: 0, z: z0 - 48 },
  wallType: 'stud_2x4', refLine: 'center', levelId: 3, view: 'plan' });
const PEN = { id: 'pen', wallId: null, host: LINE(32), levelId: 3, view: 'plan', kind: 'island', layer: 'A-FIXT',
  offset: 24, width: 8, depth: 2, side: 1, overhang: { front: 1.125, back: 1 / 12, left: 0, right: 1 / 12 },
  kneeWall: true, sink: 'double', peninsula: -1 };
// jb's DW: offset 26.375 on a copy of the line 0.625' further on, so it
// stands at 27 on the peninsula's own -- tight at the free end.
const DW = { id: 'dw', wallId: null, host: LINE(32 - 0.625), levelId: 3, view: 'plan', kind: 'dish', layer: 'A-FIXT',
  offset: 26.375, width: 2, depth: 2, side: 1 };
const drawing = () => ({
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 20,
  walls: [W('a', [0, 0], [30, 0]), W('b', [0, 0], [0, 14])],
  fixtures: [PEN, DW],
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
async function open(page) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: drawing(), bucket: 'model-drawing', url: '/MODEL.html?left=1&lpane=build&level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  await h.armFromRail(page, 'select');
}
const state = page => page.evaluate(() => {
  const FG = window.DraftFixtureGeometry;
  const pen = drawing.fixtures.find(f => f.id === 'pen'), dw = drawing.fixtures.find(f => f.id === 'dw');
  const zOf = f => { const c = FG.fixtureGeometry(drawing.walls, f).corners.map(p => p.z); return [Math.min(...c), Math.max(...c)]; };
  const r = FG.islandSinkRing(pen, FG.fixtureGeometry(drawing.walls, pen));
  return { dwOffset: dw.offset, dwStart: dw.host.start.z, penStart: pen.host.start.z, dwZ: zOf(dw),
    sinkZ: [Math.min(r[0].z, r[2].z), Math.max(r[0].z, r[2].z)], sinkX: (r[0].x + r[2].x) / 2, penZ: zOf(pen) };
});
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

test('jb\'s DW on a copy of the line reads back onto the peninsula\'s line, drawn where it was; the sink drags tight to it', async ({ page }) => {
  await open(page);
  let s = await state(page);
  expect(s.dwStart).toBeCloseTo(s.penStart, 6);
  expect(s.dwOffset).toBeCloseTo(27, 6);
  // Drawn where it always was: at the peninsula's free end.
  expect(s.dwZ[0]).toBeCloseTo(32 - 27 - 1, 4);
  // Pick the peninsula, drag its sink toward the DW (down the sheet is
  // toward the free end: the line runs to -z).
  const fr = await h.planFrame(page);
  await page.mouse.click(...fr.at(s.sinkX, s.penZ[1] - 0.6));
  await page.waitForTimeout(150);
  const cz = (s.sinkZ[0] + s.sinkZ[1]) / 2;
  await page.mouse.move(...fr.at(s.sinkX, cz));
  await page.mouse.down();
  await page.mouse.move(...fr.at(s.sinkX, cz - 0.5), { steps: 6 });
  await page.mouse.move(...fr.at(s.sinkX, cz - 2), { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  s = await state(page);
  await expect(page.locator('#strip-message')).toContainText('tight against the DW');
  expect(s.sinkZ[0]).toBeCloseTo(s.dwZ[1], 4);
});

test('a DW dragged inside the peninsula slides its offset along the peninsula\'s line, not a line of its own', async ({ page }) => {
  await open(page);
  let s = await state(page);
  const fr = await h.planFrame(page);
  const dwMid = (s.dwZ[0] + s.dwZ[1]) / 2;
  await page.mouse.click(...fr.at(s.sinkX, dwMid));
  await page.waitForTimeout(150);
  await page.mouse.move(...fr.at(s.sinkX, dwMid));
  await page.mouse.down();
  await page.mouse.move(...fr.at(s.sinkX, dwMid + 0.3), { steps: 6 });
  await page.mouse.move(...fr.at(s.sinkX, dwMid + 0.6), { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  s = await state(page);
  // Still on the peninsula's own line; it moved by its offset.
  expect(s.dwStart).toBeCloseTo(s.penStart, 6);
  expect(s.dwOffset).toBeLessThan(27 - 0.1);
  // Never over the centred sink.
  expect(s.dwZ[1]).toBeLessThanOrEqual(s.sinkZ[0] + 1e-6);
});
