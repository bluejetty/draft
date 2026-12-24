// A DIMENSION'S FIGURE ROUNDED (jb, 24 Dec 2026).
//
// "sometimes dimensions are 3'-6 9/16" (for example), and the exact dims
// don't matter because its more just a dimension to show space for a person
// to walk between.. i'd like the dimension to show only 3'-6" ... can we have
// a spot that the user can select to round to nearest 1/2" up or down", then
// "1/2" , 1", 6", or to nearest FOOT ... DEFAULT nearest 1" rounding DOWN".
// So: ROUND on the dimension's OBJ / PROP puts 1" DOWN on, with the size and
// the way beside it. Only the figure changes; the record carries `round` only
// while it is on, and every other dimension reads as measured.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const LEN = 42.5625 / 12;   // 3'-6 9/16"
const DIM = { id: 7, start: { x: 3, y: 0, z: -3 }, end: { x: 3 + LEN, y: 0, z: -3 }, levelId: 3, view: 'plan',
  layer: 'A-DIMS-HAND', auto: false };
const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center' });
const drawing = (dims = [DIM], units = 'imperial') => ({
  version: 1, board: 'drafting', units,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0, nextDrawingItemId: 20,
  walls: [W('w1', [0, 0], [10, 0]), W('w2', [10, 0], [10, 6])],
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: dims,
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
});
async function open(page, f) {
  await h.openEditor(page, { drawing: f, bucket: BUCKET, url: '/MODEL.html?left=1&lpane=drafting', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('s');
  await page.locator('#objprop-tab').click();
  const { at } = await h.planFrame(page);
  await page.mouse.click(...at(3 + LEN / 2, -3));
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => selection.map(s => s.type))).toEqual(['dimension']);
}
const round = page => page.locator('[data-dim-round]');
const size = (page, id) => page.locator(`[data-dim-round-size="${id}"]`);
const way = (page, id) => page.locator(`[data-dim-round-way="${id}"]`);
const measures = page => page.locator('[data-prop-row="measures"]').textContent();
const painted = page => page.evaluate(() => dimTextPlates.find(p => p.dimension.id === 7)?.figure);

test('the formatter: down and up to the 1/2", 1", 6" and foot, a clean length left alone, metres as measured', async ({ page }) => {
  await h.openModel(page, { webgl: false });
  const out = await page.evaluate(() => {
    const f = (inches, round, units) => window.DraftFormatters.formatDimension(inches / 12, 'imperial', units, round);
    return {
      four: ['half-down', 'half-up', 'inch-down', 'inch-up', undefined, 'nonsense'].map(r => f(42.5625, r)),
      big: ['six-down', 'six-up', 'foot-down', 'foot-up'].map(r => f(44.1875, r)),
      clean: ['half-down', 'half-up', 'inch-down', 'inch-up'].map(r => f(42, r)),
      hair: [f(42.001, 'inch-up'), f(41.999, 'inch-down')],
      foot: f(47.75, 'inch-up'),
      small: [f(5.5, 'inch-down'), f(0.375, 'half-down'), f(9, 'foot-down')],
      both: f(42.5625, 'inch-down', 'both'),
      metric: f(42.5625, 'inch-down', 'metric') === f(42.5625, undefined, 'metric'),
    };
  });
  expect(out).toEqual({
    four: ['3\'-6 1/2"', '3\'-7"', '3\'-6"', '3\'-7"', '3\'-6 9/16"', '3\'-6 9/16"'],
    big: ['3\'-6"', '4\'-0"', '3\'-0"', '4\'-0"'],
    clean: ['3\'-6"', '3\'-6"', '3\'-6"', '3\'-6"'],
    hair: ['3\'-6"', '3\'-6"'],
    foot: '4\'-0"',
    small: ['5"', '3/8"', '9"'],
    both: '3\'-6" / 1.081 m',
    metric: true,
  });
});

