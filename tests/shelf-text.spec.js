// A SHELF'S OWN WORDS ON THE PLAN (jb, 24 Dec 2026: "in the SHELF obj/prop...
// can we have an option to turn on a text on that will say SHELF by default
// (and the user can change the text if he wants) and it will position centered
// in the shelf running paralel with the shelf length" -- "i won't want it in
// most case, just sometimes").
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8 });
const FX = over => ({ id: 'clo', wallId: 'back', levelId: 3, view: 'plan', kind: 'closetshelf', layer: 'A-FIXT',
  offset: 10, width: 5.75, depth: 2, side: 1, ...over });
const drawing = fixtures => ({ version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0,
  nextDrawingItemId: 20, walls: [W('back', [-10, 0], [10, 0]), W('front', [-10, -12], [10, -12]), W('up', [10, 0], [10, -12])], fixtures,
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [], surfaceOpenings: [], notes: [],
  stairs: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [] });

async function open(page, fixtures) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await page.addInitScript(() => {
    window.__said = [];
    const orig = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      const m = this.getTransform(), k = window.devicePixelRatio || 1;
      window.__said.push({ text: String(text), x: m.e / k, y: m.f / k, turn: Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI) });
      return orig.call(this, text, ...rest);
    };
  });
  await h.openEditor(page, { drawing: drawing(fixtures), bucket: 'model-drawing', url: '/MODEL.html?left=1&level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(200);
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
async function saved(page) {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return (await h.savedDrawing(page)).fixtures;
}
async function pick(page, at, id) {
  const key = page.locator('[data-tool-key="select"]');
  if (await key.getAttribute('aria-pressed') !== 'true') await h.armFromRail(page, 'select');
  const c = await page.evaluate(i => window.DraftFixtureGeometry
    .fixtureGeometry(drawing.walls, drawing.fixtures.find(f => f.id === i)).center, id);
  await page.mouse.click(...at(c.x, c.z));
  await expect(page.locator('#props-slot [data-built-in-text]')).toBeVisible();
}
// What the plan says now, and how far each word stands from the piece's middle.
const said = (page, id, words) => page.evaluate(([i, w]) => {
  window.__said.length = 0;
  paint();
  const f = drawing.fixtures.find(x => x.id === i);
  const c = toS(window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, f).center);
  return window.__said.filter(s => s.text === w).map(s => ({ off: Math.hypot(s.x - c.x, s.y - c.y), turn: s.turn }));
}, [id, words]);

test('off until turned on; then SHELF in the middle of it, along its length; typed over, emptied, off, UNDO', async ({ page }) => {
  const { at } = await open(page, [FX({ rodOn: false })]);
  await pick(page, at, 'clo');
  const slot = page.locator('#props-slot');
  const words = slot.locator('[data-built-in-words]');
  const press = v => slot.locator(`[data-built-in-text] [data-prop-value="${v}"]`).click();
  await expect(slot.locator('[data-built-in-text] [data-prop-value="off"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(words).toHaveCount(0);
  expect(await said(page, 'clo', 'SHELF')).toEqual([]);

  await press('on');
  await expect(words).toHaveValue('SHELF');
  let at1 = await said(page, 'clo', 'SHELF');
  expect(at1).toHaveLength(1);
  expect(at1[0].off).toBeLessThan(1.5);
  expect(at1[0].turn).toBe(0);
  expect((await saved(page))[0]).toMatchObject({ textOn: true });

  await words.fill('linen');
  await words.press('Enter');
  expect(await said(page, 'clo', 'LINEN')).toHaveLength(1);
  expect(await said(page, 'clo', 'SHELF')).toEqual([]);
  expect((await saved(page))[0]).toMatchObject({ textOn: true, text: 'LINEN' });
  await page.locator('#model-undo').click();
  expect(await said(page, 'clo', 'SHELF')).toHaveLength(1);

  // OFF AND ON AGAIN KEEPS THE WORDS; emptied, its own come back.
  await pick(page, at, 'clo');
  await words.fill('TOWELS');
  await words.press('Enter');
  await press('off');
  expect(await said(page, 'clo', 'TOWELS')).toEqual([]);
  await press('on');
  await expect(words).toHaveValue('TOWELS');
  await words.fill('');
  await words.press('Enter');
  await expect(words).toHaveValue('SHELF');
  expect((await saved(page))[0].text).toBeUndefined();
  await press('off');
  expect((await saved(page))[0].textOn).toBeUndefined();
});

test('on an upright wall it runs up the shelf, and the file brings it back', async ({ page }) => {
  await open(page, [FX({ id: 'v', wallId: 'up', offset: 6, rodOn: false, textOn: true, text: 'LINEN' })]);
  const got = await said(page, 'v', 'LINEN');
  expect(got).toHaveLength(1);
  expect(got[0].turn).toBe(-90);
  expect(got[0].off).toBeLessThan(1.5);
});

test('a shelf over a rod says it clear of the dashed line; a PANTRY keeps its count and can be turned off', async ({ page }) => {
  const { at } = await open(page, [FX({ depth: 1.5, textOn: true }),
    { ...FX({ id: 'pan', kind: 'pantryshelf', offset: 3, width: 4 }) }]);
  const px = await page.evaluate(() => view.scale);
  const got = await said(page, 'clo', 'SHELF');
  expect(got).toHaveLength(1);
  // The middle of the 1'-0" behind the rod: 3" back of the shelf's middle.
  expect(Math.abs(got[0].off - 0.25 * px)).toBeLessThan(1.5);
  expect(await said(page, 'pan', '3 SHELVES')).toHaveLength(1);
  await pick(page, at, 'pan');
  await page.locator('#props-slot [data-built-in-text] [data-prop-value="off"]').click();
  expect(await said(page, 'pan', '3 SHELVES')).toEqual([]);
  expect((await saved(page)).find(f => f.id === 'pan').textOn).toBe(false);
});
