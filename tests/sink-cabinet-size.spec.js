// SINK CABINET SIZE (jb, 4 Dec 2026): "lets make it narrower default", "we
// can increase size easy"; "make a small 24" double and shrink the sink, make
// the user able to increase sink size or auto change it if they increase size
// but allow them to switch to the small one in a large area"; "for sink start
// at 24" and then allow the user to tab 6" wider at a time ... 4' max", "24"
// doors". A new SINK CABINET is 24" with an 18" double drop-in; TAB while
// placing steps it 24-30-36-42-48 (SHIFT+TAB back); SINK SIZE in OBJ / PROP is
// AUTO (grows with the cabinet, no key, old files unchanged) or a set size.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
const FX = (id, kind, offset, width, depth, more) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind, offset, width, depth, side: 1, ...more });
const drawing = () => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('a', [0, 0], [16, 0])],
  fixtures: [FX('sb', 'sinkbase', 4, 4, 2)],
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
  await page.keyboard.press('s');
  return { ...frame, z };
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

test('a new SINK CABINET is 24" with a small 18" double; TAB steps 6" wider to 48" and round, SHIFT+TAB back', async ({ page }) => {
  const { at, z } = await open(page);
  expect(await page.evaluate(() => window.DraftFixtureKinds.kindFor('sinkbase').widthFt)).toBe(2);
  const rim = await page.evaluate(() => window.DraftRender2D.sinkBowlSpans(0, 2, 'double', true).rim);
  expect((rim[1] - rim[0]) * 12).toBeCloseTo(18, 5);
  await page.locator('#tool-slot [data-fixture-pop="sink"]').click();
  expect(await page.evaluate(() => fixtureKindId)).toBe('sinkbase');
  await page.mouse.move(...at(10, z));
  const width = () => page.evaluate(() => fixtureKind().widthFt);
  expect(await width()).toBe(2);
  const seen = [];
  for (let i = 0; i < 5; i += 1) { await page.keyboard.press('Tab'); seen.push(await width()); }
  expect(seen, '30, 36, 42, 48, then round to 24').toEqual([2.5, 3, 3.5, 4, 2]);
  await page.keyboard.press('Shift+Tab');
  expect(await width(), 'SHIFT+TAB from 24 goes round to 48').toBe(4);
  await page.keyboard.press('Shift+Tab');
  expect(await width()).toBe(3.5);
  // The press takes the width in hand.
  await page.mouse.click(...at(10, z));
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const made = (await h.savedDrawing(page)).fixtures.filter(f => f.kind === 'sinkbase' && f.id !== 'sb');
  expect(made.map(f => f.width)).toEqual([3.5]);
});

test('SINK SIZE: AUTO grows with the cabinet; SMALL 18" holds in a 48" cabinet, saves, and AUTO takes the key away', async ({ page }) => {
  const { at, z } = await open(page);
  const rims = await page.evaluate(() => [2, 2.5, 3, 3.5, 4].map(w => {
    const r = window.DraftRender2D.sinkBowlSpans(0, w, 'double', true).rim; return Math.round((r[1] - r[0]) * 12);
  }));
  expect(rims, 'AUTO: 3" clear each end, up to a 33" double').toEqual([18, 24, 30, 33, 33]);
  await page.mouse.click(...at(4, z));
  const win = page.locator('#objprop');
  await expect(win.locator('[data-objprop-title]')).toHaveText('SINK CABINET');
  const size = win.locator('[data-prop-select="sink size"]');
  await expect(size).toHaveValue('auto');
  await size.selectOption('18');
  await page.locator('#save').click();
  await h.waitForSaved(page);
  let saved = (await h.savedDrawing(page)).fixtures.find(f => f.id === 'sb');
  expect([saved.width, saved.sinkSize]).toEqual([4, 18]);
  const drawn = await page.evaluate(() => {
    const f = drawing.fixtures.find(x => x.id === 'sb');
    const R = window.DraftRender2D;
    const r = R.sinkBowlSpans(0, f.width, R.sinkBowlsOf(f), true, undefined, R.sinkRimFtOf(f)).rim;
    return (r[1] - r[0]) * 12;
  });
  expect(drawn).toBeCloseTo(18, 5);
  // UNDO steps back to AUTO; a size then AUTO takes the key away.
  await page.keyboard.press('Control+z');
  await expect(size).toHaveValue('auto');
  await size.selectOption('24');
  await size.selectOption('auto');
  await page.locator('#save').click();
  await h.waitForSaved(page);
  saved = (await h.savedDrawing(page)).fixtures.find(f => f.id === 'sb');
  expect('sinkSize' in saved).toBe(false);
});

test('SELECT picking a sink says how to place one instead', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { setSelectPicking(true); pickKind('fixture', 'sinkbase'); });
  await expect(page.locator('body')).toContainText('then press SINK CABINET again to place one');
});

test('picture: 24" AUTO, 36" AUTO, 48" AUTO and 48" SMALL side by side', async ({ page }) => {
  test.skip(!process.env.SHOT_DIR, 'pictures only');
  await open(page);
  await page.evaluate(() => {
    drawing.fixtures.length = 0;
    const F = (id, offset, width, more) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind: 'sinkbase', offset, width, depth: 2, side: 1, ...more });
    drawing.fixtures.push(F('s24', 1.5, 2), F('s36', 4.5, 3), F('s48', 8.5, 4), F('s48s', 13, 4, { sinkSize: 18 }));
    paint();
  });
  await page.keyboard.press('0');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${process.env.SHOT_DIR}/sink-cabinet-sizes.png` });
});
