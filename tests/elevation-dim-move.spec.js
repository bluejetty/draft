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
  const at = await onPage(page, { u: 12, e: 0.6 }); // on the line, clear of its number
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
  const at = await onPage(page, { u: 30, e: 1.5 });
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('#strip-message')).toContainText(/Dimension held — drag it to slide/i);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const d3 = (await marksOf(page)).find(m => m.id === 'd3');
  expect(d3.la).toEqual(MARKS[2].la);
  expect(d3.lb).toEqual(MARKS[2].lb);
});

// jb, 12 Dec 2026: "i meant able to move the NUMBER for the dimension (the
// 1 1/2" sill dimension gets covered by the other dimension i want to move it
// over". A press on a figure drags that one number alone; the line and the
// row stay; TEXT BACK and UNDO put it back.
const figureOf = (page, id) => page.evaluate(id => {
  const r = document.getElementById('plan').getBoundingClientRect();
  const p = elevDimPlates.find(q => q.id === id);
  return p ? { x: r.left + p.x + p.w / 2, y: r.top + p.y + p.h / 2, pxPerFt: elevFrame.pxPerFt } : null;
}, id);

test('a dimension\'s number drags alone, saved; the line stays; TEXT BACK and UNDO put it back', async ({ page }) => {
  await openE2(page);
  const fig = await figureOf(page, 'd1');
  expect(fig).toBeTruthy();
  await page.mouse.move(fig.x, fig.y);
  await page.mouse.down();
  await page.mouse.move(fig.x - 10, fig.y, { steps: 3 });
  await page.mouse.move(fig.x - 2 * fig.pxPerFt, fig.y, { steps: 3 });
  await page.mouse.up();
  await expect(page.locator('#strip-message')).toContainText(/number moved/i);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  let byId = Object.fromEntries((await marksOf(page)).map(m => [m.id, m]));
  // A VERT dim (la below lb): left on the screen is square to the line.
  expect(byId.d1.textAt).toBeTruthy();
  expect(Math.abs(byId.d1.textAt.off)).toBeCloseTo(2, 1);
  expect(Math.abs(byId.d1.textAt.along)).toBeLessThan(0.1);
  expect(byId.d1.la).toEqual(MARKS[0].la);
  expect(byId.d1.lb).toEqual(MARKS[0].lb);
  expect(byId.d2.textAt).toBeUndefined();
  // The figure is drawn where it was left.
  const moved = await figureOf(page, 'd1');
  expect(Math.abs(moved.x - (fig.x - 2 * fig.pxPerFt))).toBeLessThan(3);
  // UNDO back to its line, then again and TEXT BACK.
  await page.keyboard.press('Control+z');
  await page.locator('#save').click();
  await h.waitForSaved(page);
  byId = Object.fromEntries((await marksOf(page)).map(m => [m.id, m]));
  expect(byId.d1.textAt).toBeUndefined();
});

test('TEXT BACK in OBJ / PROP puts a moved number on its line', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const saved = JSON.parse(JSON.stringify(REPRO));
  saved.elevationMarks = [{ ...MARKS[2], textAt: { along: 0, off: 3 } }];
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, saved }) => {
    const f = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(f, bucket);
  }, { bucket: h.STORAGE_BUCKET, saved });
  await page.goto(URL);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const fig = await figureOf(page, 'd3');
  await page.mouse.click(fig.x, fig.y);
  await page.locator('[data-elev-dim-back]').first().click();
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const d3 = (await marksOf(page)).find(m => m.id === 'd3');
  expect(d3.textAt).toBeUndefined();
});

// jb, 13 Dec 2026: "remove that node between then so the dim will be 8-1.5"
// total". A press right on the tick where two pieces of a row meet holds that
// point; DELETE joins the two into one dimension; one UNDO splits them again.
test('DELETE on the point between two dims joins them into one; UNDO splits them again', async ({ page }) => {
  await openE2(page);
  const at = await onPage(page, { u: 12, e: 4 });
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('#strip-message')).toContainText(/Dimension point held/i);
  await page.keyboard.press('Delete');
  await expect(page.locator('#strip-message')).toContainText(/two dimensions are one/i);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  let dims = (await marksOf(page)).filter(m => m.kind === 'dim');
  expect(dims.length).toBe(2);
  const joined = dims.find(m => m.id !== 'd3');
  const lo = [joined.la, joined.lb].sort((p, q) => p.e - q.e);
  expect(lo[0]).toEqual({ u: 12, e: 0 });
  expect(lo[1]).toEqual({ u: 12, e: 8 });
  const measured = [joined.a, joined.b].sort((p, q) => p.e - q.e);
  expect(measured[0]).toEqual({ u: 10, e: 0 });
  expect(measured[1]).toEqual({ u: 10, e: 8 });
  // The other string's ends are not a meeting point.
  await page.keyboard.press('Control+z');
  await page.locator('#save').click();
  await h.waitForSaved(page);
  dims = (await marksOf(page)).filter(m => m.kind === 'dim');
  expect(dims.map(m => m.id).sort()).toEqual(['d1', 'd2', 'd3']);
});

test('a press on the end of a lone dim holds no point', async ({ page }) => {
  await openE2(page);
  const at = await onPage(page, { u: 30, e: 8 });
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('#strip-message')).not.toContainText(/Dimension point held/i);
});
