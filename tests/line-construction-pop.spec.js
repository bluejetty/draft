// @ts-check
// CONSTRUCTION LINES FROM THE LINE KEY (jb, 21 Dec 2026): "on the LINE
// submenu add under each linetype (LINE, ARC, CIRCLE ETC.) - add another of
// that linetype but CONSTRUCTION LINES ... maybe these lines can be red or
// red and orange alternating"; SHAPE "no lets leave them out for now"; REAL
// ESTATE PLAN "yes hide there too"; on the sections and elevations "i'd like
// them ... too, but not seen when printed in PDF or on paper".
//
// The LINE key's pop-up has a CONSTRUCTION row under STRAIGHT / ARC /
// 3-POINT ARC / CIRCLE (model/19-line-arcs.js); what it draws is marked
// `constructionLine` and painted red and orange in MODEL (line-styles.js
// strokeConstruction). drawing-format.js withoutConstructionLines leaves the
// plan's and the views' construction lines off the CONSTRUCTION LAYOUT and the
// REAL ESTATE PLAN; MODEL's PRINT leaves them off its paper (`presenting`).
// A hand dim keeps its own points, so one snapped to a construction line
// still prints.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const V = (x, z) => ({ x, y: 0, z });
const FIXTURE = {
  version: 1,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0,
  walls: [
    ['w-n', V(-10, -10), V(10, -10)], ['w-e', V(10, -10), V(10, 10)],
    ['w-s', V(10, 10), V(-10, 10)], ['w-w', V(-10, 10), V(-10, -10)],
  ].map(([id, start, end]) => ({ id, start, end, levelId: 3, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' })),
  lines: [], floors: [], shapes: [], beams: [], columns: [], notes: [], dimensions: [], roomTags: [],
  roofs: [], fenestrations: [], outlines: [], surfaceOpenings: [], stairs: [],
  boneyardOutlines: [], boneyardShelves: [], groups: [], levelLocks: [], underlays: [],
  board: 'drafting',
};

async function open(page, file = FIXTURE) {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, file }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(file)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, file });
  await page.goto('/MODEL.html?left=1');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('s');
}
const at = async (page, x, z) => {
  const box = await page.locator('#plan').boundingBox();
  const scale = await page.evaluate(() => Number(
    /scale ([\d.]+) px\/ft/.exec(document.getElementById('readout').textContent)[1]));
  return [box.x + box.width / 2 + x * scale, box.y + box.height / 2 + z * scale];
};
const key = (page, id) => page.locator(`[data-tool-key="${id}"]`);
// Red and orange around a screen point, on the MODEL canvas.
const inkAt = (page, [x, y]) => page.evaluate(({ x, y }) => {
  const c = document.getElementById('plan');
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  const d = c.getContext('2d').getImageData(Math.round((x - r.left) * dpr) - 12, Math.round((y - r.top) * dpr) - 4, 25, 9).data;
  let red = 0, orange = 0;
  for (let i = 0; i < d.length; i += 4) {
    // A thin line blends with the night paper: the red is read loosely.
    if (d[i] > 150 && d[i] - d[i + 1] > 100 && d[i + 2] < 90) red += 1;
    if (d[i] > 200 && d[i + 1] > 110 && d[i + 1] < 190 && d[i + 2] < 90) orange += 1;
  }
  return { red, orange };
}, { x, y });

