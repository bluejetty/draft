// DETAILS ON LAYOUT SHEETS — step 4 of jb's DETAILS library plan.
//
// jb, 19 Nov 2026: "can the MAIN FILE use the DETAIL FILE", "only allow each
// MAIN DRAFT file to open one DETAIL.draft at a time, but they will still be
// able to bring in LAYOUT from a different DETAIL2.draft file". And on the
// next step: "yes".
//
// WHAT IS CHECKED, each where it would quietly go wrong:
//
//   1. + ADD VIEWPORT -> DETAILS LIBRARY lists the libraries this browser
//      keeps (SAVE DETAIL on MODEL puts them there); USE one links it, and
//      its details are offered by category.
//   2. A detail placed comes in at the scale it was drawn at, framed on its
//      frame, painted from the library's copy kept in this file, with its
//      bubble (number on the sheet / sheet number) under it, and it is
//      still there after a reload.
//   3. RELOAD FROM LIBRARY brings the library's newer copy onto every
//      detail from it, keeping place and scale.
//   4. ONE LIBRARY LINKED AT A TIME: CHANGE LIBRARY links another, and the
//      details already placed keep the copy they came from.
//   5. A details .draft off the disk (FROM ANOTHER FILE) offers its details
//      the same way.
const { test, expect } = require('@playwright/test');

const BUCKET = 'model-drawing';
const LIBRARIES = 'details-libraries';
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
      viewports: [{ id: 1, kind: 'plan', levelId: 1, pif: 0.25, xIn: 4, yIn: 3, sheet: 1 }],
    },
  };
}

// A LIBRARY of two details, the footing's lines in red so they can be
// counted on the sheet.
function library(color = '#ff0000', footingName = 'TYP. STRIP FOOTING') {
  const line = (id, shelf, sx, sz, ex, ez) => ({ id, levelId: -shelf, view: 'plan', layer: 'draft',
    start: point(sx, sz), end: point(ex, ez), color, weight: 6 });
  return {
    version: 1, standalone: 'details', detailsLibrary: 'DETAILS-LIBRARY',
    levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 3, name: 'MAIN FL', elev: 0 }],
    walls: [],
    boneyardShelves: [
      { id: 1, name: footingName, detail: { category: 'FOUNDATION', kind: 'typ', frameW: 4, frameH: 4, scale: 1 } },
      { id: 2, name: 'TYP. EAVE', detail: { category: 'FRAMING', kind: 'typ', frameW: 3, frameH: 2, scale: 1.5 } },
      { id: 3, name: 'PARKED SHELF' },
    ],
    nextBoneyardShelfId: 4,
    lines: [line(1, 1, -1, -1.5, 1, -1.5), line(2, 1, 1, -1.5, 1, 1.5), line(3, 1, 1, 1.5, -1, 1.5), line(4, 1, -1, 1.5, -1, -1.5),
      line(5, 2, -1, 0, 1, 0)],
  };
}

const fileOf = (name, saved) => ({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(saved)) });

async function openLayout(page, drawing, libraries = { 'DETAILS-LIBRARY.draft': library() }) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('draft-test-storage-cleared')) return;
    sessionStorage.setItem('draft-test-storage-cleared', '1');
    indexedDB.deleteDatabase('pdf-img-mgr-shared');
    localStorage.clear();
  });
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.evaluate(async ({ bucket, saved, libs, libBucket }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' }), bucket);
    for (const [name, lib] of Object.entries(libs)) {
      await window.SharedFileStore.saveNamedFile(new File([JSON.stringify(lib)], name, { type: 'application/json' }), libBucket);
    }
  }, { bucket: BUCKET, saved: drawing, libs: libraries, libBucket: LIBRARIES });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
}
const storeLibrary = (page, name, lib) => page.evaluate(async ({ name, lib, libBucket }) => {
  await window.SharedFileStore.saveNamedFile(new File([JSON.stringify(lib)], name, { type: 'application/json' }), libBucket);
}, { name, lib, libBucket: LIBRARIES });

const savedLayout = page => page.evaluate(async bucket => {
  const file = await window.SharedFileStore.loadSharedFile(bucket);
  return JSON.parse(await file.text()).layout;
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
  return { x: box.x + panX + xIn * zoom, y: box.y + panY + yIn * zoom, zoom };
}

const frames = page => page.evaluate(() =>
  JSON.parse(document.querySelector('[data-layout-canvas]').getAttribute('data-layout-frames') || '[]'));

const inkOf = (page, which) => page.evaluate(which => {
  const canvas = document.querySelector('[data-layout-canvas]');
  const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
    if (which === 'red' ? r > 180 && g < 90 && b < 90 : b > 180 && r < 90 && g < 120) n += 1;
  }
  return n;
}, which);

