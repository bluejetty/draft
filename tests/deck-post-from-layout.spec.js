// A POST PLACED ON A FLOOR LAYOUT HOLDS THAT FLOOR UP (jb, 30 Nov 2026).
//
// "trying to place a elephant foot with a short column under the deck at
// front and back but the post and elephant foot aren't materializing". The
// COLUMN tool on MAIN FL's FLOOR LAYOUT filed every post on MAIN FL's WALLS
// plan -- a post standing on the main floor holding up the 2nd -- so nothing
// showed where it was pressed. A post pressed on a floor layout now goes to
// the level that frames that floor: the FOUNDATION plan under the lowest
// storey (where AUTO answers elephant foot or pile from the deck's height),
// the walls plan of the storey under any other. The layout draws it lighter
// with that level's other posts, piles under a deck included.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
// A second deck up on 2ND FL, out past the house, stands a post over 6 ft.
const HIGH_DECK = { ...HOUSE.floors.find(f => f.id === 'floor-113'), id: 'floor-900', levelId: 5, deck: true,
  points: [{ x: -62, y: 0, z: -4 }, { x: -54, y: 0, z: -4 }, { x: -54, y: 0, z: -14 }, { x: -62, y: 0, z: -14 }] };
const SAVED = { ...HOUSE, columns: [], floors: [...HOUSE.floors, HIGH_DECK] };

async function open(page, level) {
  await h.openEditor(page, { drawing: SAVED, bucket: BUCKET, url: `/MODEL.html?left=1&right=1&level=${level}&view=floor`, webgl: false });
  await expect(page.locator('#readout')).toContainText(/./, { timeout: 10000 });
}

const placeAt = (page, x, z) => page.evaluate(([x, z]) => {
  const c = placeColumn({ x, z });
  paint();
  return { levelId: Number(c.levelId), view: c.view, footing: c.footing, footingAuto: c.footingAuto === true,
    below: Number(document.querySelector('canvas[data-posts-below]').getAttribute('data-posts-below')) };
}, [x, z]);

test('MAIN FL layout: a post under the deck lands on the FOUNDATION as an elephant foot and shows', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await open(page, 3);
  const deck = SAVED.floors.find(f => f.id === 'floor-113');
  const xs = deck.points.map(p => p.x), zs = deck.points.map(p => p.z);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2;
  expect(await placeAt(page, x, z)).toEqual({ levelId: 1, view: 'foundation', footing: 'efoot', footingAuto: true, below: 1 });
  // Picked: its panel shows, and ELEPHANT FOOT can be picked by hand.
  await page.locator('[data-prop-row="footing"] [data-prop-value="efoot"]').click();
  expect(await page.evaluate(() => drawing.columns[0].footing)).toBe('efoot');
  expect(errors).toEqual([]);
});

test('2ND FL layout: a post goes to MAIN FL walls plan; a pile under the high deck still shows', async ({ page }) => {
  await open(page, 5);
  const r = await placeAt(page, -58, -9);
  expect(r).toMatchObject({ levelId: 3, view: 'plan', below: 1 });
  // A pile under the deck is drawn with the deck's posts; a pile away from
  // any deck (the garage slab's kind) is still left off the layout.
  await page.evaluate(() => { drawing.columns[0].footing = 'pile10'; drawing.columns.push({ ...drawing.columns[0], id: 99, point: { x: 30, y: 0, z: 30 } }); paint(); });
  expect(await page.evaluate(() => document.querySelector('canvas[data-posts-below]').getAttribute('data-posts-below'))).toBe('1');
});

test('a walls plan still files a post on its own level', async ({ page }) => {
  await h.openEditor(page, { drawing: SAVED, bucket: BUCKET, url: '/MODEL.html?left=1&right=1&level=3&view=plan', webgl: false });
  const c = await page.evaluate(() => { const c = placeColumn({ x: -20, z: -10 }); return { levelId: Number(c.levelId), view: c.view }; });
  expect(c).toEqual({ levelId: 3, view: 'plan' });
});
