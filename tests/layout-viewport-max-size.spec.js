// NO VIEWPORT MORE THAN 10% BIGGER THAN THE PAPER (jb, 14 Dec 2026: "the
// viewport keep going way off the screen and i can't grab them to reduce
// size" ... "make it so the viewport can only go 10% bigger than the layout
// pag MAX").
//
// A plan's natural frame takes in everything on its level, so one stray dim
// or note far from the house, or a bigger scale, makes the frame run feet off
// an 11x17 sheet with its grips out of reach.
const { test, expect } = require('@playwright/test');

const BUCKET = 'model-drawing';
const point = (x, z) => ({ x, y: 0, z });

// A house 40 ft square and one wall 300 ft away: at 1/4" = 1'-0" the frame
// is about 85" tall.
function strayDrawing(viewport) {
  const wall = (id, sx, sz, ex, ez) => ({
    id, start: point(sx, sz), end: point(ex, ez), levelId: 1, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left',
  });
  return {
    version: 1,
    levels: [{ id: 0, name: 'FOUNDATION', elev: -8 }, { id: 1, name: 'MAIN FL', elev: 0 }],
    walls: [wall(1, 0, 0, 40, 0), wall(2, 40, 0, 40, 40), wall(3, 40, 40, 0, 40), wall(4, 0, 40, 0, 0),
      wall(5, 0, 340, 10, 340)],
    layout: {
      auto: false, nextViewportId: 2, sheets: [{ title: '' }],
      viewports: [{ id: 1, kind: 'plan', levelId: 1, pif: 0.25, xIn: 8.5, yIn: 5.5, sheet: 1, ...viewport }],
    },
  };
}

async function openLayout(page, drawing) {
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
  }, { bucket: BUCKET, saved: drawing });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
}

const read = page => page.evaluate(() => {
  const p = window.__layoutPage;
  const v = p.state.viewports.find(vp => vp.id === 1);
  return { paper: p._paperIn(), nat: p._naturalRectIn(v), win: p._viewportRectIn(v),
    grips: p._cropHandlesIn(v), crop: v.crop || null };
});

test('a frame far taller than the sheet is drawn no more than 10% bigger than the paper', async ({ page }) => {
  await openLayout(page, strayDrawing({}));
  const { paper, nat, win, grips } = await read(page);
  expect(nat.hIn, 'the stray wall should make the natural frame huge').toBeGreaterThan(paper.ph * 3);
  expect(win.hIn).toBeLessThanOrEqual(paper.ph * 1.1 + 1e-6);
  expect(win.wIn).toBeLessThanOrEqual(paper.pw * 1.1 + 1e-6);
  // Every grip within 5% of the paper's edge, so all are in reach.
  grips.forEach(g => {
    expect(g.yIn).toBeGreaterThanOrEqual(-paper.ph * 0.1 - 1e-6);
    expect(g.yIn).toBeLessThanOrEqual(paper.ph * 1.1 + 1e-6);
  });
});

test('a runaway crop from an old file comes in to the cap, and a grip then shrinks it', async ({ page }) => {
  // Grown out 60" at the bottom: the window an old file might hold.
  await openLayout(page, strayDrawing({ crop: { l: 0, t: 0, r: 0, b: -60 } }));
  const before = await read(page);
  expect(before.win.hIn).toBeLessThanOrEqual(before.paper.ph * 1.1 + 1e-6);

  // Select it and drag the bottom grip up 3".
  const after = await page.evaluate(() => {
    const p = window.__layoutPage;
    p.state.selectedViewportId = 1;
    const v = p.state.viewports.find(vp => vp.id === 1);
    const s = p._cropHandlesIn(v).find(h => h.handle === 's');
    const canvas = p._canvas;
    const r = canvas.getBoundingClientRect();
    const { zoom, panX, panY } = p.state;
    const at = (xIn, yIn) => ({ clientX: r.left + xIn * zoom + panX, clientY: r.top + yIn * zoom + panY,
      button: 0, bubbles: true });
    // Through the page's own handlers, with what _sheetPointIn reads.
    const down = at(s.xIn, s.yIn);
    p._onMouseDown({ ...down, preventDefault() {} });
    p._onMouseMove({ ...at(s.xIn, s.yIn - 3), preventDefault() {} });
    p._onMouseUp({});
    const now = p.state.viewports.find(vp => vp.id === 1);
    return { win: p._viewportRectIn(now), sY: s.yIn };
  });
  expect(after.win.yIn + after.win.hIn).toBeCloseTo(after.sY - 3, 3);
  expect(after.win.hIn).toBeLessThan(before.win.hIn - 2.9);
});

test('a small window is left as it is', async ({ page }) => {
  await openLayout(page, strayDrawing({ crop: { l: 1, t: 1, r: 1, b: 80 } }));
  const { win, nat } = await read(page);
  expect(win.hIn).toBeCloseTo(nat.hIn - 81, 6);
});
