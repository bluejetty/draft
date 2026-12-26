// SUITES: FULL / WALLS / OFF, AND BG: ON / OFF, EITHER SIDE OF THE SHELVES TAB.
//
// jb, 26 Dec 2026, NORTH POINT's floor of suites: "maybe we should add a
// button somewhere so i can turn off a bunch of uneccesary hologram parts that
// i can turn back on when i want them back"; "we should put something there to
// turn off all the BG layers and let them know that will also speed it up";
// "maybe the best location ... would be near the SHELF area some where".
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const W = (id, a, b, extra = {}) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] }, ...extra });
const LEVELS = [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 }, { id: 5, name: '2ND FL', elev: 9 },
  { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }];
const EMPTY = { walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [],
  beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [], superNodes: [] };
const box = (p, x0, x1, z0, z1, extra) => [W(`${p}1`, [x0, z0], [x1, z0], extra), W(`${p}2`, [x1, z0], [x1, z1], extra),
  W(`${p}3`, [x1, z1], [x0, z1], extra), W(`${p}4`, [x0, z1], [x0, z0], extra)];
// A 20 x 15 suite with a room name in it.
const SUITE = { version: 1, levels: LEVELS, activeLevelIdx: 3, ...EMPTY, walls: box('s', 0, 20, 0, 15),
  roomTags: [{ id: 1, levelId: 3, name: 'BEDROOM', at: { x: 10, y: 0, z: 7 } }] };
const HOUSE = { version: 1, board: 'drafting', planTurn: 0, levels: LEVELS, activeLevelIdx: 3, ...EMPTY,
  nextDrawingItemId: 20, walls: [...box('m', 0, 60, 0, 30), ...box('u', 5, 55, 40, 60, { levelId: 5 })],
  holograms: [{ id: 'h1', name: 'suite-a', mode: 'suite', x: 20, z: 5, angleDeg: 0, pivotX: 10, pivotZ: 7.5, source: SUITE }] };

async function open(page, file = HOUSE, keep = {}) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, f, keep }) => {
    localStorage.setItem('draft-skin', JSON.stringify({ tsquare: false, footLight: false, ...keep.skin }));
    localStorage.setItem('draft-bg-layers', JSON.stringify(keep.bg || []));
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f: file, keep });
  await page.goto('/MODEL.html?level=3&view=plan&left=1');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.evaluate(() => {
    view.cx = 30; view.cz = 25; view.scale = 9;
    // What the plan hands the painter, counted.
    const LP = window.DraftLayoutPlan;
    window.__off = [];
    window.DraftLayoutPlan = { ...LP, drawPlan: (...a) => {
      if (a[4]?.hologram && !thumbTarget) window.__off.push([...(a[4].layersOff || [])]);
      return LP.drawPlan(...a); } };
    paint();
  });
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const suites = page => page.locator('#seen-suites');
const bg = page => page.locator('#seen-bg');
// How many of 61 spots along a line on the plan, feet, hold ink. The grid's
// own lines cross a few of them (GRID_ONLY).
const GRID_ONLY = 15;
const inkOn = (page, a, b) => page.evaluate(([a, b]) => {
  paint();
  const c = canvas.getContext('2d'), k = canvas.width / canvas.getBoundingClientRect().width;
  const ground = c.getImageData(5, 5, 1, 1).data;
  let n = 0;
  for (let i = 0; i <= 60; i += 1) {
    const p = toS({ x: a[0] + (b[0] - a[0]) * i / 60, z: a[1] + (b[1] - a[1]) * i / 60 });
    const d = c.getImageData(Math.round(p.x * k) - 4, Math.round(p.y * k) - 4, 9, 9).data;
    for (let j = 0; j < d.length; j += 4) {
      if (Math.abs(d[j] - ground[0]) + Math.abs(d[j + 1] - ground[1]) + Math.abs(d[j + 2] - ground[2]) > 24) { n += 1; break; }
    }
  }
  return n;
}, [a, b]);

