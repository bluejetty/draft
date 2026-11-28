// A HOLE CUT IN A FLOOR OR ROOF BY HAND: pick a floor or roof with SELECT,
// arm FENESTRATION, and click the corners of any closed shape inside it --
// not just a rectangle. With nothing picked, FENESTRATION keeps hanging
// doors and windows on walls, so wall openings and holes mix on one plan.
// Holes save on their host's layer, A-FL / A-ROOF, and never move their
// host's boundary.
//
// Moved off the old page (MODEL.dc.html), 28 Nov 2026, when MODEL.html
// learnt the holes (jb: "i guess we should keep that part").
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const MAIN_FL = 3, ROOF = 7;

const wall = (id, x0, z0, x1, z1) => ({
  id, levelId: MAIN_FL, view: 'plan', wallType: 'stud_2x6', refLine: 'center',
  baseHeight: 0, topHeight: 8, start: { x: x0, y: 0, z: z0 }, end: { x: x1, y: 0, z: z1 },
});

// A 20 x 12 floor on MAIN FL centred on the origin, a roof over it on ROOF,
// and one wall well off to the north for the door check.
const FILE = {
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: ROOF, name: 'ROOF', elev: 18 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: MAIN_FL, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3,
  walls: [wall('w1', -10, -14, 10, -14)],
  floors: [{ id: 'f1', levelId: MAIN_FL, view: 'floor',
    points: [{ x: -10, z: -6 }, { x: 10, z: -6 }, { x: 10, z: 6 }, { x: -10, z: 6 }] }],
  roofs: [{ id: 'r1', levelId: ROOF, pitch: 6, overhang: 1, edges: ['eave', 'eave', 'eave', 'eave'],
    points: [{ x: -11, z: -7 }, { x: 11, z: -7 }, { x: 11, z: 7 }, { x: -11, z: 7 }] }],
  // Two short FRAME LINES in far corners of the FLOOR set, so the fitted view
  // leaves room round the floor for presses outside it.
  lines: [
    { id: 'frame-a', levelId: MAIN_FL, view: 'floor', start: { x: -18, y: 0, z: -12 }, end: { x: -17, y: 0, z: -12 } },
    { id: 'frame-b', levelId: MAIN_FL, view: 'floor', start: { x: 17, y: 0, z: 12 }, end: { x: 18, y: 0, z: 12 } },
  ],
  fenestrations: [], dimensions: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [],
  boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
};

