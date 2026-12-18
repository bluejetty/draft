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
  ...(project ? { projectInfo: project } : {}),
});
async function open(page, project) {
  await h.openEditor(page, { drawing: file(project), bucket: BUCKET, url: '/MODEL.html?level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}

test('the file name is the date, then owner and address -- whichever are filled -- with what a file cannot carry taken out', async ({ page }) => {
  await open(page);
  const names = await page.evaluate(() => {
    const at = new Date(2026, 11, 18, 14, 4);
    const F = window.DraftDrawingFormat;
    return [F.drawingFileName('draft', at),
      F.drawingFileName('draft', at, { client: 'REDHAT', address: '142 Mazurek Cres' }),
      F.drawingFileName('draft', at, { client: 'GUSTAFSON' }),
      F.drawingFileName('draft', at, { address: '226 / Flynn: "Bend"' }),
      F.drawingFileName('draft', at, { name: 'NORTH POINT' }),
      F.drawingFileName('draft', at, { client: ' ', address: '' })];
  });
  expect(names).toEqual(['20261218T1404.draft', '20261218T1404_REDHAT_142 Mazurek Cres.draft',
    '20261218T1404_GUSTAFSON.draft', '20261218T1404_226 Flynn Bend.draft',
    '20261218T1404_NORTH POINT.draft', '20261218T1404.draft']);
});

test('SAVE AS shows OWNER and ADDRESS filled from the drawing, and the file name after the date', async ({ page }) => {
  await open(page, { client: 'REDHAT', address: '142 MAZUREK' });
  await page.locator('#file-save-as').click();
  await expect(page.locator('[data-save-as-owner]')).toHaveValue('REDHAT');
  await expect(page.locator('[data-save-as-address]')).toHaveValue('142 MAZUREK');
  await expect(page.locator('#save-as-name')).toHaveValue(/^\d{8}T\d{4}_REDHAT_142 MAZUREK\.draft$/);
  await expect(page.locator('#save-as-name')).toBeFocused();
});

test('typing OWNER and ADDRESS renames the file and writes them into the drawing; one alone is used alone', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { delete window.showSaveFilePicker; });
  await page.locator('#file-save-as').click();
  await expect(page.locator('[data-save-as-owner]')).toBeFocused();
  await page.locator('[data-save-as-address]').fill('226 FLYNN BEND');
  await expect(page.locator('#save-as-name')).toHaveValue(/^\d{8}T\d{4}_226 FLYNN BEND\.draft$/);
  await page.locator('[data-save-as-owner]').fill('TIMBER');
  await expect(page.locator('#save-as-name')).toHaveValue(/^\d{8}T\d{4}_TIMBER_226 FLYNN BEND\.draft$/);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-save-as-owner]').press('Enter')]);
  expect(download.suggestedFilename()).toMatch(/^\d{8}T\d{4}_TIMBER_226 FLYNN BEND\.draft$/);
  const info = await page.evaluate(() => globalThis.eval('drawing').projectInfo);
  expect([info.client, info.address, info.name]).toEqual(['TIMBER', '226 FLYNN BEND', 'TIMBER - 226 FLYNN BEND']);
});

test('a PROJECT NAME typed on the PROJECT tab is kept; a blank or made one follows OWNER and ADDRESS', async ({ page }) => {
  await open(page, { name: 'NORTH POINT', client: 'SHAWN' });
  await page.evaluate(() => { delete window.showSaveFilePicker; });
  await page.locator('#file-save-as').click();
  await page.locator('[data-save-as-address]').fill('1 MAIN ST');
  await Promise.all([page.waitForEvent('download'), page.locator('[data-save-as-go]').click()]);
  expect(await page.evaluate(() => globalThis.eval('drawing').projectInfo.name)).toBe('NORTH POINT');
});

test('a file name typed over by hand is not renamed by OWNER or ADDRESS', async ({ page }) => {
  await open(page);
  await page.locator('#file-save-as').click();
  await page.locator('#save-as-name').fill('my own name.draft');
  await page.locator('[data-save-as-owner]').fill('PINE');
  await expect(page.locator('#save-as-name')).toHaveValue('my own name.draft');
});

test('the FOLDER line is the start date in jb\'s folder style, then owner and address; the date is kept with the drawing', async ({ page }) => {
  await open(page);
  const names = await page.evaluate(() => {
    const F = window.DraftDrawingFormat;
    return [F.projectFolderName({ startDate: '2026-12-18', client: 'REDHAT', address: '142 MAZUREK' }),
      F.projectFolderName({ startDate: '2025-06-01', client: 'GUSTAFSON' }),
      F.projectFolderName({ startDate: 'nonsense' }, new Date(2026, 0, 5))];
  });
  expect(names).toEqual(['18DEC2026_REDHAT_142 MAZUREK', '1JUN2025_GUSTAFSON', '5JAN2026']);
  await page.evaluate(() => { delete window.showSaveFilePicker; });
  await page.locator('#file-save-as').click();
  // No start date yet: today, changeable.
  await expect(page.locator('[data-save-as-start]')).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
  await page.locator('[data-save-as-start]').fill('2026-12-01');
  await page.locator('[data-save-as-owner]').fill('REDHAT');
  await page.locator('[data-save-as-address]').fill('142 MAZUREK');
  await expect(page.locator('[data-save-as-folder-name]')).toHaveText('1DEC2026_REDHAT_142 MAZUREK');
  await Promise.all([page.waitForEvent('download'), page.locator('[data-save-as-go]').click()]);
  expect(await page.evaluate(() => globalThis.eval('drawing').projectInfo.startDate)).toBe('2026-12-01');
  // The BACKUP FILE email offer that follows a SAVE AS, declined.
  if (await page.locator('[data-bk-skip]').isVisible()) await page.locator('[data-bk-skip]').click();
  // Kept: the next SAVE AS shows the same date, not today's.
  await page.locator('#file-save-as').click();
  await expect(page.locator('[data-save-as-start]')).toHaveValue('2026-12-01');
});
