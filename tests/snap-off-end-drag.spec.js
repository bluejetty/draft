// SNAP OFF LETS A DRAGGED END GO ANYWHERE (jb, 28 Dec 2026, on a detail: "i
// turned off the snap, but seems like snaps are partially still on, i'm trying
// to move this point to halfway into the sheathing, but its pulling over to
// one side or the other"). A line's end within an inch of a line it crosses
// joins it; that join did not read the SNAP light, nor Ctrl, nor the zoom, so
// between two faces 1/2" apart there was nowhere else to put it.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const IN = 1 / 12;
const L = (id, a, b) => ({ id, levelId: 3, start: P(...a), end: P(...b), layer: 'A-DETL' });
// Two faces of 1/2" sheathing, and a line across them ending an inch past.
const DRAWING = () => ({ version: 1, planTurn: 0, levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0,
  walls: [], floors: [], roofs: [], fenestrations: [], outlines: [], shapes: [], surfaceOpenings: [], stairs: [],
  notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
  dimensions: [], nextDrawingItemId: 90,
  lines: [L('in', [0, -4 * IN], [0, 4 * IN]), L('out', [0.5 * IN, -4 * IN], [0.5 * IN, 4 * IN]),
    L('run', [-4 * IN, 1 * IN], [1.5 * IN, 1 * IN])] });

const setLight = async (page, sel, on) => {
  const chip = page.locator(sel);
  if ((await chip.getAttribute('aria-pressed') === 'true') !== on) await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', String(on));
};
// Drags the line's end to `inches` along its own run, `pxPerIn` zoomed, and
// says where it came down, in inches.
const dragEnd = async (page, inches, pxPerIn, { ctrl = false } = {}) => {
  const at = await page.evaluate(k => {
    footOn = false; tsquareOn = false;
    const r = canvas.getBoundingClientRect();
    view.scale = k * 12;
    view.x = 0; view.z = 0;
    paint();
    const o = toS({ x: 0, z: 0 }), one = toS({ x: 1, z: 0 });
    return { x: r.left + o.x, y: r.top + o.y, k: (one.x - o.x) / 12 };
  }, pxPerIn);
  const y = at.y + at.k * 1, x = i => at.x + at.k * i;
  await page.mouse.click(x(-2), y);
  await page.mouse.move(x(1.5), y);
  await page.mouse.down();
  if (ctrl) await page.keyboard.down('Control');
  await page.mouse.move(x(1), y, { steps: 3 });
  await page.mouse.move(x(inches), y, { steps: 4 });
  await page.mouse.up();
  if (ctrl) await page.keyboard.up('Control');
  return page.evaluate(() => drawing.lines.find(l => l.id === 'run').end.x * 12);
};
const open = async page => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: DRAWING(), url: '/MODEL.html?left=0&right=0', webgl: false });
};

test('SNAP and TRACK off: a line\'s end stops halfway between two faces', async ({ page }) => {
  await open(page);
  await setLight(page, '[data-mode-snap]', false);
  await setLight(page, '[data-mode-track]', false);
  expect(await dragEnd(page, 0.25, 40)).toBeCloseTo(0.25, 1);
});

test('Ctrl held does the same with both lit', async ({ page }) => {
  await open(page);
  await setLight(page, '[data-mode-snap]', true);
  expect(await dragEnd(page, 0.25, 40, { ctrl: true })).toBeCloseTo(0.25, 1);
});

test('SNAP lit: it still joins the line it crosses, and zoomed in reaches no further than 16 px', async ({ page }) => {
  await open(page);
  await setLight(page, '[data-mode-snap]', true);
  await setLight(page, '[data-mode-track]', false);
  // 12 px off the outside face: caught.
  expect(await dragEnd(page, 0.7, 60)).toBeCloseTo(0.5, 4);
});

test('SNAP lit and zoomed in: 30 px off the line is off it', async ({ page }) => {
  await open(page);
  await setLight(page, '[data-mode-snap]', true);
  await setLight(page, '[data-mode-track]', false);
  expect(await dragEnd(page, 1, 60)).toBeCloseTo(1, 1);
});
