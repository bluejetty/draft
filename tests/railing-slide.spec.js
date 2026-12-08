// RESIZING A DECK BY ITS GUARDS (jb, 3 Dec 2026): "i need to change the deck
// size.. can we make the guarlails able to slinde paralell like the walls do
// so i can resize easy ?" -- the posts and EF pads under the edge ride along
// (jb's pick on the card) -- and "can't pick the node and make it longer".
//
// A picked railing's BODY dragged slides it square to itself; on a deck edge
// the deck edge goes with it, and the railings on it, the railings meeting
// it, its deck stair and the posts under it. A picked railing's END dragged
// moves that end, the railings joined there following. A deck picked and its
// edge pushed carries the same load. One UNDO each.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
// The front deck (floor-109) on MAIN FL runs x 2..6, z 0..-13; its open
// edges are z 0, x 6 and z -13.
const Z0 = -0.003816, Z13 = -13.003816;
const rail = (id, sx, sz, ex, ez) => ({ id, levelId: 3, view: 'floor', start: { x: sx, z: sz }, end: { x: ex, z: ez }, kind: 'guard', style: 'wood' });
const DECKED = {
  ...HOUSE,
  railings: [rail('railing-a', 2, Z0, 6, Z0), rail('railing-b', 6, Z0, 6, -6), rail('railing-c', 6, -9.5, 6, Z13),
    rail('railing-d', 6, Z13, 2, Z13)],
  deckStairs: [{ id: 'deckstair-1', levelId: 3, deckId: 'floor-109', start: { x: 6, z: -7.75 }, dir: { x: 1, z: 0 }, widthIn: 42 }],
  columns: [...(HOUSE.columns || []),
    { id: 901, point: { x: 6, y: 0, z: -3 }, levelId: 1, view: 'foundation', footing: 'efoot', auto: false },
    { id: 902, point: { x: 6, y: 0, z: -11 }, levelId: 1, view: 'foundation', footing: 'efoot', auto: false }],
};

