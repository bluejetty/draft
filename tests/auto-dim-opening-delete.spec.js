// A STAIR OPENING'S DIMENSION STRING DELETES, AND STAYS DELETED.
//
// jb, 14 Dec 2026, TIMBER MAIN FL FLOOR LAYOUT: "i can't delete this
// dimension". The row under the plan (wall to opening, opening, opening to
// wall) is the stair opening's string, sent outside the plan because the
// opening hugs the wall, and it sits on the INT WALLS layer. DELETE filed it
// off (the whole S row, or one piece) but only the perimeter stack read
// those records, so the next lay put the string straight back.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const FILE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-jb-timber-stair-headroom.draft'), 'utf8'));

const sInt = page => page.evaluate(() => shownDimensions()
  .filter(d => d.auto && d.layer === 'A-DIMS-INT' && autoDimSide(d) === 'S')
  .map(d => `${d.start.x.toFixed(2)}>${d.end.x.toFixed(2)}`).sort());

const open = page => h.openEditor(page, { drawing: FILE,
  url: '/MODEL.html?level=3&view=floor&lpane=drafting&left=1&right=1&pane=levels', webgl: false });

const spotOf = (page, endX) => page.evaluate(x => {
  const d = shownDimensions().find(q => q.auto && q.layer === 'A-DIMS-INT' && autoDimSide(q) === 'S'
    && Math.abs(Math.max(q.start.x, q.end.x) - x) < 0.01);
  const line = dimDrawnLine(d);
  const r = document.getElementById('plan').getBoundingClientRect();
  return { x: r.left + (line[0].x + line[1].x) / 2, y: r.top + (line[0].y + line[1].y) / 2 };
}, endX);

test('MAIN FL FLOOR LAYOUT: the stair opening line picked whole is deleted, and a re-lay keeps it off', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page);
  await expect.poll(() => sInt(page)).toEqual(['-22.42>2.00', '-38.50>-22.42', '-39.50>-38.50']);
  // One click a piece, the same piece again its whole line -- jb's pick.
  const spot = await spotOf(page, 2);
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.click(spot.x, spot.y);
  await page.waitForTimeout(400);
  await page.mouse.click(spot.x, spot.y);
  await expect(page.locator('body')).toContainText(/whole dimension line picked: 3 pieces/i);
  await page.keyboard.press('Delete');
  expect(await sInt(page)).toEqual([]);
  await page.evaluate(() => { placeAutoDims(3, 'floor'); paint(); });
  expect(await sInt(page)).toEqual([]);
  // UNDO puts it back.
  await page.keyboard.press('Control+z');
  expect(await sInt(page)).toHaveLength(3);
});

test('MAIN FL FLOOR LAYOUT: one piece of the stair opening line is deleted alone and stays so', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page);
  await expect.poll(() => sInt(page)).toHaveLength(3);
  await page.evaluate(() => {
    const d = shownDimensions().find(q => q.auto && q.layer === 'A-DIMS-INT' && autoDimSide(q) === 'S'
      && Math.abs(Math.max(q.start.x, q.end.x) - 2) < 0.01);
    setSelection([{ type: 'dimension', item: d }]);
    deleteSelection();
  });
  expect(await sInt(page)).toEqual(['-38.50>-22.42', '-39.50>-38.50']);
  await page.evaluate(() => { placeAutoDims(3, 'floor'); paint(); });
  expect(await sInt(page)).toEqual(['-38.50>-22.42', '-39.50>-38.50']);
  expect(await page.evaluate(() => drawing.autoDimPiecesOff['3|floor']))
    .toEqual([expect.objectContaining({ side: 'S', layer: 'A-DIMS-INT', kind: 'opening' })]);
});

// AND A BEAM'S POSTS STRING (A-DIMS-COLS) the same way: it was taken out of
// the list and the next lay put it back. REGENERATE brings it back on purpose.
test('MAIN FL FLOOR LAYOUT: a COLS piece deleted stays off a re-lay; REGENERATE puts it back', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page);
  const cols = () => page.evaluate(() => shownDimensions().filter(d => d.auto && d.layer === 'A-DIMS-COLS')
    .map(d => `${d.start.x.toFixed(2)},${d.start.z.toFixed(2)}>${d.end.x.toFixed(2)},${d.end.z.toFixed(2)}`).sort());
  // Laid fresh first: the fixture's stored strings are from an older lay,
  // some slid, and REGENERATE at the end lays them fresh.
  await page.evaluate(() => { regenerateAutoDims(3, 'floor'); paint(); });
  await expect.poll(async () => (await cols(page)).length).toBeGreaterThan(1);
  const before = await cols();
  const gone = await page.evaluate(() => {
    const d = shownDimensions().filter(q => q.auto && q.layer === 'A-DIMS-COLS')[0];
    setSelection([{ type: 'dimension', item: d }]);
    deleteSelection();
    return `${d.start.x.toFixed(2)},${d.start.z.toFixed(2)}>${d.end.x.toFixed(2)},${d.end.z.toFixed(2)}`;
  });
  expect(await cols()).toEqual(before.filter(k => k !== gone));
  await page.keyboard.press('Control+z');
  expect(await cols()).toEqual(before);
  await page.evaluate(() => {
    const d = shownDimensions().filter(q => q.auto && q.layer === 'A-DIMS-COLS')[0];
    setSelection([{ type: 'dimension', item: d }]);
    deleteSelection();
  });
  await page.evaluate(() => { placeAutoDims(3, 'floor'); paint(); });
  expect(await cols()).toEqual(before.filter(k => k !== gone));
  await page.evaluate(() => {
    regenerateAutoDims(3, 'floor');
    paint();
  });
  expect(await cols()).toEqual(before);
});