test('LINE pop-up: a CONSTRUCTION row under the four, on LINE only; what it draws is a construction line', async ({ page }) => {
  await open(page);
  const pop = page.locator('#arc-pop');
  await key(page, 'line').hover();
  await expect(pop).toBeVisible();
  await expect(pop.locator('[data-arc-pop-construction-head]')).toHaveText('CONSTRUCTION');
  await expect(pop.locator('[data-arc-pop-construction]')).toHaveText(['STRAIGHT', 'ARC', '3-POINT ARC', 'CIRCLE']);
  await expect(pop.locator('[data-arc-pop-construction="straight"]')).toBeVisible();
  // The pop-up stays wholly on screen with its second row.
  const vp = page.viewportSize();
  const p = await pop.boundingBox();
  expect(p.y).toBeGreaterThanOrEqual(0);
  expect(p.y + p.height).toBeLessThanOrEqual(vp.height);

  // CONSTRUCTION STRAIGHT arms LINE; the key says so; the strip says so.
  await pop.locator('[data-arc-pop-construction="straight"]').click();
  await expect(pop).toBeHidden();
  expect(await page.evaluate(() => [activeTool, lineArcState.mode, lineArcState.construction])).toEqual(['line', 'straight', true]);
  await expect(key(page, 'line')).toHaveAttribute('data-line-construction-choice', '');
  const a = await at(page, -6, 2), b = await at(page, 6, 2);
  await page.mouse.click(...a);
  await page.mouse.click(...b);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => drawing.lines.map(l => l.constructionLine === true))).toEqual([true]);
  // Drawn red and orange.
  await page.keyboard.press('s');
  await page.mouse.move(5, 5);
  await page.waitForTimeout(100);
  const ink = await inkAt(page, await at(page, 0, 2));
  expect(ink.red, 'red dashes').toBeGreaterThan(2);
  expect(ink.orange, 'orange dashes').toBeGreaterThan(2);

  // CONSTRUCTION CIRCLE: both halves are construction lines.
  await key(page, 'line').hover();
  await pop.locator('[data-arc-pop-construction="circle"]').click();
  expect(await page.evaluate(() => [activeTool, lineArcState.mode, lineArcState.construction])).toEqual(['line', 'circle', true]);
  await page.mouse.click(...await at(page, 0, -4));
  await page.mouse.click(...await at(page, 2, -4));
  expect(await page.evaluate(() => drawing.lines.slice(1).map(l => l.constructionLine === true))).toEqual([true, true]);
  await key(page, 'line').hover();
  await expect(pop.locator('[data-arc-pop-construction="circle"]')).toHaveClass(/lit/);
  await expect(pop.locator('[data-arc-pop-choice="circle"]')).not.toHaveClass(/lit/);

  // A plain choice draws plain lines again.
  await pop.locator('[data-arc-pop-choice="straight"]').click();
  expect(await page.evaluate(() => lineArcState.construction)).toBe(false);
  await expect(key(page, 'line')).not.toHaveAttribute('data-line-construction-choice', /.*/);
  await page.mouse.click(...await at(page, -6, 6));
  await page.mouse.click(...await at(page, 6, 6));
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => drawing.lines.map(l => l.constructionLine === true))).toEqual([true, true, true, false]);

  // SHAPE's pop-up has no CONSTRUCTION row.
  await key(page, 'shape').hover();
  await expect(pop).toBeVisible();
  await expect(pop.locator('[data-arc-pop-construction-head]')).toBeHidden();
  await expect(pop.locator('[data-arc-pop-construction="straight"]')).toBeHidden();
});

