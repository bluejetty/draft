// ICF COUNTED IN BLOCKS ON PROJECT. jb, 26 Dec 2026: "maybe add int sections
// for ICF where the user can enter block brand, block dimensions" -- "then the
// user can put in how many blocks and we can offer 1/2 blocks" -- and no
// quarters: "if they aren't [readily available] we should leave them out".
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const saved = global.window;
global.window = {};
require('../icf-blocks.js');
const IB = global.window.DraftIcfBlocks;
global.window = saved;

test('a count and a height are two ways of saying one wall', () => {
  const inches = text => IB.heightInOf(IB.parse(text));
  expect(inches('4')).toBe(72);
  expect(inches('3 1/2')).toBe(63);
  expect(inches('3.5')).toBe(63);
  expect(inches('3-1/2 blocks')).toBe(63);
  expect(inches('12 + 3"')).toBe(219);
  ['', '0', '3 1/4', '3.25', 'tall', '-2'].forEach(bad => expect(IB.parse(bad), bad).toBeNull());
  const say = heightIn => IB.say(IB.countOf(heightIn));
  expect(say(72)).toBe('4');
  expect(say(63)).toBe('3 1/2');
  expect(say(96), 'full blocks and adjusters before a cut one').toBe('5 + 6"');
  expect(say(66), 'a 12" short block').toBe('3 + 12"');
  expect(IB.countOf(121.125)).toMatchObject({ halves: 13, offIn: 4.125 });
  expect(say(121.125)).toBe('~6 1/2');
  expect(IB.say(IB.countOf(96, { heightIn: 16 })), 'a 16" block').toBe('6');
  // Factory edges first, the ripped halves last, and never a quarter.
  const picks = IB.picks(63);
  expect([...new Set(picks.map(p => p.family))])
    .toEqual(['FULL BLOCKS', 'WITH A 12" SHORT BLOCK', 'WITH A 3" ADJUSTER', '1/2 BLOCKS']);
  expect(picks.some(p => /1\/4|3\/4/.test(p.label))).toBe(false);
  expect(IB.picks(63, { adjusterIn: 0, shortIn: 0 }).some(p => p.count.extraIn)).toBe(false);
});

const box = (page, name) => page.locator(`[data-detail-input="${name}"]`);
const row = (page, key) => page.locator(`[data-sched-row="${key}"]`);
const stored = page => page.evaluate(async () => {
  const file = await window.SharedFileStore.loadSharedFile('model-drawing');
  return file ? JSON.parse(await file.text()) : null;
});
const type = async (page, name, text) => { await box(page, name).fill(text); await box(page, name).press('Enter'); };

test('block rows come with ICF, and typing a count writes the wall height', async ({ page }) => {
  await page.goto('/PROJECT.html?type=bungalow');
  await expect(box(page, 'fdnHeight')).toBeVisible({ timeout: 10000 });
  for (const key of ['icfBlocks-1', 'icfBlocks-3', 'icfBrand', 'icfHeight', 'icfWall']) await expect(row(page, key), key).toBeHidden();
  await expect(page.locator('[data-sched-head-icf]')).toBeHidden();

  await box(page, 'fdnWallType').selectOption('icf_13');
  await expect(box(page, 'icfBlocks-1')).toBeVisible();
  await expect(row(page, 'icfBlocks-3'), 'a wood main floor has no blocks').toBeHidden();
  await expect(box(page, 'icfBrand')).toHaveValue('NUDURA');
  await type(page, 'icfBlocks-1', '3 1/2');
  await expect(box(page, 'fdnHeight')).toHaveValue('5\'-3"');
  await expect.poll(async () => (await stored(page))?.levelAssemblies?.[1]?.wallHeightFt).toBeCloseTo((63 + 1.5) / 12, 5);
  expect((await stored(page)).icfBlock, 'nobody typed a block').toBeUndefined();

  // A quarter is refused and the wall keeps its height.
  await type(page, 'icfBlocks-1', '3 1/4');
  await expect(box(page, 'icfBlocks-1')).toHaveValue('3 1/2');
  await expect(box(page, 'fdnHeight')).toHaveValue('5\'-3"');

  // The height box and the count box are one number.
  await type(page, 'fdnHeight', '6\'-0"');
  await expect(box(page, 'icfBlocks-1')).toHaveValue('4');
  await type(page, 'fdnHeight', '6\'-1"');
  await expect(box(page, 'icfBlocks-1')).toHaveValue('~4');
  await expect(page.locator('[data-icf-off="icfBlocks-1"]')).toHaveText('1" over');

  // The ▾ picks one.
  await page.locator('[data-icf-pick-open="icfBlocks-1"]').click();
  await page.locator('[data-icf-pick="4 + 3\\""]').click();
  await expect(box(page, 'fdnHeight')).toHaveValue('6\'-3"');
  await expect(page.locator('[data-icf-pick-menu]')).toHaveCount(0);
});

