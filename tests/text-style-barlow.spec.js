// TEXT: ROUGH / BARLOW (jb, 20 Dec 2026): "can we make that barlow font
// available so i can change the text on the entire plan too".
//
// One pick beside DIMS, kept on the file (`drawing.textStyle`). ROUGH (no
// key) letters the drawing in Barlow Condensed 600 as it always has; BARLOW
// letters every word that would have been Barlow Condensed in plain Barlow
// (plan-font.js wraps the canvas font setter). A note set to PLAIN keeps its
// own face; the ARCHICAD dims' Barlow is untouched either way.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const P = (x, z) => ({ x, y: 0, z });
const V = (x, z) => ({ x, y: 0, z });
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
  dimensions: [D(41, [0, -1], [13, -1]), D(42, [13, -1], [20, -1])],
  outlines: [], shapes: [], surfaceOpenings: [],
  notes: [
    { id: 'n-hand', levelId: 3, view: 'plan', anchor: V(4, 4), text: V(5, 5), body: 'HANDNOTE', end: 'none' },
    { id: 'n-plain', levelId: 3, view: 'plan', anchor: V(10, 8), text: V(11, 9), body: 'PLAINNOTE', end: 'none', font: 'plain' },
  ],
  stairs: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [],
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
// Each string the next paint letters, with the font the canvas really held.
const paintLog = page => page.evaluate(() => {
  const texts = [];
  const C = CanvasRenderingContext2D.prototype;
  const was = C.fillText;
  C.fillText = function (t, ...rest) { texts.push({ t: String(t), font: String(this.font) }); return was.call(this, t, ...rest); };
  try { paint(); } finally { C.fillText = was; }
  return texts;
});
const fontOf = (log, t) => (log.find(x => x.t === t) || {}).font;

test('rewrite: only Barlow Condensed changes, one step lighter', async ({ page }) => {
  await open(page, drawing({}));
  const out = await page.evaluate(() => {
    const r = window.DraftPlanFont.rewrite;
    return [
      r("600 12px 'Barlow Condensed', system-ui, sans-serif"),
      r('700 9px "Barlow Condensed", Arial, sans-serif'),
      r("12.5px 'Barlow Condensed', system-ui, sans-serif"),
      r('italic 600 10px "Barlow Condensed", sans-serif'),
      r('400 11px Arial, Helvetica, sans-serif'),
      r('12px "DM Mono", monospace'),
    ];
  });
  expect(out).toEqual([
    "500 12px 'Barlow', system-ui, sans-serif",
    "700 9px 'Barlow', Arial, sans-serif",
    "12.5px 'Barlow', system-ui, sans-serif",
    "italic 500 10px 'Barlow', sans-serif",
    '400 11px Arial, Helvetica, sans-serif',
    '12px "DM Mono", monospace',
  ]);
});

test('plan: TEXT pick letters the drawing in Barlow, keeps a PLAIN note, saves, and UNDO puts ROUGH back', async ({ page }) => {
  await open(page, drawing({}));
  const pick = page.locator('#text-style');
  await expect(pick).toHaveValue('rough');
  const rough = await paintLog(page);
  expect(fontOf(rough, 'HANDNOTE')).toMatch(/Barlow Condensed/);
  expect(fontOf(rough, '13\'-0"')).toMatch(/Barlow Condensed/);
  const plainBefore = fontOf(rough, 'PLAINNOTE');
  expect(plainBefore).toMatch(/Arial/);

  await pick.selectOption('barlow');
  const bar = await paintLog(page);
  // Nothing on the plan is lettered in the condensed face any more.
  expect(bar.length).toBeGreaterThan(2);
  expect(bar.filter(x => /Condensed/.test(x.font)).map(x => x.t)).toEqual([]);
  expect(fontOf(bar, 'HANDNOTE')).toMatch(/Barlow/);
  expect(fontOf(bar, '13\'-0"')).toMatch(/Barlow/);
  expect(fontOf(bar, 'PLAINNOTE')).toBe(plainBefore);

  const s = await saved(page);
  expect(s.textStyle).toBe('barlow');
  expect(s.dimStyle).toBeUndefined();

  await page.keyboard.press('Control+z');
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => drawing.textStyle)).toBeUndefined();
  await expect(pick).toHaveValue('rough');
  expect(fontOf(await paintLog(page), 'HANDNOTE')).toMatch(/Barlow Condensed/);
});