async function linkLibrary(page, name = 'DETAILS-LIBRARY.draft') {
  await page.click('[data-layout-add-viewport]');
  await page.click(`[data-add-library="${name}"]`);
  await expect(page.locator('[data-add-menu]')).toContainText(`LIBRARY: ${name}`);
}
async function place(page, pick, xIn, yIn) {
  await page.click(`[data-add-pick="${pick}"]`);
  const at = await sheetToClient(page, xIn, yIn);
  await withLayoutSave(page, () => page.mouse.click(at.x, at.y));
}

test('+ ADD VIEWPORT links a library this browser keeps and offers its details by category', async ({ page }) => {
  await openLayout(page, houseDrawing());
  await page.click('[data-layout-add-viewport]');
  const menu = page.locator('[data-add-menu]');
  await expect(menu).toContainText('DETAILS LIBRARY');
  await expect(page.locator('[data-add-library="DETAILS-LIBRARY.draft"]')).toHaveText('USE DETAILS-LIBRARY');
  await page.click('[data-add-library="DETAILS-LIBRARY.draft"]');
  await expect(menu).toContainText('LIBRARY: DETAILS-LIBRARY.draft');
  await expect(menu).toContainText('FOUNDATION');
  await expect(menu).toContainText('FRAMING');
  await expect(page.locator('[data-add-pick="L1|libdetail:1"]')).toHaveText(`TYP. STRIP FOOTING  ·  1" = 1'-0"`);
  await expect(page.locator('[data-add-pick="L1|libdetail:2"]')).toHaveText(`TYP. EAVE  ·  1 1/2" = 1'-0"`);
  // A SHELF WITH NO CARD IS NOT A DETAIL.
  await expect(page.locator('[data-add-pick="L1|libdetail:3"]')).toHaveCount(0);
  // AND IT IS NOT A FILE FROM DISK: FROM ANOTHER FILE does not list it.
  await expect(page.locator('[data-add-file="L1"]')).toHaveCount(0);
});

test('a detail comes in at its own scale, framed on its frame, with its bubble, and stays after a reload', async ({ page }) => {
  await openLayout(page, houseDrawing());
  expect(await inkOf(page, 'red')).toBe(0);
  await linkLibrary(page);
  await place(page, 'L1|libdetail:1', 12, 4);
  const layout = await savedLayout(page);
  const placed = layout.viewports.find(v => v.kind === 'libdetail');
  expect(placed).toMatchObject({ kind: 'libdetail', source: 'L1', shelfId: 1, pif: 1, sheet: 1 });
  expect(layout.sources).toHaveLength(1);
  expect(layout.sources[0]).toMatchObject({ id: 'L1', name: 'DETAILS-LIBRARY.draft', library: true });
  expect(layout.sources[0].drawing.standalone).toBe('details');
  // FRAMED ON ITS FRAME: 4' x 4' at 1" = 1'-0" is 4" x 4" of paper.
  const frame = (await frames(page)).find(f => f.id === placed.id);
  expect(frame.wIn).toBeCloseTo(4, 3);
  expect(frame.hIn).toBeCloseTo(4, 3);
  expect(await inkOf(page, 'red'), 'the footing is painted').toBeGreaterThan(200);
  // THE BUBBLE: drawn under the frame, just outside its left side.
  const at = await sheetToClient(page, frame.xIn - 0.5, frame.yIn + frame.hIn);
  const bubbleInk = await page.evaluate(({ x, y, s }) => {
    const canvas = document.querySelector('[data-layout-canvas]');
    const box = canvas.getBoundingClientRect();
    const k = canvas.width / box.width;
    const d = canvas.getContext('2d').getImageData((x - box.x) * k, (y - box.y) * k, s * k, s * k).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && (d[i] < 200 || d[i + 1] < 200 || d[i + 2] < 200)) n += 1;
    return n;
  }, { x: at.x, y: at.y + 2, s: at.zoom * 0.5 });
  expect(bubbleInk, 'the bubble under the frame').toBeGreaterThan(30);
  if (process.env.DRAFT_SHOT) await page.screenshot({ path: process.env.DRAFT_SHOT });
  // IT IS IN THE FILE.
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.waitForTimeout(300);
  expect(await inkOf(page, 'red')).toBeGreaterThan(200);
  // AND STILL A LIBRARY'S DETAIL after the reload: its menu reads the
  // library again, not a file off the disk.
  const mid = await sheetToClient(page, frame.xIn + frame.wIn / 2, frame.yIn + frame.hIn / 2);
  await page.mouse.click(mid.x, mid.y, { button: 'right' });
  await expect(page.locator('[data-context-item="reload-from-library"]')).toBeVisible();
  await expect(page.locator('[data-context-item="reload-from-file"]')).toHaveCount(0);
});

