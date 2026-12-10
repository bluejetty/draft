// THE SINK PUT ANYWHERE ALONG A PENINSULA OR ISLAND (jb, 9 Dec 2026:
// "HAVING HARD TIME REPOSITIONING the sink in the peninsula" -- "do the
// island too"): OBJ / PROP takes a typed distance from the cabinet end to
// the sink's centre (a peninsula's CORNER END, an island's L END); a drag
// says that distance on the strip as it goes and leaves OBJ / PROP showing
// where it stopped. SINK is ON / OFF, set apart from the PONY WALL's ON /
// OFF ("can you remove the option for NONE").
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8 });
const F = (id, kind, offset, width, extra = {}) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind, layer: 'A-FIXT',
  offset, width, depth: 2, side: 1, ...extra });
const NEW = { overhang: { front: 13.5 / 12, back: 1 / 12, left: 1 / 12, right: 1 / 12 }, kneeWall: true };
const drawing = extra => ({
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 20,
  walls: [W('a', [0, 0], [30, 0]), W('b', [0, 0], [0, 14]), W('c', [30, 0], [30, 14])],
  fixtures: [F('c1', 'cabinet', 2, 3), F('c2', 'cabinet', 5, 3), ...extra],
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
async function open(page, extra = []) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: drawing(extra), bucket: 'model-drawing', url: '/MODEL.html?left=1&lpane=build&level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
}
const click = async (page, x, z) => {
  const fr = await h.planFrame(page);
  await page.mouse.click(...fr.at(x, z));
  await page.waitForTimeout(150);
};
// The peninsula's sink: centre in world z (it runs out from the wall at z 0).
const pen = page => page.evaluate(() => {
  const FG = window.DraftFixtureGeometry;
  const f = drawing.fixtures.find(x => FG.peninsulaOf(x));
  const g = FG.fixtureGeometry(drawing.walls, f);
  const ring = FG.islandSinkRing(f, g);
  const zs = g.corners.map(p => p.z), xs = g.corners.map(p => p.x);
  return { id: f.id, sinkShift: f.sinkShift, sinkZ: (ring[0].z + ring[2].z) / 2, sinkX: (ring[0].x + ring[2].x) / 2,
    z0: Math.min(...zs), z1: Math.max(...zs), x: (Math.min(...xs) + Math.max(...xs)) / 2 };
});
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

test('peninsula: SINK CENTRE FROM CORNER END typed puts the sink there; held a foot into the corner; a drag says the distance and OBJ / PROP follows', async ({ page }) => {
  await open(page);
  await page.locator('[data-fixture-kind="peninsula"]').click();
  await click(page, 9, 1);
  await page.keyboard.press('Escape');
  await h.armFromRail(page, 'select');
  let p = await pen(page);
  await click(page, p.x, p.z1 - 0.5);
  const box = page.locator('#objprop [data-prop-field="sink centre from corner end"]');
  await expect(box).toBeVisible();
  // Centred on the 8' cabinet out from the wall: 4'-0" from the corner end.
  await expect(box).toHaveValue('4\'-0"');
  await box.fill('5-6');
  await box.press('Enter');
  p = await pen(page);
  expect(p.sinkZ - p.z0).toBeCloseTo(5.5, 4);
  await expect(page.locator('#objprop [data-prop-field="sink centre from corner end"]')).toHaveValue('5\'-6"');
  // A 33" sink a foot into the 2' corner: centre 1' + 16 1/2" off the end.
  const near = page.locator('#objprop [data-prop-field="sink centre from corner end"]');
  await near.fill('0');
  await near.press('Enter');
  p = await pen(page);
  expect(p.sinkZ - p.z0).toBeCloseTo(1 + 16.5 / 12, 4);
  await expect(page.locator('#strip-message')).toContainText('only goes as far as');
  // UNDO puts the typed spot back.
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  p = await pen(page);
  expect(p.sinkZ - p.z0).toBeCloseTo(5.5, 4);
  // Dragged by hand a foot back toward the wall: the strip says how far it
  // is, OBJ / PROP shows where it stopped.
  const fr = await h.planFrame(page);
  await page.mouse.move(...fr.at(p.sinkX, p.sinkZ));
  await page.mouse.down();
  await page.mouse.move(...fr.at(p.sinkX, p.sinkZ - 0.5), { steps: 6 });
  await page.mouse.move(...fr.at(p.sinkX, p.sinkZ - 1), { steps: 6 });
  await expect(page.locator('#strip-message')).toContainText('from the CORNER END');
  await page.mouse.up();
  await page.waitForTimeout(150);
  p = await pen(page);
  expect(p.sinkZ - p.z0).toBeCloseTo(4.5, 1);
  const shown = await page.locator('#objprop [data-prop-field="sink centre from corner end"]').inputValue();
  expect(shown).toMatch(/^4'-[56]/);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/1-peninsula-sink-from-corner.png` });
});

test('island: SINK is ON / OFF (no NONE), SINK TYPE lists the real sinks, SINK CENTRE FROM L END puts it there', async ({ page }) => {
  await open(page, [F('isl', 'island', 15, 8, { standoff: 5.5, ...NEW })]);
  await h.armFromRail(page, 'select');
  const mid = await page.evaluate(() => {
    const f = drawing.fixtures.find(x => x.id === 'isl');
    const g = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, f);
    const c = g.corners;
    return { x: c.reduce((s, p) => s + p.x, 0) / c.length, z: c.reduce((s, p) => s + p.z, 0) / c.length };
  });
  await click(page, mid.x, mid.z);
  const sink = page.locator('#objprop [data-prop-row="sink"]');
  await expect(sink.locator('[data-prop-value="off"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#objprop [data-prop-select="sink type"]')).toHaveCount(0);
  await expect(page.locator('#objprop option', { hasText: 'NONE' })).toHaveCount(0);
  await sink.locator('[data-prop-value="on"]').click();
  expect(await page.evaluate(() => drawing.fixtures.find(x => x.id === 'isl').sink)).toBe('double');
  await expect(page.locator('#objprop [data-prop-select="sink type"]')).toHaveValue('double');
  const box = page.locator('#objprop [data-prop-field="sink centre from l end"]');
  await expect(box).toHaveValue('4\'-0"');
  await box.fill('2-6');
  await box.press('Enter');
  const shift = await page.evaluate(() => window.DraftFixtureGeometry.islandSinkShift(drawing.fixtures.find(x => x.id === 'isl')));
  expect(Math.abs(shift)).toBeCloseTo(1.5, 4);
  await expect(page.locator('#objprop [data-prop-field="sink centre from l end"]')).toHaveValue('2\'-6"');
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/2-island-sink-on-off.png` });
  // L as SINK AT means it: the chip and the typed box agree on the end.
  await page.locator('#objprop [data-prop-row="sink at"] [data-prop-value="left"]').click();
  const atLeft = await page.locator('#objprop [data-prop-field="sink centre from l end"]').inputValue();
  expect(atLeft).toBe('1\'-7 1/2"');
  await page.locator('#objprop [data-prop-row="sink"] [data-prop-value="off"]').click();
  expect(await page.evaluate(() => 'sink' in drawing.fixtures.find(x => x.id === 'isl') && drawing.fixtures.find(x => x.id === 'isl').sink != null)).toBe(false);
});
