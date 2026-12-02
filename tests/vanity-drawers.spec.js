// VANITY DRAWERS AND A VANITY'S SINK ON OR OFF (jb, 1 Dec 2026): "can i make
// a vanity type cabinet for th WC with 4 drawers on the front and no sink",
// "1ft width default", "make when scroll over vanity ask for SINK / DRAWERS",
// "sink or drawers 2 options for now", "or they click the main button will
// just be the sink version and in OBJ - PROP allow them to switch to the
// drawers / and also allow them to turn on and off the sink so they can have
// a cabinet with doors and no sink".
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const FX = (id, kind, offset, width, depth, more) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind, offset, width, depth, side: 1, ...more });
const drawing = () => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('a', [0, 0], [16, 0])],
  fixtures: [FX('v', 'vanity', 2, 3, 2)],
  fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});
async function open(page) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await page.setViewportSize({ width: 1366, height: 700 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), drawing());
  await page.goto('/MODEL.html?level=3&right=1&left=1&lpane=build&pane=levels');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  const frame = await h.planFrame(page);
  const z = await page.evaluate(d => window.DraftFixtureGeometry.fixtureGeometry(d.walls, d.fixtures[0]).center.z, drawing());
  return { ...frame, z };
}
async function saved(page) {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

test('the VANITY chip: a press arms the vanity with its sink, hover offers SINK or DRAWERS, DRAWERS places a 1 ft drawer cabinet', async ({ page }) => {
  const { at, z } = await open(page);
  const chip = page.locator('#tool-slot [data-fixture-pop="vanity"]');
  await expect(chip).toHaveText('VANITY');
  await expect(chip).toHaveCount(1);
  for (const id of ['vanity', 'vanitydrawers']) {
    await expect(page.locator(`#tool-slot [data-fixture-kind="${id}"]`), `${id} has no chip of its own`).toHaveCount(0);
  }
  await chip.click();
  expect(await page.evaluate(() => fixtureKindId)).toBe('vanity');
  const pop = page.locator('#vanity-pop');
  await chip.hover();
  await expect(pop).toBeVisible();
  await expect(pop.locator('button')).toHaveText(['SINK', 'DRAWERS']);
  // Solid (2 Dec 2026): the plan's floating view buttons sat behind SINK
  // and showed through a see-through pop-up.
  const alpha = await pop.evaluate(el => {
    const m = getComputedStyle(el).backgroundColor.match(/rgba?\(([^)]+)\)/);
    const parts = m ? m[1].split(',').map(Number) : [];
    return parts.length === 4 ? parts[3] : 1;
  });
  expect(alpha, 'the VANITY pop-up is solid').toBe(1);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/1-vanity-hover.png` });
  await pop.locator('[data-fixture-kind="vanitydrawers"]').click();
  expect(await page.evaluate(() => fixtureKindId)).toBe('vanitydrawers');
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  // One press beside the vanity: a 1'-0" piece, 2'-0" deep, flush against it.
  await page.mouse.move(...at(4, z));
  await page.mouse.click(...at(4, z));
  await page.waitForTimeout(150);
  const d = await saved(page);
  const dr = d.fixtures.find(f => f.kind === 'vanitydrawers');
  expect(dr, 'a vanity drawers was placed').toBeTruthy();
  expect([dr.width, dr.depth, dr.sink]).toEqual([1, 2, undefined]);
});

test('OBJ / PROP: FRONT swaps doors and 4 drawers in place, the SINK chip takes the sink off or puts it on, faces follow', async ({ page }) => {
  const { at, z } = await open(page);
  await page.keyboard.press('s');
  await page.mouse.click(...at(2, z));
  const win = page.locator('#objprop');
  await expect(win.locator('[data-objprop-title]')).toHaveText('VANITY');
  const front = win.locator('[data-prop-select="front"]');
  await expect(front).toHaveValue('vanity');
  // REMOVE SINK: a cabinet with doors and no sink.
  await win.locator('[data-vanity-sink="remove"]').click();
  await expect(win.locator('[data-vanity-sink="add"]')).toBeVisible();
  let v = (await saved(page)).fixtures.find(f => f.id === 'v');
  expect([v.kind, v.sink, v.width, v.offset]).toEqual(['vanity', false, 3, 2]);
  // FRONT 4 DRAWERS keeps the sink off: the drawers' own default, no key.
  await front.selectOption('vanitydrawers');
  await expect(win.locator('[data-objprop-title]')).toHaveText('VANITY DRAWERS');
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/2-objprop-drawers.png` });
  v = (await saved(page)).fixtures.find(f => f.id === 'v');
  expect([v.kind, v.sink, v.width]).toEqual(['vanitydrawers', undefined, 3]);
  // ADD SINK on the drawers.
  await win.locator('[data-vanity-sink="add"]').click();
  v = (await saved(page)).fixtures.find(f => f.id === 'v');
  expect([v.kind, v.sink]).toEqual(['vanitydrawers', true]);

  // The faces: no tap above the top without a sink, a tap with one.
  const tops = await page.evaluate(() => {
    const FP = window.DraftFixtureProfiles;
    const top = (f, view) => Math.max(...FP.profileOf(f, view).polys.flatMap(p => p.filter((_, i) => i % 2 === 1)));
    return {
      vanity: top({ kind: 'vanity' }, 'front'), vanityOff: top({ kind: 'vanity', sink: false }, 'front'),
      drawers: top({ kind: 'vanitydrawers' }, 'front'), drawersOn: top({ kind: 'vanitydrawers', sink: true }, 'front'),
      drawersSide: top({ kind: 'vanitydrawers' }, 'side'), vanityOffSide: top({ kind: 'vanity', sink: false }, 'side'),
    };
  });
  expect(tops.vanity, 'the traced tap stands over the backsplash').toBeGreaterThan(45);
  expect(tops.vanityOff, 'no tap: the backsplash is the top').toBeLessThan(40);
  expect(tops.vanityOffSide).toBeLessThan(40);
  expect(tops.drawers).toBeLessThan(40);
  expect(tops.drawersSide).toBeLessThan(40);
  expect(tops.drawersOn).toBeGreaterThan(45);
});

