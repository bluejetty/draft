// EVERY WC IN 1 FT TILE ON THE FLOOR PLAN (jb, 11 Dec 2026: "can we always
// place the 1ft white tile in all the WCs" -- "yes also in floor plans
// please"). TIMBER with the TILE taken off its room tags: the 2ND FL's two
// WCs and the MAIN FL's one still lay the tile the FLOORING tool lays, found
// by render-2d's wcTileRooms (the 3D viewer's rule too). A tag laying a
// flooring of its own keeps its room: CARPET on WC 1 leaves one room tiled.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const ROOT = path.join(__dirname, '..');
const timber = () => {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-porch-end-out.draft'), 'utf8'));
  d.roomTags = d.roomTags.map(({ flooring, ...t }) => t);
  return d;
};

test('the floor plan tiles every WC, and a tag\'s own flooring wins', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await h.openEditor(page, { drawing: timber() });
  await page.waitForFunction(() => typeof wcTileRooms === 'function');
  expect(await page.evaluate(() => wcTileRooms().length)).toBe(1);
  await h.openEditor(page, { drawing: timber(), url: '/MODEL.html?level=5' });
  await page.waitForFunction(() => typeof wcTileRooms === 'function');
  const second = await page.evaluate(() => wcTileRooms().map(r => ({ n: r.points.length, tile: r.flooring.type })));
  expect(second.length).toBe(2);
  second.forEach(r => { expect(r.tile).toBe('tile'); expect(r.n).toBeGreaterThanOrEqual(4); });

  const carpet = timber();
  carpet.roomTags = carpet.roomTags.map(t => (t.name === 'WC 1' ? { ...t, flooring: { type: 'carpet' } } : t));
  await h.openEditor(page, { drawing: carpet, url: '/MODEL.html?level=5' });
  await page.waitForFunction(() => typeof wcTileRooms === 'function');
  expect(await page.evaluate(() => wcTileRooms().length)).toBe(1);
  // A picture of the 2ND FL for the thread.
  if (process.env.WC_TILE_SHOT) {
    await h.openEditor(page, { drawing: timber(), url: '/MODEL.html?level=5' });
    await page.waitForTimeout(800);
    await page.mouse.move(640, 368);
    for (let i = 0; i < 7; i += 1) { await page.mouse.wheel(0, -240); await page.waitForTimeout(60); }
    await page.mouse.move(1020, 620);
    await page.waitForTimeout(600);
    await page.screenshot({ path: process.env.WC_TILE_SHOT, clip: { x: 60, y: 60, width: 980, height: 580 } });
  }
  expect(errors).toEqual([]);
});

// THE TILE STAYS IN ITS ROOM (jb, 24 Dec 2026: "also the flooring goes
// outside the WC"). His suite's corner: 2x6 outside walls stepping in, and a
// 2x4 partition ending beside the step, 5 1/2" off the corner. The room's
// ring ran weld to weld and leaned out under the partition in a wedge.
test('the tile keeps to the walls where a partition ends beside a corner', async ({ page }) => {
  const W = (id, a, b, wallType, refLine) => ({ id, levelId: 3, view: 'plan', wallType, refLine,
    start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
  const drawing = { version: 1, board: 'drafting', activeLevelIdx: 0,
    levels: [{ id: 3, name: 'MAIN FL', kind: 'floor', elevation: 0 }],
    walls: [
      W('w', [0, 0], [0, 8], 'stud_2x6', 'right'), W('step', [0, 8], [1, 8], 'stud_2x6', 'right'),
      W('down', [1, 8], [1, 14], 'stud_2x6', 'right'),
      W('part', [1.4583, 7.5417], [12, 7.5417], 'stud_2x4', 'left'),
      W('e', [12, 7.6], [12, 0], 'stud_2x4', 'center'), W('n', [0, 0], [12, 0], 'stud_2x4', 'center'),
    ],
    fixtures: [{ id: 'wc', wallId: 'n', levelId: 3, view: 'plan', kind: 'toilet', offset: 6, width: 3, depth: 28 / 12, side: 1 }] };
  await h.openEditor(page, { drawing });
  await page.waitForFunction(() => typeof wcTileRooms === 'function');
  const rooms = await page.evaluate(() => wcTileRooms().map(r => r.points.map(p => [p.x, p.z])));
  expect(rooms.length).toBe(1);
  // Square, every side: the wedge was a side that leaned.
  rooms[0].forEach(([x, z], i) => {
    const [x2, z2] = rooms[0][(i + 1) % rooms[0].length];
    expect(Math.min(Math.abs(x2 - x), Math.abs(z2 - z)), `side ${i} is square`).toBeLessThan(1e-6);
  });
  // And under the partition nothing: past the step it stops at its line.
  const past = rooms[0].filter(([x]) => x > 1.001).map(([, z]) => z);
  expect(Math.max(...past)).toBeCloseTo(7.5417, 6);
});
