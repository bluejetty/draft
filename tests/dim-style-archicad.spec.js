// DIM STYLE ROUGH / ARCHICAD (jb, 19-20 Dec 2026): "leave the original rough
// drafter dimensions as they are, but also make it so they can switch ALL the
// dimension styles at once, and the line and ticks could be matched to look
// like these ones" (his ArchiCAD Goettler sheet, project files
// archicad-dim-style/).
//
// One pick beside SCALE, kept on the file (`drawing.dimStyle`). ROUGH (no
// key) paints the old filled arrowheads; ARCHICAD paints thin grey lines,
// black 45-degree slashes, plain Barlow figures above the line, and whole
// feet short (13', but 6'-8 1/2"). Elevation and section dims follow it too.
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
  walls: [W(1, [0, 0], [20, 0]), W(2, [20, 0], [20, 14]), W(3, [20, 14], [0, 14]), W(4, [0, 14], [0, 0])],
  lines: [], floors: [], roofs: [], fenestrations: [],
  dimensions: [D(41, [0, -1], [13, -1]), D(42, [13, -1], [20, -1]), D(43, [0, 15], [6 + 8.5 / 12, 15])],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
  ...extra,
});

async function open(page, f) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: f, bucket: BUCKET, url: '/MODEL.html', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
}
async function saved(page) {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
}
// What the next paint wrote and filled: each string with its font, and the
// count of closed triangle fills (the ROUGH arrowheads).
const paintLog = page => page.evaluate(() => {
  const texts = [];
  let fills = 0;
  const C = CanvasRenderingContext2D.prototype;
  const wasText = C.fillText, wasFill = C.fill;
  C.fillText = function (t, ...rest) { texts.push({ t: String(t), font: String(this.font) }); return wasText.call(this, t, ...rest); };
  C.fill = function (...a) { fills++; return wasFill.apply(this, a); };
  try { paint(); } finally { C.fillText = wasText; C.fill = wasFill; }
  return { texts, fills };
});

test('formatter: ARCHICAD shortens whole feet only', async ({ page }) => {
  await open(page, drawing({}));
  const out = await page.evaluate(() => {
    const f = window.DraftRender2D.archicadFigure2D;
    return [f('13\'-0"'), f('6\'-8"'), f('6\'-8 1/2"'), f('46\'-0" HEEL'), f('3 1/2"'), f('10\'-0 1/4"'), f('915')];
  });
  expect(out).toEqual(['13\'', '6\'-8"', '6\'-8 1/2"', '46\' HEEL', '3 1/2"', '10\'-0 1/4"', '915']);
});

test('plan: DIMS pick switches every dim to ARCHICAD, saves, and UNDO puts ROUGH back', async ({ page }) => {
  await open(page, drawing({}));
  const pick = page.locator('#dim-style');
  await expect(pick).toHaveValue('rough');
  const rough = await paintLog(page);
  const roughTexts = rough.texts.map(x => x.t);
  expect(roughTexts).toContain('13\'-0"');
  expect(roughTexts).toContain('7\'-0"');
  expect(roughTexts).toContain('6\'-8 1/2"');

  await pick.selectOption('archicad');
  const arch = await paintLog(page);
  const archTexts = arch.texts.map(x => x.t);
  expect(archTexts).toContain('13\'');
  expect(archTexts).toContain('7\'');
  expect(archTexts).toContain('6\'-8 1/2"');
  expect(archTexts).not.toContain('13\'-0"');
  // Plain Barlow, not the 600 condensed.
  const f13 = arch.texts.find(x => x.t === '13\'').font;
  expect(f13).not.toMatch(/600/);
  expect(f13).not.toMatch(/Condensed/);
  // Six arrowheads fewer (three dims, two each), slashes are strokes.
  expect(rough.fills - arch.fills).toBe(6);

  const s = await saved(page);
  expect(s.dimStyle).toBe('archicad');

  await page.keyboard.press('Control+z');
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => drawing.dimStyle)).toBeUndefined();
  expect((await paintLog(page)).texts.map(x => x.t)).toContain('13\'-0"');
});

test('a file saved ARCHICAD opens ARCHICAD', async ({ page }) => {
  await open(page, drawing({ dimStyle: 'archicad' }));
  await expect(page.locator('#dim-style')).toHaveValue('archicad');
  expect((await paintLog(page)).texts.map(x => x.t)).toContain('13\'');
});

test('elevation dims follow the switch', async ({ page }) => {
  const REPRO = JSON.parse(fs.readFileSync(
    path.join(__dirname, '..', 'proto', 'repro-modbilevel-roof-hood.draft'), 'utf8'));
  const marks = [{ id: 'd3', cut: 'E2', kind: 'dim', a: { u: 28, e: 0 }, b: { u: 28, e: 10 }, la: { u: 30, e: 0 }, lb: { u: 30, e: 10 } }];
  const open2 = async style => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await h.openModel(page, { webgl: false });
    const s = JSON.parse(JSON.stringify(REPRO));
    s.elevationMarks = marks;
    if (style) s.dimStyle = style; else delete s.dimStyle;
    await page.evaluate(async ({ bucket, s }) => {
      const f = new File([JSON.stringify(s)], 'model-drawing.json', { type: 'application/json' });
      await window.SharedFileStore.saveSharedFile(f, bucket);
    }, { bucket: h.STORAGE_BUCKET, s });
    await page.goto('/MODEL.html?theme=rough&mode=day&pane=previews&right=1&level=7&lpane=drafting&left=1&view=cut%3AE2');
    await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  };
  await open2(null);
  expect((await paintLog(page)).texts.map(x => x.t)).toContain('10\'-0"');
  await expect(page.locator('#cut-dim-style')).toHaveValue('rough');
  await page.locator('#cut-dim-style').selectOption('archicad');
  const log = await paintLog(page);
  const ten = log.texts.find(x => x.t === '10\'');
  expect(ten).toBeTruthy();
  expect(ten.font).not.toMatch(/Condensed/);
});
