// A WINDOW TRIMMED MORE THAN 40" KEEPS ITS SIZE (jb, 2 Dec 2026: "i moved
// this window smaller onthe the pages several times, and when i go back later
// it is enlarged at the top again").
//
// A site plan's natural frame takes in every lot and street string, so at
// 1" = 10' it can be six feet of paper tall. Trimming it down to an 11x17
// sheet needs more than 40" off a side, and the file reader used to cap each
// side of a crop at 40": every reload grew the window back out over the paper
// by whatever was over the cap.
const { test, expect } = require('@playwright/test');

const BUCKET = 'model-drawing';
const point = (x, z) => ({ x, y: 0, z });

// A long, thin lot of walls: 600 ft deep, so at 1" = 10' the frame is 60" tall.
function tallDrawing(crop) {
  const wall = (id, sx, sz, ex, ez) => ({
    id, start: point(sx, sz), end: point(ex, ez), levelId: 1, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left',
  });
  return {
    version: 1,
    levels: [{ id: 0, name: 'FOUNDATION', elev: -8 }, { id: 1, name: 'MAIN FL', elev: 0 }],
    walls: [wall(1, 0, 0, 40, 0), wall(2, 40, 0, 40, 600), wall(3, 40, 600, 0, 600), wall(4, 0, 600, 0, 0)],
    layout: {
      auto: false, nextViewportId: 2, sheets: [{ title: '' }],
      viewports: [{ id: 1, kind: 'plan', levelId: 1, pif: 0.1, xIn: 8.5, yIn: 5.5, sheet: 1, crop }],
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

const windowIn = page => page.evaluate(() => {
  const p = window.__layoutPage;
  const v = p.state.viewports.find(vp => vp.id === 1);
  return { crop: v.crop, win: p._viewportRectIn(v) };
});

test('a crop of more than 40" off a side comes back the same after a reload', async ({ page }) => {
  const crop = { l: 0, t: 45.5, r: 0, b: 5 };
  await openLayout(page, tallDrawing(crop));
  const first = await windowIn(page);
  expect(first.crop.t, 'the top crop was cut back on load').toBeCloseTo(45.5, 6);
  // About 60" less 45.5" and 5" (plus the frame's own small allowance);
  // capped at 40" it came back 5.5" taller.
  expect(first.win.hIn).toBeLessThan(10);

  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const again = await windowIn(page);
  expect(again.win.yIn, 'the window top moved on reload').toBeCloseTo(first.win.yIn, 6);
  expect(again.win.hIn, 'the window grew on reload').toBeCloseTo(first.win.hIn, 6);
});

test('the reader keeps a big crop but still refuses nonsense', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const read = await page.evaluate(saved => {
    const out = window.DraftDrawingFormat.layout(saved.layout, new Set([0, 1]));
    return out.viewports[0].crop;
  }, tallDrawing({ l: -60, t: 45.5, r: 1e9, b: 'x' }));
  expect(read.l).toBe(-60);
  expect(read.t).toBe(45.5);
  expect(read.r).toBeLessThan(1e6);
  expect(read.b).toBe(0);
});
