// EVERY WINDOW AND DOOR SAYS ITS SIZE ON AN ELEVATION, AND THE DRAFTER CAN
// MOVE IT AND SIZE IT (jb, 4 Dec 2026).
//
// "ok the back of the eleveation for house i noticed some windows had sizes
// but some which were smaller sizes were missing. maybe place them but allow
// the user to change the scale of the text and move the text (if it lands in
// bad spot)". The painter dropped any tag that did not fit inside its glass
// (cut-view.js fitTagText). Now: a tag that does not fit draws at 7 px on a
// paper backing; SELECT on its figures picks it, a drag moves it, OBJ / PROP
// sets TEXT 50%..300% and TEXT BACK; the record keeps `elevTag`, so LAYOUT
// and prints draw it where it was put.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const REPRO = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft'), 'utf8'));
const SMALL = 'fenestration-37';
// A 15" X 12" window: far too small for even a 7 px "W 15 X 12".
const withSmallWindow = (tag) => {
  const saved = JSON.parse(JSON.stringify(REPRO));
  const f = saved.fenestrations.find(x => x.id === SMALL);
  f.width = 1.25; f.sillHeight = 5; f.headHeight = 6;
  if (tag) f.elevTag = tag;
  return saved;
};

const tape = () => {
  window.__tags = [];
  const orig = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y) {
    if (/^W 15 X 12$/.test(String(text))) {
      window.__tags.push({ canvas: (this.canvas && this.canvas.id) || '', x, y, font: this.font });
    }
    return orig.apply(this, arguments);
  };
};

async function openE3(page, saved) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.addInitScript(tape);
  await h.openEditor(page, { drawing: saved, url: '/MODEL.html?right=0&view=cut%3AE3', webgl: false });
  await expect.poll(() => page.evaluate(id => elevTagPlates.some(p => p.id === id), SMALL)).toBe(true);
}
const plateOf = (page, id = SMALL) => page.evaluate(id => elevTagPlates.find(p => p.id === id) || null, id);
const recordOf = (page, id = SMALL) => page.evaluate(id => {
  const f = drawing.fenestrations.find(x => x.id === id);
  return f.elevTag ? { ...f.elevTag } : null;
}, id);

test('a window too small for its size still says it, on a backing', async ({ page }) => {
  await openE3(page, withSmallWindow());
  const said = await page.evaluate(() => window.__tags.filter(t => t.canvas === 'plan'));
  expect(said.length, 'the 15 X 12 window drew no size on E3').toBeGreaterThan(0);
  // 7 px at the sheet's ink (jb, 14 Dec 2026: MODEL text always locked to
  // the SCALE), so it reads the size the printed sheet gives it.
  const ink = await page.evaluate(() => cutTextInk(activeCut()).ink);
  const px = parseFloat(/([\d.]+)px/.exec(said[said.length - 1].font)[1]);
  expect(px).toBeCloseTo(7 * ink, 1);
  // The bigger windows keep the size that fits them, as before.
  const big = await page.evaluate(() => elevTagPlates.find(p => p.id === 'fenestration-36'));
  expect(big && big.h).toBeGreaterThan(9);
});

test('SELECT picks the size, a drag moves it, UNDO puts it back, SAVE keeps it', async ({ page }) => {
  await openE3(page, withSmallWindow());
  await h.armFromRail(page, 'select');
  const p0 = await plateOf(page);
  const cx = p0.x + p0.w / 2, cy = p0.y + p0.h / 2;
  const canvas = await page.locator('#plan').boundingBox();
  await page.mouse.move(canvas.x + cx, canvas.y + cy);
  await page.mouse.down();
  await page.mouse.move(canvas.x + cx + 20, canvas.y + cy + 30, { steps: 5 });
  await page.mouse.move(canvas.x + cx + 40, canvas.y + cy + 60, { steps: 5 });
  await page.mouse.up();

  const win = page.locator('#objprop');
  if (!(await win.isVisible())) await page.locator('#objprop-tab').click();
  await expect(win.locator('[data-objprop-title]')).toHaveText('WINDOW SIZE');

  const p1 = await plateOf(page);
  expect(p1.x - p0.x).toBeCloseTo(40, 0);
  expect(p1.y - p0.y).toBeCloseTo(60, 0);
  const tag = await recordOf(page);
  const pxPerFt = p0.pxPerFt;
  expect(Math.abs(tag.along)).toBeCloseTo(40 / pxPerFt, 1);
  expect(tag.up).toBeCloseTo(-60 / pxPerFt, 1);

  await page.locator('#save').click();
  await h.waitForSaved(page);
  const saved = await h.savedDrawing(page);
  const rec = saved.fenestrations.find(f => f.id === SMALL);
  expect(rec.elevTag.up).toBeCloseTo(tag.up, 3);
  expect(rec.elevTag.along).toBeCloseTo(tag.along, 3);

  // ONE UNDO takes the whole drag back.
  await page.keyboard.press('Control+z');
  await expect.poll(() => recordOf(page)).toBeNull();
  await expect.poll(async () => (await plateOf(page)).x).toBeCloseTo(p0.x, 0);
});

