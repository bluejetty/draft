// THE HANDS WAIT FOR THE WHOLE PAGE (jb, 24 Dec 2026: "this popped up" --
// "lineBendGripAt is not defined", opening an elevation from the LAYOUT with
// the mouse on the move). The page's script comes in parts, and the mouse was
// answered by model/16 before model/19, which it calls, had arrived.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const drawing = () => ({
  version: 1, board: 'drafting', activeLevelIdx: 0, nextDrawingItemId: 50, levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  walls: [W('n', [0, 0], [12, 0]), W('e', [12, 0], [12, 10]), W('s', [12, 10], [0, 10]), W('w', [0, 10], [0, 0])],
  fixtures: [], roomTags: [], lines: [], floors: [], fenestrations: [], shapes: [], groups: [], dimensions: [],
});

test('the mouse and keys used while the page is still arriving raise nothing, and work once it is in', async ({ page }) => {
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  await h.openEditor(page, { drawing: drawing(), bucket: 'model-drawing', url: '/MODEL.html?level=3&left=1', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });

  // The same page again, with model/19 held back until it is let go.
  let letGo;
  const held = new Promise(done => { letGo = done; });
  await page.route('**/model/19-line-arcs.js*', async route => { await held; await route.continue(); });
  const loading = page.reload();
  await page.waitForFunction(() => { try { return !!drawing; } catch { return false; } }, null, { timeout: 15000 });
  await page.waitForTimeout(400);
  const box = await page.locator('canvas').first().boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  for (let i = 0; i < 6; i += 1) await page.mouse.move(x + i * 15, y + i * 10);
  await page.mouse.click(x, y);
  await page.keyboard.press('w');
  expect(errors, 'nothing raised while it waits').toEqual([]);

  letGo();
  await loading;
  await page.mouse.move(x + 20, y + 20);
  await page.keyboard.press('w');
  await expect.poll(() => page.evaluate(() => activeTool)).toBe('wall');
  expect(errors).toEqual([]);
});