// jb, 27 Dec 2026: "can we make it so that text in blue on the top can be not
// shown (maybe leave the text but have a checkbox for ON or OFF)".
// THE BLUE at a window's top left, where the name is written.
const blueAt = async (page, frame) => {
  const at = await sheetToClient(page, frame.xIn, frame.yIn);
  return page.evaluate(({ x, y }) => {
    const canvas = document.querySelector('[data-layout-canvas]');
    const box = canvas.getBoundingClientRect();
    const k = canvas.width / box.width;
    const d = canvas.getContext('2d').getImageData((x - box.x + 4) * k, (y - box.y + 3) * k, 90 * k, 13 * k).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 2] - d[i] > 40) n += 1;
    return n;
  }, at);
};
test('SHOW FILE NAME on the menu switches the blue file name off and on, and is remembered', async ({ page }) => {
  // A PLAN FROM ANOTHER FILE: the windows that wear it (a detail does not).
  const drawing = houseDrawing();
  drawing.layout.sources = [{ id: 'F1', name: 'GARAGE.draft', copiedAt: '2026-12-27T00:00:00Z', drawing: houseDrawing() }];
  drawing.layout.viewports.push({ id: 2, kind: 'plan', levelId: 1, pif: 0.25, xIn: 11, yIn: 6, sheet: 1, source: 'F1' });
  await openLayout(page, drawing);
  const frame = (await frames(page)).find(f => f.id === 2);
  const blue = () => blueAt(page, frame);
  const item = page.locator('[data-context-item="file-name"]');
  const openMenu = async () => {
    const mid = await sheetToClient(page, frame.xIn + frame.wIn / 2, frame.yIn + frame.hIn / 2);
    await page.mouse.click(mid.x, mid.y, { button: 'right' });
    await expect(item).toBeVisible();
  };
  await expect.poll(blue).toBeGreaterThan(40);
  await openMenu();
  await expect(item).toHaveText('\u2713 SHOW FILE NAME');
  await item.click();
  await page.keyboard.press('Escape');
  await expect.poll(blue, 'the name is gone').toBeLessThan(5);
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.waitForTimeout(300);
  expect(await blue(), 'and stays off').toBeLessThan(5);
  await openMenu();
  await expect(item).toHaveText('SHOW FILE NAME');
  await item.click();
  await page.keyboard.press('Escape');
  await expect.poll(blue, 'back on').toBeGreaterThan(40);
});

// jb, 28 Dec 2026: "can that be left off the construction layouts actually and
// only shown in the detail drawing area" -- "the blue text i meant up top".
test('a detail on a sheet has no blue file name, and its menu does not offer one', async ({ page }) => {
  await openLayout(page, houseDrawing());
  await linkLibrary(page);
  await place(page, 'L1|libdetail:1', 12, 4);
  const placed = (await savedLayout(page)).viewports.find(v => v.kind === 'libdetail');
  const frame = (await frames(page)).find(f => f.id === placed.id);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect.poll(() => blueAt(page, frame)).toBeLessThan(5);
  const mid = await sheetToClient(page, frame.xIn + frame.wIn / 2, frame.yIn + frame.hIn / 2);
  await page.mouse.click(mid.x, mid.y, { button: 'right' });
  await expect(page.locator('[data-context-item="reload-from-library"]')).toBeVisible();
  await expect(page.locator('[data-context-item="file-name"]')).toHaveCount(0);
});