// MAIN FL opens on its FLOOR LAYOUT set, where a floor lives; the ROOF
// level has one set that holds everything.
async function open(page, level = MAIN_FL, set = 'floor') {
  const view = level === MAIN_FL ? `&view=${set}` : '';
  await h.openEditor(page, { drawing: FILE, url: `/MODEL.html?level=${level}${view}&left=1&lpane=build&mode=day`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}

async function tap(page, x, z) {
  const f = await h.planFrame(page);
  const [px, py] = f.at(x, z);
  await page.mouse.click(px, py);
  await page.waitForTimeout(60);
}

const select = page => h.armFromRail(page, 'select');

const armOpening = async page => {
  await h.showLeftPane(page, 'build');
  await page.locator('[data-tool-key="fenestration"]').click();
};

async function save(page) {
  await expect(page.locator('#save')).toBeEnabled({ timeout: 4000 });
  await page.locator('#save').click();
  await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
  return h.savedDrawing(page);
}

// Pick the floor, arm FENESTRATION, and cut a 6 x 4 hole round the origin.
async function cutSquareHole(page) {
  await tap(page, 7, 4);
  await armOpening(page);
  await tap(page, -3, -2);
  await tap(page, 3, -2);
  await tap(page, 3, 2);
  await tap(page, -3, 2);
  await page.keyboard.press('Enter');
}

test('FENESTRATION cuts a free-form opening into a picked floor on A-FL', async ({ page }) => {
  await open(page);
  await tap(page, 7, 4); // inside the floor picks it
  await armOpening(page);
  // A five-sided hole: anything closed works, not just rectangles.
  await tap(page, -4, -2);
  await tap(page, 2, -2);
  await tap(page, 4, 0);
  await tap(page, 2, 2);
  await tap(page, -4, 2);
  await tap(page, -4, -2); // the first corner again closes it

  const saved = await save(page);
  expect(saved.surfaceOpenings).toHaveLength(1);
  const opening = saved.surfaceOpenings[0];
  expect(opening.hostType).toBe('floor');
  expect(opening.hostId).toBe('f1');
  expect(opening.layer).toBe('A-FL');
  expect(opening.points).toHaveLength(5);
  // The host floor's own boundary is untouched.
  expect(saved.floors[0].points).toHaveLength(4);
  expect(saved.floors[0].points.some(p => h.near(p.x, -10) && h.near(p.z, -6))).toBe(true);
});

test('FENESTRATION cuts an opening into a picked roof on A-ROOF', async ({ page }) => {
  await open(page, ROOF);
  await tap(page, 8, 5); // inside the roof body, away from its edges
  await armOpening(page);
  // A triangular chimney hole, finished with Enter instead of closing.
  await tap(page, -2, -1);
  await tap(page, 2, -1);
  await tap(page, 0, 3);
  await page.keyboard.press('Enter');

  const saved = await save(page);
  expect(saved.surfaceOpenings).toHaveLength(1);
  const opening = saved.surfaceOpenings[0];
  expect(opening.hostType).toBe('roof');
  expect(opening.hostId).toBe('r1');
  expect(opening.layer).toBe('A-ROOF');
  expect(opening.points).toHaveLength(3);
  expect(saved.roofs[0].points).toHaveLength(4);
});

test('with nothing picked FENESTRATION still hangs a door on a wall', async ({ page }) => {
  await open(page, MAIN_FL, 'plan'); // the walls' layer set
  await armOpening(page);
  await tap(page, 2, -14);

  const saved = await save(page);
  expect(saved.fenestrations).toHaveLength(1);
  expect(saved.fenestrations[0].wallId).toBe('w1');
  expect(saved.surfaceOpenings || []).toHaveLength(0);
});

test('the first corner must land inside the picked host', async ({ page }) => {
  await open(page);
  await tap(page, 7, 4);
  await armOpening(page);
  await tap(page, 13, 0); // off the floor
  await expect(page.locator('#strip-message')).toHaveText('Click inside the selected floor to start the opening.');
  expect((await h.savedDrawing(page)).surfaceOpenings || []).toHaveLength(0);
});

test('an opening survives a reload, attached to its host', async ({ page }) => {
  await open(page);
  await cutSquareHole(page);
  await save(page);

  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const saved = await h.savedDrawing(page);
  expect(saved.surfaceOpenings).toHaveLength(1);
  expect(saved.surfaceOpenings[0].hostId).toBe('f1');
  expect(saved.surfaceOpenings[0].layer).toBe('A-FL');
});

test('a picked opening\'s corner drags without moving the host floor', async ({ page }) => {
  await open(page);
  await cutSquareHole(page);
  await select(page);
  await tap(page, 0, 0); // inside the hole picks the hole

  const f = await h.planFrame(page);
  const [fx, fy] = f.at(3, 2);
  const [tx, ty] = f.at(5, 4);
  await page.mouse.move(fx, fy);
  await page.mouse.down();
  await page.mouse.move(tx, ty, { steps: 8 });
  await page.mouse.up();

  const saved = await save(page);
  const opening = saved.surfaceOpenings[0];
  expect(opening.points.some(p => h.near(p.x, 5, 0.3) && h.near(p.z, 4, 0.3))).toBe(true);
  // The host's corners stay put.
  expect(saved.floors[0].points.every(p => Math.abs(p.x) > 9.5 && Math.abs(p.z) > 5.5)).toBe(true);
});

test('a click inside an opening picks it; DELETE takes just the hole', async ({ page }) => {
  await open(page);
  await cutSquareHole(page);
  await select(page);
  await tap(page, 0, 0); // inside the hole beats the floor round it
  await page.keyboard.press('Delete');

  const saved = await save(page);
  expect(saved.surfaceOpenings || []).toHaveLength(0);
  expect(saved.floors).toHaveLength(1);
});

test('deleting the host floor takes its openings with it, and one UNDO puts both back', async ({ page }) => {
  await open(page);
  await cutSquareHole(page);
  await select(page);
  await tap(page, 8, 5); // inside the floor, outside the hole
  await page.keyboard.press('Delete');

  let saved = await save(page);
  expect(saved.floors).toHaveLength(0);
  expect(saved.surfaceOpenings || []).toHaveLength(0);

  await page.keyboard.press('Control+z');
  saved = await save(page);
  expect(saved.floors).toHaveLength(1);
  expect(saved.surfaceOpenings).toHaveLength(1);
});

test('the hole is a gap in the floor fill', async ({ page }) => {
  await open(page);
  // A 9 x 9 pixel patch of the plan round a world point.
  const patch = (x, z) => page.evaluate(([wx, wz]) => {
    const c = document.querySelector('#plan');
    const [cx, cz, scale] = c.dataset.view.trim().split(/\s+/).map(Number);
    const r = c.getBoundingClientRect();
    const k = c.width / r.width;
    const px = Math.round((r.width / 2 + (wx - cx) * scale) * k);
    const py = Math.round((r.height / 2 + (wz - cz) * scale) * k);
    return Array.from(c.getContext('2d').getImageData(px - 4, py - 4, 9, 9).data).join(',');
  }, [x, z]);
  const holeBefore = await patch(0, 0);
  const floorBefore = await patch(-7, 4.5);

  await cutSquareHole(page);
  await select(page);
  await tap(page, 13, 0); // clear the pick, so no highlight lies over it
  await page.waitForTimeout(200);
  // Inside the hole the plan changed; on the floor beside it, nothing did.
  expect(await patch(0, 0)).not.toBe(holeBefore);
  expect(await patch(-7, 4.5)).toBe(floorBefore);
});

test('a hole has no layer of its own: STANDARDS lists A-FL and A-ROOF, no -OPNG', async ({ page }) => {
  // Movie, 1 Oct: "i don't think we need A-FL-OPNG its just when the A-FL
  // has a hole in it", and "we won't need roof opening".
  await page.goto('/STANDARDS.html');
  await expect(page.locator('[data-layer-name="A-FL"]')).toBeVisible();
  await expect(page.locator('[data-layer-name="A-ROOF"]')).toBeVisible();
  await expect(page.locator('[data-layer-name="A-FL-OPNG"]')).toHaveCount(0);
  await expect(page.locator('[data-layer-name="A-ROOF-OPNG"]')).toHaveCount(0);
});
