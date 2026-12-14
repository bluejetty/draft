// ONE AUTO DIM DELETED, AND ONLY THAT ONE.
//
// jb, 14 Dec 2026, TIMBER's ROOF plan: "when i delete this dimension a few
// others also get deleted too but i want to keep those other ones". The
// picked 4'-0" was the roof stack's second CORNERS string (every roof edge),
// alone on its line outside the first (roof edge to wall faces). A lone
// piece that was its whole LINE took its whole ROW off -- and a row off is
// every string of that layer on that side, so the first string's five pieces
// went with it. Now it is one piece off, kept by its stack and which string
// of the layer it is, so the first string's own 4'-0" over the same two ends
// stays too.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const FILE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-jb-timber-roof-dim.draft'), 'utf8'));

const shown = page => page.evaluate(() => shownDimensions()
  .filter(d => d.auto && d.layer === 'A-DIMS-EXT' && autoDimSide(d) === 'S')
  .map(d => `${d.start.x},${d.start.z}>${d.end.x},${d.end.z}`).sort());

test('ROOF plan: DELETE on the lone 4\'-0" takes only it; UNDO, save and a re-lay keep it so', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: FILE, url: '/MODEL.html?level=7&lpane=drafting&left=1&right=1&pane=levels', webgl: false });
  await expect.poll(() => shown(page)).toHaveLength(6);
  const before = await shown(page);
  // The lone one: its own line, outside the main roof's string.
  const spot = await page.evaluate(() => {
    const d = shownDimensions().find(x => x.auto && x.layer === 'A-DIMS-EXT' && autoDimSide(x) === 'S'
      && Math.abs(x.start.z - 8.25) < 0.01);
    const line = dimDrawnLine(d);
    const r = document.getElementById('plan').getBoundingClientRect();
    return { x: r.left + (line[0].x + line[1].x) / 2, y: r.top + (line[0].y + line[1].y) / 2 };
  });
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.click(spot.x, spot.y);
  const held = await page.evaluate(() => selection.map(e => ({ type: e.type, z: e.item.start.z, point: e.point || null })));
  expect(held).toEqual([{ type: 'dimension', z: 8.25, point: null }]);
  await page.keyboard.press('Delete');
  const after = await shown(page);
  expect(after).toEqual(before.filter(k => !k.includes(',8.25')));
  expect(after).toHaveLength(5);
  await expect(page.locator('body')).toContainText(/That piece is off/i);
  // UNDO puts it back.
  await page.keyboard.press('Control+z');
  expect(await shown(page)).toEqual(before);
  // Again, and a re-lay (what a move or a redraw does) keeps it off and the
  // rest on.
  await page.mouse.click(spot.x, spot.y);
  await page.keyboard.press('Delete');
  expect(await shown(page)).toEqual(after);
  await page.evaluate(() => { placeAutoDims(7, 'plan'); paint(); });
  expect(await shown(page)).toEqual(after);
  // Saved with the file.
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const saved = await h.savedDrawing(page);
  expect(saved.autoDimRowsOff['7|plan']).not.toContain('S:A-DIMS-EXT');
  expect(saved.autoDimPiecesOff['7|plan'].some(p => p.side === 'S' && p.layer === 'A-DIMS-EXT'
    && Math.abs(p.a + 45.5) < 0.01 && Math.abs(p.b + 41.5) < 0.01 && p.nth === 1 && Number.isFinite(p.own))).toBe(true);
});

test('ROOF plan: every S CORNERS piece picked still takes the row off, and the rows outside step in', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: FILE, url: '/MODEL.html?level=7&lpane=drafting&left=1&right=1&pane=levels', webgl: false });
  await expect.poll(() => shown(page)).toHaveLength(6);
  await page.evaluate(() => {
    setSelection(shownDimensions().filter(d => d.auto && d.layer === 'A-DIMS-EXT' && autoDimSide(d) === 'S')
      .map(item => ({ type: 'dimension', item })));
    deleteSelection();
  });
  expect(await shown(page)).toHaveLength(0);
  expect(await page.evaluate(() => drawing.autoDimRowsOff['7|plan'])).toContain('S:A-DIMS-EXT');
});
