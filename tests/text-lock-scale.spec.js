// TEXT LOCKED TO THE SHEET'S SCALE (jb, 4 Dec 2026).
//
// "a spot where i can change the text/dims to a specific scale (for example
// the scale i'll be using in the plan) ... allow it to get locked to that
// scale, or a button to not use the scale and perform as it does now", and on
// finding the DIM pick: "maybe that can be for the text and other stuff too
// ... we can change the scale for the whole thing at once".
//
// One SCALE pick (the old DIM pick) and TEXT LOCKED / FREE beside it. LOCKED,
// every screen-size word is drawn at the size the CONSTRUCTION LAYOUT sheet
// prints it at that scale: the sheet's 72px a paper inch, so a 12px note is
// 12/72" of paper, and at 1/4" = 1' that is 2/3 ft of building. FREE is as it
// always was.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center' });
const DIM = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', auto: false, layer: 'A-DIMS-HAND' });
const drawing = (extra = {}) => ({
  version: 1, board: 'drafting',
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0, nextDrawingItemId: 40,
  walls: [W('w1', [0, 0], [30, 0]), W('w2', [30, 0], [30, 20])], lines: [], floors: [], roofs: [],
  fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [],
  notes: [{ id: 21, levelId: 3, view: 'plan', anchor: { x: 5, y: 0, z: 5 }, text: { x: 8, y: 0, z: 8 }, body: 'NOTEWORD' }],
  roomTags: [{ id: 22, levelId: 3, view: 'plan', at: { x: 15, z: 10 }, name: 'KITCHEN' }],
  columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
  ...extra,
});

async function open(page, f) {
  await h.openEditor(page, { drawing: f, bucket: BUCKET, url: '/MODEL.html?left=1&lpane=drafting', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
// The font px each word is painted in, one paint at `scale` px a foot.
async function fontsAt(page, scale) {
  return page.evaluate(s => {
    const proto = CanvasRenderingContext2D.prototype;
    const real = proto.fillText;
    const out = {};
    proto.fillText = function (text, ...rest) {
      if (this.canvas === canvas) {
        const t = String(text);
        const m = /([\d.]+)px/.exec(this.font || '');
        if (m && !(t in out)) out[t] = Number(m[1]);
      }
      return real.call(this, text, ...rest);
    };
    try { view.scale = s; paint(); } finally { proto.fillText = real; }
    return out;
  }, scale);
}

// jb, 14 Dec 2026: "can we just leave it text locked (according to scale)
// and then i don't need the text free" -- "once locked we can take out that
// button". Words are always at their printed size; no chip; a FREE kept on
// a computer from before is read past.
test('always LOCKED: no TEXT FREE chip, and an old FREE on this computer is read past', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('model.textLocked', '0'); } catch (e) {} });
  await open(page, drawing());
  await expect(page.locator('[data-dim-scale]')).toBeVisible();
  await expect(page.locator('[data-text-lock]')).toHaveCount(0);
  const ink = s => s / 0.25 / 72;
  const a = await fontsAt(page, 36);
  expect(a.NOTEWORD).toBeCloseTo(12 * ink(36), 1);
});

test('words at their printed size for the SCALE, growing with the zoom; the pick changes them all', async ({ page }) => {
  await open(page, drawing());
  // The SCALE pick shows on a level with no dimensions.
  await expect(page.locator('[data-dim-scale]')).toBeVisible();
  await expect(page.locator('[data-dims-show="auto"]')).toBeHidden();
  // 1/4" = 1' (no sheet): ink = scale / (1/4) / 72.
  const ink = s => s / 0.25 / 72;
  const a = await fontsAt(page, 36), b = await fontsAt(page, 9);
  expect(a.NOTEWORD).toBeCloseTo(12 * ink(36), 1);
  expect(b.NOTEWORD).toBeCloseTo(12 * ink(9), 1);
  expect(a.KITCHEN).toBeCloseTo(13 * ink(36), 1);
  // 1/8" = 1' halves every word.
  await page.locator('[data-dim-scale]').selectOption({ label: 'SCALE 1/8"' });
  const c = await fontsAt(page, 36);
  expect(c.NOTEWORD).toBeCloseTo(12 * 36 / 0.125 / 72, 1);
  expect(c.KITCHEN).toBeCloseTo(13 * 36 / 0.125 / 72, 1);
});

test('the dimension figure is the sheet\'s 11px x ink with no 7px floor', async ({ page }) => {
  await open(page, drawing({ dimensions: [DIM(31, [0, -3], [30, -3])] }));
  const far = await fontsAt(page, 3);
  const fig = Object.keys(far).find(t => /^30'/.test(t));
  expect(fig).toBeTruthy();
  expect(far[fig]).toBeCloseTo(11 * 3 / 0.25 / 72, 1);
  expect(far[fig]).toBeLessThan(7);
});
