// TEXT SIZE AND WORDS ON A VIEW DIMENSION IN OBJ / PROP (jb, 14 Dec 2026):
// "in OBJ PROP for the dimenstions of the sections elevations to allow to
// change scale of text and also change the text or add to it (so i can make
// a HEADROOM dimension on my own and HEEL dimensions too)".
//
// A hand dim picked on E1-E4 or a section gets TEXT [-] N% [+] as the plan's
// (`textSize` on the mark), and a WORDS box with what it reads now: words
// typed after the figure keep it live (`<> HEADROOM`). Both save, undo, and
// the plan dimension panel gets the same WORDS box.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const REPRO = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-modbilevel-roof-hood.draft'), 'utf8'));
const URL = '/MODEL.html?theme=rough&mode=day&pane=previews&right=1&level=7&lpane=drafting&left=1&view=cut%3AE2';
const MARKS = [
  { id: 'd3', cut: 'E2', kind: 'dim', a: { u: 28, e: 0 }, b: { u: 28, e: 1 }, la: { u: 30, e: 0 }, lb: { u: 30, e: 1 } },
];

async function openE2(page, marks = MARKS) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openModel(page, { webgl: false });
  const saved = JSON.parse(JSON.stringify(REPRO));
  saved.elevationMarks = marks;
  await page.evaluate(async ({ bucket, saved }) => {
    const f = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(f, bucket);
  }, { bucket: h.STORAGE_BUCKET, saved });
  await page.goto(URL);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
const plateOf = (page, id) => page.evaluate(id => {
  const p = elevDimPlates.find(q => q.id === id);
  const r = document.getElementById('plan').getBoundingClientRect();
  return p ? { x: p.x + p.w / 2 + r.left, y: p.y + p.h / 2 + r.top, w: p.w, h: p.h } : null;
}, id);
async function marksOf(page) {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return (await h.savedDrawing(page)).elevationMarks;
}
// The px size of the font each string was painted with.
const fontPx = page => page.evaluate(() => {
  const out = {};
  const was = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (t, ...rest) {
    const m = /([\d.]+)px/.exec(String(this.font));
    out[String(t)] = m ? Number(m[1]) : null;
    return was.call(this, t, ...rest);
  };
  try { paint(); } finally { CanvasRenderingContext2D.prototype.fillText = was; }
  return out;
});
const paintedTexts = page => page.evaluate(() => {
  const seen = [];
  const was = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (t, ...rest) { seen.push(String(t)); return was.call(this, t, ...rest); };
  try { paint(); } finally { CanvasRenderingContext2D.prototype.fillText = was; }
  return seen;
});

test('view dim: TEXT + makes the number bigger, saves textSize, UNDO puts it back', async ({ page }) => {
  await openE2(page);
  const before = await plateOf(page, 'd3');
  expect(before).toBeTruthy();
  await page.mouse.click(before.x, before.y);
  await expect(page.locator('[data-elev-dim-size-shown]').first()).toHaveText('100%');
  const sizeBefore = (await fontPx(page))['1\'-0"'];
  await page.locator('[data-elev-dim-size="1"]').first().click();
  await page.locator('[data-elev-dim-size="1"]').first().click();
  await expect(page.locator('[data-elev-dim-size-shown]').first()).toHaveText('150%');
  const after = await plateOf(page, 'd3');
  // Painted half as big again, and its pick plate grew with it.
  expect((await fontPx(page))['1\'-0"'] / sizeBefore).toBeCloseTo(1.5, 2);
  expect(Math.max(after.w, after.h)).toBeGreaterThan(Math.max(before.w, before.h));
  let d3 = (await marksOf(page)).find(m => m.id === 'd3');
  expect(d3.textSize).toBe(1.5);
  // Saved and opened again, it is still 150%.
  await page.goto(URL);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const reopened = await plateOf(page, 'd3');
  expect(Math.abs(Math.max(reopened.w, reopened.h) - Math.max(after.w, after.h))).toBeLessThan(1.5);
  // Back down to 100%: no textSize kept.
  await page.mouse.click(reopened.x, reopened.y);
  await page.locator('[data-elev-dim-size="-1"]').first().click();
  await page.locator('[data-elev-dim-size="-1"]').first().click();
  d3 = (await marksOf(page)).find(m => m.id === 'd3');
  expect(d3.textSize).toBeUndefined();
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  d3 = (await marksOf(page)).find(m => m.id === 'd3');
  expect(d3.textSize).toBe(1.25);
});

test('view dim: type HEADROOM after the figure in OBJ / PROP; it reads 1\'-0" HEADROOM and saves <> HEADROOM; MEASURED FIGURE takes it off', async ({ page }) => {
  await openE2(page);
  const fig = await plateOf(page, 'd3');
  await page.mouse.click(fig.x, fig.y);
  const box = page.locator('[data-dim-words-field="elev-dim"]').first();
  await expect(box).toHaveValue('1\'-0"');
  await box.click();
  await box.press('End');
  await page.keyboard.type(' HEADROOM');
  await box.press('Enter');
  expect(await paintedTexts(page)).toContain('1\'-0" HEADROOM');
  let d3 = (await marksOf(page)).find(m => m.id === 'd3');
  expect(d3.text).toBe('<> HEADROOM');
  // Still picked; the box shows the words now.
  await expect(page.locator('[data-dim-words-field="elev-dim"]').first()).toHaveValue('1\'-0" HEADROOM');
  await page.locator('[data-elev-dim-words-off]').first().click();
  d3 = (await marksOf(page)).find(m => m.id === 'd3');
  expect(d3.text).toBeUndefined();
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  d3 = (await marksOf(page)).find(m => m.id === 'd3');
  expect(d3.text).toBe('<> HEADROOM');
});

