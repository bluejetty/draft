// ISLAND OVERHANGS, PONY WALL AND SINK (jb, 1 Dec 2026): "for ISLAND OBJ/PROP
// can we have the ability to change the OVERHANG of each end (all 4 ends)
// and show a dotted line where the lower cabinet edge [is] located. also
// need option to have SINK in the Island. just a double drop in for now" --
// "make it default overhang 1" on all sides except make one side extra ft,
// cabinet 2'" -- "put in a 2x4 wall behind the cabinet actually ... make it
// 42" total" -- "make it 3.5"" -- "pony wall underneath dotted lines".
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const FX = (id, kind, offset, width, depth, more) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind, offset, width, depth, side: 1, ...more });
// An old island (no overhang keys, 3'-0" deep) on the left, a new one (24"
// cabinet, pony wall, 42" counter) on the right.
const NEW = { overhang: { front: 13.5 / 12, back: 1 / 12, left: 1 / 12, right: 1 / 12 }, kneeWall: true };
const drawing = () => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('a', [0, 0], [20, 0])],
  fixtures: [FX('c', 'cabinet', 10, 20, 2),
    FX('old', 'island', 5, 6, 3, { standoff: 3.5 }), FX('new', 'island', 14, 6, 2, { standoff: 3.5, ...NEW })],
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});
async function open(page) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), drawing());
  await page.goto('/MODEL.html?level=3&right=1&left=1&lpane=build&pane=levels');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  const frame = await h.planFrame(page);
  const centre = id => page.evaluate(([d, k]) => {
    const fx = d.fixtures.find(f => f.id === k);
    return window.DraftFixtureGeometry.fixtureGeometry(d.walls, fx).center;
  }, [drawing(), id]);
  await page.keyboard.press('s');
  return { ...frame, centre };
}
const save = async page => {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
};
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

test('a new island is a 24" cabinet, a 3 1/2" pony wall and a 42" counter; an old one keeps its half inch', async ({ page }) => {
  await open(page);
  const got = await page.evaluate(d => {
    const FG = window.DraftFixtureGeometry;
    const reach = id => {
      const fx = d.fixtures.find(f => f.id === id);
      return FG.islandReach(fx, FG.fixtureGeometry(d.walls, fx));
    };
    return { kind: window.DraftFixtureKinds.kindFor('island').depthFt, old: reach('old'), fresh: reach('new') };
  }, drawing());
  expect(got.kind).toBe(2);
  const n = got.fresh;
  expect((n.back + 2 + n.front) * 12, '42" deep in all').toBeCloseTo(42, 6);
  expect(n.wall * 12).toBeCloseTo(3.5, 6);
  expect([n.lo, n.hi, n.back].map(v => v * 12)).toEqual([1, 1, 1]);
  const o = got.old;
  expect([o.lo, o.hi, o.back, o.front, o.wall].map(v => Math.round(v * 1200) / 100)).toEqual([0.5, 0.5, 0.5, 0.5, 0]);
  // An old island saves exactly as it was.
  const saved = (await save(page)).fixtures.find(f => f.id === 'old');
  expect(['overhang' in saved, 'kneeWall' in saved, 'sink' in saved]).toEqual([false, false, false]);
});

test('OBJ / PROP: an overhang per side, PONY WALL on / off, a double drop-in SINK; each is one UNDO', async ({ page }) => {
  const { at, centre } = await open(page);
  const c = await centre('old');
  await page.mouse.click(...at(c.x, c.z));
  const win = page.locator('#objprop');
  await expect(win.locator('[data-objprop-title]')).toHaveText('ISLAND');
  for (const side of ['front', 'back', 'left', 'right']) {
    await expect(win.locator(`[data-prop-field="overhang ${side}"]`)).toHaveValue('0\'-0 1/2"');
  }
  const front = win.locator('[data-prop-field="overhang front"]');
  await front.fill('12"');
  await front.press('Enter');
  await expect(win.locator('[data-prop-field="overhang front"]')).toHaveValue('1\'-0"');
  const left = win.locator('[data-prop-field="overhang left"]');
  await left.fill('3"');
  await left.press('Enter');
  await win.locator('[data-prop-row="pony wall"] [data-prop-value="on"]').click();
  await win.locator('[data-prop-row="sink"] [data-prop-value="on"]').click();
  let saved = (await save(page)).fixtures.find(f => f.id === 'old');
  expect(saved.overhang).toEqual({ front: 1, back: 0.5 / 12, left: 0.25, right: 0.5 / 12 });
  expect([saved.kneeWall, saved.sink, saved.width, saved.depth]).toEqual([true, 'double', 6, 3]);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/2-objprop-old-island-changed.png` });
  // UNDO takes the sink out, and only the sink.
  await page.keyboard.press('Control+z');
  saved = (await save(page)).fixtures.find(f => f.id === 'old');
  expect(['sink' in saved, saved.kneeWall, saved.overhang.front]).toEqual([false, true, 1]);
  await win.locator('[data-prop-row="pony wall"] [data-prop-value="off"]').click();
  saved = (await save(page)).fixtures.find(f => f.id === 'old');
  expect('kneeWall' in saved).toBe(false);
});

test('the plan draws the counter solid and the cabinet and pony wall dotted under it', async ({ page }) => {
  const { at, centre } = await open(page);
  await page.evaluate(() => {
    window.__dashed = [];
    const proto = CanvasRenderingContext2D.prototype;
    const orig = proto.stroke;
    proto.stroke = function (...a) { if (this.getLineDash().join() === '3,2.5') window.__dashed.push(1); return orig.apply(this, a); };
  });
  const c = await centre('new');
  await page.mouse.click(...at(c.x, c.z));
  await page.locator('#objprop [data-prop-row="sink"] [data-prop-value="on"]').click();
  await page.waitForTimeout(200);
  const dashed = await page.evaluate(() => window.__dashed.length);
  expect(dashed, 'dotted cabinet + pony wall strokes').toBeGreaterThan(0);
  if (process.env.SHOT_DIR) {
    await page.keyboard.press('Escape');
    await page.mouse.click(...at(c.x, c.z));
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${process.env.SHOT_DIR}/1-new-island-plan-objprop.png` });
  }
});
