// SAVE AS ON A SHELF ASKS WHICH (jb, 18 Dec 2026): "i accidentaly saved over
// my 1BDEN plan with a full plan" -- "i pressed the SAVE AS upper right"
// instead of SAVE SHELF -- "make a prompt so the user doesn't get confused as
// to what he's saving".
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const { buildDrawing } = require('../proto/suite-planner-fixture.js');

// A house with a 1BDEN shelf: walls on MAIN FL and on the shelf.
const houseWithShelf = () => {
  const d = buildDrawing();
  d.holograms = [];
  d.boneyardShelves = [{ id: 1, name: '1BDEN' }];
  d.activeBoneyardShelfId = 1;
  d.walls.push({ id: 'shelf-wall', start: { x: 0, y: 0, z: 0 }, end: { x: 20, y: 0, z: 0 }, levelId: -1, view: 'plan', wallType: 'stud_2x6', refLine: 'left' });
  return d;
};

test('on a shelf, SAVE AS asks: this shelf (picked first) or the whole drawing', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing: houseWithShelf(), url: '/MODEL.html?level=3', webgl: false });
  // On MAIN FL: SAVE AS is the old card, no question.
  await page.locator('#file-save-as').click();
  await expect(page.locator('#save-which')).toBeHidden();
  await expect(page.locator('#save-as')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(() => { document.getElementById('save-as').hidden = true; });
  // On the shelf: the question, the shelf named and focused.
  await page.locator('[data-boneyard]').click();
  await expect(page.locator('[data-shelf="1"]')).toHaveAttribute('data-active', '');
  await page.locator('#file-save-as').click();
  await expect(page.locator('#save-which')).toBeVisible();
  await expect(page.locator('#save-which')).toContainText('1BDEN shelf');
  await expect(page.locator('#save-which-shelf')).toHaveText('SAVE THIS SHELF \u2014 1BDEN');
  await expect(page.locator('#save-which-shelf')).toBeFocused();
  await expect(page.locator('#save-as')).toBeHidden();
  // Enter takes the shelf: SAVE SHELF's own card (SUITE or HOLOGRAM).
  await page.keyboard.press('Enter');
  await expect(page.locator('#save-which')).toBeHidden();
  await expect(page.locator('#shelf-suite')).toBeVisible();
  await expect(page.locator('#shelf-suite')).toContainText('SAVE 1BDEN AS');
  await page.evaluate(() => { document.getElementById('shelf-suite').hidden = true; });
  // THE WHOLE DRAWING: the old SAVE AS card.
  await page.locator('#file-save-as').click();
  await page.locator('#save-which-whole').click();
  await expect(page.locator('#save-which')).toBeHidden();
  await expect(page.locator('#save-as')).toBeVisible();
  await page.evaluate(() => { document.getElementById('save-as').hidden = true; });
  // CANCEL and Esc: nothing opens.
  await page.locator('#file-save-as').click();
  await page.locator('#save-which-cancel').click();
  await expect(page.locator('#save-which')).toBeHidden();
  await page.locator('#file-save-as').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#save-which')).toBeHidden();
  await expect(page.locator('#save-as')).toBeHidden();
  await expect(page.locator('#shelf-suite')).toBeHidden();
});

test('a suite file opened by itself (all on its shelf) is not asked: its whole drawing is the shelf', async ({ page }) => {
  const d = houseWithShelf();
  d.walls = d.walls.filter(w => Number(w.levelId) < 0);
  d.suiteKind = 'residential';
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing: d, url: '/MODEL.html?level=-1', webgl: false });
  await page.locator('#file-save-as').click();
  await expect(page.locator('#save-which')).toBeHidden();
  await expect(page.locator('#save-as')).toBeVisible();
});