test('plan: the basin is drawn only with the sink on; four drawer fronts on the face', async ({ page }) => {
  await open(page);
  const got = await page.evaluate(() => {
    const R = window.DraftRender2D;
    const strokes = more => {
      const c = document.createElement('canvas'); c.width = 200; c.height = 200;
      const ctx = c.getContext('2d'); let n = 0;
      const s = ctx.stroke.bind(ctx); ctx.stroke = (...a) => { n += 1; return s(...a); };
      const walls = [{ id: 'w', start: { x: 0, y: 0, z: 0 }, end: { x: 10, y: 0, z: 0 }, wallType: 'stud_2x4', refLine: 'center' }];
      const fx = { id: 'f', wallId: 'w', offset: 5, width: 3, depth: 2, side: 1, ...more };
      R.drawFixture2D(ctx, p => ({ x: p.x * 15, y: p.z * 15 + 50 }), fx, {}, walls[0], {
        fixtureGeometry: f => window.DraftFixtureGeometry.fixtureGeometry(walls, f), FIXTURE_COLOR: '#000', fixtureFill: '#fff', COUNTER_OVERHANG_FT: 0.125 });
      return n;
    };
    const FP = window.DraftFixtureProfiles;
    const pulls = FP.profileOf({ kind: 'vanitydrawers' }, 'front').polys
      .filter(p => p.length === 10 && Math.abs(p[2] - p[0]) < 4 && Math.abs(p[5] - p[1]) < 1).length;
    return { vanity: strokes({ kind: 'vanity' }), vanityOff: strokes({ kind: 'vanity', sink: false }),
      drawers: strokes({ kind: 'vanitydrawers' }), drawersOn: strokes({ kind: 'vanitydrawers', sink: true }), pulls };
  });
  expect(got.vanity, 'the basin adds its lines').toBeGreaterThan(got.vanityOff);
  expect(got.drawers).toBe(got.vanityOff);
  expect(got.drawersOn).toBe(got.vanity);
  expect(got.pulls, 'a pull on each of the four drawers').toBe(4);
});