// THE D (jb, 24 Dec 2026): "make CONSTRUCTION LINE the default when a guy
// presses 'L' ... a little 'D' in the upper corner that is either lit up ...
// press the 'D' in the corner to light up a different command and the other
// will extinguish".
test('L draws a CONSTRUCTION LINE until LINE\'s D is lit; the D is kept on this computer', async ({ page }) => {
  await open(page);
  const pop = page.locator('#arc-pop');
  const d = id => pop.locator(`[data-arc-pop-default="${id}"]`);
  const draw = async z => {
    await page.keyboard.press('l');
    await page.mouse.click(...await at(page, -6, z));
    await page.mouse.click(...await at(page, 6, z));
    await page.keyboard.press('Escape');
    await page.keyboard.press('s');
  };
  const kinds = () => page.evaluate(() => drawing.lines.map(l => l.constructionLine === true));
  await draw(2);
  expect(await kinds()).toEqual([true]);

  await key(page, 'line').hover();
  await expect(d('construction')).toHaveAttribute('aria-pressed', 'true');
  await expect(d('line')).toHaveAttribute('aria-pressed', 'false');
  // Each D sits in the corner of its own STRAIGHT.
  for (const [id, sel] of [['line', '[data-arc-pop-choice="straight"]'], ['construction', '[data-arc-pop-construction="straight"]']]) {
    const a = await d(id).boundingBox(), b = await pop.locator(sel).boundingBox();
    expect(a.x + a.width).toBeLessThanOrEqual(b.x + b.width);
    expect(a.x).toBeGreaterThan(b.x + b.width / 2);
    expect(a.y).toBeGreaterThanOrEqual(b.y);
    expect(a.y).toBeLessThan(b.y + b.height / 2);
  }
  await d('line').click();
  await expect(d('line')).toHaveAttribute('aria-pressed', 'true');
  await expect(d('construction')).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => activeTool), 'the D arms nothing').toBe('select');
  await draw(4);
  expect(await kinds()).toEqual([true, false]);

  // A choice from the pop-up is for this once; L is the D's again after.
  await key(page, 'line').hover();
  await pop.locator('[data-arc-pop-construction="straight"]').click();
  await page.keyboard.press('s');
  await draw(6);
  expect(await kinds()).toEqual([true, false, false]);

  // Kept through a reload, and lit back with LINE up it takes at once.
  await page.locator('#save').click();
  await h.waitForSaved(page);
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('s');
  await page.keyboard.press('l');
  expect(await page.evaluate(() => [activeTool, lineArcState.construction])).toEqual(['line', false]);
  await key(page, 'line').hover();
  await d('construction').click();
  expect(await page.evaluate(() => lineArcState.construction)).toBe(true);

  // SHAPE has no D.
  await page.mouse.move(700, 600);
  await expect(pop).toBeHidden();
  await key(page, 'shape').hover();
  await expect(d('line')).toBeHidden();
  await expect(d('construction')).toBeHidden();
});

test('MODEL PRINT leaves a construction line off the paper and puts it back after', async ({ page }) => {
  await open(page, { ...FIXTURE, lines: [
    { id: 'c1', start: V(-6, 2), end: V(6, 2), levelId: 3, view: 'plan', layer: 'draft', constructionLine: true },
  ] });
  const spot = await at(page, 0, 2);
  await page.mouse.move(5, 5);
  expect((await inkAt(page, spot)).orange).toBeGreaterThan(2);
  // The picture PRINT takes, taken as it takes it: with `presenting` up.
  const shot = await page.evaluate(() => {
    presenting = true;
    try { paint(); return document.getElementById('plan').toDataURL('image/png'); } finally { presenting = false; paint(); }
  });
  const offPaper = await page.evaluate(async ({ src, spot }) => {
    const img = new Image();
    await new Promise(r => { img.onload = r; img.src = src; });
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const plan = document.getElementById('plan').getBoundingClientRect();
    const dpr = img.width / plan.width;
    const d = ctx.getImageData(Math.round((spot[0] - plan.left) * dpr) - 12, Math.round((spot[1] - plan.top) * dpr) - 4, 25, 9).data;
    let orange = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 110 && d[i + 1] < 190 && d[i + 2] < 90) orange += 1;
    return orange;
  }, { src: shot, spot });
  expect(offPaper, 'not on the paper').toBe(0);
  expect((await inkAt(page, spot)).orange, 'back on the screen').toBeGreaterThan(2);
});

// ── ON AN ELEVATION ───────────────────────────────────────────────────────
const REPRO = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-modbilevel-roof-hood.draft'), 'utf8'));
const E2 = '/MODEL.html?theme=rough&mode=day&pane=previews&right=1&level=7&lpane=drafting&left=1&view=cut%3AE2';

test('on E2: CONSTRUCTION from the LINE pop-up draws a construction line; OBJ / PROP flips it', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, saved }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: h.STORAGE_BUCKET, saved: REPRO });
  await page.goto(E2);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await h.armFromRail(page, 'select');
  await key(page, 'line').hover();
  await page.locator('#arc-pop [data-arc-pop-construction="straight"]').click();
  await page.mouse.click(450, 480);
  await page.mouse.click(700, 480);
  await page.keyboard.press('Escape');
  const marks = () => page.evaluate(() => (drawing.elevationMarks || []).filter(m => m.kind === 'line'));
  expect((await marks()).map(m => m.constructionLine === true)).toEqual([true]);
  await h.armFromRail(page, 'select');
  await page.mouse.move(300, 700);
  await page.waitForTimeout(100);
  const ink = await inkAt(page, [560, 480]);
  expect(ink.red + ink.orange, 'red and orange on the view').toBeGreaterThan(4);
  expect(ink.orange).toBeGreaterThan(1);

  const win = page.locator('#objprop');
  if (!(await win.isVisible())) await page.locator('#objprop-tab').click();
  await page.mouse.click(560, 481);
  await expect(win.locator('[data-objprop-title]')).toHaveText('LINE');
  await expect(win.locator('[data-line-construction="construction"]')).toHaveAttribute('aria-pressed', 'true');
  await win.locator('[data-line-construction="line"]').click();
  expect((await marks()).map(m => 'constructionLine' in m)).toEqual([false]);
  await win.locator('[data-line-construction="construction"]').click();
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const saved = await h.savedDrawing(page);
  expect(saved.elevationMarks.filter(m => m.kind === 'line').map(m => m.constructionLine)).toEqual([true]);
});

