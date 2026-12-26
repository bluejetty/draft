// + ADD SHELF AFTER THE LAST SHELF SQUARE (jb, 26 Dec 2026: "on the right side
// of the shelfes would be better because people read left to right, we could
// have a little +ADD SHELF that wouldn't need to be full height just a little
// one ... press it and load the holograms from that spot instead (so 2 methods
// to do it)"). The HOLOGRAM card's BRING IN from where the shelves are: the
// suite goes on the plan and gets its own square.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const MAIN_FL = 3;
const LEVELS = [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 },
  { id: MAIN_FL, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }];
const box = (id, x0, z0, x1, z1) => [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]
  .map(([a, b, c, d], i) => ({ id: `${id}${i}`, levelId: MAIN_FL, view: 'plan', wallType: 'stud_2x6', refLine: 'center',
    baseHeight: 0, topHeight: 8, start: { x: a, y: 0, z: b }, end: { x: c, y: 0, z: d } }));
const HOUSE = { format: 'draft-drawing', version: 1, board: 'drafting', levels: LEVELS, walls: box('h', 0, 0, 60, 30) };
const suite = w => ({ format: 'draft-drawing', version: 1, suiteKind: 'residential', levels: LEVELS, walls: box('s', 0, 0, w, 12) });
const file = (name, body) => ({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(body)) });
const load = page => page.locator('#shelf-load');
const squares = page => page.locator('.shelf-preview');

async function open(page) {
  await h.openEditor(page, { drawing: HOUSE, bucket: 'model-drawing', url: `/MODEL.html?level=${MAIN_FL}`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await expect(load(page), 'away with the squares').toBeHidden();
  await page.locator('#shelf-tab').click();
  await expect(load(page)).toBeVisible();
}

test('a short button right of the last square; the squares stay centred on the bone', async ({ page }) => {
  await open(page);
  const mid = b => b.x + b.width / 2;
  const [add, sq, bone] = [await load(page).boundingBox(), await squares(page).last().boundingBox(), await page.locator('#bone').boundingBox()];
  expect(add.x, 'right of it').toBeGreaterThan(sq.x + sq.width);
  expect(add.height, 'and short').toBeLessThan(sq.height / 2);
  expect(Math.abs(add.y + add.height - sq.y - sq.height), 'on the same foot').toBeLessThan(2);
  expect(Math.abs(mid(sq) - mid(bone))).toBeLessThan(2);
});

test('it brings suites in: each on the plan and on a shelf of its own', async ({ page }) => {
  await open(page);
  const wait = page.waitForEvent('filechooser');
  await load(page).click();
  const chooser = await wait;
  expect(chooser.isMultiple()).toBe(true);
  await chooser.setFiles([file('STUDIO.draft', suite(14)), file('ONEBED.draft', suite(20))]);
  await expect(squares(page).filter({ hasText: 'STUDIO' })).toHaveCount(1);
  await expect(squares(page).filter({ hasText: 'ONEBED' })).toHaveCount(1);
  expect(await page.evaluate(() => drawing.holograms.map(o => [o.name, o.mode]))).toEqual([['STUDIO', 'suite'], ['ONEBED', 'suite']]);
  await expect(load(page), 'still last in the row').toBeVisible();
});

test('on a shelf the tab row has the job, so it is not up', async ({ page }) => {
  await open(page);
  await squares(page).first().click();
  await expect(page.locator('#shelf-add')).toBeVisible();
  await expect(load(page)).toHaveCount(0);
});
