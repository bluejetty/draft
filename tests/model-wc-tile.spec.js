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
