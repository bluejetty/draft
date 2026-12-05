// THE ROUND EDITING DOTS STAY IN MODEL (jb, 3-4 Dec 2026).
//
// On the TIMBER CONSTRUCTION LAYOUT PDF: "lets not show those, just for
// editing not on printin", then "they aren't on the wall (which is good)"
// but "showing on the doors and windows still ... can you take them off in
// the cont. layout (keep them in model".
//
// The dots are the painters' own: render-2d drawWallSeg2D's centreline end
// dots, drawOpening2D's centre grab dot and drawRoof2D's corner handles, each
// left off when its env says isPrinting (proto/render-2d-harness.js pins
// that). What this pins is that every LAYOUT sheet SAYS so: each call the
// sheets make to those three painters carries isPrinting.
const { test, expect } = require('@playwright/test');

const BUCKET = 'model-drawing';
const point = (x, z) => ({ x, y: 0, z });
function drawing() {
  const wall = (id, levelId, view, sx, sz, ex, ez, top) => ({
    id, start: point(sx, sz), end: point(ex, ez), levelId, view,
    wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6',
    baseHeight: 0, topHeight: top, refLine: 'left',
  });
  const ring = (idBase, levelId, view, top) => [
    wall(idBase + 1, levelId, view, 0, 0, 36, 0, top),
    wall(idBase + 2, levelId, view, 36, 0, 36, 26, top),
    wall(idBase + 3, levelId, view, 36, 26, 0, 26, top),
    wall(idBase + 4, levelId, view, 0, 26, 0, 0, top),
  ];
  return {
    version: 1,
    levels: [
      { id: 7, name: 'ROOF', elev: 9 },
      { id: 3, name: 'MAIN FL', elev: 0 },
      { id: 1, name: 'FOUNDATION', elev: -9 },
    ],
    walls: [...ring(0, 3, 'plan', 8.09), ...ring(10, 1, 'foundation', 8)],
    roofs: [{
      id: 1, levelId: 7, pitch: 4, overhang: 1.5,
      points: [{ x: -1.5, z: -1.5 }, { x: 37.5, z: -1.5 }, { x: 37.5, z: 27.5 }, { x: -1.5, z: 27.5 }],
      edges: ['eave', 'gable', 'eave', 'gable'],
    }],
    outlines: [],
    cuts: [],
    fenestrations: [
      { id: 1, levelId: 3, wallId: 1, type: 'door', offset: 6, width: 3 },
      { id: 2, levelId: 3, wallId: 2, type: 'window', offset: 10, width: 4 },
    ],
    layout: { auto: true },
  };
}

test('every LAYOUT sheet paints walls, doors, windows and roofs as printing', async ({ page }) => {
  await page.addInitScript(() => {
    // Wrap the three painters as render-2d.js publishes them (the object is
    // frozen, so the wrap goes on the way in) and note each env's say.
    window.__printSays = { drawWallSeg2D: [], drawOpening2D: [], drawRoof2D: [] };
    const envAt = { drawWallSeg2D: 6, drawOpening2D: 4, drawRoof2D: 4 };
    let held;
    Object.defineProperty(window, 'DraftRender2D', {
      configurable: true,
      get: () => held,
      set: value => {
        const copy = { ...value };
        Object.entries(envAt).forEach(([name, at]) => {
          const real = value[name];
          copy[name] = (...args) => {
            window.__printSays[name].push(Boolean(args[at] && args[at].isPrinting));
            return real(...args);
          };
        });
        held = Object.freeze(copy);
      },
    });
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
  }, { bucket: BUCKET, saved: drawing() });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const sheets = page.locator('[data-layout-sheet]');
  const n = await sheets.count();
  for (let i = 0; i < n; i += 1) {
    await sheets.nth(i).click();
    await page.waitForTimeout(250);
  }
  const says = await page.evaluate(() => window.__printSays);
  // Each painter was reached, and never told it was on the board.
  Object.entries(says).forEach(([name, list]) => {
    expect(list.length, `${name} drew on some sheet`).toBeGreaterThan(0);
    expect(list.filter(v => !v).length, `${name} calls without isPrinting`).toBe(0);
  });
});
