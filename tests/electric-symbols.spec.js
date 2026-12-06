// THE ELECTRIC SYMBOLS (jb, 6 Dec 2026): "yes go for auto electric" -- step 1
// of the AUTO ELECTRIC PLAN, every symbol on jb's legend drawn RED in MODEL
// ("make it red in model"). On a level's ELECTRIC card every device and the
// dashed switch wires; on its FLOOR PLAN the smoke and CO alarms too ("on the
// elec plan and the floorplans too BOTH").
//
// electric-symbols.js draws each mark; model/31-electric.js puts the
// drawing's `electricDevices` on the plan.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const SHOTS = process.env.ELECTRIC_SHOTS || '';
const M = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x6', baseHeight: 0, topHeight: 8 });
const RING = [[0, 0], [24, 0], [24, 16], [0, 16]];
const W = (id, kind, wallId, offset, extra = {}) => ({ id, levelId: 3, kind, wallId, offset, side: 1, ...extra });
const C = (id, kind, x, z, extra = {}) => ({ id, levelId: 3, kind, at: { x, y: 0, z }, ...extra });
// Every legend kind, on the four walls and the ceiling of one room.
const DEVICES = [
  W('sw', 'switch', 'ms', 3),
  W('o1', 'outlet', 'mn', 3), W('o2', 'stove-outlet', 'mn', 7), W('o3', 'wall-light', 'mn', 11),
  W('o4', 'undercab', 'mn', 15), W('o5', 'vanity', 'mn', 19),
  W('j1', 'tel', 'me', 3), W('j2', 'cable', 'me', 6), W('j3', 'lan', 'me', 9), W('j4', 'jack', 'me', 12),
  C('l1', 'light', 6, 6, { switchId: 'sw' }), C('l2', 'light', 12, 6, { switchId: 'sw' }),
  C('p1', 'pot', 18, 6), C('f1', 'vent-fan', 6, 11), C('f2', 'fan-light', 12, 11),
  C('sd', 'smoke', 18, 11), C('co', 'co-smoke', 18, 13.5),
];
const FILE = (devices = DEVICES) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 40,
  walls: RING.map((a, i) => M(['mn', 'me', 'ms', 'mw'][i], a, RING[(i + 1) % 4])),
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [],
  fenestrations: [], outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  electricDevices: devices,
});

async function open(page, view, file = FILE()) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: file, url: `/MODEL.html?left=1&right=1&level=3&view=${view}&mode=${process.env.ELECTRIC_MODE || "day"}`, webgl: false });
  await page.evaluate(() => { view.cx = 12; view.cz = 8; view.scale = 40; paint(); });
}
const marks = page => page.evaluate(() => JSON.parse(document.getElementById('plan').getAttribute('data-electric-devices') || '[]'));

test('ELECTRIC card: every legend symbol is drawn, red, at its wall or ceiling spot', async ({ page }) => {
  await open(page, 'e-power');
  const drawn = await marks(page);
  expect(drawn.map(m => m.id).sort()).toEqual(DEVICES.map(d => d.id).sort());
  // A wall device sits on the wall's face: the outlet on the north wall
  // (z = 0) at 3 ft along it, on its inside face just off z = 0.
  const o1 = drawn.find(m => m.id === 'o1');
  expect(o1.ft.x).toBeCloseTo(3, 3);
  expect(Math.abs(o1.ft.z)).toBeLessThan(0.5);
  // A ceiling device sits on its point.
  const l1 = drawn.find(m => m.id === 'l1');
  expect([l1.ft.x, l1.ft.z]).toEqual([6, 6]);
  // RED ink where the symbols are (the canvas, sampled round the light).
  const red = await page.evaluate(({ x, y }) => {
    const c = document.getElementById('plan');
    const k = c.width / c.getBoundingClientRect().width;
    const d = c.getContext('2d').getImageData(Math.round((x - 20) * k), Math.round((y - 20) * k), Math.round(40 * k), Math.round(40 * k)).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] < 80 && d[i + 2] < 80) n += 1;
    return n;
  }, l1);
  expect(red).toBeGreaterThan(20);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/1-electric-card-every-symbol.png` });
});

test('FLOOR PLAN shows the smoke and CO alarms only; another level shows none', async ({ page }) => {
  await open(page, 'plan');
  expect((await marks(page)).map(m => m.id).sort()).toEqual(['co', 'sd']);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-floor-plan-alarms-only.png` });
  await page.goto('/MODEL.html?left=1&right=1&level=5&view=e-power&mode=day');
  await expect(page.locator('#readout')).toContainText(/\S/, { timeout: 10000 });
  expect(await marks(page)).toEqual([]);
});

test('a device whose wall is gone, or of a kind the format refuses, draws nowhere', async ({ page }) => {
  await open(page, 'e-power', FILE([W('x1', 'outlet', 'nowall', 3), C('x2', 'toaster', 4, 4), C('ok', 'light', 4, 4)]));
  expect((await marks(page)).map(m => m.id)).toEqual(['ok']);
});