test('SUITES: FULL, then its walls alone, then off, then back -- and it is remembered, not saved', async ({ page }) => {
  await open(page);
  const saved = await page.evaluate(() => JSON.stringify(serializeDrawing()));
  await expect(suites(page)).toHaveText('SUITES: FULL');
  expect(await inkOn(page, [20, 7], [20, 18]), 'its left wall is drawn').toBeGreaterThan(50);
  expect(await page.evaluate(() => window.__off[0]), 'in full: nothing left out').toEqual([]);
  await suites(page).click();
  await expect(suites(page)).toHaveText('SUITES: WALLS');
  const off = await page.evaluate(() => window.__off[window.__off.length - 1]);
  expect(off).toEqual(expect.arrayContaining(['A-FIXT', 'A-FL-FLOORING']));
  expect(off.filter(l => /WALL|DOOR$|GLAZ/.test(l)), 'its walls, doors and windows stay').toEqual(['A-DIMS-DOOR'].filter(l => off.includes(l)));
  expect(await inkOn(page, [20, 7], [20, 18]), 'its walls are still drawn').toBeGreaterThan(50);
  await suites(page).click();
  await expect(suites(page)).toHaveText('SUITES: OFF');
  expect(await inkOn(page, [20, 7], [20, 18]), 'nothing of it left').toBeLessThan(GRID_ONLY);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('draft-skin')).suitesSeen)).toBe('off');
  expect(await page.evaluate(() => JSON.stringify(serializeDrawing())), 'the file says nothing of it').toBe(saved);
  // Zoom to fit and the elevation marks still stand off the building with it.
  expect(await page.evaluate(() => [hologramFramePoints().length, hologramWallsPlaced().length]),
    'fitted and marked as before').toEqual([8, 4]);
  await suites(page).click();
  await expect(suites(page)).toHaveText('SUITES: FULL');
  expect(await inkOn(page, [20, 7], [20, 18])).toBeGreaterThan(50);
});

test('a suite that is off is not picked or snapped to; one brought in turns them back on', async ({ page }) => {
  await open(page, HOUSE, { skin: { suitesSeen: 'off' } });
  await expect(suites(page)).toHaveText('SUITES: OFF');
  const asked = () => page.evaluate(() => ({ pick: hologramPickAt({ x: 30, z: 20 })?.id || null,
    node: hologramSnapNodes().length > 0 }));
  expect(await asked()).toEqual({ pick: null, node: false });
  await page.evaluate(() => setSuitesSeen('walls'));
  expect(await asked()).toEqual({ pick: 'h1', node: true });
  await page.evaluate(() => setSuitesSeen('off'));
  // In hand, it is seen: a suite nobody can see cannot be placed.
  expect(await page.evaluate(() => { traceMoving = { underlay: holograms()[0], hologram: true, from: null, before: null };
    const now = suitesNow(); traceMoving = null; return [now, suitesNow()]; })).toEqual(['full', 'off']);
});

test('BG: OFF takes every BG layer away and keeps which were lit; a BG pressed on a card brings them back', async ({ page }) => {
  await open(page, HOUSE, { bg: ['5:plan'] });
  await expect(bg(page)).toHaveText('BG: ON');
  await expect(bg(page)).toHaveAttribute('title', /speeds up/);
  expect(await inkOn(page, [10, 40], [50, 40]), 'the 2nd floor behind').toBeGreaterThan(50);
  await bg(page).click();
  await expect(bg(page)).toHaveText('BG: OFF');
  expect(await inkOn(page, [10, 40], [50, 40])).toBeLessThan(GRID_ONLY);
  expect(await page.evaluate(() => [bgWalls().length, JSON.parse(localStorage.getItem('draft-bg-layers'))])).toEqual([0, ['5:plan']]);
  await bg(page).click();
  expect(await inkOn(page, [10, 40], [50, 40])).toBeGreaterThan(50);
  await bg(page).click();
  await h.openModelRail(page);
  await page.locator('[data-seat="5:plan"] [data-seat-bg]').click();
  await expect(bg(page)).toHaveText('BG: ON');
  expect(await page.evaluate(() => bgEntries().length)).toBe(1);
});

test('up only where there is something to switch, and the tab stays centred between them', async ({ page }) => {
  await open(page, { ...HOUSE, holograms: [] });
  await expect(suites(page)).toBeHidden();
  await expect(bg(page)).toBeHidden();
  await open(page, HOUSE, { bg: ['5:plan'] });
  await expect(suites(page)).toBeVisible();
  const [tab, bone] = await page.evaluate(() => ['#shelf-tab', '#shelf-tab-row'].map(q => {
    const r = document.querySelector(q).getBoundingClientRect(); return (r.left + r.right) / 2; }));
  expect(Math.abs(tab - bone)).toBeLessThan(1);
});
