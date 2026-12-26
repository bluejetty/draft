// A VIEWPORT'S TITLE DRAGGED BY ITSELF (jb, 26 Dec 2026: "with the TITLE FELL
// OFF THE PAGE, can we allow the user to click on the title and move it
// independant from the viewport so i could move it to a new location on the
// page"). The window and its drawing stay; the title rides along if the window
// is moved after; LEFT / CENTER / RIGHT puts it back under the window.
const { test, expect } = require('@playwright/test');

const TEXT_LOG = () => {
  const P = CanvasRenderingContext2D.prototype;
  const keep = P.fillText;
  window.__texts = [];
  P.fillText = function (text, x, y) {
    window.__texts.push({ text: String(text), x, y });
    return keep.apply(this, arguments);
  };
};

// ── CONSTRUCTION LAYOUT ────────────────────────────────────────────────
const BUCKET = 'model-drawing';
const PW = 17;
const PH = 11;
const FIT_MARGIN = 60;
const point = (x, z) => ({ x, y: 0, z });
function houseDrawing() {
  const wall = (id, sx, sz, ex, ez) => ({
    id, start: point(sx, sz), end: point(ex, ez), levelId: 1, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left',
  });
  return {
    version: 1,
    levels: [{ id: 0, name: 'FOUNDATION', elev: -8 }, { id: 1, name: 'MAIN FL', elev: 0 }],
    walls: [wall(1, 0, 0, 24, 0), wall(2, 24, 0, 24, 16), wall(3, 24, 16, 0, 16), wall(4, 0, 16, 0, 0)],
    layout: {
      auto: false, nextViewportId: 2, sheets: [{ title: '' }],
      viewports: [{ id: 1, kind: 'plan', levelId: 1, pif: 0.25, xIn: 7, yIn: 5, sheet: 1 }],
    },
  };
}
async function openLayout(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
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
  }, { bucket: BUCKET, saved: houseDrawing() });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  return errors;
}
const savedViewports = page => page.evaluate(async bucket => {
  const file = await window.SharedFileStore.loadSharedFile(bucket);
  return JSON.parse(await file.text()).layout.viewports;
}, BUCKET);
async function withLayoutSave(page, action) {
  const seq = await page.evaluate(() => Number(document.body.dataset.layoutSaveSeq || 0));
  await action();
  await page.waitForFunction(prev => Number(document.body.dataset.layoutSaveSeq || 0) > prev, seq);
}
async function sheetToClient(page, xIn, yIn) {
  const box = await page.locator('[data-layout-canvas]').boundingBox();
  const zoom = Math.min((box.width - FIT_MARGIN * 2) / PW, (box.height - FIT_MARGIN * 2) / PH);
  const panX = (box.width - PW * zoom) / 2, panY = (box.height - PH * zoom) / 2;
  return { x: box.x + panX + xIn * zoom, y: box.y + panY + yIn * zoom };
}
const rectOf = (page, id) => page.evaluate(id =>
  JSON.parse(document.body.dataset.layoutRects).find(r => r.id === id), id);
async function rightClickViewport(page, id) {
  const r = await rectOf(page, id);
  const p = await sheetToClient(page, r.xIn + r.wIn * 0.3, r.yIn + r.hIn * 0.4);
  await page.mouse.click(p.x, p.y, { button: 'right' });
}

const titleOf = (page, id = 1) => page.evaluate(id =>
  JSON.parse(document.body.dataset.layoutTitles).find(t => t.id === id), id);
const middle = r => [r.xIn + r.wIn / 2, r.yIn + r.hIn / 2];
async function drag(page, from, to) {
  const a = await sheetToClient(page, ...from), b = await sheetToClient(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2);
  await page.mouse.move(b.x, b.y);
  await page.mouse.up();
}
const near = (a, b, tol = 0.03) => expect(Math.abs(a - b)).toBeLessThan(tol);

