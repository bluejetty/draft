// SEVERAL HOLOGRAMS PICKED IN ONE GO (jb, 24 Dec 2026: "can we allow the user
// to bring in multiple holograms at a time by pressing SHIFT or CTL when he is
// selecting his files to bring in for HOLOGRAMS"). The first lands where it
// would alone, the rest in a row to its right, none on top of another and none
// left in hand; one UNDO takes them back off; REFRESH still takes one file.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const FDN = 1, MAIN_FL = 3;
const CONC_HALF = 4 / 12;      // concrete_8, drawn on its centre line
const STUD_HALF = 5.5 / 24;    // stud_2x6

const wall = (id, levelId, view, wallType, x0, z0, x1, z1) => ({
  id, levelId, view, wallType, refLine: 'center', baseHeight: 0, topHeight: 8,
  start: { x: x0, y: 0, z: z0 }, end: { x: x1, y: 0, z: z1 },
});
const box = (prefix, levelId, view, wallType, x0, z0, x1, z1) => [
  wall(`${prefix}-n`, levelId, view, wallType, x0, z0, x1, z0),
  wall(`${prefix}-e`, levelId, view, wallType, x1, z0, x1, z1),
  wall(`${prefix}-s`, levelId, view, wallType, x1, z1, x0, z1),
  wall(`${prefix}-w`, levelId, view, wallType, x0, z1, x0, z0),
];
const LEVELS = [
  { id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
  { id: 5, name: '2ND FL', elev: 9 }, { id: MAIN_FL, name: 'MAIN FL', elev: 0 },
  { id: FDN, name: 'FOUNDATION', elev: -10 },
];
const HOUSE = { format: 'draft-drawing', version: 1, board: 'drafting', levels: LEVELS,
  walls: box('f', FDN, 'foundation', 'concrete_8', -10, -8, 10, 8) };
// The suite drawn well away from the house, as a shelf would have it.
const SUITE = { format: 'draft-drawing', version: 1, suiteKind: 'residential',
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 }, { id: MAIN_FL, name: 'MAIN FL', elev: 0 }],
  walls: box('s', MAIN_FL, 'plan', 'stud_2x6', 100, 40, 120, 54) };
const PLAN_TARGET = { x: -10 - CONC_HALF, z: 8 + CONC_HALF };

async function open(page, holograms = []) {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, f }) => {
    try { localStorage.removeItem('draft.trace.on'); } catch { /* fine */ }
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f: { ...HOUSE, holograms } });
  await page.goto(`/MODEL.html?level=${MAIN_FL}`);
  await expect(page.locator('#readout')).toContainText('front-left of foundation', { timeout: 10000 });
}
const file = (name, body) => ({ name, mimeType: 'application/json', buffer: Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)) });
async function pick(page, files) {
  await h.underlayPick(page, 'hologram');
  await page.locator('[data-hologram-ask-upload]').click();
  await expect(page.locator('[data-hologram-file]')).toHaveJSProperty('multiple', true);
  await page.locator('[data-hologram-file]').setInputFiles(files);
}
const placed = page => page.evaluate(() => (drawing.holograms || []).map(o => {
  const xs = hologramCorners(o).map(p => p.x), zs = hologramCorners(o).map(p => p.z);
  return { name: o.name, file: o.fileName, x0: Math.min(...xs), x1: Math.max(...xs), z1: Math.max(...zs) };
}));
test.beforeEach(({ page }) => { page.__errors = []; page.on('pageerror', e => page.__errors.push(String(e))); });
test.afterEach(({ page }) => { expect(page.__errors, 'no page errors').toEqual([]); });

test('three suites picked together come in side by side, saved, each with its shelf', async ({ page }) => {
  // A plan opened with a suite in it keeps its suites on shelves (hologram-shelves.js).
  await open(page, [{ id: 'hologram-1', name: 'OLD', mode: 'suite', x: 60, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, source: SUITE }]);
  await pick(page, [file('CARE.draft', SUITE), file('1BD.draft', SUITE), file('2BD.draft', SUITE)]);
  await expect(page.locator('#strip-message')).toContainText('3 holograms are in, side by side: CARE, 1BD, 2BD');
  const row = (await placed(page)).slice(1);
  expect(row.map(r => r.file)).toEqual(['CARE.draft', '1BD.draft', '2BD.draft']);
  expect(row[0].x0, 'the first on the gold target, wall line').toBeCloseTo(PLAN_TARGET.x + STUD_HALF, 3);
  expect(row[1].x0 - row[0].x1).toBeCloseTo(4, 4);
  expect(row[2].x0 - row[1].x1).toBeCloseTo(4, 4);
  row.forEach(r => expect(r.z1).toBeCloseTo(row[0].z1, 6));
  expect(await page.evaluate(() => traceMoving), 'none left in hand').toBeNull();
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const d = await h.savedDrawing(page);
  expect(d.holograms.length).toBe(4);
  expect(new Set(d.holograms.map(o => o.id)).size).toBe(4);
  expect(new Set(d.holograms.slice(1).map(o => o.colour)).size, 'a colour each').toBe(3);
  expect(await page.evaluate(() => shelves().map(s => s.name))).toEqual(expect.arrayContaining(['CARE', '1BD', '2BD']));
});

test('plain drawings too: one it cannot read is named, the rest come in, one UNDO takes them off', async ({ page }) => {
  await open(page);
  const { suiteKind, ...plain } = SUITE;
  await pick(page, [file('A.draft', plain), file('BAD.draft', 'not a drawing'), file('B.draft', plain)]);
  await expect(page.locator('#strip-message')).toContainText('2 holograms are in, side by side: A, B.');
  await expect(page.locator('#strip-message')).toContainText('BAD.draft');
  const row = await placed(page);
  expect(row[1].x0 - row[0].x1).toBeCloseTo(4, 4);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await placed(page)).length).toBe(0);
});

test('one file still arrives in hand, and REFRESH takes one file', async ({ page }) => {
  await open(page);
  await pick(page, [file('CARE.draft', SUITE)]);
  await expect(page.locator('#strip-message')).toContainText('on the gold target');
  expect(await page.evaluate(() => Boolean(traceMoving))).toBe(true);
  await page.keyboard.press('Escape');
  await h.underlayPick(page, 'hologram');
  await page.locator('#hologram-ask').getByRole('button', { name: /REFRESH/ }).first().click();
  await expect(page.locator('[data-hologram-file]')).toHaveJSProperty('multiple', false);
});
