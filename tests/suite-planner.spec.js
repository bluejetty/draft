// THE SUITE PLANNER (suites/index.html, jb 17 Dec 2026), stage 1.
//
// "very basic black and white PLAN view for each floor level", a side menu
// "that shows each hologram, how many, and when they pick one, all of that
// TYPE of hologram would light up ... different colors for each type ...
// multiple types at a time", "main and 2nd story on a splitscreen ... main on
// bottom and 2nd floor on top", "click something so he can bring up only one
// ... to full screen so he can zoom in further", and "save and then go into
// 3d Viewer to view what he changed".
//
// The building is proto/suite-planner-fixture.js: 1BD x3 on MAIN FL (two of
// them stacked in one spot), 2BD x1 on 2ND FL. The arithmetic behind the
// counts and places is proto/suite-plan-harness.js's; these check the page.
const { test, expect } = require('@playwright/test');
const { buildDrawing } = require('../proto/suite-planner-fixture.js');

const fileOf = (drawing, name = 'TEST BUILDING.draft') => ({
  name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(drawing)),
});

async function openPlanner(page) {
  // No save dialog in a test: SAVE .DRAFT falls back to a download.
  await page.addInitScript(() => { delete window.showSaveFilePicker; });
  await page.goto('/suites/');
  await page.waitForFunction(() => document.body.dataset.plannerReady === '1');
}

async function openBuilding(page, drawing = buildDrawing()) {
  await page.setInputFiles('#file', fileOf(drawing));
  await page.waitForFunction(() => document.body.dataset.plannerLoaded === '1');
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

// Pixels in a floor's canvas within a few steps of a colour.
async function pixelsOf(page, levelId, hex) {
  return page.evaluate(({ levelId, hex }) => {
    const canvas = document.querySelector(`.floor[data-level="${levelId}"] canvas`);
    const want = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (Math.abs(data[i] - want[0]) < 12 && Math.abs(data[i + 1] - want[1]) < 12 && Math.abs(data[i + 2] - want[2]) < 12) n++;
    }
    return n;
  }, { levelId, hex });
}
const colourOf = (page, type) => page.evaluate(t => window.DraftSuitePlanner.state.colour.get(t), type);
const dark = (page, levelId) => pixelsOf(page, levelId, '#111111');

test('a building opens as its floors, 2ND FL over MAIN FL, with the shell drawn black', async ({ page }) => {
  await openPlanner(page);
  await expect(page.locator('#drop-hint')).toBeVisible();
  await openBuilding(page);
  await expect(page.locator('#drop-hint')).toBeHidden();
  await expect(page.locator('.floor')).toHaveCount(2);
  await expect(page.locator('.floor').nth(0).locator('.floor-name')).toHaveText('2ND FL');
  await expect(page.locator('.floor').nth(1).locator('.floor-name')).toHaveText('MAIN FL');
  const top = await page.locator('.floor').nth(0).boundingBox();
  const bottom = await page.locator('.floor').nth(1).boundingBox();
  expect(top.y).toBeLessThan(bottom.y);
  expect(Math.abs(top.height - bottom.height)).toBeLessThan(4);
  // The shell's ICF walls on both floors.
  expect(await dark(page, 5)).toBeGreaterThan(200);
  expect(await dark(page, 3)).toBeGreaterThan(200);
  await expect(page.locator('#file-name')).toHaveText('TEST BUILDING.DRAFT');
  await expect(page.locator('#status')).toHaveText('4 suites on 2 floors.');
});

test('the menu lists each suite type with its count and its floors', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  const rows = page.locator('#types .type');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator('.nm')).toHaveText('1BD');
  await expect(rows.nth(0).locator('.ct')).toHaveText('×3');
  await expect(rows.nth(0).locator('.fl')).toHaveText('MAIN FL 3');
  await expect(rows.nth(1).locator('.nm')).toHaveText('2BD');
  await expect(rows.nth(1).locator('.ct')).toHaveText('×1');
  await expect(rows.nth(1).locator('.fl')).toHaveText('2ND FL 1');
  // The stacked pair is reported, and FIND takes the view there.
  await expect(page.locator('#checks li')).toHaveCount(1);
  await expect(page.locator('#checks li span')).toHaveText('2 × 1BD stacked in one spot on MAIN FL');
  await expect(page.locator('#checks-ok')).toBeHidden();
  const before = await page.evaluate(() => ({ ...window.DraftSuitePlanner.state.cam }));
  await page.locator('#checks li button').click();
  const after = await page.evaluate(() => ({ ...window.DraftSuitePlanner.state.cam }));
  expect(after.ppf).toBeGreaterThan(before.ppf);
  expect(after.x).toBeCloseTo(53, 0);     // h2/h3 stand 40..66
});

