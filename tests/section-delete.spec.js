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