test('OBJ / PROP sets TEXT size one tag at a time, and TEXT BACK resets it', async ({ page }) => {
  await openE3(page, withSmallWindow());
  await h.armFromRail(page, 'select');
  const p0 = await plateOf(page);
  const other0 = await plateOf(page, 'fenestration-36');
  const canvas = await page.locator('#plan').boundingBox();
  await page.mouse.click(canvas.x + p0.x + p0.w / 2, canvas.y + p0.y + p0.h / 2);
  const win = page.locator('#objprop');
  if (!(await win.isVisible())) await page.locator('#objprop-tab').click();
  await expect(win.locator('[data-objprop-title]')).toHaveText('WINDOW SIZE');
  await expect(win.locator('[data-elev-tag-size-shown]')).toHaveText('100%');
  for (let i = 0; i < 4; i += 1) await win.locator('[data-elev-tag-size="1"]').click();
  await expect(win.locator('[data-elev-tag-size-shown]')).toHaveText('200%');
  expect((await recordOf(page)).size).toBe(2);
  const p1 = await plateOf(page);
  expect(p1.w).toBeGreaterThan(p0.w * 2);
  // Only the picked one: its neighbour is the size it was.
  expect((await plateOf(page, 'fenestration-36')).w).toBeCloseTo(other0.w, 0);

  await win.locator('[data-elev-tag-back]').click();
  await expect.poll(() => recordOf(page)).toBeNull();
  await expect(win.locator('[data-elev-tag-size-shown]')).toHaveText('100%');
});

test('a moved, sized tag draws there on the CONSTRUCTION LAYOUT elevations too', async ({ page }) => {
  const read = async saved => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('draft-test-storage-cleared')) {
        sessionStorage.setItem('draft-test-storage-cleared', '1');
        indexedDB.deleteDatabase('pdf-img-mgr-shared');
        localStorage.clear();
      }
    });
    await page.addInitScript(tape);
    await page.goto('/LAYOUT.html');
    await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
    await page.evaluate(async saved => {
      const file = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
      await window.SharedFileStore.saveSharedFile(file, 'model-drawing');
    }, saved);
    await page.reload();
    await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
    await expect.poll(() => page.evaluate(() => window.__tags.length)).toBeGreaterThan(0);
    return page.evaluate(() => window.__tags[window.__tags.length - 1]);
  };
  const plain = await read(withSmallWindow());
  await page.evaluate(() => sessionStorage.removeItem('draft-test-storage-cleared'));
  const moved = await read(withSmallWindow({ up: 3, size: 2 }));
  const px = f => parseFloat(/([\d.]+)px/.exec(f)[1]);
  // Twice the 9 px tag against the 7 px a tag too big for its glass gets.
  expect(px(moved.font) / px(plain.font)).toBeCloseTo(18 / 7, 1);
  expect(moved.y).toBeLessThan(plain.y);
});

// NORTH POINT'S PDF, 25 Dec 2026: at 1" = 20' each tag's backing was wider
// than its window and more than half as tall, so a row of windows printed as
// a row of sizes with no windows.
test('on a small scale sheet the windows print, not their tags; 3/32" keeps the tags', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const tags = (pif, tag) => page.evaluate(({ saved, pif, small }) => {
    const env = window.DraftCutViewEnv.buildCutViewEnv(saved, window.DraftDrawingFormat.levels(saved.levels));
    const plates = [];
    const c = document.createElement('canvas');
    c.width = c.height = 3000;
    // From outside the wall the small window is in, whichever way it runs.
    const w = saved.walls.find(q => q.id === saved.fenestrations.find(f => f.id === small).wallId);
    const alongX = Math.abs(w.end.x - w.start.x) > Math.abs(w.end.z - w.start.z);
    const mid = saved.walls.filter(q => q.levelId === w.levelId).reduce((t, q, i, all) => t + (alongX ? q.start.z : q.start.x) / all.length, 0);
    const out = (alongX ? w.start.z : w.start.x) > mid ? 1 : -1;
    const at = u => (alongX ? { x: u, z: 200 * out } : { x: 200 * out, z: u });
    const cut = { id: 'EX', name: 'EX', elev: 0, levelId: null, auto: true,
      startPt: at(-200), endPt: at(200), dirVec: alongX ? { x: 0, z: -out } : { x: -out, z: 0 } };
    window.DraftCutView.drawCutView(env, c.getContext('2d'), 3000, 3000, cut, { pxPerFt: pif * 300, inkScale: 300 / 72,
      extents: window.DraftCutView.cutViewExtents(env, cut), paperColor: '#ffffff', tagPlates: plates });
    return plates.map(p => p.id);
  }, { saved: withSmallWindow(tag), pif, small: SMALL });
  expect(await tags(3 / 32)).toContain(SMALL);
  expect(await tags(1 / 16)).not.toContain(SMALL);
  expect(await tags(1 / 20)).not.toContain(SMALL);
  // One he moved or sized himself stays where he put it.
  expect(await tags(1 / 20, { up: 3 })).toContain(SMALL);
});
