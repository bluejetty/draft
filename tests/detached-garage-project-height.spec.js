// THE DETACHED GARAGE STANDS AT ITS OWN PROJECT NUMBERS.
//
// jb, 10 Dec 2026: "when i change the height in project the actual garage
// height doesn't change. also i need to be able to change the ROOF PITCH in
// PROJECT area too for garage". The DETACHED GARAGE card's WALL HT was read
// by nothing in MODEL: the build stood the garage at the house's 8'-1 1/8"
// and a PROJECT change skipped it. Now the build reads the card, a change
// moves the walls and the roof plate (level-assembly.js
// detachedGarageFollowing), and ROOF PITCH sits in the card's ROOF group.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const fs = require('fs');
const path = require('path');

const BUCKET = 'model-drawing';
const REPRO = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-garage-house.draft'), 'utf8'));
const FT_9_1_1_8 = (104.625 + 4.5) / 12;
const FT_8_1_1_8 = (92.625 + 4.5) / 12;
const FT_11_1_1_8 = FT_9_1_1_8 + 2;

const load = page => page.evaluate(async bucket =>
  JSON.parse(await (await window.SharedFileStore.loadSharedFile(bucket)).text()), BUCKET);
const store = (page, saved) => page.evaluate(async ({ bucket, saved }) => {
  await window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(saved)], 'drawing.json', { type: 'application/json' }), bucket);
}, { bucket: BUCKET, saved });

async function orderGarage(page, entry) {
  await h.openModel(page, { webgl: false });
  await store(page, { ...REPRO, walls: [], outlines: [], floors: [], roofs: [], fenestrations: [],
    dimensions: [], lines: [], shapes: [], stairs: [] });
  await page.goto('/MODEL.html?level=1&view=plan');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await h.openDriveThru(page);
  await page.locator('#dt-tiles [data-build-family="detachedGarage"]').click();
  await page.locator(`#dt-tiles [data-build-entry="${entry}"]`).click();
  await page.locator('#dt-bone').click();
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.locator('[data-model-save]').click();
  await expect(page.locator('[data-model-save]')).toHaveText(/saved/i, { timeout: 6000 });
  return load(page);
}

async function typeDetached(page, key, text) {
  await page.goto('/PROJECT.html?type=detached');
  await expect(page.locator('#detached-canvas')).toBeVisible();
  const box = page.locator(`[data-detached-value="${key}"]`);
  await box.fill(text);
  await box.press('Enter');
  await page.waitForTimeout(1200);
  return load(page);
}

const studs = (saved, levelId) => (saved.walls || [])
  .filter(wall => wall.view === 'plan' && wall.body === 'garage' && Number(wall.levelId) === levelId);
const garageRoof = saved => (saved.roofs || []).find(roof => roof.follows === 'detachedGarage');

test('a new detached garage is built at the PROJECT card WALL HT, roof on that plate',
  async ({ page }) => {
    const saved = await orderGarage(page, 'detached-thickened');
    const walls = studs(saved, 3);
    expect(walls.length).toBe(4);
    walls.forEach(wall => expect(wall.topHeight).toBeCloseTo(FT_9_1_1_8, 4));
    expect(garageRoof(saved).plateHeightFt).toBeCloseTo(FT_9_1_1_8, 4);
  });

test('changing WALL HT in PROJECT moves the built garage walls and its roof',
  async ({ page }) => {
    await orderGarage(page, 'detached-thickened');
    const saved = await typeDetached(page, 'wallHeight', String.raw`11'-1 1/8"`);
    studs(saved, 3).forEach(wall => expect(wall.topHeight).toBeCloseTo(FT_11_1_1_8, 4));
    expect(garageRoof(saved).plateHeightFt).toBeCloseTo(FT_11_1_1_8, 4);
  });

test('a garage with a room over it: the bay rises, the room keeps its walls, the roof rises with the bay',
  async ({ page }) => {
    const built = await orderGarage(page, 'detached-gradebeam');
    const plate = garageRoof(built).plateHeightFt;
    const saved = await typeDetached(page, 'wallHeight', String.raw`11'-1 1/8"`);
    studs(saved, 3).forEach(wall => expect(wall.topHeight).toBeCloseTo(FT_11_1_1_8, 4));
    expect(studs(saved, 5).length).toBe(4);
    studs(saved, 5).forEach(wall => expect(wall.topHeight).toBeCloseTo(FT_8_1_1_8, 4));
    expect(garageRoof(saved).plateHeightFt).toBeCloseTo(plate + 2, 4);
  });

test('a garage built before the fix at 8\'-1 1/8" catches up on the next PROJECT save',
  async ({ page }) => {
    const built = await orderGarage(page, 'detached-thickened');
    // The old build: walls and plate at the house's 8'-1 1/8", WALL HT typed
    // to 11'-1 1/8" on PROJECT and never reaching them (jb's E3 screenshot).
    built.walls.forEach(wall => { if (wall.view === 'plan') wall.topHeight = FT_8_1_1_8; });
    built.roofs.forEach(roof => { roof.plateHeightFt = FT_8_1_1_8; });
    built.sectionTable.rows.detachedGarage = {
      ...built.sectionTable.rows.detachedGarage, mainWallHeightFt: FT_11_1_1_8 };
    await store(page, built);
    const saved = await typeDetached(page, 'roofPitch', '6');
    studs(saved, 3).forEach(wall => expect(wall.topHeight).toBeCloseTo(FT_11_1_1_8, 4));
    expect(garageRoof(saved).plateHeightFt).toBeCloseTo(FT_11_1_1_8, 4);
  });

test('a wall height the drafter typed on the garage is left alone', async ({ page }) => {
  const built = await orderGarage(page, 'detached-thickened');
  const own = built.walls.find(wall => wall.view === 'plan' && wall.body === 'garage');
  own.topHeight = 10;
  await store(page, built);
  const saved = await typeDetached(page, 'wallHeight', String.raw`11'-1 1/8"`);
  expect(saved.walls.find(wall => wall.id === own.id).topHeight).toBeCloseTo(10, 4);
});

test('ROOF PITCH sits in the garage ROOF group, shows the house pitch, and re-pitches the built roof',
  async ({ page }) => {
    const built = await orderGarage(page, 'detached-thickened');
    expect(garageRoof(built).pitch).toBe(4);
    await page.goto('/PROJECT.html?type=detached');
    const box = page.locator('[data-detached-value="roofPitch"]');
    await expect(box).toBeVisible();
    expect(await box.inputValue()).toBe('4');
    const saved = await typeDetached(page, 'roofPitch', '8');
    expect(saved.sectionTable.rows.detachedGarage.roofPitch).toBe(8);
    expect(garageRoof(saved).pitch).toBe(8);
    // The house's own pitch is untouched.
    expect(saved.roofPitch).toBe(4);
  });
