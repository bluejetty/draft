// A PLACED NOTE'S BOX IS SIZED BY HAND (jb, 21 Dec 2026: "can we make the
// annotation note boxes so i can adjust the size of the box after its
// placed"; he chose "Words re-wrap to the new width"). A picked note shows
// handles on its right side, bottom and bottom-right corner; the words wrap
// to the width (`wrapEm`), extra room inside is `boxHEm`; FIT TO WORDS on the
// NOTE panel drops both. One drag, one UNDO.
const { test, expect } = require('@playwright/test');

const BUCKET = 'model-drawing';
const MAIN_FL = 3;
const wall = (id, x0, z0, x1, z1) => ({
  id, levelId: MAIN_FL, view: 'plan', wallType: 'stud_2x6', refLine: 'center',
  baseHeight: 0, topHeight: 8, start: { x: x0, y: 0, z: z0 }, end: { x: x1, y: 0, z: z1 },
});
const BODY = 'BASEMENT SLAB TYP 3 IN CONC ON 6 MIL POLY VB';
const HOUSE = (note = {}) => ({
  format: 'draft-drawing', version: 1,
  levels: [
    { id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: MAIN_FL, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -10 },
  ],
  walls: [wall('w-n', -10, -8, 10, -8), wall('w-e', 10, -8, 10, 8), wall('w-s', 10, 8, -10, 8), wall('w-w', -10, 8, -10, -8)],
  floors: [], lines: [], dimensions: [], shapes: [], outlines: [], fenestrations: [], roomTags: [],
  notes: [{ id: 7, levelId: MAIN_FL, view: 'plan', anchor: { x: -6, z: -4 }, text: { x: -6, z: -4 },
    body: BODY, end: 'none', node: 'tl', outline: true, ...note }],
  board: 'drafting',
});

async function open(page, saved = HOUSE()) {
  await page.goto('/MODEL.dc.html');
  await page.waitForFunction(() => !!window.SharedFileStore, null, { timeout: 10000 });
  await page.evaluate(async ({ bucket, saved }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, saved });
  await page.goto(`/MODEL.html?mode=night&level=${MAIN_FL}`);
  await expect(page.locator('#readout')).toContainText('scale', { timeout: 10000 });
}
const stored = page => page.evaluate(async bucket => JSON.parse(await (await window.SharedFileStore.loadSharedFile(bucket)).text()), BUCKET);
async function save(page) {
  await page.locator('[data-model-save]').click();
  await expect(page.locator('[data-model-save]')).toHaveText(/saved/i, { timeout: 6000 });
  return stored(page);
}
// The canvas's page offset plus a screen point the page script measured.
async function handles(page) {
  return page.evaluate(() => {
    const r = document.getElementById('plan').getBoundingClientRect();
    const h = noteSizeHandles(notes()[0]);
    const at = q => ({ px: r.left + q.x, py: r.top + q.y });
    return { r: at(h.r), b: at(h.b), br: at(h.br), lines: h.box.lines.length, w: h.box.boxW, hgt: h.box.boxH };
  });
}
async function drag(page, from, dx, dy) {
  await page.mouse.move(from.px, from.py);
  await page.mouse.down();
  await page.mouse.move(from.px + dx / 2, from.py + dy / 2, { steps: 4 });
  await page.mouse.move(from.px + dx, from.py + dy, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(60);
}
async function pick(page) {
  const h = await handles(page);
  // The handles land on the plan itself, not a panel over it.
  for (const q of [h.r, h.b, h.br]) {
    expect(await page.evaluate(({ px, py }) => document.elementFromPoint(px, py)?.id, q)).toBe('plan');
  }
  // Just inside the box's left end, on the words.
  const r = await page.evaluate(() => { const b = noteBox(notes()[0]); return { x: b.left + 10, y: b.top + 8 }; });
  const box = await page.locator('#plan').boundingBox();
  await page.mouse.click(box.x + r.x, box.y + r.y);
  await page.waitForTimeout(60);
  return h;
}

test('dragging the right handle in wraps the words; the left edge stays; UNDO puts it back', async ({ page }) => {
  await open(page);
  const h = await pick(page);
  expect(h.lines).toBe(1);
  await drag(page, h.r, -h.w * 0.6, 0);
  const after = await handles(page);
  expect(after.lines, 'the words wrap onto more lines').toBeGreaterThan(2);
  expect(after.w).toBeLessThan(h.w * 0.5);
  let [n] = (await save(page)).notes;
  expect(n.wrapEm).toBeGreaterThan(1);
  expect(n.text.x, 'a top-left note keeps its corner').toBeCloseTo(-6, 2);
  expect(n.text.z).toBeCloseTo(-4, 2);
  expect(n.body, 'the words are untouched').toBe(BODY);
  await page.locator('[data-model-undo]').click();
  [n] = (await save(page)).notes;
  expect(n.wrapEm).toBeUndefined();
});

test('the bottom handle adds room under the words; FIT TO WORDS drops the size', async ({ page }) => {
  await open(page);
  const h = await pick(page);
  await drag(page, h.b, 0, 60);
  const after = await handles(page);
  expect(after.hgt).toBeGreaterThan(h.hgt + 40);
  expect((await save(page)).notes[0].boxHEm).toBeGreaterThan(0);
  // Dragged up past the words, the box stops at them.
  await drag(page, after.b, 0, -400);
  expect((await handles(page)).hgt).toBeCloseTo(h.hgt, 0);
  expect((await save(page)).notes[0].boxHEm).toBeUndefined();
  await drag(page, (await handles(page)).br, -h.w * 0.5, 40);
  await page.locator('#objprop-tab').click();
  const fit = page.locator('[data-note-fit]:visible').first();
  await expect(fit).toBeVisible();
  await fit.click();
  const [n] = (await save(page)).notes;
  expect(n.wrapEm).toBeUndefined();
  expect(n.boxHEm).toBeUndefined();
});

test('a centred note sized from its right side keeps its left edge', async ({ page }) => {
  await open(page, HOUSE({ node: 'c' }));
  const h = await pick(page);
  const left0 = await page.evaluate(() => noteBox(notes()[0]).left);
  await drag(page, h.r, -h.w * 0.5, 0);
  const left1 = await page.evaluate(() => noteBox(notes()[0]).left);
  expect(Math.abs(left1 - left0)).toBeLessThan(1.5);
});

test('a sized note saves and reopens wrapped', async ({ page }) => {
  await open(page, HOUSE({ wrapEm: 12, boxHEm: 8 }));
  const h = await handles(page);
  expect(h.lines).toBeGreaterThan(1);
  const n = (await save(page)).notes[0];
  expect(n.wrapEm).toBe(12);
  expect(n.boxHEm).toBe(8);
});

// THE SAME ON A SECTION OR ELEVATION: a boxed view note held by a press shows
// the handles, and the right one wraps its words.
async function openE2(page) {
  const fs = require('fs');
  const path = require('path');
  const h = require('./helpers');
  const repro = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-modbilevel-roof-hood.draft'), 'utf8'));
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, saved }) => {
    await window.SharedFileStore.saveSharedFile(new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: h.STORAGE_BUCKET, saved: repro });
  await page.goto('/MODEL.html?theme=rough&mode=day&pane=previews&right=1&level=7&lpane=drafting&left=1&view=cut%3AE2');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