test('a file saved BARLOW opens BARLOW, and DIMS stays its own switch', async ({ page }) => {
  await open(page, drawing({ textStyle: 'barlow' }));
  await expect(page.locator('#text-style')).toHaveValue('barlow');
  await expect(page.locator('#dim-style')).toHaveValue('rough');
  const log = await paintLog(page);
  expect(fontOf(log, 'HANDNOTE')).not.toMatch(/Condensed/);
  // ROUGH dims, BARLOW text: the figures are still the ROUGH 13'-0".
  expect(log.map(x => x.t)).toContain('13\'-0"');
});

test('elevation text follows the switch', async ({ page }) => {
  const REPRO = JSON.parse(fs.readFileSync(
    path.join(__dirname, '..', 'proto', 'repro-modbilevel-roof-hood.draft'), 'utf8'));
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, s }) => {
    const f = new File([JSON.stringify(s)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(f, bucket);
  }, { bucket: h.STORAGE_BUCKET, s: REPRO });
  await page.goto('/MODEL.html?theme=rough&mode=day&pane=previews&right=1&level=7&lpane=drafting&left=1&view=cut%3AE2');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const before = await paintLog(page);
  expect(before.some(x => /Condensed/.test(x.font))).toBe(true);
  await expect(page.locator('#cut-text-style')).toHaveValue('rough');
  await page.locator('#cut-text-style').selectOption('barlow');
  const after = await paintLog(page);
  expect(after.length).toBeGreaterThan(0);
  expect(after.filter(x => /Condensed/.test(x.font)).map(x => x.t)).toEqual([]);
});

async function openLayout(page, saved) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('draft-test-storage-cleared')) return;
    sessionStorage.setItem('draft-test-storage-cleared', '1');
    indexedDB.deleteDatabase('pdf-img-mgr-shared');
    localStorage.clear();
  });
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.evaluate(async ({ bucket, saved }) => {
    const file = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(file, bucket);
  }, { bucket: BUCKET, saved });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
}

for (const style of ['rough', 'barlow']) {
  test(`LAYOUT letters its sheets by the file's TEXT pick (${style})`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await openLayout(page, drawing(style === 'barlow' ? { textStyle: 'barlow' } : {}));
    await page.waitForFunction(s => window.DraftPlanFont.current() === s, style, { timeout: 10000 });
    // A sheet repainted now letters by it: no condensed face while BARLOW.
    await page.evaluate(() => {
      window.__fonts = [];
      const C = CanvasRenderingContext2D.prototype, was = C.fillText;
      C.fillText = function (t, ...r) { window.__fonts.push(String(this.font)); return was.call(this, t, ...r); };
    });
    await page.setViewportSize({ width: 1300, height: 760 });   // the sheet repaints on a resize
    await page.waitForTimeout(800);
    const fonts = await page.evaluate(() => window.__fonts);
    expect(fonts.length).toBeGreaterThan(0);
    const condensed = fonts.filter(f => /Condensed/.test(f)).length;
    if (style === 'barlow') expect(condensed).toBe(0); else expect(condensed).toBeGreaterThan(0);
  });
}

// THE WORDS ON THE DIMS PICK (jb, 20 Dec 2026): "rename the ARCHICAD dims to
// FINE-SLASH and name the ROUGH one THICK-ARROW". The saved values are the
// same, so a file keeps its pick.
test('DIMS reads THICK-ARROW / FINE-SLASH, values unchanged', async ({ page }) => {
  await open(page, drawing({}));
  const opts = await page.locator('#dim-style option').evaluateAll(o => o.map(x => [x.value, x.textContent]));
  expect(opts).toEqual([['rough', 'DIMS: THICK-ARROW'], ['archicad', 'DIMS: FINE-SLASH']]);
});

// A NEW FILE STARTS FINE-SLASH AND BARLOW (jb, 20 Dec 2026: "make
// FINE-SLASH the default too" ... "and the TEXT make BARLOW the default
// too"); a file saved before with no pick still opens as it always looked.
test('NEW starts FINE-SLASH and BARLOW; an old file without a pick stays THICK-ARROW / ROUGH', async ({ page }) => {
  await open(page, drawing({}));
  await expect(page.locator('#dim-style')).toHaveValue('rough');
  await expect(page.locator('#text-style')).toHaveValue('rough');
  await page.locator('#file-new').click();
  const discard = page.locator('[data-guard-discard]');
  if (await discard.isVisible().catch(() => false)) await discard.click();
  await page.waitForFunction(() => drawing && (drawing.walls || []).length === 0, null, { timeout: 10000 });
  expect(await page.evaluate(() => [drawing.dimStyle, drawing.textStyle])).toEqual(['archicad', 'barlow']);
  expect(await page.evaluate(() => window.DraftPlanFont.current())).toBe('barlow');
});
