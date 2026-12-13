// SLIDING A DIMENSION ROW ON AN ELEVATION OR SECTION.
//
// jb, 12 Dec 2026: "can we allow to MOVE the dims on the elevations/sections".
// A dimension held with SELECT drags its whole row -- every piece of the
// string on the same line -- square to the line, in 3" steps, as a plan's
// dimension row does. What it measures (a, b) stays; one UNDO puts it back.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const REPRO = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-modbilevel-roof-hood.draft'), 'utf8'));
const URL = '/MODEL.html?theme=rough&mode=day&pane=previews&right=1&level=7&lpane=drafting&left=1&view=cut%3AE2';

// A VERT string of two pieces standing at u = 12, and one more apart at u = 30.
const MARKS = [
  { id: 'd1', cut: 'E2', kind: 'dim', a: { u: 10, e: 0 }, b: { u: 10, e: 4 }, la: { u: 12, e: 0 }, lb: { u: 12, e: 4 } },
  { id: 'd2', cut: 'E2', kind: 'dim', a: { u: 10, e: 4 }, b: { u: 10, e: 8 }, la: { u: 12, e: 4 }, lb: { u: 12, e: 8 } },
  { id: 'd3', cut: 'E2', kind: 'dim', a: { u: 28, e: 0 }, b: { u: 28, e: 8 }, la: { u: 30, e: 0 }, lb: { u: 30, e: 8 } },
];

async function openE2(page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openModel(page, { webgl: false });
  const saved = JSON.parse(JSON.stringify(REPRO));
  saved.elevationMarks = MARKS;
  await page.evaluate(async ({ bucket, saved }) => {
    const f = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(f, bucket);
  }, { bucket: h.STORAGE_BUCKET, saved });
  await page.goto(URL);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
// A point in the view's feet, on the page.
const onPage = (page, p) => page.evaluate(p => {
  const r = document.getElementById('plan').getBoundingClientRect();
  const s = elevPx(p);
  return { x: s.x + r.left, y: s.y + r.top, pxPerFt: elevFrame.pxPerFt };
}, p);
const marksOf = async page => (await h.savedDrawing(page))?.elevationMarks || [];

test('a held dimension drags its whole row square to the line, 3" steps; UNDO puts it back', async ({ page }) => {
  await openE2(page);
  const at = await onPage(page, { u: 12, e: 2 });
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 20, at.y + 30, { steps: 4 });
  await page.mouse.move(at.x + 3 * at.pxPerFt, at.y + 40, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#strip-message')).toContainText(/row moved/i);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const byId = Object.fromEntries((await marksOf(page)).map(m => [m.id, m]));
  // Out 3'-0" (to the right), never along itself: the e's are the same.
  for (const id of ['d1', 'd2']) {
    const m = byId[id], was = MARKS.find(x => x.id === id);
    expect(m.la.u).toBeCloseTo(15, 3);
    expect(m.lb.u).toBeCloseTo(15, 3);
    expect(m.la.e).toBeCloseTo(was.la.e, 6);
    expect(m.lb.e).toBeCloseTo(was.lb.e, 6);
    expect(m.a).toEqual(was.a);
    expect(m.b).toEqual(was.b);
  }
  // The other string is not in the row.
  expect(byId.d3.la).toEqual(MARKS[2].la);
  // ONE UNDO, the whole row back.
  await page.keyboard.press('Control+z');
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const back = Object.fromEntries((await marksOf(page)).map(m => [m.id, m]));
  expect(back.d1.la.u).toBeCloseTo(12, 6);
  expect(back.d2.lb.u).toBeCloseTo(12, 6);
});

test('a click on a dimension only holds it: nothing moves', async ({ page }) => {
  await openE2(page);
  const at = await onPage(page, { u: 30, e: 4 });
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('#strip-message')).toContainText(/Dimension held/i);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const d3 = (await marksOf(page)).find(m => m.id === 'd3');
  expect(d3.la).toEqual(MARKS[2].la);
  expect(d3.lb).toEqual(MARKS[2].lb);
});
