// A FLOOR'S HOLES, BROUGHT FORWARD (jb, 17 Dec 2026), on the MAIN FL
// LAYOUT of North Point with the stair well under the floor's other marks:
// "i'm still having a hard time selecting the 'stair hole' in the floor so i
// can either move the hole or move a point on the hole. when i click on the
// floor once can it light up and enlarge the exterior nodes and if i click
// 2x double click on the floor can it light up the floor holes and enlarge
// the nodes for the stair holes so a use can either select a stair hole and
// move it or select a node in the stair hole and move it".
//
// model/01 LOOP_NODE_PX / LOOP_CORNER_REACH_PX (the bigger nodes),
// model/11 focusFloorHoles / holeFocusPress / paintHoleFocus, model/16 the
// double-click and the press. The drawing is stair-well-hand-edit's: a 30'
// x 20' house, a 4' x 11' stair well cut in the 2ND FL floor.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const BOX = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
const wall = (id, a, b, levelId) => ({ id, start: a, end: b, levelId, view: 'plan',
  wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' });
const ring = (prefix, levelId) => BOX.map((a, i) => wall(`${prefix}-${i}`, a, BOX[(i + 1) % 4], levelId));
const WELL = [P(-5, -1), P(-5, -12), P(-9, -12), P(-9, -1)];
const CUT = [P(-20, -14), P(-20, -17), P(-24, -17), P(-24, -14)];   // a hole cut by hand too
const FILE = () => ({
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 18, visible: true },
    { id: 5, name: '2ND FL', elev: 9, visible: true }, { id: 3, name: 'MAIN FL', elev: 0, visible: true },
    { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('s', 5), ...ring('m', 3)],
  fenestrations: [], lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [],
  shapes: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [],
  levelLocks: [], underlays: [],
  stairs: [{ id: 1, levelId: 5, view: 'plan', start: P(-7, -1.5), end: P(-7, -12), widthFt: 3,
    riseFt: 9, risers: 14, treadRunIn: 10, rail: 'left', shape: 'straight' }],
  floors: [
    { id: 'main', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521, points: BOX },
    { id: 'second', levelId: 5, view: 'floor', structure: 'floor', thickness: 1.0521, points: BOX },
  ],
  surfaceOpenings: [
    { id: 'well', hostType: 'floor', hostId: 'second', levelId: 5, stairId: 1, points: WELL },
    { id: 'cut', hostType: 'floor', hostId: 'second', levelId: 5, points: CUT },
  ],
});
const open = page => h.openEditor(page, { drawing: FILE(), url: '/MODEL.html?right=1&level=5&view=floor', webgl: false });
const picked = page => page.evaluate(() => selection.map(en => `${en.type}:${en.item.id}`));
const holeFocus = page => page.evaluate(() => Number(document.getElementById('plan').getAttribute('data-hole-focus') || 0));

test('a picked floor shows its nodes bigger, and a corner catches from further off', async ({ page }) => {
  await open(page);
  const f = await h.planFrame(page);
  const got = await page.evaluate(() => {
    const floor = drawing.floors.find(fl => fl.id === 'second');
    const c = toS(floor.points[0]);
    const at = px => toWorld(c.x + px, c.y);
    return { sizes: [LOOP_NODE_PX, LOOP_CORNER_REACH_PX, ROOM_HANDLE_PX, ROOM_CORNER_REACH_PX],
      at13: roomHandleAt(floor, at(13)), at17: roomHandleAt(floor, at(17)) };
  });
  expect(got.sizes).toEqual([11, 15, 7, 11]);
  expect(got.at13).toEqual({ kind: 'corner', index: 0 });   // 13 px off: was out of reach at 11
  expect(got.at17).toBe(null);
  // One click on the floor, clear of its holes: the floor, and the strip says
  // how to reach the holes.
  const [x, y] = f.at(-2, -18);
  await page.mouse.click(x, y);
  expect(await picked(page)).toEqual(['floor:second']);
  await expect(page.locator('#strip-message')).toContainText('DOUBLE-CLICK THE FLOOR TO BRING ITS HOLES FORWARD');
});

test('a double-click on the floor lights its holes; a press on a hole\'s corner drags that corner', async ({ page }) => {
  await open(page);
  const f = await h.planFrame(page);
  const [x, y] = f.at(-2, -18);
  await page.mouse.dblclick(x, y);
  await expect.poll(() => holeFocus(page)).toBe(2);
  await expect(page.locator('#strip-message')).toContainText('2 HOLES IN THIS FLOOR, LIT');
  expect(await picked(page)).toEqual([]);
  // The well's corner (-9, -12), pressed 12 px off it and dragged 1' down.
  const [cx, cy] = f.at(-9, -12);
  const [dx, dy] = f.at(-9, -13);
  await page.mouse.move(cx + 9, cy + 7);
  await page.mouse.down();
  // The corner goes where the hand is let go: (-9, -13).
  await page.mouse.move((cx + dx) / 2, (cy + dy) / 2, { steps: 4 });
  await page.mouse.move(dx, dy, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  expect(await picked(page)).toEqual(['hole:well']);
  const well = await page.evaluate(() => drawing.surfaceOpenings.find(o => o.id === 'well'));
  const moved = well.points.find(p => Math.abs(p.x + 9) < 0.1 && Math.abs(p.z + 13) < 0.1);
  expect(moved, 'the corner went down a foot').toBeTruthy();
  expect(well.points.filter(p => p.z === -12)).toHaveLength(1);   // the other back corner stayed
  expect(well.handShaped).toBe(true);
});

test('lit, a press inside a hole picks it to move; a press elsewhere or Esc puts the holes back', async ({ page }) => {
  await open(page);
  const f = await h.planFrame(page);
  const [x, y] = f.at(-2, -18);
  await page.mouse.dblclick(x, y);
  await expect.poll(() => holeFocus(page)).toBe(2);
  // Inside the hand-cut hole: picked, and dragged 2' along.
  const [ix, iy] = f.at(-22, -15.5);
  const [jx, jy] = f.at(-20, -15.5);
  await page.mouse.move(ix, iy);
  await page.mouse.down();
  await page.mouse.move((ix + jx) / 2, iy, { steps: 4 });
  await page.mouse.move(jx, jy, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  expect(await picked(page)).toEqual(['hole:cut']);
  const cut = await page.evaluate(() => drawing.surfaceOpenings.find(o => o.id === 'cut').points.map(p => p.x));
  expect(Math.max(...cut)).toBeGreaterThan(-18.5);
  // Esc: the holes go out.
  await page.keyboard.press('Escape');
  await expect.poll(() => holeFocus(page)).toBe(0);
  // Lit again, a click out on the floor puts them back too.
  await page.mouse.dblclick(x, y);
  await expect.poll(() => holeFocus(page)).toBe(2);
  const [ox, oy] = f.at(-27, -3);
  await page.mouse.click(ox, oy);
  await expect.poll(() => holeFocus(page)).toBe(0);
});

test('a double-click on a floor with no holes says so and lights nothing', async ({ page }) => {
  await h.openEditor(page, { drawing: FILE(), url: '/MODEL.html?right=1&level=3&view=floor', webgl: false });
  const f = await h.planFrame(page);
  const [x, y] = f.at(-2, -18);
  await page.mouse.dblclick(x, y);
  await expect(page.locator('#strip-message')).toContainText('This floor has no holes cut in it.');
  expect(await holeFocus(page)).toBe(0);
});

test('a picked hole drags whole from inside it (it used to start a selection box); UNDO puts it back', async ({ page }) => {
  await open(page);
  const f = await h.planFrame(page);
  const [ix, iy] = f.at(-22, -15.5);
  await page.mouse.click(ix, iy);
  expect(await picked(page)).toEqual(['hole:cut']);
  const [jx, jy] = f.at(-22, -13.5);
  await page.mouse.move(ix, iy);
  await page.mouse.down();
  await page.mouse.move(ix, (iy + jy) / 2, { steps: 4 });
  await page.mouse.move(jx, jy, { steps: 4 });
  await page.mouse.up();
  const zs = await page.evaluate(() => drawing.surfaceOpenings.find(o => o.id === 'cut').points.map(p => p.z));
  expect(Math.max(...zs)).toBeCloseTo(-12, 1);
  await expect(page.locator('#strip-message')).toContainText('The opening moved');
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => drawing.surfaceOpenings.find(o => o.id === 'cut').points.map(p => p.z))).toEqual([-14, -17, -17, -14]);
});
