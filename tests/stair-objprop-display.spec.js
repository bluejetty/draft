// THE STAIR PANEL, SORTED, WITH A LITTLE STAIR THAT LIGHTS WHAT A BOX
// CHANGES (jb, 12 Dec 2026): "can you figure out a way to arrange the OBJ
// prop so it makes more sense easier to understand what changes what ..
// maybe a little drawing of the stair and show something lit up (maybe a
// dimension line across the spot where the number will change the
// dimenision when the user enters into a text box to change a width or
// length, light up on the little 'stair display' what dimension will
// change."
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const MAIN_FL = 3, SECOND = 5;
const STAIR_ID = 8911;
const SHOTS = process.env.STAIR_DISPLAY_SHOTS || '';
if (SHOTS) test.use({ deviceScaleFactor: 2 });

const rect = (wide = 40, deep = 32) => [
  { x: -wide / 2, y: 0, z: -deep / 2 }, { x: wide / 2, y: 0, z: -deep / 2 },
  { x: wide / 2, y: 0, z: deep / 2 }, { x: -wide / 2, y: 0, z: deep / 2 },
];
const stair = (extra = {}) => ({
  id: STAIR_ID, levelId: SECOND, view: 'plan', layer: 'A-STR',
  start: { x: -4, y: 0, z: -10 }, end: { x: 1, y: 0, z: -10 },
  widthFt: 3, riseFt: 9, rail: 'left', shape: 'U', turn: 'right', winders: 0, auto: false, ...extra,
});
const house = st => ({
  version: 1,
  levels: [
    { id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: SECOND, name: '2ND FL', elev: 9 }, { id: MAIN_FL, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 },
  ],
  activeLevelIdx: 2,
  walls: [], lines: [], roofs: [], fenestrations: [], dimensions: [], shapes: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [],
  groups: [], levelLocks: [], underlays: [], surfaceOpenings: [],
  outlines: [
    { id: 'o-main', levelId: MAIN_FL, garage: false, points: rect() },
    { id: 'o-2nd', levelId: SECOND, garage: false, points: rect() },
  ],
  floors: [MAIN_FL, SECOND].map(levelId => ({
    id: `f-${levelId}`, levelId, view: 'plan', structure: 'floor', garage: false,
    slopeInPerFt: 0, thickness: 0.9583333333333334, thickenedEdge: false, points: rect(),
  })),
  stairs: [st],
});

async function openPicked(page, st) {
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing: house(st), bucket: BUCKET, url: `/MODEL.html?left=1&lpane=build&right=1&level=${SECOND}`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(300);
  const { at } = await h.planFrame(page);
  const [sx, sy] = at(st.start.x + 2, st.start.z + 0.3);
  await page.mouse.move(sx, sy);
  await expect(page.locator('#hover-name')).toHaveText('STAIR', { timeout: 4000 });
  await page.mouse.click(sx, sy);
  await expect(win(page)).toHaveAttribute('data-objprop-kind', 'stair');
  return errors;
}
const win = page => page.locator('#objprop');
const display = page => win(page).locator('[data-stair-display]');
const hint = page => win(page).locator('[data-stair-display-hint]');
const litFigures = page => win(page).locator('[data-stair-dims] [data-dim-figure]').allTextContents();
const sections = page => win(page).locator('[data-stair-section]').evaluateAll(s => s.map(e => e.dataset.stairSection));
async function shot(page, name) {
  if (!SHOTS) return;
  await win(page).screenshot({ path: `${SHOTS}/${name}.png` });
  await win(page).locator('[data-stair-display-wrap]').screenshot({ path: `${SHOTS}/${name}-close.png` });
}

