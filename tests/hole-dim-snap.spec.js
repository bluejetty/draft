// A FLOOR OPENING'S CORNERS CATCH THE DIMENSION, AND HOLD IT (jb, 2 Dec
// 2026): "can you check to make sure the snaps nodes on the hole i can use
// for dimensionsing". A stair's well and a hole drawn by hand are loops on
// FLOOR LAYOUT like the floor they are cut in: their corners are nodes and
// their edges faces, and a hand dimension put on a corner names it (ref
// kind 'hole'), so it follows when the opening is reshaped.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const BOX = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
const wall = (id, a, b, levelId) => ({ id, start: a, end: b, levelId, view: 'plan',
  wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' });
const WELL = [P(-5, -1), P(-5, -12), P(-9, -12), P(-9, -1)];
const HOLE = [P(-20, -8), P(-24, -8), P(-24, -11), P(-20, -11)];
const FILE = () => ({
  version: 1, board: 'drafting',
  levels: [{ id: 5, name: '2ND FL', elev: 9, visible: true }, { id: 3, name: 'MAIN FL', elev: 0, visible: true }],
  activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: BOX.map((a, i) => wall(`s-${i}`, a, BOX[(i + 1) % 4], 5)),
  fenestrations: [], lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [],
  shapes: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [],
  levelLocks: [], underlays: [],
  stairs: [{ id: 1, levelId: 5, view: 'plan', start: P(-7, -1.5), end: P(-7, -12), widthFt: 3,
    riseFt: 9, risers: 14, treadRunIn: 10, rail: 'left', shape: 'straight' }],
  floors: [{ id: 'second', levelId: 5, view: 'floor', structure: 'floor', thickness: 1.0521, points: BOX }],
  surfaceOpenings: [
    { id: 'well', hostType: 'floor', hostId: 'second', levelId: 5, stairId: 1, points: WELL },
    { id: 'hole', hostType: 'floor', hostId: 'second', levelId: 5, points: HOLE },
  ],
});

async function arm(page) {
  await page.evaluate(() => document.activeElement?.blur?.());
  const key = page.locator('[data-tool-key="dimension"]');
  if (await key.getAttribute('aria-pressed') !== 'true') await page.keyboard.press('d');
  await expect(key).toHaveAttribute('aria-pressed', 'true');
}
async function dim(page, at, a, b, stand) {
  await arm(page);
  for (const pt of [a, b]) {
    await page.mouse.move(...at(...pt));
    await page.waitForTimeout(60);
    await page.mouse.click(...at(...pt));
    await page.waitForTimeout(60);
  }
  await page.keyboard.press('Enter');
  await page.mouse.click(...at(...stand));
  await page.waitForTimeout(60);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
}

test('DIMENSION on FLOOR LAYOUT lands on a stair well\'s and a hand hole\'s corners, holds them, and follows a reshape', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: FILE(), url: '/MODEL.html?right=1&level=5&view=floor', webgl: false });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  const f = await h.planFrame(page);
  // Pressed an inch off each corner, outside the opening.
  await dim(page, f.at, [-4.92, -12.08], [-9.08, -12.08], [-7, -14]);
  await dim(page, f.at, [-19.92, -7.92], [-24.08, -7.92], [-22, -6]);
  const dims = await page.evaluate(() => drawing.dimensions.filter(d => d.layer === 'A-DIMS-HAND')
    .map(d => ({ s: [d.start.x, d.start.z], e: [d.end.x, d.end.z],
      refs: [d.startRef, d.endRef].map(r => (r ? `${r.kind}:${r.id}:${r.end}` : null)) })));
  expect(dims.length, JSON.stringify(dims)).toBe(2);
  const well = dims.find(d => d.refs.every(r => r && r.startsWith('hole:well')));
  const hole = dims.find(d => d.refs.every(r => r && r.startsWith('hole:hole')));
  expect(well, JSON.stringify(dims)).toBeTruthy();
  expect(hole, JSON.stringify(dims)).toBeTruthy();
  // On the corners exactly (the string itself stands off where it was put).
  expect([well.s[0], well.e[0]].sort((a, b) => a - b)).toEqual([-9, -5]);
  expect([hole.s[0], hole.e[0]].sort((a, b) => a - b)).toEqual([-24, -20]);
  // The file keeps what each end holds.
  const read = await page.evaluate(() => window.DraftDrawingFormat.dimensions(
    drawing.dimensions.filter(d => d.layer === 'A-DIMS-HAND'), new Set([5]))
    .map(d => [d.startRef, d.endRef].map(r => (r ? `${r.kind}:${r.id}:${r.end}` : null)).sort().join(' ')));
  expect(read.sort()).toEqual(['hole:hole:0 hole:hole:1', 'hole:well:1 hole:well:2']);
  // The hand hole's far edge pushed out a foot: the dimension reads 5'.
  const after = await page.evaluate(() => {
    const o = drawing.surfaceOpenings.find(x => x.id === 'hole');
    o.points.forEach(p => { if (p.x < -22) p.x = -25; });
    paint();
    const d = drawing.dimensions.filter(x => x.layer === 'A-DIMS-HAND')
      .find(x => [x.startRef, x.endRef].every(r => r && r.id === 'hole'));
    return Math.abs(d.start.x - d.end.x);
  });
  expect(after).toBeCloseTo(5, 6);
});
