// THE PROJECT'S NAME IN THE FILE NAME (jb, 18 Dec 2026: "my rough drafter file
// saving system ... doesn't have the name of the project (just the date but no
// project name)", and "date first than project name"). The PROJECT tab's
// PROJECT NAME goes after the date; SAVE AS has a PROJECT box that fills it.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const wall = (id, sx, sz, ex, ez) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x6',
  refLine: 'left', baseHeight: 0, topHeight: 8, start: { x: sx, y: 0, z: sz }, end: { x: ex, y: 0, z: ez } });
const file = project => ({
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 2,
  walls: [wall(1, 0, 0, 20, 0), wall(2, 20, 0, 20, 10)],
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
  ...(project ? { projectInfo: { name: project } } : {}),
});
async function open(page, project) {
  await h.openEditor(page, { drawing: file(project), bucket: BUCKET, url: '/MODEL.html?level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}

test('the file name is the date, then the project name, with what a file cannot carry taken out', async ({ page }) => {
  await open(page);
  const names = await page.evaluate(() => {
    const at = new Date(2026, 11, 18, 14, 4);
    const F = window.DraftDrawingFormat;
    return [F.drawingFileName('draft', at), F.drawingFileName('draft', at, 'NORTH POINT'),
      F.drawingFileName('draft', at, '  142 Mazurek / Crescent: "BW"  '), F.drawingFileName('draft', at, '   ')];
  });
  expect(names).toEqual(['20261218T1404.draft', '20261218T1404_NORTH POINT.draft',
    '20261218T1404_142 Mazurek Crescent BW.draft', '20261218T1404.draft']);
});

test('SAVE AS shows the PROJECT box filled from the drawing, and the file name after the date', async ({ page }) => {
  await open(page, 'NORTH POINT');
  await page.locator('#file-save-as').click();
  await expect(page.locator('[data-save-as-project]')).toBeVisible();
  await expect(page.locator('[data-save-as-project]')).toHaveValue('NORTH POINT');
  await expect(page.locator('#save-as-name')).toHaveValue(/^\d{8}T\d{4}_NORTH POINT\.draft$/);
});

test('typing a project on SAVE AS renames the file and writes the PROJECT NAME into the drawing', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { delete window.showSaveFilePicker; });
  await page.locator('#file-save-as').click();
  await expect(page.locator('#save-as-name')).toHaveValue(/^\d{8}T\d{4}\.draft$/);
  await page.locator('[data-save-as-project]').fill('PINE HOUSE');
  await expect(page.locator('#save-as-name')).toHaveValue(/^\d{8}T\d{4}_PINE HOUSE\.draft$/);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-save-as-go]').click()]);
  expect(download.suggestedFilename()).toMatch(/^\d{8}T\d{4}_PINE HOUSE\.draft$/);
  expect(await page.evaluate(() => globalThis.eval('drawing').projectInfo.name)).toBe('PINE HOUSE');
});

test('a file name typed over by hand is not renamed by the PROJECT box', async ({ page }) => {
  await open(page);
  await page.locator('#file-save-as').click();
  await page.locator('#save-as-name').fill('my own name.draft');
  await page.locator('[data-save-as-project]').fill('PINE HOUSE');
  await expect(page.locator('#save-as-name')).toHaveValue('my own name.draft');
});

test('with no project name yet, SAVE AS puts the cursor in the PROJECT box; with one, in the file name', async ({ page }) => {
  await open(page);
  await page.locator('#file-save-as').click();
  await expect(page.locator('[data-save-as-project]')).toBeFocused();
  await page.locator('[data-save-as-cancel]').click();
  await page.evaluate(() => { globalThis.eval('drawing').projectInfo = { name: 'NORTH POINT' }; });
  await page.locator('#file-save-as').click();
  await expect(page.locator('#save-as-name')).toBeFocused();
});
