// THE STOREY BELOW, OF BUILDINGS BROUGHT IN AS HOLOGRAMS.
//
// jb, 24 Dec 2026, on a compiled plan (PHASE 1, one storey; PHASE 2, two):
// "on the second floor can we show the outline of the main floor in a grey,
// light line (or maybe should show a light line for the roof too because its
// kindof on the second floor)", "just the ext wall ... so then the
// construction plan gets printed it will show too".
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const LEVELS = [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
  { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }];
const box = (x0, z0, x1, z1) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
const walls = (id, levelId, pts) => pts.map((p, i) => ({
  id: `${id}${i}`, start: { ...p, y: 0 }, end: { ...pts[(i + 1) % 4], y: 0 }, levelId, view: 'plan',
  wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' }));
const roof = (id, pts) => ({ id, levelId: 7, points: pts, overhang: 2, pitch: 4, fascia: 5.5 });
const outline = (id, levelId, pts) => ({ id, levelId, points: pts });
const holo = (id, x, source) => ({ id, name: id, fileName: `${id}.draft`, x, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0,
  source: { version: 1, levels: LEVELS, ...source } });
const ONE = box(0, 0, 40, 20), TWO = box(0, 0, 30, 20);
// PHASE1 stands 40 ft along, so a loop drawn unplaced is caught.
const drawing = () => ({
  version: 1, board: 'drafting', planTurn: 0, levels: LEVELS, activeLevelIdx: 2,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], groups: [], underlays: [],
  holograms: [
    holo('PHASE1', 40, { walls: walls('a', 3, ONE), outlines: [outline('o1', 3, ONE)], roofs: [roof('low', box(-2, -2, 42, 22))] }),
    holo('PHASE2', 0, { walls: [...walls('b', 3, ONE), ...walls('c', 5, TWO)],
      outlines: [outline('o2', 3, ONE), outline('o3', 5, TWO)], roofs: [roof('high', box(-2, -2, 32, 22))] }),
  ],
  layout: { auto: false, nextViewportId: 2, sheets: [{ title: '' }],
    viewports: [{ id: 1, kind: 'plan', levelId: 5, view: 'plan', pif: 0.125, xIn: 7.5, yIn: 5, sheet: 1 }] },
});

async function open(page, url, saved) {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.evaluate(async ({ bucket, s }) => {
    localStorage.clear();
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(s)], 'model-drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, s: saved });
  await page.goto(url);
  if (url.includes('LAYOUT')) await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  else await expect(page.locator('#readout')).toBeAttached();
}
const belowOf = (page, s, level) => page.evaluate(({ d, l }) => window.DraftHologram.below(d, l)
  .map(b => ({ id: b.holo.id, roofs: b.roofs.map(r => r.id), x: b.loops.flat().map(p => p.x) })), { d: s, l: level });

test('the 2nd floor shows each building\'s main floor and only the lower roof', async ({ page }) => {
  const s = drawing();
  await open(page, '/LAYOUT.html', s);
  const got = await belowOf(page, s, 5);
  expect(got.map(b => [b.id, b.roofs])).toEqual([['PHASE1', ['low']], ['PHASE2', []]]);
  expect([Math.min(...got[0].x), Math.max(...got[0].x)]).toEqual([40, 80]);
  expect([Math.min(...got[1].x), Math.max(...got[1].x)]).toEqual([0, 40]);
  // Nothing under the main floor.
  expect(await belowOf(page, s, 3)).toEqual([]);
  // A storey of walls with no outline: its own roof is not taken for a lower one.
  s.holograms[1].source.outlines.pop();
  expect((await belowOf(page, s, 5))[1].roofs).toEqual([]);
  // Same footprint above and below: no second line under the first.
  s.holograms[1].source.outlines.push(outline('o3', 5, ONE));
  expect((await belowOf(page, s, 5))[1].x).toEqual([]);
  // A suite is not a building.
  s.holograms[0].source.suiteKind = 'residential';
  expect((await belowOf(page, s, 5)).map(b => b.id)).not.toContain('PHASE1');
});

test('the sheet frames it and prints it light and grey, and EXISTING off takes it away', async ({ page }) => {
  await open(page, '/LAYOUT.html', drawing());
  const read = () => page.evaluate(() => {
    const app = globalThis.eval('page');
    const c = document.querySelector('[data-layout-canvas]');
    const k = c.width / c.getBoundingClientRect().width;
    const { zoom, panX, panY } = app.state;
    const v = app._sheetViewports(1)[0], b = app._planBounds(5);
    // PHASE1's half of the window: x 50 to 78 ft, clear of the frame.
    const sx = x => Math.round((panX + (v.xIn + (x - (b.minX + b.maxX) / 2) * v.pif) * zoom) * k);
    const sz = z => Math.round((panY + (v.yIn + (z - (b.minZ + b.maxZ) / 2) * v.pif) * zoom) * k);
    const x0 = sx(50), y0 = sz(-1.5);
    const d = c.getContext('2d').getImageData(x0, y0, sx(78) - x0, sz(21.5) - y0).data;
    let light = 0, dark = 0, colour = 0;
    for (let i = 0; i < d.length; i += 4) {
      const lo = Math.min(d[i], d[i + 1], d[i + 2]), hi = Math.max(d[i], d[i + 1], d[i + 2]);
      if (lo < 235) light += 1;
      if (lo < 110) dark += 1;
      if (hi - lo > 12) colour += 1;
    }
    return { light, dark, colour, maxX: b.maxX };
  });
  const on = await read();
  expect(on.maxX).toBeGreaterThanOrEqual(82);
  expect(on.light).toBeGreaterThan(200);
  expect(on.dark).toBe(0);
  expect(on.colour).toBe(0);
  const off = drawing();
  off.layout.viewports[0].hologram = { existing: false };
  await open(page, '/LAYOUT.html', off);
  expect((await read()).light).toBe(0);
});

test('MODEL draws it on the 2nd floor, and BG on MAIN FL shows the buildings', async ({ page }) => {
  await page.addInitScript(() => {
    window.__below = 0;
    window.__bg = [];
    const wait = setInterval(() => {
      const H = window.DraftHologram;
      if (!H) return;
      clearInterval(wait);
      window.DraftHologram = { ...H,
        paintBelow: (...a) => { const drew = H.paintBelow(...a); if (drew) window.__below += 1; return drew; },
        paint: (ctx, toS, saved, level, env) => {
          const drew = H.paint(ctx, toS, saved, level, env);
          if (drew) window.__bg.push([Number(level), env?.noWords === true]);
          return drew;
        } };
    }, 1);
  });
  await open(page, '/MODEL.html?level=5&view=plan', drawing());
  await expect.poll(() => page.evaluate(() => window.__below)).toBeGreaterThan(0);
  const main = page.locator('[data-seat="3:plan"] [data-seat-bg]');
  await h.openModelRail(page);
  await page.evaluate(() => { window.__bg = []; });
  await main.click();
  await expect.poll(() => page.evaluate(() => window.__bg.some(([l, quiet]) => l === 3 && quiet))).toBe(true);
});
