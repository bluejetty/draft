// UNDO AND REDO ON EXT. FINISH.
//
// 28 Nov 2026 audit of the fireplace and SPECIAL shapes: "EXT. FINISH has no
// UNDO; special delete (x, button, Backspace) is immediate". jb picked it
// for a fix. Every change the page writes to the drawing is one step back.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const REPRO = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-floor-strip-jog.draft'), 'utf8'));
// On the page's E1 the front wall is wall-19, start at u 13, end at u 0.
const PAGE_WALL = 'wall-19';
const RECT = { id: 'sp1', finishId: 'pfm', pts: [{ s: 2, h: 2 }, { s: 5, h: 2 }, { s: 5, h: 4 }, { s: 2, h: 4 }] };
const withSpecial = () => {
  const d = JSON.parse(JSON.stringify(REPRO));
  Object.values(d.walls).find(w => String(w.id) === PAGE_WALL).finishSpecials = [RECT];
  return d;
};

async function openPage(page, saved) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.suppressEntryCoach(page);
  await page.goto('/EXTFINISH.html');
  await page.waitForFunction(() => !!window.SharedFileStore, null, { timeout: 10000 });
  await page.evaluate(async ({ bucket, drawing }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(drawing)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, drawing: saved });
  await page.goto('/EXTFINISH.html?elev=E1');
  await page.waitForFunction(() => !!window.__extFinishFrame && window.__extFinishFaceOutlines().length > 0,
    null, { timeout: 10000 });
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const screenAt = (page, u, e) => page.evaluate(([u, e]) => {
  const f = window.__extFinishFrame;
  const c = document.getElementById('elev');
  const box = c.getBoundingClientRect();
  return { x: box.left + (f.x0 + (u - f.uMin) * f.pxPerFt) * box.width / c.width,
    y: box.top + (f.y0 + (f.yTop - e) * f.pxPerFt) * box.height / c.height };
}, [u, e]);
const pick = async (page, u, e) => { const at = await screenAt(page, u, e); await page.mouse.click(at.x, at.y); };
const storedWall = page => page.evaluate(async ({ bucket, wallId }) => {
  const file = await window.SharedFileStore.loadSharedFile(bucket);
  return Object.values(JSON.parse(await file.text()).walls).find(x => String(x.id) === wallId) || null;
}, { bucket: BUCKET, wallId: PAGE_WALL });
const specials = async page => ((await storedWall(page)) || {}).finishSpecials || [];
const firstS = async page => { const sp = await specials(page); return sp.length ? Math.round(sp[0].pts[0].s * 100) / 100 : null; };

test('a SPECIAL deleted, dragged and deleted again comes back one step at a time with UNDO, and REDO goes forward', async ({ page }) => {
  await openPage(page, withSpecial());
  await expect(page.locator('#ef-undo')).toBeDisabled();
  await expect(page.locator('#ef-redo')).toBeDisabled();
  await pick(page, 6.5, 6);                      // the front wall, above the special
  await expect(page.locator('#special-area')).toBeVisible();

  // THE x ON ITS ROW: gone, then UNDO brings it back where it was.
  await page.locator('[data-drop-special="sp1"]').click();
  await expect.poll(() => specials(page)).toEqual([]);
  await expect(page.locator('#ef-undo')).toBeEnabled();
  await page.locator('#ef-undo').click();
  await expect.poll(() => firstS(page)).toBe(2);
  await expect(page.locator('#special-list')).toContainText('SPECIAL');
  await expect(page.locator('#ef-redo')).toBeEnabled();

  // REDO takes it off again, Ctrl+Z puts it back.
  await page.locator('#ef-redo').click();
  await expect.poll(() => specials(page)).toEqual([]);
  await page.keyboard.press('Control+z');
  await expect.poll(() => firstS(page)).toBe(2);

  // DRAG IT 1 FT LEFT ON SCREEN (s +1), then BACKSPACE.
  await pick(page, 9.5, 3);                      // inside it: picks it
  const from = await screenAt(page, 9.5, 3);
  const to = await screenAt(page, 8.5, 3);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, from.y);
  await page.mouse.move(to.x, to.y);
  await page.mouse.up();
  await expect.poll(() => firstS(page)).not.toBe(2);
  const dragged = await firstS(page);
  expect(Math.abs(dragged - 3)).toBeLessThan(0.1);
  await page.keyboard.press('Backspace');
  await expect.poll(() => specials(page)).toEqual([]);

  // ONE STEP AT A TIME: the delete, then the drag.
  await page.keyboard.press('Control+z');
  await expect.poll(() => firstS(page)).toBe(dragged);
  await page.keyboard.press('Control+z');
  await expect.poll(() => firstS(page)).toBe(2);
  // Ctrl+Y redoes the drag.
  await page.keyboard.press('Control+y');
  await expect.poll(() => firstS(page)).toBe(dragged);
  await expect(page.locator('#status')).toContainText('Redone');
});

test('a new change after UNDO clears REDO; the wall finish picked from the list undoes too', async ({ page }) => {
  await openPage(page, JSON.parse(JSON.stringify(REPRO)));
  await pick(page, 6.5, 3);
  const was = (await storedWall(page)).finish || null;
  const select = page.locator('#base-finish');
  const other = await select.evaluate(el => [...el.options].map(o => o.value).find(v => v && v !== el.value));
  await select.selectOption(other);
  await expect.poll(async () => (await storedWall(page)).finish || null).not.toBe(was);
  await page.locator('#ef-undo').click();
  await expect.poll(async () => (await storedWall(page)).finish || null).toBe(was);
  await expect(select).not.toHaveValue(other);
  await expect(page.locator('#ef-redo')).toBeEnabled();
  // A NEW CHANGE: REDO has nothing left to do.
  const third = await select.evaluate((el, skip) => [...el.options].map(o => o.value).filter(v => v && v !== el.value && v !== skip)[0], other);
  await select.selectOption(third);
  await expect(page.locator('#ef-redo')).toBeDisabled();
  await page.keyboard.press('Control+Shift+z');
  await expect.poll(async () => (await storedWall(page)).finish || null).not.toBe(other);
});