// jb, 27 Dec 2026: "on the detail on construcion layout the outline isn't
// showing , and can i change the outline 'LINE' type/ style / color etc" --
// "if we could put it BLACK DOTTED, i probably would just leave it like that".
test('FRAME LINE: black dashes round a detail from the start; type, weight, colour and OFF are its own, saved, printed and undone', async ({ page }) => {
  await openLayout(page, houseDrawing());
  await linkLibrary(page);
  await place(page, 'L1|libdetail:1', 12, 4);
  const lib = async () => (await savedLayout(page)).viewports.find(v => v.kind === 'libdetail');
  const placed = await lib();
  expect('frameLine' in placed, 'the plain one writes nothing').toBe(false);
  const frame = (await frames(page)).find(f => f.id === placed.id);
  // DOWN THE LEFT EDGE, off the detail's own lines: how much is inked, in how
  // many runs, and how red.
  const edge = () => page.evaluate(({ x, y, h }) => {
    const canvas = document.querySelector('[data-layout-canvas]');
    const box = canvas.getBoundingClientRect();
    const k = canvas.width / box.width;
    const w = 7;
    const d = canvas.getContext('2d').getImageData(Math.round((x - box.x) * k) - 3, Math.round((y - box.y) * k), w, Math.round(h * k)).data;
    const rows = d.length / 4 / w;
    let inked = 0, runs = 0, on = false, red = 0;
    for (let r = 0; r < rows; r += 1) {
      let dark = 0, reddest = 0;
      for (let q = 0; q < w; q += 1) {
        const i = (r * w + q) * 4;
        dark = Math.max(dark, 255 - d[i + 1]);
        reddest = Math.max(reddest, d[i] - d[i + 1]);
      }
      const now = dark > 90;
      if (now) inked += 1;
      if (now && !on) runs += 1;
      if (reddest > 90) red += 1;
      on = now;
    }
    return { share: inked / rows, runs, red: red / rows };
  }, edgeAt);
  const at = await sheetToClient(page, frame.xIn, frame.yIn + 0.5);
  const edgeAt = { x: at.x, y: at.y, h: at.zoom * (frame.hIn - 1) };
  // LET GO of the window, so its blue is not read for ink.
  const letGo = async () => { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(120); };
  await letGo();
  const plain = await edge();
  expect(plain.share, 'dashes, not a solid line').toBeGreaterThan(0.35);
  expect(plain.share).toBeLessThan(0.85);
  expect(plain.runs).toBeGreaterThan(6);
  const inDxf = await page.evaluate(() => (0, eval)('page')._sheetDxfEntities(1)
    .filter(e => e.type === 'poly' && e.layer === 'A-DETL').map(e => e.linetype));
  expect(inDxf, 'and in the DXF, on the details layer').toEqual(['DASHED']);
  const openCard = async () => {
    const mid = await sheetToClient(page, frame.xIn + frame.wIn / 2, frame.yIn + frame.hIn / 2);
    await page.mouse.click(mid.x, mid.y, { button: 'right' });
    await page.click('[data-context-item="frame-line"]');
    await expect(page.locator('[data-layers-card]')).toContainText('FRAME LINE');
  };
  await openCard();
  await withLayoutSave(page, () => page.click('[data-frame-line-style="solid"]'));
  await withLayoutSave(page, () => page.click('[data-frame-line-weight="5"]'));
  await withLayoutSave(page, () => page.locator('[data-frame-line-colour]').evaluate(el => {
    el.value = '#cc0000';
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }));
  expect((await lib()).frameLine).toEqual({ style: 'solid', weight: 5, color: '#cc0000' });
  await letGo();
  const solid = await edge();
  expect(solid.share, 'solid now').toBeGreaterThan(0.97);
  expect(solid.red, 'and red').toBeGreaterThan(0.97);
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.waitForTimeout(300);
  expect((await edge()).red, 'read back from the file').toBeGreaterThan(0.97);
  await openCard();
  await withLayoutSave(page, () => page.click('[data-frame-line-switch]'));
  expect((await lib()).frameLine.off).toBe(true);
  await letGo();
  expect((await edge()).share, 'OFF').toBeLessThan(0.05);
  await withLayoutSave(page, () => page.click('[data-undo]'));
  expect((await lib()).frameLine.off, 'one UNDO').toBeUndefined();
});

