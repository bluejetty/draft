// @ts-check
// THE SELECT KEY'S POP-UP: ARROW, RECTANGLE (jb, 5 Dec 2026: "when i scoll
// over the SELECT 'arrow' command button it will show a menu with a couple,
// a rectagle select i will need. too and the default arrow one as the 1st
// choice or if they just use the main key").
//
// RECTANGLE makes every drag a box, even one begun on a picked wall, so
// nothing moves; left to right takes what it encloses, right to left what it
// crosses too. S (the main key) puts the ARROW back.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const V = (x, z) => ({ x, y: 0, z });
const FIXTURE = {
  version: 1,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0,
  walls: [
    ['w-n', V(-10, -10), V(10, -10)], ['w-e', V(10, -10), V(10, 10)],
    ['w-s', V(10, 10), V(-10, 10)], ['w-w', V(-10, 10), V(-10, -10)],
  ].map(([id, start, end]) => ({ id, start, end, levelId: 3, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' })),
  lines: [{ id: 'l-main', start: V(-4, 0), end: V(4, 0), levelId: 3, view: 'plan', layer: 'draft', bulge: 0 }],
  floors: [], shapes: [], beams: [], columns: [], notes: [], dimensions: [], roomTags: [],
  roofs: [], fenestrations: [], outlines: [], surfaceOpenings: [], stairs: [],
  boneyardOutlines: [], boneyardShelves: [], groups: [], levelLocks: [], underlays: [],
  board: 'drafting',
};

async function open(page) {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, file }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(file)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, file: FIXTURE });
  await page.goto('/MODEL.html?left=1');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await expect(page.locator('[data-sel-mode]').first()).toBeVisible();
  await page.keyboard.press('s');
}

const at = async (page, x, z) => {
  const box = await page.locator('#plan').boundingBox();
  const scale = await page.evaluate(() => Number(
    /scale ([\d.]+) px\/ft/.exec(document.getElementById('readout').textContent)[1]));
  return [box.x + box.width / 2 + x * scale, box.y + box.height / 2 + z * scale];
};
async function drag(page, from, to) {
  const a = await at(page, ...from);
  const b = await at(page, ...to);
  await page.mouse.move(...a);
  await page.mouse.down();
  await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  await page.mouse.move(...b);
  const label = await page.locator('#plan').getAttribute('data-box-label');
  await page.mouse.up();
  await page.waitForTimeout(100);
  return label;
}
const picked = page => page.evaluate(() => selection.map(e => `${e.type}:${e.item.id}`).sort());
const wallN = page => page.evaluate(() => {
  const w = drawing.walls.find(x => x.id === 'w-n');
  return [w.start.x, w.start.z, w.end.x, w.end.z];
});
const selectKey = page => page.locator('[data-tool-key="select"]:visible, [data-bar-key="select"]:visible').first();

test('hovering SELECT shows ARROW then RECTANGLE, ARROW lit', async ({ page }) => {
  await open(page);
  const pop = page.locator('#select-pop');
  await expect(pop).toBeHidden();
  await selectKey(page).hover();
  await expect(pop).toBeVisible();
  await expect(pop.locator('[data-select-pop-choice]')).toHaveText(['ARROW', 'RECTANGLE']);
  await expect(pop.locator('[data-select-pop-choice="arrow"]')).toHaveClass(/lit/);
  await expect(pop.locator('[data-select-pop-choice="rect"]')).not.toHaveClass(/lit/);
});

test('RECTANGLE: a box begun on a picked wall boxes, it does not move the wall', async ({ page }) => {
  await open(page);
  // A picked wall, pressed and dragged with the ARROW, moves; with
  // RECTANGLE the same drag is a box.
  await page.mouse.click(...await at(page, -6, -10));
  await page.waitForTimeout(80);
  expect(await picked(page)).toEqual(['wall:w-n']);
  const before = await wallN(page);

  await selectKey(page).hover();
  await page.locator('#select-pop [data-select-pop-choice="rect"]').click();
  await expect(page.locator('#select-pop')).toBeHidden();
  await expect(page.locator('[data-tool-key="select"]').first()).toHaveAttribute('data-select-choice', 'rect');
  await expect(page.locator('[data-sel-mode="window"]')).toHaveAttribute('aria-pressed', 'true');

  // Left to right from on the wall: only what is wholly inside.
  const label = await drag(page, [-6, -10], [6, 2]);
  expect(label).toBe('SELECT FULLY WITHIN BOX');
  expect(await wallN(page), 'the wall did not move').toEqual(before);
  expect(await picked(page)).toEqual(['line:l-main']);

  // Right to left: what it touches too.
  const cross = await drag(page, [6, 2], [-6, -11]);
  expect(cross).toBe('SELECT ALL IN AND PARTIALLY WITHIN BOX');
  expect(await picked(page)).toEqual(['line:l-main', 'wall:w-n']);
  expect(await wallN(page)).toEqual(before);
});

test('S, the main key, puts the ARROW back', async ({ page }) => {
  await open(page);
  await selectKey(page).hover();
  await page.locator('#select-pop [data-select-pop-choice="rect"]').click();
  await expect(page.locator('[data-sel-mode="window"]')).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(5, 400);
  await page.keyboard.press('s');
  await expect(page.locator('[data-sel-mode="click"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-tool-key="select"]').first()).not.toHaveAttribute('data-select-choice', /.*/);
  await expect(page.locator('[data-tool-key="select"]').first()).toHaveAttribute('aria-pressed', 'true');

  // And ARROW on the pop-up does the same.
  await selectKey(page).hover();
  await page.locator('#select-pop [data-select-pop-choice="rect"]').click();
  await selectKey(page).hover();
  await page.locator('#select-pop [data-select-pop-choice="arrow"]').click();
  await expect(page.locator('[data-sel-mode="click"]')).toHaveAttribute('aria-pressed', 'true');
});