test('the painter draws the view dim at its own TEXT size (twice as big at 200%)', async ({ page }) => {
  await openE2(page, [{ ...MARKS[0], textSize: 2, text: '<> HEEL' }]);
  const big = (await fontPx(page))['1\'-0" HEEL'];
  await page.evaluate(() => { delete drawing.elevationMarks.find(m => m.id === 'd3').textSize; });
  const plain = (await fontPx(page))['1\'-0" HEEL'];
  expect(big / plain).toBeCloseTo(2, 2);
});

test('plan dim: one picked has the WORDS box too; HEEL typed there sticks', async ({ page }) => {
  const P = (x, z) => ({ x, y: 0, z });
  await h.openEditor(page, { drawing: {
    version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
    walls: [{ id: 'w', start: P(-10, 0), end: P(10, 0), levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8 }],
    lines: [], floors: [], roofs: [], fenestrations: [], outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
    roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
    dimensions: [{ id: 41, start: P(-10, 3), end: P(-3, 3), levelId: 3, view: 'plan', layer: 'A-DIMS-HAND', auto: false }],
  }, bucket: 'model-drawing', url: '/MODEL.html?left=1&lpane=drafting', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('s');
  await page.locator('#objprop-tab').click();
  const spot = await page.evaluate(() => {
    const p = dimTextPlates.find(q => q.dimension.id === 41);
    const r = document.getElementById('plan').getBoundingClientRect();
    return [p.cx + r.left, p.cy + r.top];
  });
  await page.mouse.click(...spot);
  await page.waitForTimeout(150);
  const box = page.locator('[data-dim-words-field="dim"]').first();
  await expect(box).toHaveValue('7\'-0"');
  await box.click();
  await box.press('End');
  await page.keyboard.type(' HEEL');
  await box.press('Enter');
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const d = (await h.savedDrawing(page)).dimensions.find(x => x.id === 41);
  expect(d.text).toBe('<> HEEL');
});

// jb, 14 Dec 2026 (screenshot): his number HELD on S2 and the OBJ / PROP
// window still said PICK ANYTHING. And "alow to flip the direction of the
// text (so i can match the upper dimension)".
const turns = page => page.evaluate(() => {
  const out = {};
  const was = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (t, ...rest) {
    const m = this.getTransform();
    out[String(t)] = Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI);
    return was.call(this, t, ...rest);
  };
  try { paint(); } finally { CanvasRenderingContext2D.prototype.fillText = was; }
  return out;
});
test('a held view dim number fills the OBJ / PROP window; FLIP TEXT turns it end for end and saves', async ({ page }) => {
  await openE2(page, [MARKS[0],
    { id: 'd4', cut: 'E2', kind: 'dim', a: { u: 28, e: 3 }, b: { u: 28, e: 5 }, la: { u: 31, e: 5 }, lb: { u: 31, e: 3 }, text: 'DOWN <>' }]);
  // Drawn up or drawn down, a straight-up dim reads bottom to top.
  let t = await turns(page);
  expect(t['1\'-0"']).toBe(-90);
  expect(t['DOWN 2\'-0"']).toBe(-90);
  await page.locator('#objprop-tab').click();
  const fig = await plateOf(page, 'd3');
  await page.mouse.click(fig.x, fig.y);
  await expect(page.locator('[data-objprop-kind="elev-dim"]')).toHaveCount(1);
  await expect(page.locator('[data-objprop-kind="elev-dim"] [data-elev-dim-flip]')).toBeVisible();
  await page.locator('[data-objprop-kind="elev-dim"] [data-elev-dim-flip]').click();
  t = await turns(page);
  expect(t['1\'-0"']).toBe(90);
  let d3 = (await marksOf(page)).find(m => m.id === 'd3');
  expect(d3.textFlip).toBe(true);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  d3 = (await marksOf(page)).find(m => m.id === 'd3');
  expect(d3.textFlip).toBeUndefined();
});

test('view dim: TICKS, LINES and ALL TOGETHER work as on the plan', async ({ page }) => {
  await openE2(page);
  const fig = await plateOf(page, 'd3');
  // The pointing lines are the first two strokes: their length at each size.
  const strokes = () => page.evaluate(() => {
    const m = drawing.elevationMarks.find(x => x.id === 'd3'), out = [];
    const P = CanvasRenderingContext2D.prototype, was = [P.moveTo, P.lineTo];
    const d = elevPx(m.la); let from = null;
    P.moveTo = function (x, y) { from = [x, y]; return was[0].call(this, x, y); };
    P.lineTo = function (x, y) { if (from && Math.abs(y - d.y) < 0.5 && Math.abs(from[1] - d.y) < 0.5 && Math.abs(x - d.x) < 12) out.push(Math.abs(x - from[0])); return was[1].call(this, x, y); };
    try { paint(); } finally { [P.moveTo, P.lineTo] = was; }
    return Math.max(...out);
  });
  const full = await strokes();
  await page.mouse.click(fig.x, fig.y);
  for (let i = 0; i < 4; i += 1) await page.locator('[data-dim-part="lineLen-1"]').first().click();
  expect(await strokes(), 'about half as long').toBeLessThan(full * 0.62);
  await page.locator('[data-dim-part="tickSize-1"]').first().click();
  let d3 = (await marksOf(page)).find(m => m.id === 'd3');
  expect([d3.tickSize, d3.lineLen, d3.textSize]).toEqual([0.875, 0.5, undefined]);
  await page.locator('[data-dim-part="all1"]').first().click();
  d3 = (await marksOf(page)).find(m => m.id === 'd3');
  expect([d3.tickSize, d3.lineLen, d3.textSize]).toEqual([1.25, 1.25, 1.25]);
});
