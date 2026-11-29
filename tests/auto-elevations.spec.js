// The standard E1-E4 elevations on MODEL.html: the office side names live on
// STANDARDS, and the GABLE CORNER standard changes what a gable end draws.
//
// Moved off the old page (MODEL.dc.html), 28 Nov 2026. The old page's plan
// marks (the .cut-row list, sliding handles, the COMPANY STANDARDS on/off
// toggle) were old-page only; MODEL.html opens each elevation as a view.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const empty = () => ({
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
});

test('STANDARDS sets the office default side names', async ({ page }) => {
  await page.goto('/STANDARDS.html');
  const e1 = page.locator('[data-elevation-name="E1"]');
  await expect(e1).toHaveValue('FRONT');
  await e1.fill('SOUTH');
  await e1.press('Enter');
  await expect(page.locator('#status')).toContainText('E1 is the SOUTH elevation');

  await page.reload();
  await expect(page.locator('[data-elevation-name="E1"]')).toHaveValue('SOUTH');

  await page.locator('#reset').click();
  await expect(page.locator('[data-elevation-name="E1"]')).toHaveValue('FRONT');
});

test('GABLE CORNER treatments add their linework to the E4 gable end (board #252)', async ({ page }) => {
  // A built bungalow, its roof turned to gable the E2 / E4 ends, then E4
  // re-opened under each corner standard and the dark ink counted. FULL
  // BOXED RAKE adds the inner soffit lines running the whole rake.
  await h.openEditor(page, { drawing: empty(), url: '/MODEL.html', webgl: false });
  await h.openDriveThru(page);
  await page.locator('#dt-tiles [data-build-family="bungalow"]').click();
  await page.locator('#dt-tiles [data-build-entry="bungalow"]').click();
  await page.locator('#dt-bone').click();
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await page.locator('#save').click();
  await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
  const drawing = await h.savedDrawing(page);
  expect(drawing.roofs).toHaveLength(1);
  drawing.roofs[0].edges = ['eave', 'gable', 'eave', 'gable'];
  await page.evaluate(async file => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(file)], 'drawing.json', { type: 'application/json' }), 'model-drawing');
  }, drawing);

  const inkFor = async style => {
    await page.evaluate(s => {
      const m = window.DraftProfileManager;
      m.saveActive(m.createPackage('standards', 'test', { model: { structureStandards: { gableCorner: s } } }));
    }, style);
    await page.goto('/MODEL.html?mode=day&view=cut:E4');
    await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
    await page.waitForTimeout(500);
    return page.evaluate(() => {
      const canvas = document.querySelector('#plan');
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      let ink = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 0 && data[i] < 120 && data[i + 1] < 120 && data[i + 2] < 120) ink += 1;
      }
      return ink;
    });
  };

  const flat = await inkFor('flat');
  const boxed = await inkFor('boxed');
  expect(boxed).toBeGreaterThan(flat + 100); // the full inner rake lines
});
