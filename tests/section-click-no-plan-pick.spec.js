// A CLICK ON A SECTION OR ELEVATION PICKS NOTHING OF THE HIDDEN PLAN
// (jb, 2 Dec 2026: "i'm trying to adjust height and size of this window and
// its not adjusting in the section").
//
// On TIMBER S3 he pressed the side door drawn beyond the cut. The press fell
// through to the PLAN's pick, read through the plan's camera that is not on
// screen, and took whatever plan item lay under that spot -- "1 OF 2 HERE:
// WINDOW 3'-0"", the basement window. OBJ/PROP then edited that window's sill
// and head, and the section he was looking at never moved. A view now leaves
// the plan alone: a press there picks no plan item, grabs none, and lets go of
// any still in hand.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const ring = () => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => ({ id: `m-${i}`, start: a, end: c[(i + 1) % 4], levelId: 3, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' }));
};
const FILE = {
  version: 1,
  levels: [{ id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true }],
  activeLevelIdx: 2,
  walls: ring(),
  fenestrations: [{ id: 'w1', wallId: 'm-0', levelId: 3, view: 'plan', type: 'window', layer: 'A-GLAZ',
    offset: 15, width: 3, sillHeight: 3, headHeight: 7 }],
  lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [], floors: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [], fixtures: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
};

test('a press on E1 where the plan has a window picks nothing, and lets go of what was held', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: FILE, url: '/MODEL.html?level=3&view=plan' });
  await page.waitForTimeout(1500);
  // THE WINDOW, PICKED ON THE PLAN, where the plan puts it.
  const frame = await h.planFrame(page);
  const [sx, sy] = frame.at(-15, 0);
  await page.mouse.click(sx, sy);
  await expect.poll(() => page.evaluate(() => selection.map(s => s.item && s.item.id))).toEqual(['w1']);

  // ON TO E1, the plan's camera kept: the same screen spot is over the
  // window's plan corners, though the plan is not drawn.
  await page.locator('[data-seat="E1"]').click();
  await expect.poll(() => page.evaluate(() => !!activeCut())).toBe(true);
  expect(await page.evaluate(({ x, y }) => {
    const r = document.getElementById('plan').getBoundingClientRect();
    return hitsAt(toWorld(x - r.left, y - r.top)).length;
  }, { x: sx, y: sy }), 'the hidden plan answers no pick on a view').toBe(0);

  await page.mouse.click(sx, sy);
  await page.mouse.click(sx, sy);
  expect(await page.evaluate(() => selection.length), 'nothing of the plan in hand').toBe(0);
  const win = await page.evaluate(() => drawing.fenestrations.find(f => f.id === 'w1'));
  expect([win.offset, win.width, win.sillHeight, win.headHeight]).toEqual([15, 3, 3, 7]);
  expect(errors).toEqual([]);
});
