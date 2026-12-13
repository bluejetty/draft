// A POINT BETWEEN TWO AUTO DIMS INSIDE THE HOUSE, TAKEN OUT.
//
// jb, 13 Dec 2026, on the FOUNDATION plan: "i thought i can do it in the
// dims on normal plan but it doesn't work their eithr" -- deleting the point
// between two dims to join them worked on the rows round the outside but not
// on the strings laid along and across a beam (A-DIMS-COLS). Their points
// could not be picked, and the stair opening's interior strings, which could,
// were laid again unchanged: neither reads the per-side points list. Now a
// point of either is kept by its line and the two pieces lay as one.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const FILE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-L-house.draft'), 'utf8'));

async function open(page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: FILE, url: '/MODEL.html?left=1&lpane=drafting&level=1&view=foundation', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  // Laid fresh, so every string carries its layer.
  await page.evaluate(() => { placeAutoDims(1, 'foundation', { fresh: true }); paint(); });
}
// An inner point of a string of `layer` on screen, and the two pieces meeting
// there.
// `inside`: only a string whose line runs inside the house's walls.
const innerPoint = (page, layer, inside) => page.evaluate(({ layer, inside }) => {
  const r = document.getElementById('plan').getBoundingClientRect();
  const ws = (drawing.walls || []).filter(w => Number(w.levelId) === 1);
  const xs = ws.flatMap(w => [w.start.x, w.end.x]), zs = ws.flatMap(w => [w.start.z, w.end.z]);
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  const within = d => (Math.abs(d.start.z - d.end.z) < 1e-6
    ? d.start.z > box.z0 + 0.5 && d.start.z < box.z1 - 0.5
    : d.start.x > box.x0 + 0.5 && d.start.x < box.x1 - 0.5);
  const dims = shownDimensions().filter(d => d.auto && d.layer === layer);
  for (const d of dims) {
    const line = dimDrawnLine(d);
    if (!line || (inside && !within(d))) continue;
    for (const [pt, s] of [['start', line[0]], ['end', line[1]]]) {
      const at = d[pt];
      const other = dims.find(o => o !== d && dimRow(d).includes(o)
        && [o.start, o.end].some(q => Math.hypot(q.x - at.x, q.z - at.z) < 0.01));
      if (!other || s.x < 260 || s.x > r.width - 260 || s.y < 60 || s.y > r.height - 60) continue;
      const len = x => Math.hypot(x.end.x - x.start.x, x.end.z - x.start.z);
      return { x: r.left + s.x, y: r.top + s.y, total: len(d) + len(other),
        count: dims.length };
    }
  }
  return null;
}, { layer, inside });
const lengths = (page, layer) => page.evaluate(layer => shownDimensions()
  .filter(d => d.auto && d.layer === layer)
  .map(d => Math.round(Math.hypot(d.end.x - d.start.x, d.end.z - d.start.z) * 1000) / 1000), layer);

for (const inside of [false, true]) test(`COLUMNS string ${inside ? 'inside the house' : 'outside'}: the point between two pieces picks, DELETE joins them, UNDO splits them`, async ({ page }) => {
  await open(page);
  const p = await innerPoint(page, 'A-DIMS-COLS', inside);
  expect(p).toBeTruthy();
  await page.mouse.move(p.x, p.y);
  await page.mouse.click(p.x, p.y);
  const held = await page.evaluate(() => selection.map(e => ({ type: e.type, point: e.point || null })));
  expect(held).toEqual([expect.objectContaining({ type: 'dimension', point: expect.any(String) })]);
  await page.keyboard.press('Delete');
  const after = await lengths(page, 'A-DIMS-COLS');
  expect(after.length).toBe(p.count - 1);
  expect(after.some(l => Math.abs(l - p.total) < 0.01)).toBe(true);
  // Saved (the strings are laid from this list each time).
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const saved = await h.savedDrawing(page);
  // Inside, kept by its line; outside, by its side as before.
  expect(saved.autoDimPointsOff['1|foundation'].some(o => o.layer === 'A-DIMS-COLS'
    && (inside ? o.line != null && !o.side : o.side && o.line == null))).toBe(true);
  await page.keyboard.press('Control+z');
  expect((await lengths(page, 'A-DIMS-COLS')).length).toBe(p.count);
});