test('a U: the little stair on top, the panel in sections, a box lights its dimension with its own number', async ({ page }) => {
  const errors = await openPicked(page, stair({ midRisers: 3 }));
  await expect(display(page)).toBeVisible();
  expect(await sections(page)).toEqual(['FLIGHTS', 'LANDINGS', 'OVERALL', 'LOOK']);
  const grid = win(page).locator('[data-stair-flight-grid]');
  await expect(grid.locator('.stair-grid-name')).toHaveText(['ALL', 'TOP', 'MIDDLE', 'BOTTOM']);
  // Nothing lit until a box is in use.
  await expect(display(page)).toHaveAttribute('data-lit', '');
  expect(await litFigures(page)).toEqual([]);

  // LANDING WIDTH: the line across both landings, its figure the box's.
  const box = win(page).locator('[data-prop-row="landing width"] input');
  await box.focus();
  await expect(display(page)).toHaveAttribute('data-lit', 'land-v');
  await expect(hint(page)).toContainText('LANDING WIDTH');
  const now = await box.inputValue();
  expect(await litFigures(page)).toEqual([`${now}"`]);
  await shot(page, '3-U-landing-width-lit');
  // Typing: the figure follows the number before ENTER.
  await box.fill('150');
  expect(await litFigures(page)).toEqual(['150"']);
  await box.fill(now);

  // Each flight's own width; WIDTH ALL lights all three.
  await win(page).locator('[data-prop-row="flight width 2"] input').focus();
  await expect(display(page)).toHaveAttribute('data-lit', 'w-1');
  await win(page).locator('[data-prop-row="width"] input').focus();
  await expect(display(page)).toHaveAttribute('data-lit', 'w-all');
  expect((await litFigures(page)).length).toBe(3);
  await shot(page, '4-U-width-all-lit');
  // SHIFT is an arrow across its flight.
  await win(page).locator('[data-prop-row="shift 1"] input').focus();
  await expect(display(page)).toHaveAttribute('data-lit', 'sh-0');
  // Hovering a row lights it; leaving puts the focused one back.
  await win(page).locator('[data-prop-row="overall length"]').hover();
  await expect(display(page)).toHaveAttribute('data-lit', 'ov-u');
  await win(page).locator('[data-prop-row="steps between"]').hover();
  await expect(display(page)).toHaveAttribute('data-lit', 'between');
  await shot(page, '5-U-steps-between-lit');
  await page.mouse.move(5, 5);
  await expect(display(page)).toHaveAttribute('data-lit', 'sh-0');
  await page.locator('#plan').focus().catch(() => {});
  await win(page).locator('[data-prop-row="shift 1"] input').blur();
  await expect(display(page)).toHaveAttribute('data-lit', '');
  expect(errors).toEqual([]);
});

test('an L: LANDING E-W / N-S light the strip past the stairs; a box still works after the regroup', async ({ page }) => {
  const errors = await openPicked(page, stair({ shape: 'L' }));
  expect(await sections(page)).toEqual(['FLIGHTS', 'LANDING', 'OVERALL', 'LOOK']);
  await expect(win(page).locator('[data-stair-flight-grid] .stair-grid-name')).toHaveText(['ALL', 'TOP', 'BOTTOM']);
  const v = win(page).locator('[data-prop-row="landing v"] input');
  await v.focus();
  await expect(display(page)).toHaveAttribute('data-lit', 'lx-v');
  expect(await litFigures(page)).toEqual(['3"']);
  await shot(page, '2-L-landing-lit');
  await v.fill('6');
  await v.press('Enter');
  await expect.poll(() => page.evaluate(id => drawing.stairs.find(s => Number(s.id) === id).landExtraV, STAIR_ID)).toBe(6);
  expect(errors).toEqual([]);
});

test('a straight flight: WIDTH lights the line across it; no landings section', async ({ page }) => {
  const errors = await openPicked(page, stair({ shape: 'straight' }));
  expect(await sections(page)).toEqual(['FLIGHT', 'LOOK']);
  await win(page).locator('[data-prop-row="width"] input').focus();
  await expect(display(page)).toHaveAttribute('data-lit', 'w-all');
  expect(await litFigures(page)).toEqual(['36"']);
  await shot(page, '1-straight-width-lit');
  expect(errors).toEqual([]);
});