test('ICF up through the main floor counts the whole wall, and the block is saved', async ({ page }) => {
  await page.goto('/PROJECT.html?type=bungalow');
  await expect(box(page, 'fdnWallType')).toBeVisible({ timeout: 10000 });
  await box(page, 'fdnWallType').selectOption('icf_13');
  await box(page, 'wallType-3').selectOption('icf');
  await type(page, 'icfBlocks-1', '4');
  await type(page, 'icfBlocks-3', '6');
  await expect(box(page, 'wallHeight-3'), '9\'-0" of block and the plate under the roof').toHaveValue('9\'-1 1/2"');
  // 6'-0" pour, 1 1/2" where the plate would be, 3/4" sheathing, 9'-0" of
  // block. The plate on top is not in it.
  await expect(page.locator('[data-detail-chip="icfWall"]')).toHaveText('15\'-2 1/4"');
  await expect(page.locator('[data-detail-chip="icfWallBlocks"]')).toHaveText('~10 · 2 1/4" over');

  await type(page, 'icfBrand', 'Other Block');
  await type(page, 'icfHeight', '16');
  await expect(box(page, 'wallHeight-3'), 'a new block never moves a wall').toHaveValue('9\'-1 1/2"');
  await expect.poll(async () => (await stored(page))?.icfBlock)
    .toEqual({ brand: 'Other Block', heightIn: 16, lengthIn: 96, shortIn: 12, adjusterIn: 3 });
  await page.reload();
  await expect(box(page, 'icfBrand')).toHaveValue('Other Block', { timeout: 10000 });
  await expect(box(page, 'icfHeight')).toHaveValue('16"');
});

test('the plate is on top of the ICF only: none between ICF storeys, one under a wood storey', async ({ page }) => {
  await page.goto('/PROJECT.html?type=bungalow');
  await page.locator('#family-row button', { hasText: /^2 STOREY$/ }).first().click();
  await expect(box(page, 'wallType-5')).toBeVisible({ timeout: 10000 });
  await box(page, 'fdnWallType').selectOption('icf_13');
  await box(page, 'wallType-3').selectOption('icf');
  await box(page, 'wallType-5').selectOption('icf');
  await type(page, 'icfBlocks-3', '7');
  await expect(box(page, 'wallHeight-3'), 'ICF over it: all block').toHaveValue('10\'-6"');
  await type(page, 'icfBlocks-5', '5');
  await expect(box(page, 'wallHeight-5'), 'the roof over it').toHaveValue('7\'-7 1/2"');
  await box(page, 'wallType-5').selectOption('stud_2x6');
  await expect(row(page, 'icfBlocks-5')).toBeHidden();
  await type(page, 'icfBlocks-3', '7');
  await expect(box(page, 'wallHeight-3'), 'wood over it').toHaveValue('10\'-7 1/2"');

  // jb's North Point, 26 Dec 2026: 15 full blocks and one short one.
  await box(page, 'wallType-5').selectOption('icf');
  await type(page, 'icfBlocks-1', '3 1/2');
  await type(page, 'wallHeight-3', '10\'-1 1/8"');
  await type(page, 'wallHeight-5', '8\'-0 3/8"');
  await expect(page.locator('[data-detail-chip="icfWall"]')).toHaveText('23\'-6"');
  await expect(page.locator('[data-detail-chip="icfWallBlocks"]')).toHaveText('15 + 12"');
});
