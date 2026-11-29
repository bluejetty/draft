// THE SIDELIGHT DOOR (Movie, 24 Oct): "maybe if there is a double door or
// sidelight we mark both sizes (eg looks like a 36 door / 30 or 24 sidelight
// in this photo". Asked how: "One or two, picked", "36" door + 14" light",
// and on the plan "Like a window beside the leaf".
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const P = (x, z) => ({ x, y: 0, z });
const door = more => ({ id: 'd', wallId: 'n', levelId: 3, view: 'plan', type: 'door',
  layer: 'A-DOOR', offset: 10, width: 50 / 12, sillHeight: 0, headHeight: 80 / 12,
  garage: false, doorType: 'ext', doorStyle: 'sidelight', auto: false, ...more });
const drawing = (more = {}) => ({
  version: 1, board: 'drafting',
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [{ id: 'n', start: P(0, 0), end: P(20, 0), levelId: 3, view: 'plan',
    wallType: 'stud_2x6', refLine: 'center', baseHeight: 0, topHeight: 8 }],
  fenestrations: [door(more)],
  lines: [], fixtures: [], dimensions: [], floors: [], roofs: [], outlines: [], shapes: [],
  surfaceOpenings: [], notes: [], stairs: [], roomTags: [], columns: [], beams: [],
  boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
async function open(page, f = drawing(), url = '/MODEL.html') {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openEditor(page, { drawing: f, bucket: BUCKET, url: url, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const saved = async page => {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
};
const r2 = n => Math.round(n * 100) / 100;

test('its panels: a 36" leaf and a 14" light at the latch side, the hinge side, or one each side', async ({ page }) => {
  await open(page);
  const got = await page.evaluate(() => {
    const G = window.DraftGeometry2D;
    const inches = o => G.sidelightPanelsFt(o).panels.map(p => `${p.kind}:${Math.round(p.s0 * 12)}-${Math.round(p.s1 * 12)}`).join(' ');
    return {
      latch: inches({ width: 50 / 12 }),
      hinge: inches({ width: 50 / 12, sidelightSides: 'hinge' }),
      both: inches({ width: 64 / 12, sidelightSides: 'both' }),
      // A light that would leave less than a foot of leaf is read as 14".
      tooWide: inches({ width: 50 / 12, sidelightWidth: 45 / 12 }),
      catalog: G.DOOR_CATALOG.find(e => e.style === 'sidelight')?.defaultFt * 12,
    };
  });
  expect(got).toEqual({
    latch: 'door:0-36 light:36-50', hinge: 'light:0-14 door:14-50',
    both: 'light:0-14 door:14-50 light:50-64', tooWide: 'door:0-36 light:36-50', catalog: 50,
  });
});

test('its mark says both: D36/14, and D14/36/14 with a light each side', async ({ page }) => {
  await open(page);
  const labels = await page.evaluate(() => {
    const FL = window.DraftFenLabels;
    const d = o => FL.fenLabelForOpening({ type: 'door', doorStyle: 'sidelight', width: 50 / 12, headHeight: 80 / 12, ...o });
    return [d({}), d({ sidelightSides: 'hinge' }), d({ width: 64 / 12, sidelightSides: 'both' }), d({ width: 48 / 12, sidelightWidth: 1 })];
  });
  expect(labels).toEqual(['D36/14', 'D36/14', 'D14/36/14', 'D36/12']);
});

test('the file keeps a sidelight\'s sides and light width; another door carries neither', async ({ page }) => {
  await open(page);
  const out = await page.evaluate(() => {
    const F = window.DraftDrawingFormat;
    const ids = new Set([3]);
    const base = { wallId: 'n', levelId: 3, type: 'door', offset: 5, width: 64 / 12, sillHeight: 0, headHeight: 80 / 12 };
    const [a, b, c] = F.fenestrations([
      { ...base, id: 'a', doorStyle: 'sidelight', sidelightSides: 'both', sidelightWidth: 1 },
      { ...base, id: 'b', doorStyle: 'sidelight', sidelightSides: 'sideways' },
      { ...base, id: 'c', doorStyle: 'single', sidelightSides: 'both' },
    ], ids);
    return [[a.doorStyle, a.sidelightSides, a.sidelightWidth], [b.sidelightSides, b.sidelightWidth],
      ['sidelightSides' in c, 'sidelightWidth' in c]];
  });
  expect(out).toEqual([['sidelight', 'both', 1], ['latch', 14 / 12], [false, false]]);
});

test('PROPERTIES: SIDELIGHT BOTH SIDES widens the unit by a light and keeps the leaf; LIGHT WIDTH 12 sets both lights', async ({ page }) => {
  const { at } = await open(page, drawing(), '/MODEL.html?left=1&lpane=build');
  await page.mouse.click(...at(10, 0));
  const sides = page.locator('#props-slot [data-prop-select="sidelight"]');
  await expect(sides).toBeVisible();
  await expect(sides).toHaveValue('latch');
  await sides.selectOption('both');
  let d = (await saved(page)).fenestrations[0];
  expect(d.sidelightSides).toBe('both');
  expect(r2(d.width * 12), '36 + 14 + 14').toBe(64);
  expect(d.offset, 'about its centre').toBe(10);
  // The leaf is typed too.
  await expect(page.locator('#props-slot [data-prop-field="door width"]')).toBeVisible();
  const light = page.locator('#props-slot [data-prop-field="light width"]');
  await expect(light).toBeVisible();
  await light.fill('12"');
  await light.press('Enter');
  d = (await saved(page)).fenestrations[0];
  expect(r2(d.width * 12), '36 + 12 + 12').toBe(60);
  expect(r2(d.sidelightWidth * 12)).toBe(12);
});

test('picked from the DOOR list, EXT – SIDELIGHT is a sidelight door, drawn without a throw', async ({ page }) => {
  const { at } = await open(page, drawing({ doorStyle: 'single', width: 3 }), '/MODEL.html?left=1&lpane=build');
  await page.mouse.click(...at(10, 0));
  const kind = page.locator('#props-slot [data-prop-select="door"]');
  await expect(kind).toBeVisible();
  await kind.selectOption('ext-sidelight');
  const d = (await saved(page)).fenestrations[0];
  expect(d.doorStyle).toBe('sidelight');
  await expect(page.locator('#props-slot [data-prop-select="sidelight"]')).toBeVisible();
});

// jb, 28 Nov 2026: "need 2 one on each side... don't see that". The DOOR
// list in the floating OBJ / PROP card took EXT – SIDELIGHT, but only the
// left PROPERTIES box was rebuilt, so the card never showed SIDELIGHT or
// LIGHT WIDTH. And the door tool had no BOTH SIDES before it was placed.
test('OBJ / PROP: EXT – SIDELIGHT picked there brings SIDELIGHT, DOOR WIDTH and LIGHT WIDTH there', async ({ page }) => {
  const { at } = await open(page, drawing({ doorStyle: 'single', width: 3 }), '/MODEL.html?left=1&lpane=build');
  await page.mouse.click(...at(10, 0));
  const win = page.locator('#objprop');
  if (!(await win.isVisible())) await page.locator('#objprop-tab').click();
  await expect(win).toBeVisible();
  await win.locator('[data-prop-select="door"]').selectOption('ext-sidelight');
  const sides = win.locator('[data-prop-select="sidelight"]');
  await expect(sides).toBeVisible();
  await sides.selectOption('both');
  const light = win.locator('[data-prop-field="light width"]');
  await expect(light).toBeVisible();
  await light.fill('12"');
  await light.press('Enter');
  const d = (await saved(page)).fenestrations[0];
  expect([d.doorStyle, d.sidelightSides, r2(d.sidelightWidth * 12), r2(d.width * 12)], 'the 3\'-0" leaf kept')
    .toEqual(['sidelight', 'both', 12, 60]);
});

test('the door tool: EXT – SIDELIGHT, BOTH SIDES, 36" leaf and 12" lights placed as a 5\'-0" unit', async ({ page }) => {
  const f = drawing(); f.fenestrations = [];
  const { at } = await open(page, f, '/MODEL.html?left=1&lpane=build&right=1');
  await h.showLeftPane(page, 'build');
  await page.locator('[data-tool-key="fenestration"]').click();
  await page.locator('[data-prop-row="opening"] [data-prop-value="door"]').click();
  await page.locator('[data-prop-select="door"]').first().selectOption('ext-sidelight');
  await page.locator('[data-prop-select="sidelight"]').first().selectOption('both');
  const light = page.locator('[data-prop-field="light width"]').first();
  await light.fill('12"');
  await light.press('Enter');
  await page.mouse.click(...at(10, 0));
  await page.waitForTimeout(150);
  const d = (await saved(page)).fenestrations[0];
  expect([d.doorStyle, d.sidelightSides, r2(d.sidelightWidth * 12), r2(d.width * 12)])
    .toEqual(['sidelight', 'both', 12, 60]);
});

// THE HALF GLASS DOORS (jb, 29 Nov 2026: "i should make this as a new
// door"): two more in the DOOR list. Picked, the door keeps its size and
// lights and wears the HALF GLASS leaf; picked back, it is a panel door.
test('DOOR list: EXT – SIDELIGHT HALF GLASS keeps the unit and its lights, and back to EXT – SIDELIGHT drops the glass', async ({ page }) => {
  const { at } = await open(page, drawing({ sidelightSides: 'both', width: 64 / 12 }), '/MODEL.html?left=1&lpane=build');
  await page.mouse.click(...at(10, 0));
  const kind = page.locator('#props-slot [data-prop-select="door"]');
  await expect(kind).toHaveValue('ext-sidelight');
  await kind.selectOption('ext-sidelight-halfglass');
  let d = (await saved(page)).fenestrations[0];
  expect([d.doorStyle, d.doorLeaf, d.sidelightSides, r2(d.width * 12)]).toEqual(['sidelight', 'halfglass', 'both', 64]);
  // SLATE frame and door (jb: "make them SLATE trim and door material").
  expect(d.look).toEqual({ frameColor: '#4a5058', slabColor: '#4a5058' });
  await expect(page.locator('#props-slot [data-prop-select="door"]')).toHaveValue('ext-sidelight-halfglass');
  await page.locator('#props-slot [data-prop-select="door"]').selectOption('ext-sidelight');
  d = (await saved(page)).fenestrations[0];
  expect([d.doorStyle, d.doorLeaf || null, r2(d.width * 12)]).toEqual(['sidelight', null, 64]);
  expect(d.look, 'the untouched slate goes with it').toBeUndefined();
});

test('the door tool: EXT – HALF GLASS is placed as a 36" single with the HALF GLASS leaf', async ({ page }) => {
  const f = drawing(); f.fenestrations = [];
  const { at } = await open(page, f, '/MODEL.html?left=1&lpane=build&right=1');
  await h.showLeftPane(page, 'build');
  await page.locator('[data-tool-key="fenestration"]').click();
  await page.locator('[data-prop-row="opening"] [data-prop-value="door"]').click();
  await page.locator('[data-prop-select="door"]').first().selectOption('ext-halfglass');
  await page.mouse.click(...at(10, 0));
  await page.waitForTimeout(150);
  const d = (await saved(page)).fenestrations[0];
  expect([d.doorStyle, d.doorLeaf, r2(d.width * 12)]).toEqual(['single', 'halfglass', 36]);
  expect(d.look).toEqual({ frameColor: '#4a5058', slabColor: '#4a5058' });
});

// 3D (jb, 28 Nov 2026): a sidelight door was one wood slab the width of the
// whole unit. Now the leaf is the slab, each light is glass, a bar between.
test('3D: the leaf is a slab, each light glass, a mullion at each join', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  const run = more => page.evaluate(f => {
    const M = window.DraftHouseMesh;
    const faces = M.build(f).faces;
    const span = kind => faces.filter(x => x.kind === kind && x.twoSided)
      .map(x => Math.round(Math.max(...x.pts.map(p => p.x)) * 12) - Math.round(Math.min(...x.pts.map(p => p.x)) * 12))
      .sort((a, b) => a - b);
    return { glass: span('glass'), door: span('door'), mullions: faces.filter(x => x.kind === 'mullion').length > 0 };
  }, more);
  const both = drawing({ width: 60 / 12, sidelightSides: 'both', sidelightWidth: 1 });
  const got = await run(both);
  expect(got.glass.length, 'two lights').toBe(2);
  expect(got.door.length, 'one leaf').toBe(1);
  expect(got.mullions).toBe(true);
  expect(got.door[0], 'the leaf is the widest panel').toBeGreaterThan(got.glass[1]);
  const plain = await run(drawing({ doorStyle: 'single', width: 3 }));
  expect([plain.glass.length, plain.door.length], 'a plain door: one slab, no glass').toEqual([0, 1]);
});
