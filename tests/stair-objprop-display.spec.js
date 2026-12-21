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
test.setTimeout(60000);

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
  await expect(grid.locator('.stair-grid-name')).toHaveText(['TOP', 'MIDDLE', 'BOTTOM']);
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

  // Each flight's own width; no ALL box on a stair of more than one flight.
  await win(page).locator('[data-prop-row="flight width 2"] input').focus();
  await expect(display(page)).toHaveAttribute('data-lit', 'w-1');
  expect(await litFigures(page)).toHaveLength(1);
  await expect(win(page).locator('[data-prop-row="width"]')).toHaveCount(0);
  await shot(page, '4-U-flight-width-lit');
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
  await expect(win(page).locator('[data-stair-flight-grid] .stair-grid-name')).toHaveText(['TOP', 'BOTTOM']);
  await expect(win(page).locator('[data-prop-row="width"]')).toHaveCount(0);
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

// (jb, 20 Dec 2026) "can we show dims like this on the stair sidebar
// drawing so i can click which one i need to change". Every size with a
// box is drawn on the little stair at once; a click puts the cursor in
// its box, the number picked, so typing replaces it.
const picks = page => win(page).locator('[data-stair-pick]').evaluateAll(g => g.map(e => e.dataset.stairPick));
// The stair's own sizes (the FROM WALL gaps are checked on their own).
const sizePicks = async page => (await picks(page)).filter(k => !k.startsWith('wall-'));
test('the little stair shows every dimension; a click on one goes to its box', async ({ page }) => {
  const errors = await openPicked(page, stair({ midRisers: 3 }));
  expect((await sizePicks(page)).sort()).toEqual(['between', 'land-u', 'land-v', 'land-v', 'ov-u', 'ov-v', 'split', 'w-0', 'w-1', 'w-2']);
  // Each quiet figure is that box's own number.
  const landingWidth = await win(page).locator('[data-prop-row="landing width"] input').inputValue();
  await expect(win(page).locator('[data-stair-pick="land-v"] [data-pick-figure]').last()).toHaveText(`${landingWidth}"`);
  // (jb's mark-up) LANDING LENGTH on both sides; each landing's own width
  // down the far end, beside the middle run (no room to split here, so
  // they go to LANDING WIDTH; with room, to UPPER LANDING EXTRA below).
  await expect(win(page).locator('[data-stair-pick="land-u"] [data-pick-figure]')).toHaveCount(2);
  await expect(win(page).locator('[data-stair-pick="land-v"] [data-pick-figure]')).toHaveCount(3);
  await shot(page, '6-U-all-dims');
  // Hover: gold, named under the picture.
  await win(page).locator('[data-stair-pick="w-1"] [data-pick-figure]').hover();
  await expect(display(page)).toHaveAttribute('data-lit', 'w-1');
  await expect(hint(page)).toContainText('MIDDLE FLIGHT WIDTH');
  // Click: the cursor lands in MIDDLE FLIGHT WIDTH, number picked.
  await win(page).locator('[data-stair-pick="w-1"] [data-pick-figure]').click();
  const box = win(page).locator('[data-prop-row="flight width 2"] input');
  await expect(box).toBeFocused();
  // The number is picked: typing replaces it (a number box keeps no
  // selection range to read, so the typing is the check).
  await page.keyboard.type('42');
  await expect(box).toHaveValue('42');
  await page.keyboard.press('Enter');
  // The middle flight now draws 42" (the panel rebuilds; its box reads it).
  await expect(win(page).locator('[data-prop-row="flight width 2"] input')).toHaveValue('42');
  await expect(win(page).locator('[data-stair-pick="w-1"] [data-pick-figure]')).toHaveText('42"');
  // OVERALL WIDTH, from its line on the picture.
  await win(page).locator('[data-stair-pick="ov-v"] [data-pick-figure]').click();
  await expect(win(page).locator('[data-prop-row="overall width"] input')).toBeFocused();
  await expect(display(page)).toHaveAttribute('data-lit', 'ov-v');
  expect(errors).toEqual([]);
});