// jb, 27 Dec 2026: the pointer's end is taken near it, not only on it.
test('a held note on E2 moves its pointer by the end, taken from 11 px off', async ({ page }) => {
  await openE2(page);
  const at = await page.evaluate(() => {
    const f = elevFrame;
    const u = f.uMin + (560 - f.x0) / f.pxPerFt, e = f.yTop - (300 - f.y0) / f.pxPerFt;
    drawing.elevationMarks = [{ id: 'n-tip', cut: 'E2', kind: 'note', at: { u, e }, text: 'SEE PLAN', body: 'SEE PLAN',
      node: 'tl', tip: { u: u - 80 / f.pxPerFt, e: e - 60 / f.pxPerFt } }];
    paint();
    const r = document.getElementById('plan').getBoundingClientRect();
    const p = elevNotePlates.find(q => q.id === 'n-tip');
    return { x: r.left + p.box.left + 10, y: r.top + p.box.top + 8, tip: { px: r.left + 480, py: r.top + 360 } };
  });
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(80);
  const read = () => page.evaluate(() => {
    const m = drawing.elevationMarks.find(x => x.id === 'n-tip'), p = elevPx(m.tip);
    return { at: { ...m.at }, tip: [Math.round(p.x), Math.round(p.y)] };
  });
  const before = await read();
  expect(before.tip).toEqual([480, 360]);
  await drag(page, { px: at.tip.px - 9, py: at.tip.py + 6 }, -60, 0);
  const after = await read();
  expect(after.at, 'the words stay').toEqual(before.at);
  expect(after.tip[0], 'the end went with the hand').toBeLessThan(440);
});

test('a boxed note on E2 sizes by its right handle', async ({ page }) => {
  await openE2(page);
  const at = await page.evaluate(body => {
    const f = elevFrame;
    // A spot left of the middle of the view, in its own feet.
    const u = f.uMin + (560 - f.x0) / f.pxPerFt, e = f.yTop - (300 - f.y0) / f.pxPerFt;
    drawing.elevationMarks = [...(drawing.elevationMarks || []),
      { id: 'n-size', cut: 'E2', kind: 'note', at: { u, e }, text: body, body, node: 'tl', outline: true, caps: true }];
    paint();
    const r = document.getElementById('plan').getBoundingClientRect();
    const p = elevNotePlates.find(q => q.id === 'n-size');
    return { x: r.left + p.box.left + 10, y: r.top + p.box.top + 8, w: p.box.boxW, lines: p.box.lines.length };
  }, BODY);
  expect(at.lines).toBe(1);
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(80);
  const handle = await page.evaluate(() => {
    const r = document.getElementById('plan').getBoundingClientRect();
    const hs = elevNoteSizeHandles();
    return hs && { px: r.left + hs.r.x, py: r.top + hs.r.y };
  });
  expect(handle, 'the held note shows its handles').toBeTruthy();
  await drag(page, handle, -at.w * 0.6, 0);
  const after = await page.evaluate(() => {
    const m = drawing.elevationMarks.find(x => x.id === 'n-size');
    return { wrapEm: m.wrapEm, lines: elevNotePlates.find(q => q.id === 'n-size').box.lines.length };
  });
  expect(after.wrapEm).toBeGreaterThan(1);
  expect(after.lines).toBeGreaterThan(1);
});