test('the title is dragged and the window stays; saved, reopened, undone', async ({ page }) => {
  const errors = await openLayout(page);
  const t0 = await titleOf(page), r0 = await rectOf(page, 1), v0 = (await savedViewports(page))[0];
  const [x, y] = middle(t0);
  await withLayoutSave(page, () => drag(page, [x, y], [x + 4, y - 3]));
  const t1 = await titleOf(page);
  near(t1.xIn, t0.xIn + 4); near(t1.yIn, t0.yIn - 3);
  expect(await rectOf(page, 1)).toEqual(r0);
  const v1 = (await savedViewports(page))[0];
  expect([v1.xIn, v1.yIn, v1.crop]).toEqual([v0.xIn, v0.yIn, v0.crop]);
  near(v1.titleAt.dx, 4); near(v1.titleAt.dy, -3);

  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  near((await titleOf(page)).xIn, t1.xIn);
  // GRABBED AGAIN where it now is.
  await withLayoutSave(page, () => drag(page, middle(t1), [middle(t1)[0], middle(t1)[1] + 1]));
  near((await titleOf(page)).yIn, t1.yIn + 1);
  await withLayoutSave(page, () => page.keyboard.press('Control+z'));
  near((await titleOf(page)).yIn, t1.yIn);
  expect(errors).toEqual([]);
});

test('it is lettered where it was put, on the desk and on paper', async ({ page }) => {
  await openLayout(page);
  const [x, y] = middle(await titleOf(page));
  await withLayoutSave(page, () => drag(page, [x, y], [x + 3, y - 2]));
  await page.evaluate(TEXT_LOG);
  const lettered = async print => {
    await page.evaluate(print => {
      window.__texts.length = 0;
      const p = window.__layoutPage || window.page || page;
      const c = document.createElement('canvas'); c.width = 1700; c.height = 1100;
      p._paintSheet(c.getContext('2d'), c, { zoom: 100, panX: 0, panY: 0 }, 1, print ? { print: true } : {});
    }, print);
    return page.evaluate(() => window.__texts.filter(t => t.text.startsWith('MAIN FL') && t.text.includes('\u00b7')).at(-1));
  };
  for (const print of [false, true]) {
    const at = await lettered(print);
    near(at.x / 100, x + 3, 0.05);
    near(at.y / 100, y - 2 - 0.07, 0.05);
  }
});

test('the title goes with the window when the window is moved, and CENTER puts it back', async ({ page }) => {
  await openLayout(page);
  const home = await titleOf(page), r0 = await rectOf(page, 1);
  const [x, y] = middle(home);
  await withLayoutSave(page, () => drag(page, [x, y], [x + 4, y]));
  // The window by its left edge.
  const edge = [r0.xIn + 0.03, r0.yIn + r0.hIn * 0.3];
  await withLayoutSave(page, () => drag(page, edge, [edge[0] + 1, edge[1] + 0.5]));
  near((await rectOf(page, 1)).xIn, r0.xIn + 1);
  const t = await titleOf(page);
  near(t.xIn, home.xIn + 5, 0.05); near(t.yIn, home.yIn + 0.5, 0.05);
  // A right-click on the title is its viewport's menu; nothing is ticked.
  const at = await sheetToClient(page, ...middle(t));
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await expect(page.locator('[data-context-item="title-center"]')).toHaveText('CENTER', { timeout: 3000 });
  await withLayoutSave(page, () => page.locator('[data-context-item="title-center"]').click());
  const back = await titleOf(page);
  near(back.xIn, home.xIn + 1, 0.05); near(back.yIn, home.yIn + 0.5, 0.05);
  expect((await savedViewports(page))[0].titleAt).toBeUndefined();
});

test('a title set down on the drawing is still the title: pressed there, the drawing does not pan', async ({ page }) => {
  await openLayout(page);
  const r = await rectOf(page, 1), [x, y] = middle(await titleOf(page));
  await withLayoutSave(page, () => drag(page, [x, y], middle(r)));
  const before = (await savedViewports(page))[0];
  const t = await titleOf(page);
  const p = await sheetToClient(page, ...middle(t));
  await page.mouse.move(p.x, p.y);
  await expect(page.locator('[data-layout-canvas]')).toHaveCSS('cursor', 'move');
  await page.mouse.dblclick(p.x, p.y);
  await expect(page).toHaveURL(/LAYOUT\.html$/);
  await withLayoutSave(page, () => drag(page, middle(t), [middle(t)[0] + 1, middle(t)[1]]));
  const after = (await savedViewports(page))[0];
  expect([after.xIn, after.yIn, after.crop]).toEqual([before.xIn, before.yIn, before.crop]);
  near(after.titleAt.dx, before.titleAt.dx + 1);
});
