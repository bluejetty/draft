// WORDS ON A DIMENSION (jb, 13 Dec 2026): "can you make it so i can double
// click the dims and change what is say or add to it (i want to add HEEL
// after this dimension)".
//
// A double-click on a dimension's figure -- plan, elevation or section --
// opens a box with what it says now. Words around the figure keep the figure
// live (`text: '<> HEEL'`); words alone are fixed; blank is the measured
// figure again. A plain length on a plan dim still slides the window
// (tests/dim-set-to.spec.js). One UNDO takes the words off.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const P = (x, z) => ({ x, y: 0, z });
const W = (id, a, b) => ({ id, start: P(...a), end: P(...b), levelId: 3, view: 'plan',
  wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8 });
const D = (id, a, b) => ({ id, start: P(...a), end: P(...b), levelId: 3, view: 'plan',
  layer: 'A-DIMS-HAND', auto: false });
const drawing = extra => ({
  version: 1, board: 'drafting',
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
  ...extra,
});

async function open(page, f) {
  await h.openEditor(page, { drawing: f, bucket: BUCKET, url: '/MODEL.html', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  return h.planFrame(page);
}
async function saved(page) {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
}
// Every string the canvas wrote on the next paint.
const paintedTexts = page => page.evaluate(() => {
  const seen = [];
  const was = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (t, ...rest) { seen.push(String(t)); return was.call(this, t, ...rest); };
  try { paint(); } finally { CanvasRenderingContext2D.prototype.fillText = was; }
  return seen;
});
// The middle of the figure the painter put down for a plan dimension.
const planFigureSpot = (page, id) => page.evaluate(id => {
  const p = dimTextPlates.find(q => q.dimension.id === id);
  const r = document.getElementById('plan').getBoundingClientRect();
  return p ? [p.cx + r.left, p.cy + r.top] : null;
}, id);

test('formatters: <> is the figure; the figure typed back becomes <>; blank is the measured figure', async ({ page }) => {
  await open(page, drawing({}));
  const r = await page.evaluate(() => {
    const F = window.DraftFormatters;
    return [
      F.dimensionText('1\'-0"', '<> HEEL'), F.dimensionText('1\'-0"', ''), F.dimensionText('1\'-0"', 'VERIFY'),
      F.dimensionTemplate('1\'-0" HEEL', '1\'-0"'), F.dimensionTemplate('MIN. 1\'-0"', '1\'-0"'),
      F.dimensionTemplate('  ', '1\'-0"'), F.dimensionTemplate('1\'-0"', '1\'-0"'), F.dimensionTemplate('<>', 'x'),
      F.dimensionTemplate('HEEL', '1\'-0"'), F.dimensionTemplate('<> +/-', '1\'-0"'),
    ];
  });
  expect(r).toEqual(['1\'-0" HEEL', '1\'-0"', 'VERIFY', '<> HEEL', 'MIN. <>', '', '', '', 'HEEL', '<> +/-']);
});

test('plan: double-click the figure, add HEEL, it reads 7\'-0" HEEL and follows the length; UNDO takes it off', async ({ page }) => {
  await open(page, drawing({
    walls: [W('w', [-10, 0], [10, 0])],
    dimensions: [D(41, [-10, 3], [-3, 3])],
  }));
  const spot = await planFigureSpot(page, 41);
  expect(spot).not.toBeNull();
  await page.mouse.dblclick(...spot);
  const box = page.locator('[data-dim-figure-edit]');
  await expect(box).toBeVisible();
  await expect(box).toHaveValue('7\'-0"');
  // The caret waits at the end: typing adds on.
  await box.press('End');
  await page.keyboard.type(' HEEL');
  await box.press('Enter');
  await expect(box).toHaveCount(0);
  await expect(page.locator('#strip-message')).toContainText('7\'-0" HEEL');
  let d = await saved(page);
  expect(d.dimensions[0].text).toBe('<> HEEL');
  expect(await paintedTexts(page)).toContain('7\'-0" HEEL');
  // The figure is live: the dim's end moves, the words stay on.
  await page.evaluate(() => { drawing.dimensions[0].end.x = -2; paint(); });
  expect(await paintedTexts(page)).toContain('8\'-0" HEEL');
  await page.evaluate(() => { drawing.dimensions[0].end.x = -3; paint(); });

  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  d = await saved(page);
  expect(d.dimensions[0].text, 'UNDO took the words off').toBeUndefined();
  expect(await paintedTexts(page)).toContain('7\'-0"');
});

test('plan: words alone are fixed; clearing the box, or MEASURED FIGURE, puts the figure back', async ({ page }) => {
  await open(page, drawing({
    walls: [W('w', [-10, 0], [10, 0])],
    dimensions: [D(41, [-10, 3], [-3, 3])],
  }));
  const box = page.locator('[data-dim-figure-edit]');
  await page.mouse.dblclick(...await planFigureSpot(page, 41));
  await box.fill('VERIFY ON SITE');
  await box.press('Enter');
  let d = await saved(page);
  expect(d.dimensions[0].text).toBe('VERIFY ON SITE');
  expect(await paintedTexts(page)).toContain('VERIFY ON SITE');

  await page.mouse.dblclick(...await planFigureSpot(page, 41));
  await expect(box).toHaveValue('VERIFY ON SITE');
  await box.fill('');
  await box.press('Enter');
  d = await saved(page);
  expect(d.dimensions[0].text).toBeUndefined();

  // Words on, then OBJ / PROP's MEASURED FIGURE takes them off.
  await page.mouse.dblclick(...await planFigureSpot(page, 41));
  await box.press('End');
  await page.keyboard.type(' HEEL');
  await box.press('Enter');
  await page.locator('#objprop-tab').click();
  const off = page.locator('[data-dim-words-off]').first();
  await expect(off).toBeEnabled();
  await off.click();
  d = await saved(page);
  expect(d.dimensions[0].text).toBeUndefined();
});

test('the words survive a save/open round trip and a sheet painter reads them', async ({ page }) => {
  await open(page, drawing({
    walls: [W('w', [-10, 0], [10, 0])],
    dimensions: [{ ...D(41, [-10, 3], [-3, 3]), text: '<> HEEL' }],
  }));
  const d = await saved(page);
  expect(d.dimensions[0].text).toBe('<> HEEL');
  // The shared painter (MODEL, LAYOUT sheets, print, PDF and DXF all draw a
  // plan dimension through it) writes the words.
  const out = await page.evaluate(() => {
    const seen = [];
    const ctx = { save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {},
      setLineDash() {}, fillRect() {}, strokeRect() {}, translate() {}, rotate() {}, arc() {},
      measureText: t => ({ width: String(t).length * 6 }), fillText: t => seen.push(String(t)), strokeText() {} };
    const env = { label: v => window.DraftFormatters.formatDimension(v, 'imperial'),
      colors: { stroke: '#000', preview: '#000', selected: '#00f', selectedHalo: '#0ff', labelBack: '#fff' } };
    window.DraftRender2D.drawDimension2D(ctx, p => ({ x: p.x * 10, y: p.z * 10 }),
      { start: { x: 0, y: 0, z: 0 }, end: { x: 1, y: 0, z: 0 }, text: '<> HEEL' }, {}, env);
    return seen;
  });
  expect(out).toContain('1\'-0" HEEL');
});

const REPRO = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-modbilevel-roof-hood.draft'), 'utf8'));
const URL = '/MODEL.html?theme=rough&mode=day&pane=previews&right=1&level=7&lpane=drafting&left=1&view=cut%3AE2';
const MARKS = [
  { id: 'd3', cut: 'E2', kind: 'dim', a: { u: 28, e: 0 }, b: { u: 28, e: 1 }, la: { u: 30, e: 0 }, lb: { u: 30, e: 1 } },
];

test('elevation: double-click a dim number, add HEEL; the view and its saved mark say it; UNDO takes it off', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openModel(page, { webgl: false });
  const savedFile = JSON.parse(JSON.stringify(REPRO));
  savedFile.elevationMarks = MARKS;
  await page.evaluate(async ({ bucket, saved }) => {
    const f = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(f, bucket);
  }, { bucket: h.STORAGE_BUCKET, saved: savedFile });
  await page.goto(URL);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const spot = await page.evaluate(() => {
    const p = elevDimPlates.find(q => q.id === 'd3');
    const r = document.getElementById('plan').getBoundingClientRect();
    return p ? [p.x + p.w / 2 + r.left, p.y + p.h / 2 + r.top] : null;
  });
  expect(spot).not.toBeNull();
  await page.mouse.dblclick(...spot);
  const box = page.locator('[data-dim-figure-edit]');
  await expect(box).toBeVisible();
  await expect(box).toHaveValue('1\'-0"');
  await box.press('End');
  await page.keyboard.type(' HEEL');
  await box.press('Enter');
  await expect(box).toHaveCount(0);
  expect(await paintedTexts(page)).toContain('1\'-0" HEEL');
  await page.locator('#save').click();
  await h.waitForSaved(page);
  let marks = (await h.savedDrawing(page)).elevationMarks;
  expect(marks.find(m => m.id === 'd3').text).toBe('<> HEEL');
  // Nothing moved: a double-click is not a drag.
  expect(marks.find(m => m.id === 'd3').la).toEqual({ u: 30, e: 0 });

  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  marks = (await h.savedDrawing(page)).elevationMarks;
  expect(marks.find(m => m.id === 'd3').text).toBeUndefined();
});

test('AUTO DIMS: words typed on a piece ride through REGENERATE (spot and size reset, words kept)', async ({ page }) => {
  const V = (x, z) => ({ x, y: 0, z });
  const WW = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'center',
    baseHeight: 0, topHeight: 9, start: V(...a), end: V(...b) });
  await h.openEditor(page, { drawing: drawing({
    walls: [WW('n', [0, 0], [30, 0]), WW('e', [30, 0], [30, 20]), WW('s', [30, 20], [0, 20]), WW('w', [0, 20], [0, 0])],
  }), url: '/MODEL.html?level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.evaluate(() => { pressAutoDims(); paint(); });
  const before = await page.evaluate(() => {
    const ovr = dimensions().find(d => d.auto && d.layer === 'A-DIMS-OVR');
    ovr.text = '<> HEEL';
    ovr.textAt = { along: 2, off: 1 };
    paint();
    return { s: ovr.start, e: ovr.end };
  });
  await page.locator('[data-auto-dims-regen]').click();
  const after = await page.evaluate(({ s, e }) => {
    const same = p => q => Math.abs(p.x - q.x) < 0.01 && Math.abs(p.z - q.z) < 0.01;
    const d = dimensions().find(x => x.auto && same(s)(x.start) && same(e)(x.end));
    return d ? { text: d.text || null, textAt: d.textAt || null } : null;
  }, before);
  expect(after).toEqual({ text: '<> HEEL', textAt: null });
});

// jb, 28 Dec 2026: "if i change it directly on the plan, the text goes back to
// just what the dimension says (doesn't put the text i typed in)". He clicked
// away; the box kept its words on ENTER alone.
test('a section or elevation dim: words typed on the drawing are kept by a click away, and Esc still leaves them', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openModel(page, { webgl: false });
  const savedFile = JSON.parse(JSON.stringify(REPRO));
  savedFile.elevationMarks = MARKS;
  await page.evaluate(async ({ bucket, saved }) => {
    const f = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(f, bucket);
  }, { bucket: h.STORAGE_BUCKET, saved: savedFile });
  await page.goto(URL);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const spot = await page.evaluate(() => {
    const p = elevDimPlates.find(q => q.id === 'd3');
    const r = document.getElementById('plan').getBoundingClientRect();
    return p ? [p.x + p.w / 2 + r.left, p.y + p.h / 2 + r.top] : null;
  });
  expect(spot).not.toBeNull();
  await page.mouse.dblclick(...spot);
  const box = page.locator('[data-dim-figure-edit]');
  await box.press('End');
  await page.keyboard.type(' HEADROOM');
  const empty = await page.evaluate(() => { const r = document.getElementById('plan').getBoundingClientRect(); return [r.left + 520, r.top + 40]; });
  await page.mouse.click(...empty);
  await expect(box).toHaveCount(0);
  expect(await paintedTexts(page)).toContain('1\'-0" HEADROOM');
  expect(await page.evaluate(() => drawing.elevationMarks.find(m => m.id === 'd3').text)).toBe('<> HEADROOM');
  await page.mouse.dblclick(...spot);
  await expect(box).toHaveValue('1\'-0" HEADROOM');
  await page.keyboard.type(' NOPE');
  await box.press('Escape');
  await expect(box).toHaveCount(0);
  expect(await page.evaluate(() => drawing.elevationMarks.find(m => m.id === 'd3').text)).toBe('<> HEADROOM');
});

test('a plan dim: a click away keeps its words too, and an untouched box changes nothing', async ({ page }) => {
  await open(page, drawing({ dimensions: [D(41, [-10, 3], [-4, 3])] }));
  const box = page.locator('[data-dim-figure-edit]');
  const undos = () => page.evaluate(() => undoStack.length);
  const before = await undos();
  await page.mouse.dblclick(...await planFigureSpot(page, 41));
  await expect(box).toBeVisible();
  const away = await page.evaluate(() => { const r = document.getElementById('plan').getBoundingClientRect(); return [r.left + 520, r.bottom - 160]; });
  await page.mouse.click(...away);
  await expect(box).toHaveCount(0);
  expect(await undos(), 'nothing typed, nothing written').toBe(before);
  await page.mouse.dblclick(...await planFigureSpot(page, 41));
  await page.keyboard.type(' TYP.');
  await page.mouse.click(...away);
  expect(await page.evaluate(() => drawing.dimensions[0].text)).toBe('<> TYP.');
});
