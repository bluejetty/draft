// EACH SHEET ITS OWN BEAM ROW (jb, 15 Dec 2026, "Each sheet its own string").
//
// The MAIN FL FLOOR LAYOUT and the FOUNDATION sheet both lay a column string
// for the main floor beam, one each side of it. The layout's was filed with
// the foundation's records, so the two sheets wrote one set of records and
// whichever laid last wiped the other's string. Now the layout files its own
// string on its own sheet (`framesUnder`), and a lay on one sheet leaves the
// other's alone.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const FILE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-jb-timber-stair-headroom.draft'), 'utf8'));

const rowOf = (page, level, view) => page.evaluate(({ level, view }) => (drawing.dimensions || [])
  .filter(d => d.auto && d.layer === 'A-DIMS-COLS' && Number(d.levelId) === level && d.view === view)
  .map(d => `${d.start.x.toFixed(2)},${d.start.z.toFixed(2)}>${d.end.x.toFixed(2)},${d.end.z.toFixed(2)}`).sort(),
{ level, view });

test('MAIN FL FLOOR LAYOUT and FOUNDATION each keep their own beam row through the other\'s lay', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: FILE,
    url: '/MODEL.html?level=3&view=floor&lpane=drafting&left=1&right=1&pane=levels', webgl: false });
  await page.evaluate(() => { placeAutoDims(1, 'foundation'); placeAutoDims(3, 'floor'); paint(); });
  const layout = await rowOf(page, 3, 'floor');
  const fdn = await rowOf(page, 1, 'foundation');
  expect(layout.length).toBeGreaterThan(1);
  expect(fdn.length).toBeGreaterThan(1);
  // Two strings in two places, each on its own sheet.
  expect(layout).not.toEqual(fdn);
  expect(await page.evaluate(() => drawing.dimensions.filter(d => d.layer === 'A-DIMS-COLS'
    && Number(d.levelId) === 3 && d.view === 'floor').every(d => d.framesUnder === true))).toBe(true);
  // The layout shows its own string and not the foundation's.
  const shown = await page.evaluate(() => shownDimensions().filter(d => d.layer === 'A-DIMS-COLS')
    .map(d => `${d.start.x.toFixed(2)},${d.start.z.toFixed(2)}>${d.end.x.toFixed(2)},${d.end.z.toFixed(2)}`).sort());
  expect(shown).toEqual(layout);
  // A lay on either sheet leaves the other's string as it was.
  await page.evaluate(() => { placeAutoDims(1, 'foundation'); });
  expect(await rowOf(page, 3, 'floor')).toEqual(layout);
  await page.evaluate(() => { placeAutoDims(3, 'floor'); });
  expect(await rowOf(page, 1, 'foundation')).toEqual(fdn);
  // A piece deleted on the layout goes off the layout only.
  await page.evaluate(() => {
    const d = shownDimensions().find(q => q.layer === 'A-DIMS-COLS');
    setSelection([{ type: 'dimension', item: d }]);
    deleteSelection();
  });
  expect(await rowOf(page, 3, 'floor')).toHaveLength(layout.length - 1);
  expect(await rowOf(page, 1, 'foundation')).toEqual(fdn);
  // And it saves with its mark.
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const saved = await h.savedDrawing(page);
  expect(saved.dimensions.filter(d => d.layer === 'A-DIMS-COLS' && d.levelId === 3 && d.view === 'floor')
    .every(d => d.framesUnder === true)).toBe(true);
});