test('a type lights up in its own colour, on the floors it is on, several at once', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  const c1 = await colourOf(page, '1BD'), c2 = await colourOf(page, '2BD');
  expect(c1).not.toBe(c2);
  expect(await pixelsOf(page, 3, c1)).toBe(0);
  await page.locator('#types .type[data-type="1BD"]').click();
  await expect(page.locator('#types .type[data-type="1BD"]')).toHaveClass(/lit/);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await pixelsOf(page, 3, c1)).toBeGreaterThan(100);   // MAIN FL's 1BDs
  expect(await pixelsOf(page, 5, c1)).toBe(0);                // none upstairs
  await page.locator('#types .type[data-type="2BD"]').click();
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await pixelsOf(page, 5, c2)).toBeGreaterThan(100);
  expect(await pixelsOf(page, 3, c1)).toBeGreaterThan(100);   // still lit
  // A second press on a lit type turns that one off, and only that one.
  await page.locator('#types .type[data-type="1BD"]').click();
  await expect(page.locator('#types .type[data-type="1BD"]')).not.toHaveClass(/lit/);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await pixelsOf(page, 3, c1)).toBe(0);
  expect(await pixelsOf(page, 5, c2)).toBeGreaterThan(100);
  await page.locator('#types .type[data-type="1BD"]').click();
  await page.locator('#light-none').click();
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await pixelsOf(page, 3, c1)).toBe(0);
  expect(await pixelsOf(page, 5, c2)).toBe(0);
  await page.locator('#light-all').click();
  await expect(page.locator('#types .type.lit')).toHaveCount(2);
});

test('FULL SCREEN shows one floor to zoom in on; ALL FLOORS brings both back', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  const full = await page.locator('.floor').nth(0).boundingBox();
  await page.locator('.floor[data-level="5"] .floor-full').click();
  await expect(page.locator('.floor[data-level="3"]')).toBeHidden();
  const alone = await page.locator('.floor[data-level="5"]').boundingBox();
  expect(alone.height).toBeGreaterThan(full.height * 1.8);
  await expect(page.locator('.floor[data-level="5"] .floor-full')).toHaveText('ALL FLOORS');
  await expect(page.locator('#floor-btns button[data-level="5"]')).toHaveClass(/lit/);
  // Zooming in, alone: the wheel works on the one floor.
  const ppf = await page.evaluate(() => window.DraftSuitePlanner.state.cam.ppf);
  await page.mouse.move(alone.x + alone.width / 2, alone.y + alone.height / 2);
  await page.mouse.wheel(0, -400);
  await expect.poll(() => page.evaluate(() => window.DraftSuitePlanner.state.cam.ppf)).toBeGreaterThan(ppf * 1.5);
  // Escape, like the button, goes back to both.
  await page.keyboard.press('Escape');
  await expect(page.locator('.floor')).toHaveCount(2);
  await expect(page.locator('.floor[data-level="3"]')).toBeVisible();
  await expect(page.locator('#both')).toHaveClass(/lit/);
  // And the MAIN FL button in the menu shows that floor alone.
  await page.locator('#floor-btns button[data-level="3"]').click();
  await expect(page.locator('.floor[data-level="5"]')).toBeHidden();
  await expect(page.locator('.floor[data-level="3"]')).toBeVisible();
});

test('dragging moves both floors together, so they stay one over the other', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  const box = await page.locator('.floor[data-level="3"]').boundingBox();
  const before = await page.evaluate(() => ({ ...window.DraftSuitePlanner.state.cam }));
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 100, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  const after = await page.evaluate(() => ({ ...window.DraftSuitePlanner.state.cam }));
  expect(after.x).toBeCloseTo(before.x - 100 / before.ppf, 1);
  expect(after.z).toBeCloseTo(before.z, 3);
});

test('SAVE .DRAFT writes the building back out, nothing in it changed', async ({ page }) => {
  await openPlanner(page);
  const drawing = buildDrawing();
  await openBuilding(page, drawing);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  expect(download.suggestedFilename()).toBe('TEST BUILDING.draft');
  const fs = require('fs');
  const text = fs.readFileSync(await download.path(), 'utf8');
  expect(JSON.parse(text)).toEqual(drawing);
});

test('OPEN IN 3D hands the building to the 3D viewer in a new tab', async ({ page, context }) => {
  await openPlanner(page);
  await openBuilding(page);
  const [tab] = await Promise.all([context.waitForEvent('page'), page.locator('#open-3d').click()]);
  await expect(tab).toHaveURL(/viewer\/index\.html\?from=drafter/);
  await tab.waitForFunction(() => Number(document.body.dataset.loaded) > 0, null, { timeout: 30000 });
});

test('a locked copy is refused with a plain answer; a SAVE AS ZIP opens', async ({ page }) => {
  await openPlanner(page);
  await page.setInputFiles('#file', fileOf({ format: 'rough-3d', version: 1, view: {}, pack: 'sealed' }, 'LOCKED.draft'));
  await expect(page.locator('#status')).toContainText('locked copy');
  await expect(page.locator('#status')).toHaveClass(/warn/);
  await expect(page.locator('.floor')).toHaveCount(0);
  // The same building inside a zip, the drawing at its top.
  const zipped = await page.evaluate(async text => {
    const bytes = await window.DraftZipBundle.writeZip([{ name: 'ZIPPED.draft', data: new TextEncoder().encode(text) }]);
    const file = new File([bytes], 'ZIPPED.zip', { type: 'application/zip' });
    await window.DraftSuitePlanner.openFile(file);
    return document.querySelectorAll('.floor').length;
  }, JSON.stringify(buildDrawing()));
  expect(zipped).toBe(2);
  await expect(page.locator('#file-name')).toHaveText('ZIPPED.DRAFT');
});
