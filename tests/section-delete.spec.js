// DELETE A SECTION (jb, 15 Dec 2026): "in the layouts can you put little X
// top right just in the section ones, leave the other without"; "can we make
// it so a person can grab it and delete it too".
//
// - the X sits on section seats holding a section, and on no other seat;
// - pressing it (after the question) takes the section, the marks drawn on
//   it and this file's LAYOUT viewports of it; one UNDO brings all back;
// - a press on the cut line (or its bubble) on the plan picks the section,
//   and DELETE takes it the same way.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const REPRO = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-garage-house.draft'), 'utf8'));

const cut = (id, name, z) => ({
  id, name, elev: 0, levelId: null,
  startPt: { x: -20, z }, endPt: { x: 30, z }, dirVec: { x: 0, z: 1 },
});

async function openWith(page) {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, saved, sections }) => {
    saved.cuts = sections;
    saved.elevationMarks = [
      { id: 'mark-1', cut: 'S2', kind: 'note', at: { u: 1, e: 1 }, text: 'ON S2' },
      { id: 'mark-2', cut: 'S1', kind: 'note', at: { u: 1, e: 1 }, text: 'ON S1' },
    ];
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, saved: REPRO, sections: [cut(1, 'S1', 0), cut(2, 'S2', 3)] });
  await page.goto('/MODEL.html?mode=night&right=1');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(300);
}

const state = page => page.evaluate(() => ({
  cuts: (drawing.cuts || []).map(c => c.name),
  marks: (drawing.elevationMarks || []).map(m => m.cut),
  sectionViewports: (drawing.layout?.viewports || []).filter(v => v.kind === 'section').map(v => v.cutId),
}));

test('the X sits on the section seats only, deletes with its marks, and UNDO brings it back', async ({ page }) => {
  await openWith(page);
  // A LAYOUT viewport of S2 in this file, as LAYOUT saves one.
  await page.evaluate(() => {
    drawing.layout = { ...(drawing.layout || {}), viewports: [
      ...((drawing.layout && drawing.layout.viewports) || []),
      { id: 'vp-s2', kind: 'section', cutId: 2, pif: 48, sheet: 'A1', xIn: 5, yIn: 5 },
    ] };
  });
  const shown = await page.locator('.seat').evaluateAll(els => els
    .filter(el => { const x = el.querySelector('.seat-x'); return x && !x.hidden; })
    .map(el => el.dataset.seat));
  expect(shown).toEqual(['S1', 'S2']);

  let asked = '';
  await page.evaluate(() => { window.__asked = ''; window.confirm = q => { window.__asked = q; return true; }; });
  await page.locator('.seat[data-seat="S2"] .seat-x').click();
  asked = await page.evaluate(() => window.__asked);
  expect(asked).toContain('S2');
  expect(asked).toContain('1 thing drawn on it');
  expect(asked).toContain('1 LAYOUT viewport');
  expect(await state(page)).toEqual({ cuts: ['S1'], marks: ['S1'], sectionViewports: [] });
  // S1's seat is still a section, the spare + CUT seat still has no X.
  await page.waitForTimeout(200);
  const after = await page.locator('.seat').evaluateAll(els => els
    .filter(el => { const x = el.querySelector('.seat-x'); return x && !x.hidden; })
    .map(el => el.dataset.seat));
  expect(after).toEqual(['S1']);

  await page.keyboard.press('Control+z');
  const back = await state(page);
  expect(back.cuts).toEqual(['S1', 'S2']);
  expect(back.marks.sort()).toEqual(['S1', 'S2']);
  expect(back.sectionViewports).toEqual([2]);
});

test('saying no to the question keeps the section', async ({ page }) => {
  await openWith(page);
  await page.evaluate(() => { window.confirm = () => false; });
  await page.locator('.seat[data-seat="S1"] .seat-x').click();
  expect((await state(page)).cuts).toEqual(['S1', 'S2']);
});

