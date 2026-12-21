// TO MAIN FL (jb, 21 Dec 2026): "for the basement and 2nd (and 3rd 4th etc if
// we add them later) can the distance from the main floor 0-0 be shown in
// brackets after the 2nd floor heights are shown ... TO MAIN FL (10'-3 7/8")
// bottom, (19-5) top ... in the basement the 2nd numbers would be negative
// numbers measured from main floor down". BASE and TOP stay off the wall's
// own floor; the row under them reads the same two heights off MAIN FL 0'-0",
// from the datum the elevations build the wall on.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const ROOT = path.join(__dirname, '..');
const HOUSE = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
// One basement partition on BASEMENT (WALLS), standing on the slab.
const BASEMENT_WALL = { id: 'wall-bsmt', start: { x: -10, z: -10 }, end: { x: -4, z: -10 }, levelId: 1, view: 'plan',
  wallType: 'stud_2x4', baseHeight: 0, topHeight: 7.5, refLine: 'center' };
const SAVED = { ...HOUSE, walls: [...HOUSE.walls, BASEMENT_WALL] };

async function open(page, url) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: SAVED, bucket: 'model-drawing', url, webgl: false });
  return errors;
}
// Pick the walls that pass the test and show OBJ / PROP; hand back the
// datum each picked wall is measured from, as the elevations have it.
const pick = (page, where) => page.evaluate(where => {
  const walls = drawing.walls.filter(w => Number(w.levelId) === where.level && (w.view || 'plan') === where.view);
  setSelection(walls.map(item => ({ type: 'wall', item })));
  showSelectionProps();
  const stack = window.DraftCutView.sectionLevelStack(cutEnv());
  const storey = stack.floors.find(l => Number(l.id) === where.level);
  const datum = where.view === 'foundation' ? stack.foundation.wallBottom
    : where.level === 1 ? stack.foundation.slabTop : storey.floorTop;
  return { datum, base: Number(walls[0].baseHeight) || 0, top: Number(walls[0].topHeight) };
}, where);
const ftIn = (page, ft) => page.evaluate(ft => window.DraftFormatters.formatArchitecturalInches(ft * 12), ft);
const row = page => page.locator('[data-prop-row="to main fl"] [data-wall-to-main-fl]');

test('2ND FL walls read their heights off MAIN FL 0\'-0" in brackets under BASE and TOP', async ({ page }) => {
  const errors = await open(page, '/MODEL.html?left=1&right=1&level=5&view=plan');
  const got = await pick(page, { level: 5, view: 'plan' });
  expect(got.datum).toBeGreaterThan(8);
  // BASE and TOP are still the wall's own.
  await expect(page.locator('[data-prop-field="base"]')).toHaveValue(await ftIn(page, got.base));
  await expect(page.locator('[data-prop-field="top"]')).toHaveValue(await ftIn(page, got.top));
  await expect(page.locator('[data-prop-row="to main fl"] .props-title')).toHaveText('TO MAIN FL');
  await expect(row(page)).toHaveText(`(${await ftIn(page, got.datum + got.base)}) BOTTOM, (${await ftIn(page, got.datum + got.top)}) TOP`);
  expect(errors).toEqual([]);
});

test('MAIN FL walls have no TO MAIN FL row (it would only repeat BASE and TOP)', async ({ page }) => {
  const errors = await open(page, '/MODEL.html?left=1&right=1&level=3&view=plan');
  const got = await pick(page, { level: 3, view: 'plan' });
  expect(got.datum).toBeCloseTo(0, 6);
  await expect(page.locator('[data-prop-field="top"]')).toBeVisible();
  await expect(page.locator('[data-prop-row="to main fl"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('basement and foundation walls read negative off MAIN FL', async ({ page }) => {
  const errors = await open(page, '/MODEL.html?left=1&right=1&level=1&view=plan');
  const bsmt = await pick(page, { level: 1, view: 'plan' });
  expect(bsmt.datum).toBeLessThan(-8);
  await expect(row(page)).toHaveText(`(${await ftIn(page, bsmt.datum)}) BOTTOM, (${await ftIn(page, bsmt.datum + 7.5)}) TOP`);
  await expect(row(page)).toContainText('(-');
  const fdn = await pick(page, { level: 1, view: 'foundation' });
  expect(fdn.datum).toBeLessThan(bsmt.datum);
  await expect(row(page)).toHaveText(`(${await ftIn(page, fdn.datum + fdn.base)}) BOTTOM, (${await ftIn(page, fdn.datum + fdn.top)}) TOP`);
  expect(errors).toEqual([]);
});
