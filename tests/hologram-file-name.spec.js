// WHICH FILE A HOLOGRAM CAME FROM (jb, 18 Dec 2026: "in the hologram page can
// we show what the filename is that the hologram is grabbing the saved shelf /
// suite draft file from"). The .draft's name is recorded when it is brought in
// or REFRESHED, kept with the drawing, and shown under the file's card head.
// A shelf square dragged on says which shelf. Its folder is not shown: a
// browser never tells a page where a picked file sits, and jb: "if it can't be
// automatically save (folder name) just leave that part out".
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const HOUSE_TEXT = fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-movie-corner-garage.draft'));
const HOUSE = JSON.parse(HOUSE_TEXT);
HOUSE.walls = HOUSE.walls.slice(0, 3);
const BLANK = {
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
};

async function open(page, drawing) {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, f }) => {
    try { localStorage.removeItem('draft.trace.on'); } catch { /* fine */ }
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f: drawing });
  await page.goto('/MODEL.html?level=3');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
const closeCard = async page => {
  if (await page.locator('#trace-ask').isVisible()) await page.locator('[data-trace-later]').click();
  if (await page.locator('#hologram-ask').isVisible()) await page.locator('[data-hologram-close]').click();
};
const saved = async page => {
  await closeCard(page);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
};
const fileLine = (page, name) => page.locator(`#hologram-ask [data-hologram-file-card="${name}"] [data-hologram-file-name]`);

test('a .draft brought in shows FILE: its name on its card, and the drawing keeps the name', async ({ page }) => {
  await open(page, BLANK);
  await h.underlayPick(page, 'hologram');
  await page.locator('[data-hologram-ask-upload]').click();
  await page.locator('[data-hologram-file]').setInputFiles(
    { name: '1BDENph1.draft', mimeType: 'application/json', buffer: HOUSE_TEXT });
  await expect.poll(async () => (await saved(page)).holograms?.length || 0).toBe(1);
  const [holo] = (await saved(page)).holograms;
  expect(holo.name).toBe('1BDENph1');
  expect(holo.fileName).toBe('1BDENph1.draft');
  expect(holo.fromShelf).toBeUndefined();
  await page.keyboard.press('Escape');
  await h.underlayPick(page, 'hologram');
  await expect(fileLine(page, '1BDENph1')).toHaveText('FILE: 1BDENph1.draft');
  // It survives a reload: it is the drawing's, not the page's.
  await closeCard(page);
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await h.underlayPick(page, 'hologram');
  await expect(fileLine(page, '1BDENph1')).toHaveText('FILE: 1BDENph1.draft');
});

test('REFRESH records the file picked on every copy; a hologram from before says it is not recorded', async ({ page }) => {
  await open(page, { ...BLANK, holograms: [
    { id: 'hologram-1', name: '1BDEN', x: 4, z: -2, angleDeg: 0, pivotX: 0, pivotZ: 0, source: HOUSE },
    { id: 'hologram-2', name: '1BDEN', x: 40, z: 6, angleDeg: 90, pivotX: 0, pivotZ: 0, source: HOUSE }] });
  await h.underlayPick(page, 'hologram');
  await expect(fileLine(page, '1BDEN')).toContainText('FILE NOT RECORDED');
  await page.locator('#hologram-ask [data-hologram-refresh]').first().click();
  await page.locator('[data-hologram-file]').setInputFiles(
    { name: '1BDEN.draft', mimeType: 'application/json', buffer: HOUSE_TEXT });
  await expect.poll(async () => ((await saved(page)).holograms || []).map(x => x.fileName))
    .toEqual(['1BDEN.draft', '1BDEN.draft']);
  await h.underlayPick(page, 'hologram');
  await expect(fileLine(page, '1BDEN')).toHaveText('FILE: 1BDEN.draft');
});

test('a hologram dragged off a shelf says which shelf', async ({ page }) => {
  await open(page, { ...BLANK, holograms: [
    { id: 'hologram-1', name: '2BD', fromShelf: '2BD', x: 4, z: -2, angleDeg: 0, pivotX: 0, pivotZ: 0, source: HOUSE }] });
  await h.underlayPick(page, 'hologram');
  await expect(fileLine(page, '2BD')).toHaveText('FROM THE 2BD SHELF');
  expect((await saved(page)).holograms[0].fromShelf).toBe('2BD');
});