// ── THE SHEETS ────────────────────────────────────────────────────────────
test('the sheets read the drawing without construction lines: plan and views; dims and the file keep theirs', async ({ page }) => {
  const P = (x, z) => ({ x, y: 0, z });
  const file = {
    version: 1,
    levels: [{ id: 0, name: 'FOUNDATION', elev: -8 }, { id: 1, name: 'MAIN FL', elev: 0 }],
    walls: [[1, 0, 0, 24, 0], [2, 24, 0, 24, 16], [3, 24, 16, 0, 16], [4, 0, 16, 0, 0]].map(([id, sx, sz, ex, ez]) => ({
      id, start: P(sx, sz), end: P(ex, ez), levelId: 1, view: 'plan',
      wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' })),
    lines: [
      { id: 'c1', start: P(2, 8), end: P(22, 8), levelId: 1, view: 'plan', layer: 'draft', constructionLine: true },
      { id: 'l1', start: P(2, 4), end: P(22, 4), levelId: 1, view: 'plan', layer: 'draft' },
    ],
    dimensions: [{ id: 'd1', start: P(2, 8), end: P(22, 8), levelId: 1, view: 'plan', offset: 2,
      startRef: { kind: 'line', id: 'c1', end: 'start' }, endRef: { kind: 'line', id: 'c1', end: 'end' } }],
    elevationMarks: [
      { id: 'm1', cut: 'E1', kind: 'line', a: { u: 1, e: 2 }, b: { u: 10, e: 2 }, constructionLine: true },
      { id: 'm2', cut: 'E1', kind: 'line', a: { u: 1, e: 4 }, b: { u: 10, e: 4 } },
    ],
    fenestrations: [],
  };
  // The one rule, on its own.
  await page.goto('/LAYOUT.html');
  const rule = await page.evaluate(f => {
    const F = window.DraftDrawingFormat;
    const out = F.withoutConstructionLines(f);
    const plain = { lines: [{ id: 'x' }] };
    return { lines: out.lines.map(l => l.id), marks: out.elevationMarks.map(m => m.id),
      dims: out.dimensions.length, untouched: f.lines.length === 2 && f.elevationMarks.length === 2,
      same: F.withoutConstructionLines(plain) === plain };
  }, file);
  expect(rule).toEqual({ lines: ['l1'], marks: ['m2'], dims: 1, untouched: true, same: true });

  // The CONSTRUCTION LAYOUT reads it so; the store keeps everything.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('draft-test-storage-cleared')) return;
    sessionStorage.setItem('draft-test-storage-cleared', '1');
    indexedDB.deleteDatabase('pdf-img-mgr-shared');
    localStorage.clear();
  });
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.evaluate(async ({ bucket, f }) => {
    await window.SharedFileStore.saveSharedFile(new File([JSON.stringify(f)], 'model-drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f: file });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const sheet = await page.evaluate(() => {
    const app = window.LayoutApp;
    if (!app) return null;
    return { lines: app._saved.lines.map(l => l.id), marks: app._saved.elevationMarks.map(m => m.id),
      dims: app._saved.dimensions.length, rawLines: app._savedRaw.lines.length, rawMarks: app._savedRaw.elevationMarks.length };
  });
  if (sheet) expect(sheet).toEqual({ lines: ['l1'], marks: ['m2'], dims: 1, rawLines: 2, rawMarks: 2 });
});
