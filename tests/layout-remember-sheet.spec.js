// BACK ON THE SHEET IT WAS ON (jb, 14 Dec 2026):
//
//   "when i go from Model back to Construction layout can you keep it on the
//    page it was on previously and not go back to the page 1 (site plan)
//    every time"
//
// So leaving CONSTRUCTION LAYOUT keeps its sheet, zoom and pan in the
// browser, and coming back opens on them -- without writing the drawing.
// A sheet that is gone, or another drawing's sheet of another name, opens on
// sheet 1 as before.
const { test, expect } = require('@playwright/test');

const BUCKET = 'model-drawing';
const point = (x, z) => ({ x, y: 0, z });

function drawing(titles) {
  const wall = (id, sx, sz, ex, ez) => ({
    id, start: point(sx, sz), end: point(ex, ez), levelId: 3, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8.09, refLine: 'left',
  });
  return {
    version: 1,
    levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 3, name: 'MAIN FL', elev: 0 }],
    walls: [wall(1, 0, 0, 36, 0), wall(2, 36, 0, 36, 26), wall(3, 36, 26, 0, 26), wall(4, 0, 26, 0, 0)],
    roofs: [], cuts: [], fenestrations: [],
    layout: {
      paperKey: '11x17', orientation: 'landscape', auto: false, nextViewportId: titles.length + 1,
      sheets: titles.map(title => ({ title })),
      viewports: titles.map((_, i) => ({ id: i + 1, kind: 'elevation', elevId: 'E1', pif: 0.25, xIn: 8.5, yIn: 5.5, sheet: i + 1 })),
    },
  };
}

async function store(page, saved) {
  await page.evaluate(async ({ bucket, saved }) => {
    const file = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(file, bucket);
  }, { bucket: BUCKET, saved });
}

async function enterLayout(page) {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
}

async function openLayout(page, saved) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('draft-test-storage-cleared')) return;
    sessionStorage.setItem('draft-test-storage-cleared', '1');
    indexedDB.deleteDatabase('pdf-img-mgr-shared');
    localStorage.clear();
  });
  await enterLayout(page);
  await store(page, saved);
  await enterLayout(page);
}

const view = page => page.evaluate(() => {
  const app = globalThis.eval('page');
  return { sheet: app.state.activeSheet, zoom: app.state.zoom, panX: app.state.panX, panY: app.state.panY };
});

async function leaveViaModel(page) {
  await page.goto('/MODEL.html');
  await page.waitForLoadState('load');
  await enterLayout(page);
}

test('coming back from MODEL opens on the sheet, zoom and pan it was left on, and writes nothing',
  async ({ page }) => {
    await openLayout(page, drawing(['ONE', 'TWO', 'THREE']));
    expect((await view(page)).sheet).toBe(1);
    await page.locator('[data-sheet-thumb="3"]').click();
    expect((await view(page)).sheet).toBe(3);
    const canvas = page.locator('[data-layout-container] canvas').first();
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + box.width / 3, box.y + box.height / 3);
    await page.mouse.wheel(0, -200);
    await page.mouse.wheel(0, -200);
    const left = await view(page);

    await leaveViaModel(page);
    const back = await view(page);
    expect(back.sheet).toBe(3);
    expect(back.zoom).toBeCloseTo(left.zoom, 6);
    expect(back.panX).toBeCloseTo(left.panX, 6);
    expect(back.panY).toBeCloseTo(left.panY, 6);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => Number(document.body.dataset.layoutSaveSeq || 0)), 'entry wrote the layout back').toBe(0);
  });

test('a sheet taken away in front of it is followed by name; another drawing opens on sheet 1',
  async ({ page }) => {
    await openLayout(page, drawing(['ONE', 'TWO', 'THREE']));
    await page.locator('[data-sheet-thumb="3"]').click();
    await leaveViaModel(page);
    expect((await view(page)).sheet).toBe(3);

    // TWO went: THREE is now the second sheet.
    await store(page, drawing(['ONE', 'THREE']));
    await enterLayout(page);
    expect((await view(page)).sheet).toBe(2);

    // Another house altogether: no sheet of that name, so sheet 1.
    await store(page, drawing(['SITE PLAN', 'MAIN FLOOR', 'ELEVATIONS']));
    await enterLayout(page);
    expect((await view(page)).sheet).toBe(1);
  });