async function open(page, saved) {
  page.__errors = [];
  page.on('pageerror', e => page.__errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: saved, bucket: BUCKET, url: '/MODEL.html?left=1&right=0&level=3&view=floor', webgl: false });
  await page.evaluate(() => { tsquareOn = true; footOn = true; snapOn = false; });
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const W = (page, x, z) => page.evaluate(([x, z]) => {
  const s = toS({ x, z });
  const r = document.querySelector('#plan').getBoundingClientRect();
  return [r.left + s.x, r.top + s.y];
}, [x, z]);
async function drag(page, from, to) {
  const [gx, gy] = await W(page, ...from);
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  await page.mouse.move(gx + 1, gy + 8);
  await page.mouse.move(...await W(page, ...to), { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(150);
}
const pick = (page, type, find) => page.evaluate(([type, find]) => {
  const list = type === 'railing' ? drawing.railings : drawing.floors;
  setSelection([{ type, item: list.find(i => String(i.id) === find) }]);
  showSelectionProps();
  paint();
}, [type, find]);
const r2 = v => Math.round(v * 100) / 100;
const state = page => page.evaluate(() => ({
  rails: Object.fromEntries(drawing.railings.map(r => [r.id, [r.start.x, r.start.z, r.end.x, r.end.z].map(v => Math.round(v * 100) / 100)])),
  deck: drawing.floors.find(f => f.id === 'floor-109').points.map(p => [Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100]),
  stair: [drawing.deckStairs[0].start.x, drawing.deckStairs[0].start.z].map(v => Math.round(v * 100) / 100),
  posts: drawing.columns.filter(c => c.id === 901 || c.id === 902).map(c => Math.round(c.point.x * 100) / 100),
  joist: (l => [l.start.x, l.end.x].map(v => Math.round(v * 100) / 100))(drawing.lines.find(l => l.id === 'line-152')),
}));

test('the deck guard dragged out 3 ft takes the deck edge, its other guard, the stair and the posts; the side guards stretch; UNDO', async ({ page }) => {
  await open(page, DECKED);
  const before = await state(page);
  await pick(page, 'railing', 'railing-b');
  await drag(page, [6, -3.5], [9, -3.5]);
  const after = await state(page);
  expect(after.deck[1]).toEqual([9, r2(Z0)]);
  expect(after.deck[2]).toEqual([9, r2(Z13)]);
  expect(after.rails['railing-b']).toEqual([9, r2(Z0), 9, -6]);
  expect(after.rails['railing-c']).toEqual([9, -9.5, 9, r2(Z13)]);       // the other guard on the edge
  expect(after.rails['railing-a']).toEqual([2, r2(Z0), 9, r2(Z0)]);      // stretched
  expect(after.rails['railing-d']).toEqual([9, r2(Z13), 2, r2(Z13)]);    // stretched
  expect(after.stair).toEqual([9, -7.75]);
  expect(after.posts).toEqual([9, 9]);
  expect(after.joist).toEqual([0.51, 7.83]);                            // the picked-up joist arrow still spans it
  await expect(page.locator('#strip-message')).toContainText('Deck edge pushed');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect(await state(page)).toEqual(before);
});

test('pulled in, the side guards shorten; one that would shrink to nothing holds the edge', async ({ page }) => {
  await open(page, DECKED);
  await pick(page, 'railing', 'railing-b');
  await drag(page, [6, -3.5], [4, -3.5]);
  let s = await state(page);
  expect(s.rails['railing-a']).toEqual([2, r2(Z0), 4, r2(Z0)]);
  expect(s.deck[1]).toEqual([4, r2(Z0)]);
  // Past the house side the side guards would turn inside out: refused.
  await drag(page, [4, -3.5], [1, -3.5]);
  s = await state(page);
  expect(s.rails['railing-a'][2]).toBeGreaterThan(2);
});

test('the deck picked and its edge pushed carries its guards, stair and posts too', async ({ page }) => {
  await open(page, DECKED);
  await pick(page, 'floor', 'floor-109');
  await drag(page, [6, -2], [8, -2]);
  const s = await state(page);
  expect(s.deck[1]).toEqual([8, r2(Z0)]);
  expect(s.rails['railing-b']).toEqual([8, r2(Z0), 8, -6]);
  expect(s.rails['railing-a']).toEqual([2, r2(Z0), 8, r2(Z0)]);
  expect(s.stair).toEqual([8, -7.75]);
  expect(s.posts).toEqual([8, 8]);
});

test('a short guard\'s end dragged makes it longer, and the guard joined at its corner follows', async ({ page }) => {
  await open(page, DECKED);
  await pick(page, 'railing', 'railing-c');
  // Its free end (by the stair) up the run: T-square along its own line,
  // its length by the foot (4'-6" to 5'-0").
  await drag(page, [6, -9.5], [6.2, -8.3]);
  let s = await state(page);
  expect(s.rails['railing-c']).toEqual([6, -8, 6, r2(Z13)]);
  // Its corner end out 2 ft: the side guard's end goes with it.
  await drag(page, [6, Z13], [6, -15]);
  s = await state(page);
  expect(s.rails['railing-c'][3]).toBeCloseTo(-15, 1);
  expect(s.rails['railing-d'].slice(0, 2)).toEqual(s.rails['railing-c'].slice(2, 4));
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  s = await state(page);
  expect(s.rails['railing-d']).toEqual([6, r2(Z13), 2, r2(Z13)]);
});

test('a guard off any deck slides alone, the guard meeting its end stretching', async ({ page }) => {
  await open(page, { ...HOUSE, railings: [rail('railing-1', -20, -2, -20, -14), rail('railing-2', -20, -2, -16, -2)] });
  await pick(page, 'railing', 'railing-1');
  await drag(page, [-20, -5], [-22, -5]);
  const rs = await page.evaluate(() => drawing.railings.map(r => [r.start.x, r.start.z, r.end.x, r.end.z].map(v => Math.round(v * 100) / 100)));
  expect(rs[0]).toEqual([-22, -2, -22, -14]);
  expect(rs[1]).toEqual([-22, -2, -16, -2]);
});

// ALT HELD LETS GO (jb, 8 Dec 2026: "for the RAIL can i press and hold the
// ALT key to 'disconnect' the rail from the next rail (so i can open this for
// the stairs)"): the dragged end moves alone, the joined guard stays put, and
// one UNDO puts it back.
test('ALT held while dragging a guard\'s end lets go of the guard joined there', async ({ page }) => {
  await open(page, DECKED);
  await pick(page, 'railing', 'railing-b');
  // Without ALT the strip says how to let go.
  const [gx, gy] = await W(page, 6, Z0);
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  await page.mouse.move(gx + 1, gy + 8);
  await expect(page.locator('#strip-message')).toContainText('hold ALT');
  // ALT pressed mid-drag: the corner guard (railing-a) goes back and stays.
  await page.keyboard.down('Alt');
  await page.mouse.move(...await W(page, 6.1, -2.2), { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await page.waitForTimeout(150);
  let s = await state(page);
  expect(s.rails['railing-b']).toEqual([6, -2, 6, -6]);
  expect(s.rails['railing-a']).toEqual([2, r2(Z0), 6, r2(Z0)]);
  await expect(page.locator('#strip-message')).toContainText('moved alone');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  s = await state(page);
  expect(s.rails['railing-b']).toEqual([6, r2(Z0), 6, -6]);
  expect(s.rails['railing-a']).toEqual([2, r2(Z0), 6, r2(Z0)]);
});