test('a press on the cut line on the plan picks the section and DELETE takes it', async ({ page }) => {
  await openWith(page);
  const at = await page.evaluate(() => {
    const c = drawing.cuts.find(k => k.name === 'S2');
    const span = window.DraftCutMarks.cutLineSpan(drawing.walls || [],
      { x: c.startPt.x, y: 0, z: c.startPt.z }, { x: c.endPt.x, y: 0, z: c.endPt.z }, cutMarkGapFt());
    // The end bubble, just past the line's end.
    const p = toS(span.start), q = toS(span.end);
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + q.x + (q.x - p.x) / len * 10, y: r.top + q.y + (q.y - p.y) / len * 10 };
  });
  await page.mouse.click(at.x, at.y);
  expect(await page.evaluate(() => selection.map(e => e.type + ':' + (e.item.name || '')))).toEqual(['cut:S2']);
  await page.keyboard.press('Delete');
  expect((await state(page)).cuts).toEqual(['S1']);
  expect((await state(page)).marks).toEqual(['S1']);
  await page.keyboard.press('Control+z');
  expect((await state(page)).cuts).toEqual(['S1', 'S2']);
});

// SLIDE AND RENUMBER (jb, 15 Dec 2026): "allow me to grab and slide /
// reorder the SECTIONS - but leave everything else as is"; "renumber them
// when they are moved (the numbers aren't in order currently, but put them
// in order".
async function openThree(page) {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, saved }) => {
    // jb's rail: S2, S1, S3 -- out of order -- each with a note of its own.
    saved.cuts = [[1, 'S2', 0], [2, 'S1', 3], [3, 'S3', -3]].map(([id, name, z]) => ({
      id, name, elev: 0, levelId: null,
      startPt: { x: -20, z }, endPt: { x: 30, z }, dirVec: { x: 0, z: 1 } }));
    saved.elevationMarks = ['S2', 'S1', 'S3'].map((name, i) => ({
      id: `mark-${i + 1}`, cut: name, kind: 'note', at: { u: 1, e: 1 }, text: `NOTE ${i + 1}` }));
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, saved: REPRO });
  await page.goto('/MODEL.html?mode=night&right=1');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(300);
}
// Each cut by id: its name, and the text of the note filed under that name.
const named = page => page.evaluate(() => drawing.cuts.map(c => ({
  id: c.id, name: c.name,
  notes: (drawing.elevationMarks || []).filter(m => m.cut === c.name).map(m => m.text),
})));

test('a section seat slides onto another, and the sections renumber in order with their notes', async ({ page }) => {
  await openThree(page);
  // Only the section seats holding a section can be picked up.
  const draggable = await page.locator('.seat').evaluateAll(els => els.filter(el => el.draggable).map(el => el.dataset.seat));
  expect(draggable).toEqual(['S1', 'S2', 'S3']);
  // The third seat (id 3, S3) slid onto the first.
  await page.locator('.seat[data-seat="S3"]').dragTo(page.locator('.seat[data-seat="S1"]'));
  expect(await named(page)).toEqual([
    { id: 3, name: 'S1', notes: ['NOTE 3'] },
    { id: 1, name: 'S2', notes: ['NOTE 1'] },
    { id: 2, name: 'S3', notes: ['NOTE 2'] },
  ]);
  await page.waitForTimeout(200);
  const labels = await page.locator('.seat[data-section-slot]').evaluateAll(els => els.map(el => el.lastChild.textContent));
  expect(labels.every((l, i) => l.startsWith(`S${i + 1}`))).toBe(true);
  // ONE UNDO: order and names as they were.
  await page.keyboard.press('Control+z');
  expect(await named(page)).toEqual([
    { id: 1, name: 'S2', notes: ['NOTE 1'] },
    { id: 2, name: 'S1', notes: ['NOTE 2'] },
    { id: 3, name: 'S3', notes: ['NOTE 3'] },
  ]);
});

test('a deleted section closes the gap: the rest renumber with their notes', async ({ page }) => {
  await openThree(page);
  await page.evaluate(() => { window.confirm = () => true; });
  // The first seat holds id 1, called S2.
  await page.locator('.seat[data-seat="S1"] .seat-x').click();
  expect(await named(page)).toEqual([
    { id: 2, name: 'S1', notes: ['NOTE 2'] },
    { id: 3, name: 'S2', notes: ['NOTE 3'] },
  ]);
  await page.keyboard.press('Control+z');
  expect(await named(page)).toEqual([
    { id: 1, name: 'S2', notes: ['NOTE 1'] },
    { id: 2, name: 'S1', notes: ['NOTE 2'] },
    { id: 3, name: 'S3', notes: ['NOTE 3'] },
  ]);
});
