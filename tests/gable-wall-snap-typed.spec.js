// A GABLE WALL OR ROOF EDGE MOVED CATCHES, AND TAKES A TYPED LENGTH
// (jb, 4 Dec 2026).
//
// "i'd like the nodes to snap when i try to move the gable, also i'm trying
// to engage the length box by pressing 'R' but not working as usual for
// other stuff". TIMBERHOUSE's porch roof (roof-64), its gable edge 2 out at
// x = 2, from z = -13 to z = 0.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const ROOT = path.join(__dirname, '..');
const TIMBER = () => {
  const f = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));
  f.planTurn = 0;
  return f;
};
async function open(page, drawing, level = 7) {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing, url: `/MODEL.html?level=${level}&left=1&lpane=drafting` });
  await page.keyboard.press('0');
  await page.waitForTimeout(300);
  return h.planFrame(page);
}
const porch = page => page.evaluate(() => {
  const r = drawing.roofs.find(roof => roof.id === 'roof-64');
  const k = v => Math.round(v * 1000) / 1000;
  return { points: r.points.map(p => [k(p.x), k(p.z)]), edgeOverhang: r.edgeOverhang.map(k) };
});
// Pressed, moved in steps, and R typed before the button comes up when `typed`.
const drag = async (page, at, from, to, typed = null) => {
  await page.mouse.move(...at(...from));
  await page.mouse.down();
  const [x1, y1] = at(...from), [x2, y2] = at(...to);
  for (let i = 1; i <= 8; i++) await page.mouse.move(x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8);
  if (typed) {
    await page.keyboard.press('r');
    await page.keyboard.type(typed);
  }
  await page.mouse.up();
  await page.waitForTimeout(150);
};
async function bustPorch(page, at) {
  await page.mouse.click(...at(1.8, -6.5));
  await page.waitForTimeout(120);
  await page.locator('[data-gable-wall-bust]').click();
  await page.mouse.click(...at(1.8, -9));
  await page.mouse.click(...at(1.8, -4));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(120);
}

test('a gable wall dragged in, then R and a length: it sets back exactly that far', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER());
  await page.evaluate(() => { snapOn = false; });
  await drag(page, at, [1.8, -6.5], [1.0, -6.5]);
  await page.keyboard.press('r');
  await expect(page.locator(':focus')).toHaveCount(1);
  await page.keyboard.type('1-6');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  expect((await porch(page)).edgeOverhang).toEqual([0, 0, 1.5, 0]);
  // ONE UNDO puts it back.
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect((await porch(page)).edgeOverhang).toEqual([0, 0, 0, 0]);
  expect(errors).toEqual([]);
});

test('R typed while a bust piece is still in hand: the release lands it that far out', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER());
  await bustPorch(page, at);
  await page.mouse.click(...at(-20, -30));
  await drag(page, at, [1.8, -6.5], [2.6, -6.5], '2');
  expect((await porch(page)).points).toEqual([[-1, 0], [-1, -13], [2, -13], [2, -9], [4, -9], [4, -4], [2, -4], [2, 0]]);
  expect(errors).toEqual([]);
});

test('a bust piece pulled back near its line catches the line of the pieces either side', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER());
  await bustPorch(page, at);
  const busted = await porch(page);
  await page.mouse.click(...at(-20, -30));
  await drag(page, at, [1.8, -6.5], [2.8, -6.5]);
  // Back to within an inch of the line: it catches the line, flush.
  await drag(page, at, [2.8, -6.5], [1.86, -6.5]);
  expect((await porch(page)).points).toEqual(busted.points);
  expect(errors).toEqual([]);
});

test('MOVE on a roof edge catches a node, and R and a length set it exactly', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER());
  await bustPorch(page, at);
  // The porch roof picked, MOVE, the middle piece's EDGE dragged out by hand.
  await page.mouse.click(...at(0.5, -6.5));
  await page.waitForTimeout(120);
  expect(await page.evaluate(() => selection.map(e => e.item.id))).toEqual(['roof-64']);
  await page.locator('#model-move').click();
  await page.evaluate(() => { snapOn = false; });
  await drag(page, at, [2, -6.5], [3.3, -6.5]);
  await page.keyboard.press('r');
  await page.keyboard.type('1-0');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  expect((await porch(page)).points).toEqual([[-1, 0], [-1, -13], [2, -13], [2, -9], [3, -9], [3, -4], [2, -4], [2, 0]]);
  // With SNAP on, dragged back within an inch it catches the line of the
  // pieces either side: flush again, MOVE's tidy runs the edge straight on
  // (as a broken roof edge MOVEd back always has).
  await page.evaluate(() => { snapOn = true; });
  await drag(page, at, [3, -6.5], [2.06, -6.5]);
  expect((await porch(page)).points).toEqual([[-1, 0], [-1, -13], [2, -13], [2, 0]]);
  expect(errors).toEqual([]);
});
