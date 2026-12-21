// A LOOP CORNER DRAGGED, MADE EXACT WITH A TYPED LENGTH (jb, 21 Dec 2026):
// "when i pick a corner of the floor hole, i'd like to move the point over
// 1/4" but when i press "L" or "R" sometimes it gives me the box to enter the
// number but it doesn't go that distance it just drops when the mouse is
// located". The corner drag (model/16 roomcorner) was not a drag R opened the
// box for (model/14 dragInHand), and no typed length was armed after its
// release (moveTyped.loopCorner, loopCornerByTyped).
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const BOX = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
const CUT = [P(-20, -14), P(-20, -17), P(-24, -17), P(-24, -14)];
const FILE = () => ({
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 18, visible: true },
    { id: 5, name: '2ND FL', elev: 9, visible: true }, { id: 3, name: 'MAIN FL', elev: 0, visible: true },
    { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [], fenestrations: [], lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [],
  shapes: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [],
  levelLocks: [], underlays: [], stairs: [],
  floors: [{ id: 'second', levelId: 5, view: 'floor', structure: 'floor', thickness: 1.0521, points: BOX }],
  surfaceOpenings: [{ id: 'cut', hostType: 'floor', hostId: 'second', levelId: 5, points: CUT }],
});
const open = page => h.openEditor(page, { drawing: FILE(), url: '/MODEL.html?right=1&level=5&view=floor', webgl: false });
const cutPts = page => page.evaluate(() => drawing.surfaceOpenings.find(o => o.id === 'cut').points.map(p => [p.x, p.z]));

// Pick the hole, press its corner (-20, -14) and drag it about 7" right.
const grabCorner = async page => {
  const f = await h.planFrame(page);
  const [ix, iy] = f.at(-22, -15.5);
  await page.mouse.click(ix, iy);
  const [cx, cy] = f.at(-20, -14);
  const [tx, ty] = f.at(-19.4, -14);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move((cx + tx) / 2, cy, { steps: 3 });
  await page.mouse.move(tx, ty, { steps: 3 });
};

test('R with the button still down: the corner goes the typed 1/4" from where it started', async ({ page }) => {
  await open(page);
  await grabCorner(page);
  await page.keyboard.press('r');
  await expect(page.locator('#frozen-length')).toBeFocused();
  await page.keyboard.type('1/4"');
  await page.keyboard.press('Enter');
  await page.mouse.up();
  const pts = await cutPts(page);
  expect(pts[0][0]).toBeCloseTo(-20 + 0.25 / 12, 5);
  expect(pts[0][1]).toBeCloseTo(-14, 5);
  expect(pts.slice(1)).toEqual([[-20, -17], [-24, -17], [-24, -14]]);
  await expect(page.locator('#strip-message')).toContainText('Corner moved');
  await page.keyboard.press('Control+z');
  expect(await cutPts(page)).toEqual(CUT.map(p => [p.x, p.z]));
});

test('a digit typed with the button down opens the box too, and the release finishes it', async ({ page }) => {
  await open(page);
  await grabCorner(page);
  await page.keyboard.type('0-0 1/4');
  await page.mouse.up();
  const pts = await cutPts(page);
  expect(pts[0][0]).toBeCloseTo(-20 + 0.25 / 12, 5);
});

test('let go first, then R, the length and ENTER: the corner is set again, exact', async ({ page }) => {
  await open(page);
  await grabCorner(page);
  await page.mouse.up();
  await page.keyboard.press('r');
  await page.keyboard.type('1/4"');
  await page.keyboard.press('Enter');
  const pts = await cutPts(page);
  expect(pts[0][0]).toBeCloseTo(-20 + 0.25 / 12, 5);
  expect(pts[0][1]).toBeCloseTo(-14, 5);
  await page.keyboard.press('Control+z');
  expect(await cutPts(page)).toEqual(CUT.map(p => [p.x, p.z]));
});
