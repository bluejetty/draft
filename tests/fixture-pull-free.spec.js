// PULLED OFF ITS WALL (jb, 27 Nov 2026): "can we make it so the cabinets
// stick to the wall but a user can pull it away from the wall with an
// EXAGGERATED pull away it will become unstuck and the user can position on
// the floor or choose a new wall to 'stick too'". A drag that wanders a foot
// or so off the wall still slides the piece along it; past 3 ft square off
// the wall the piece lets go, and is let go free on the floor or against
// another wall, which takes it. One UNDO puts it back on its wall.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const FX = (id, kind, offset, width) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind, offset, width, depth: 2, side: 1 });
// A 4' sink base from 7' to 11' on wall a; wall b runs 12' across the room
// from it, on the side the sink faces (set once the side is known).
const drawing = (bz, more = []) => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('a', [0, 0], [16, 0]), W('b', [0, bz], [16, bz]), ...more],
  fixtures: [FX('s', 'sinkbase', 9, 4)],
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});

async function open(page, more = () => []) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openModel(page, { webgl: false });
  // Which side of wall a the sink stands on: wall b goes 12' that way.
  const z = await page.evaluate(d => window.DraftFixtureGeometry.fixtureGeometry(d.walls, d.fixtures[0]).center.z, drawing(12));
  const sign = z > 0 ? 1 : -1;
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), drawing(12 * sign, more(sign)));
  await page.goto('/MODEL.html?level=3');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  return { ...(await h.planFrame(page)), z, sign };
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const sinkOf = async page => {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return (await h.savedDrawing(page)).fixtures.find(f => f.id === 's');
};
async function selectDrag(page, from, to) {
  await page.keyboard.press('s');
  await page.mouse.click(...from);
  await page.waitForTimeout(100);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.waitForTimeout(120);
  await page.mouse.move(from[0] + 4, from[1], { steps: 2 });
  await page.mouse.move(...to, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(150);
}

test('a drag that wanders off the wall still slides the sink along it', async ({ page }) => {
  const { at, z, sign } = await open(page);
  await selectDrag(page, at(9, z), at(10, z + 1.5 * sign));
  await expect(page.locator('#strip-message')).toContainText('slid along its wall');
  const s = await sinkOf(page);
  expect(s.wallId).toBe('a');
  expect(s.host).toBeUndefined();
  expect(s.offset).toBeCloseTo(10, 1);
});

test('an exaggerated pull lets it go free on the floor, and one UNDO puts it back on its wall', async ({ page }) => {
  const { at, z, sign } = await open(page);
  await selectDrag(page, at(9, z), at(9, z + 5 * sign));
  await expect(page.locator('#strip-message')).toContainText('on no wall');
  const s = await sinkOf(page);
  expect(s.wallId).toBeNull();
  expect(s.host).toBeTruthy();
  const c = await page.evaluate(f => window.DraftFixtureGeometry.fixtureGeometry([], f).center, s);
  expect(c.x).toBeCloseTo(9, 1);
  expect(c.z).toBeCloseTo(z + 5 * sign, 1);
  await page.keyboard.press('Control+z');
  const back = await sinkOf(page);
  expect(back.wallId).toBe('a');
  expect(back.host).toBeUndefined();
  expect(back.offset).toBeCloseTo(9, 6);
});

// IT KEEPS THE WAY IT IS TURNED (jb, 9 Dec 2026: "the sink keeps flipping
// to the wrong wall ... keep the objects in the rotation they are placed
// until the user changes it"): its front let go against a wall, it is not
// turned round onto it; its back let go against one, it goes on.
test('pulled across the room with its front against another wall, it stands free, turned as it was', async ({ page }) => {
  const { at, z, sign } = await open(page);
  await selectDrag(page, at(9, z), at(6, 12 * sign - 1.4 * sign));
  await expect(page.locator('#strip-message')).toContainText('on no wall, turned as it was');
  const s = await sinkOf(page);
  expect(s.wallId).toBeNull();
  expect(s.host).toBeTruthy();
  expect(s.side).toBe(1);
});

test('pulled off and let go with its back against a wall it faces away from, it sticks to that wall', async ({ page }) => {
  // Wall c across the room 6' out, the sink pulled past it.
  const { at, z, sign } = await open(page, s => [W('c', [0, 6 * s], [16, 6 * s])]);
  await selectDrag(page, at(9, z), at(6, 6 * sign + 1.4 * sign));
  await expect(page.locator('#strip-message')).toContainText('is on that wall now, its back to it');
  const s = await sinkOf(page);
  expect(s.wallId).toBe('c');
  expect(s.host).toBeUndefined();
  expect(s.offset).toBeCloseTo(6, 0);
  const front = await page.evaluate(f => {
    const g = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, drawing.fixtures.find(x => x.id === 's'));
    return Math.sign(g.center.z - (g.corners[0].z + g.corners[1].z) / 2);
  });
  expect(front, 'still facing the same way').toBe(sign);
});

// NOT ONTO A WALL TOO SHORT FOR IT (jb, 29 Nov 2026): a 5' TUB let go
// against a 2'-6" stub standing on the face of the outside wall went on the
// stub, hung past both its ends, and the next open refused it -- the tub was
// gone. The stub is passed over; the piece goes on the long wall behind it.
test('let go against a stub shorter than itself, it goes on the long wall behind', async ({ page }) => {
  // A 2' stub (wall c) lying on the room face of a long wall e the sink's
  // back faces, where the 4' sink lands.
  const { at, sign } = await open(page, s => [W('e', [0, 6 * s], [16, 6 * s]), W('c', [5, 6 * s + 0.3 * s], [7, 6 * s + 0.3 * s])]);
  await selectDrag(page, at(9, 0.9 * sign), at(6, 6 * sign + 1.4 * sign));
  await expect(page.locator('#strip-message')).toContainText('is on that wall now');
  const s = await sinkOf(page);
  expect(s.wallId).toBe('e');
  // And it comes back when the file is opened again.
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  expect(await page.evaluate(() => drawing.fixtures.some(f => f.id === 's' && f.wallId === 'e'))).toBe(true);
});