test('RELOAD FROM LIBRARY brings the newer library in, keeping place and scale', async ({ page }) => {
  await openLayout(page, houseDrawing());
  await linkLibrary(page);
  await place(page, 'L1|libdetail:1', 12, 4);
  const before = (await savedLayout(page)).viewports.find(v => v.kind === 'libdetail');
  expect(await inkOf(page, 'blue')).toBe(0);
  // THE LIBRARY CHANGES (SAVE DETAIL on MODEL): the footing redrawn in blue.
  await storeLibrary(page, 'DETAILS-LIBRARY.draft', library('#0000ff', 'TYP. STRIP FOOTING 8"'));
  expect(await inkOf(page, 'red'), 'the sheet keeps its copy until asked').toBeGreaterThan(200);
  const frame = (await frames(page)).find(f => f.id === before.id);
  const mid = await sheetToClient(page, frame.xIn + frame.wIn / 2, frame.yIn + frame.hIn / 2);
  await page.mouse.click(mid.x, mid.y, { button: 'right' });
  await withLayoutSave(page, () => page.click("[data-context-item=\"reload-from-library\"]"));
  await expect.poll(() => inkOf(page, 'blue')).toBeGreaterThan(200);
  expect(await inkOf(page, 'red')).toBe(0);
  const layout = await savedLayout(page);
  const after = layout.viewports.find(v => v.kind === 'libdetail');
  expect({ x: after.xIn, y: after.yIn, pif: after.pif }).toEqual({ x: before.xIn, y: before.yIn, pif: before.pif });
  expect(layout.sources[0].drawing.boneyardShelves[0].name).toBe('TYP. STRIP FOOTING 8"');
});

// jb, 27 Dec 2026: "extra lines to be added below".
test('the words under a detail\'s title come onto the sheet, a long line broken to the window\'s width', async ({ page }) => {
  const lib = library();
  Object.assign(lib.boneyardShelves[0].detail, { scaleLine: 'N.T.S.',
    titleLines: 'NOTE: REINFORCING SHOWN IS IN ADDITION TO STANDARD WALL REINFORCING WHICH IS NOT SHOWN ON THIS SHEET OR ANY OTHER\nSEE SHEET 6' });
  await openLayout(page, houseDrawing(), { 'DETAILS-LIBRARY.draft': lib });
  await linkLibrary(page);
  await place(page, 'L1|libdetail:1', 12, 4);
  const got = await page.evaluate(() => {
    const app = (0, eval)('page');
    const viewport = app.state.viewports.find(v => v.kind === 'libdetail');
    const c = document.createElement('canvas').getContext('2d');
    const seen = [];
    const was = c.fillText;
    c.fillText = function (text, x, y) { seen.push({ text, y, end: x + this.measureText(text).width }); return was.call(this, text, x, y); };
    app._paintLibBubble(c, viewport, { x: 0, y: 0, w: 288, h: 288 }, 72, '#000');
    return seen;
  });
  const words = got.slice(3);
  expect(words[0].text).toBe('N.T.S.');
  expect(words.at(-1).text).toBe('SEE SHEET 6');
  expect(words.length, 'the long one is broken').toBeGreaterThan(3);
  expect(words.slice(1, -1).map(w => w.text).join(' '))
    .toBe('NOTE: REINFORCING SHOWN IS IN ADDITION TO STANDARD WALL REINFORCING WHICH IS NOT SHOWN ON THIS SHEET OR ANY OTHER');
  words.forEach((w, i) => {
    expect(w.end, w.text).toBeLessThanOrEqual(289);
    if (i) expect(w.y).toBeGreaterThan(words[i - 1].y + 5);
  });
});

// jb, 28 Dec 2026: "line up with the left dashed line and the horizonalt line
// ... is cut at where the right dashed detail line is" -- in a window grown past
// the frame, the frame's own sides, not the window's.
test('the title under a detail lines up with the dashed frame in a window grown past it', async ({ page }) => {
  await openLayout(page, houseDrawing());
  await linkLibrary(page);
  await place(page, 'L1|libdetail:1', 12, 4);
  const got = await page.evaluate(() => {
    const app = (0, eval)('page');
    const viewport = app.state.viewports.find(v => v.kind === 'libdetail');
    const grown = { ...viewport, crop: { l: -0.5, r: -0.75, t: -0.25, b: -0.25 } };
    const win = app._viewportRectIn(grown), full = app._naturalRectIn(grown);
    const px = { x: win.xIn * 72, y: win.yIn * 72, w: win.wIn * 72, h: win.hIn * 72 };
    const seen = { arcs: [], lines: [] };
    const c = document.createElement('canvas').getContext('2d');
    c.arc = (x, y, r) => seen.arcs.push(x + r);
    c.lineTo = x => seen.lines.push(x);
    app._paintLibBubble(c, grown, px, 72, '#000');
    return { ...seen, left: full.xIn * 72, right: (full.xIn + full.wIn) * 72, win: [px.x, px.x + px.w] };
  });
  expect(got.win[0], 'the window is wider than the frame').toBeLessThan(got.left - 5);
  expect(got.win[1]).toBeGreaterThan(got.right + 5);
  expect(got.arcs[0], 'the circle\'s right edge on the left dashed line').toBeCloseTo(got.left, 3);
  expect(got.lines[0], 'the line stops at the right dashed line').toBeCloseTo(got.right, 3);
});

