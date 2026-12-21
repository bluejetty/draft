// MOVING A LINE OR SHAPE DRAWN ON AN ELEVATION OR SECTION.
//
// jb, 21 Dec 2026: "i'm trying to move this short line, i can select it, but
// not seem to move it". A line or shape held with SELECT drags with the hand,
// every corner by the same amount; a click only holds it; one UNDO puts it back.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const REPRO = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-modbilevel-roof-hood.draft'), 'utf8'));
const URL = '/MODEL.html?theme=rough&mode=day&pane=previews&right=1&level=7&lpane=drafting&left=1&view=cut%3AE2';

const MARKS = [
  { id: 'l1', cut: 'E2', kind: 'line', a: { u: 10, e: 2 }, b: { u: 10.3, e: 2.2 }, style: 'dashed', weight: 'hair' },
  { id: 's1', cut: 'E2', kind: 'shape', points: [{ u: 20, e: 1 }, { u: 24, e: 1 }, { u: 24, e: 4 }, { u: 20, e: 4 }] },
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
const onPage = (page, p) => page.evaluate(p => {
  const r = document.getElementById('plan').getBoundingClientRect();
  const s = elevPx(p);
  return { x: s.x + r.left, y: s.y + r.top, pxPerFt: elevFrame.pxPerFt };
}, p);
const marksOf = async page => Object.fromEntries(((await h.savedDrawing(page))?.elevationMarks || []).map(m => [m.id, m]));

test('a held short line drags with the hand, keeps its length; UNDO puts it back', async ({ page }) => {
  await openE2(page);
  const at = await onPage(page, { u: 10.15, e: 2.1 });
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 10, at.y, { steps: 3 });
  await page.mouse.move(at.x + 2 * at.pxPerFt, at.y - 1 * at.pxPerFt, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#strip-message')).toContainText(/Line moved/i);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const m = (await marksOf(page)).l1;
  expect(m.a.u).toBeCloseTo(12, 1);
  expect(m.a.e).toBeCloseTo(3, 1);
  expect(m.b.u - m.a.u).toBeCloseTo(0.3, 5);
  expect(m.b.e - m.a.e).toBeCloseTo(0.2, 5);
  expect(m.style).toBe('dashed');
  await page.keyboard.press('Control+z');
  await page.locator('#save').click();
  await h.waitForSaved(page);
  expect((await marksOf(page)).l1.a).toEqual(MARKS[0].a);
});

test('a click on a line only holds it: nothing moves', async ({ page }) => {
  await openE2(page);
  const at = await onPage(page, { u: 10.15, e: 2.1 });
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('#strip-message')).toContainText(/Line held — drag it to move it/i);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  expect((await marksOf(page)).l1.a).toEqual(MARKS[0].a);
});

test('a held shape drags by its edge, every corner the same amount', async ({ page }) => {
  await openE2(page);
  const at = await onPage(page, { u: 22, e: 1 });
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 10, at.y, { steps: 3 });
  await page.mouse.move(at.x + 3 * at.pxPerFt, at.y, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#strip-message')).toContainText(/Shape moved/i);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const s = (await marksOf(page)).s1;
  s.points.forEach((p, i) => {
    expect(p.u - MARKS[1].points[i].u).toBeCloseTo(3, 1);
    expect(p.e).toBeCloseTo(MARKS[1].points[i].e, 1);
  });
});