test('ROUND puts 1" DOWN on: 3\'-6" on the plan, the length and SET TO stay exact, it saves, and pressed again or UNDO reads as measured', async ({ page }) => {
  await open(page, drawing());
  await expect(page.locator('[data-prop-row="round"] button')).toHaveText(['ROUND', '1/2"', '1"', '6"', '1\'']);
  await expect(page.locator('[data-prop-row="round-way"] button')).toHaveText(['DOWN', 'UP']);
  expect(await painted(page)).toBe('3\'-6 9/16"');
  await round(page).click();
  for (const lit of [round(page), size(page, 'inch'), way(page, 'down')]) await expect(lit).toHaveAttribute('aria-pressed', 'true');
  expect(await painted(page)).toBe('3\'-6"');
  expect(await measures(page)).toBe('MEASURES 3\'-6 9/16" \u00b7 HAND \u00b7 READS 3\'-6"');
  await expect(page.locator('[data-dim-set-to]')).toHaveValue('3\'-6 9/16"');
  expect(await page.evaluate(() => drawing.dimensions[0].end.x)).toBeCloseTo(3 + LEN, 9);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  expect((await h.savedDrawing(page)).dimensions.find(d => d.id === 7).round).toBe('inch-down');
  await round(page).click();
  expect(await painted(page)).toBe('3\'-6 9/16"');
  expect(await page.evaluate(() => 'round' in drawing.dimensions[0])).toBe(false);
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press('Control+z');
  expect(await painted(page)).toBe('3\'-6"');
  await page.keyboard.press('Control+z');
  expect(await painted(page)).toBe('3\'-6 9/16"');
});

test('a size or a way pressed first turns it on from the default, and each keeps the other', async ({ page }) => {
  await open(page, drawing());
  await way(page, 'up').click();
  expect(await painted(page)).toBe('3\'-7"');
  await size(page, 'half').click();
  expect(await painted(page)).toBe('3\'-7"');
  await way(page, 'down').click();
  expect(await painted(page)).toBe('3\'-6 1/2"');
  await size(page, 'foot').click();
  expect(await painted(page)).toBe('3\'-0"');
  await way(page, 'up').click();
  expect(await painted(page)).toBe('4\'-0"');
  await size(page, 'six').click();
  expect(await page.evaluate(() => drawing.dimensions[0].round)).toBe('six-up');
});

test('words typed on a rounded dimension ride along with the round figure, and a bad value in a file is dropped', async ({ page }) => {
  await open(page, drawing([{ ...DIM, round: 'inch-down', text: '<> CLEAR' }, { ...DIM, id: 8, start: { x: 0, y: 0, z: 4 }, end: { x: 5, y: 0, z: 4 }, round: 'sideways' }]));
  expect(await painted(page)).toBe('3\'-6"');
  await expect(page.locator('[data-dim-words-field="dim"]')).toHaveValue('3\'-6" CLEAR');
  expect(await page.evaluate(() => 'round' in drawing.dimensions.find(d => d.id === 8))).toBe(false);
});

test('on a METRIC drawing ROUND is greyed', async ({ page }) => {
  await open(page, drawing([DIM], 'metric'));
  for (const b of [round(page), size(page, 'foot'), way(page, 'up')]) await expect(b).toBeDisabled();
  await expect(page.locator('[data-prop-row="round-hint"]')).toContainText('METRES READ AS MEASURED');
});

test('a LAYOUT sheet prints the round figure', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => window.DraftLayoutPlan && window.DraftFormatters && window.DraftRender2D);
  const label = await page.evaluate(([saved, dim]) => {
    const texts = [];
    const ctx = new Proxy({}, { get: (_, k) => (k === 'fillText' ? (t => texts.push(t)) : (k === 'measureText' ? (() => ({ width: 10 })) : (() => 0))) });
    window.DraftLayoutPlan.drawLevelMarks(ctx, p => ({ x: p.x * 20, y: p.z * 20 }), { ...saved, walls: [], dimensions: [{ ...dim, round: 'inch-down' }] }, 3, {});
    return texts.join(' ');
  }, [drawing(), DIM]);
  expect(label).toBe('3\'-6"');
});

test('an AUTO piece rounded by hand stays rounded when AUTO DIMS lays the level again, and through REGENERATE', async ({ page }) => {
  await h.openEditor(page, { drawing: { ...drawing([]), walls: [W('n', [0, 0], [30, 0]), W('e', [30, 0], [30, 20]), W('s', [30, 20], [0, 20]), W('w', [0, 20], [0, 0])] },
    bucket: BUCKET, url: '/MODEL.html?left=1&lpane=drafting', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.evaluate(() => { placeAutoDims(3, 'plan'); drawing.dimensions.find(d => d.auto).round = 'inch-down'; placeAutoDims(3, 'plan'); });
  const rounded = () => page.evaluate(() => drawing.dimensions.filter(d => d.auto && d.round === 'inch-down').length);
  expect(await rounded()).toBe(1);
  await page.locator('#regenerate-dims, [data-regenerate-dims], button:has-text("REGENERATE")').first().click();
  expect(await rounded()).toBe(1);
});