test('one library linked at a time: CHANGE LIBRARY links another, placed details keep their copy', async ({ page }) => {
  const second = library('#0000ff');
  await openLayout(page, houseDrawing(), { 'DETAILS-LIBRARY.draft': library(), 'DUPLEX-DETAILS.draft': second });
  await linkLibrary(page);
  await place(page, 'L1|libdetail:1', 12, 4);
  await page.click('[data-layout-add-viewport]');
  await page.click('[data-add-library-change]');
  await page.click('[data-add-library="DUPLEX-DETAILS.draft"]');
  await expect(page.locator('[data-add-menu]')).toContainText('LIBRARY: DUPLEX-DETAILS.draft');
  // ONLY THE LINKED ONE'S DETAILS ARE OFFERED.
  await expect(page.locator('[data-add-pick^="L1|"]')).toHaveCount(0);
  await place(page, 'L2|libdetail:1', 12, 9);
  const layout = await savedLayout(page);
  expect(layout.sources.map(s => [s.id, s.name])).toEqual([['L1', 'DETAILS-LIBRARY.draft'], ['L2', 'DUPLEX-DETAILS.draft']]);
  expect(layout.viewports.filter(v => v.kind === 'libdetail').map(v => v.source)).toEqual(['L1', 'L2']);
  expect(await inkOf(page, 'red')).toBeGreaterThan(200);
  expect(await inkOf(page, 'blue')).toBeGreaterThan(200);
});

test('a details .draft from the disk offers its details through FROM ANOTHER FILE', async ({ page }) => {
  await openLayout(page, houseDrawing(), {});
  await page.click('[data-layout-add-viewport]');
  await expect(page.locator('[data-add-menu]')).toContainText('No details library in this browser yet');
  const chooser = page.waitForEvent('filechooser');
  await page.click('[data-add-file-open]');
  await (await chooser).setFiles(fileOf('DETAIL2.draft', library()));
  await expect(page.locator('[data-add-pick="F1|libdetail:2"]')).toBeVisible();
  await place(page, 'F1|libdetail:2', 12, 4);
  const placed = (await savedLayout(page)).viewports.find(v => v.kind === 'libdetail');
  expect(placed).toMatchObject({ source: 'F1', shelfId: 2, pif: 1.5 });
});

// THE RAIL'S LITTLE SHEET (jb, 28 Dec 2026: "the side layout doesn't show the
// mini details on it in construction layout").
test('a sheet\'s thumbnail in the rail draws the details on it, their lines and not their words', async ({ page }) => {
  const lib = library();
  lib.notes = [{ id: 1, levelId: -1, view: 'plan', anchor: point(0, 0), text: point(0, 0), body: 'NOTE', end: 'none' }];
  await openLayout(page, houseDrawing(), { 'DETAILS-LIBRARY.draft': lib });
  const red = () => page.evaluate(() => {
    const c = document.querySelector('[data-sheet-thumb="1"] canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] - d[i + 1] > 90) n += 1;
    return n;
  });
  expect(await red()).toBe(0);
  await page.evaluate(() => {
    window.__noteOn = { thumb: 0, desk: 0 };
    const P = CanvasRenderingContext2D.prototype, real = P.fillText;
    P.fillText = function (text, ...rest) {
      if (String(text) === 'NOTE') window.__noteOn[this.canvas.closest?.('[data-sheet-thumb]') ? 'thumb' : 'desk'] += 1;
      return real.call(this, text, ...rest);
    };
  });
  await linkLibrary(page);
  await place(page, 'L1|libdetail:1', 12, 4);
  await expect.poll(red, 'the footing\'s red lines can be seen on the little sheet').toBeGreaterThan(20);
  const said = await page.evaluate(() => window.__noteOn);
  expect(said.desk, 'the sheet itself writes the note').toBeGreaterThan(0);
  expect(said.thumb, 'the little one does not').toBe(0);
});
