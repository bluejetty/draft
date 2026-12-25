// THE FIXTURE BUTTONS DO WHAT THEY SHOW, AND GO OFF AGAIN (jb, 24 Dec 2026:
// "if i select toilet it gives me a shelf instead", "can't turn off the built
// in").
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const FILE = { version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 5,
  walls: [], fixtures: [], fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [] };
test.beforeEach(async ({ page }) => {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openEditor(page, { webgl: false, drawing: FILE, url: '/MODEL.html?level=3&lpane=build&left=1' });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
});
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const now = page => page.evaluate(() => (activeTool === 'fixture' ? fixtureKindId : activeTool));
const builtIns = page => page.locator('[data-fixture-pop="built-ins"]');

test('BUILT-INS pressed again goes off, whichever of its kinds is up; so does the kind in the pop-up', async ({ page }) => {
  await builtIns(page).click();
  expect(await now(page)).toBe('closetshelf');
  await builtIns(page).click();
  expect(await now(page)).toBe('select');
  await expect(builtIns(page)).toHaveAttribute('aria-pressed', 'false');
  const rod = page.locator('#built-in-pop [data-fixture-kind="rod"]');
  await builtIns(page).hover();
  await rod.click();
  expect(await now(page)).toBe('rod');
  await builtIns(page).hover();
  await rod.click();
  expect(await now(page)).toBe('select');
  await builtIns(page).hover();
  await rod.click();
  await builtIns(page).click();
  expect(await now(page), 'the chip puts a ROD down too').toBe('select');
});

test('the BUILD key with the toilet on it gives a toilet after a shelf, and goes off when pressed again', async ({ page }) => {
  const key = page.locator('[data-tool-key="fixture"]');
  await builtIns(page).click();
  await key.click();
  expect(await now(page)).toBe('toilet');
  await key.click();
  expect(await now(page)).toBe('select');
  // A plain chip likewise.
  const fridge = page.locator('#tool-slot [data-fixture-kind="fridge"], [data-fixture-kind="fridge"]').first();
  await fridge.click();
  expect(await now(page)).toBe('fridge');
  await fridge.click();
  expect(await now(page)).toBe('select');
});

test('a WC or a KITCHEN button pressed again goes off', async ({ page }) => {
  for (const sel of ['[data-washroom]', '[data-kitchen]']) {
    const btn = page.locator(sel).first();
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => [activeTool, washroomPreset, kitchenPreset])).toEqual(['select', null, null]);
  }
});