test('an L and a straight flight carry their own dimensions to click', async ({ page }) => {
  let errors = await openPicked(page, stair({ shape: 'L' }));
  expect((await sizePicks(page)).sort()).toEqual(['lx-u', 'lx-v', 'ov-u', 'ov-v', 'split', 'w-0', 'w-1']);
  await shot(page, '7-L-all-dims');
  await win(page).locator('[data-stair-pick="lx-u"] [data-pick-figure]').click();
  await expect(win(page).locator('[data-prop-row="landing u"] input')).toBeFocused();
  expect(errors).toEqual([]);
  errors = await openPicked(page, stair({ shape: 'straight' }));
  expect((await sizePicks(page)).sort()).toEqual(['risers', 'w-all']);
  await win(page).locator('[data-stair-pick="w-all"] [data-pick-figure]').click();
  await expect(win(page).locator('[data-prop-row="width"] input')).toBeFocused();
  expect(errors).toEqual([]);
});

// (jb, 20 Dec 2026) "draw the ext wall line on the sidebar stair - show
// the entire ext wall outline, but allow the part that isn't near the
// stair to go out of frame". A U against the north wall: the wall band
// (outline = exterior face, in by the wall thickness) is drawn, the frame
// stays on the stair, the far walls run off the picture.
test('the little stair draws the outside walls, the frame kept on the stair', async ({ page }) => {
  const errors = await openPicked(page, stair({ midRisers: 3, start: { x: -4, y: 0, z: -13 }, end: { x: 1, y: 0, z: -13 } }));
  const walls = win(page).locator('[data-stair-ext-walls] path');
  await expect(walls).toHaveCount(1);
  // Two rings: the exterior face and the inside face.
  expect(await walls.getAttribute('d')).toMatch(/Z\s+M.*Z$/);
  // The outline runs past the picture: the house is far bigger than it.
  const sticksOut = await win(page).locator('[data-stair-display]').evaluate(svg => {
    const b = svg.querySelector('[data-stair-ext-walls] path').getBBox();
    const [, , w, h] = svg.getAttribute('viewBox').split(' ').map(Number);
    return b.x < 0 || b.y < 0 || b.x + b.width > w || b.y + b.height > h;
  });
  expect(sticksOut).toBe(true);
  // The inside face is inside the house: the north wall's inner line at
  // z = -16 + its thickness, under the stair's top edge, not out past -16.
  const innerNorth = await page.evaluate(() => {
    const pts = window.DraftBuildingBodies.houseOutlineOn(drawing, 5).points;
    return Math.min(...pts.map(p => p.z));
  });
  expect(innerNorth).toBe(-16);
  const ys = await win(page).locator('[data-stair-display]').evaluate(svg => {
    const d = svg.querySelector('[data-stair-ext-walls] path').getAttribute('d');
    const rings = d.split('Z').filter(r => r.trim()).map(r => r.match(/-?[\d.]+/g).map(Number));
    const minY = r => Math.min(...r.filter((_, i) => i % 2));
    return rings.map(minY);
  });
  // The inner ring's top sits below (larger y than) the outer ring's top.
  expect(ys[1]).toBeGreaterThan(ys[0]);
  // The north wall is 18" off the stair (to its outside face at z = -16,
  // the stair's north edge at -13 - 1.5): a FROM WALL dimension, the box's
  // own number, that clicks into its box.
  const gap = win(page).locator('[data-stair-pick="wall-vMin"] [data-pick-figure]');
  await expect(gap).toHaveText('18"');
  await gap.click();
  await expect(win(page).locator('[data-stair-dim="wall-vMin"] input')).toBeFocused();
  await shot(page, '8-U-ext-walls');
  expect(errors).toEqual([]);
});

test('a U with room to spare: each landing width goes to UPPER LANDING EXTRA', async ({ page }) => {
  const errors = await openPicked(page, stair({ midRisers: 3, uGapIn: 80 }));
  const upx = win(page).locator('[data-stair-pick="upx"] [data-pick-figure]');
  await expect(upx).toHaveCount(2);
  await shot(page, '9-U-landing-widths');
  await upx.first().click();
  await expect(win(page).locator('[data-prop-row="upper landing extra"] input')).toBeFocused();
  expect(errors).toEqual([]);
});
