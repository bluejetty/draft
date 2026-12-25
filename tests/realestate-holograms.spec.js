// WHAT IS BROUGHT IN SHOWS ON THE REAL ESTATE PLAN. jb, 25 Dec 2026, asked
// whether the page should show the suites and care rooms: "Show suites
// there". It drew an empty shell, and a drawing made of holograms alone was
// offered no plan at all.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const V = (x, z) => ({ x, y: 0, z });
const LEVELS = [{ id: 1, name: 'FOUNDATION', elev: -8 }, { id: 3, name: 'MAIN FL', elev: 0 }];
const ring = (p, x0, z0, x1, z1) => [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]
  .map(([a, b, c, d], i) => ({ id: `${p}${i}`, start: V(a, b), end: V(c, d), levelId: 3, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8 }));
const holo = (over = {}) => ({ id: 'h1', name: '1BD', mode: 'suite', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0,
  source: { version: 1, levels: LEVELS, walls: ring('s', 15, 10, 25, 20),
    roomTags: [{ id: 1, at: V(20, 15), levelId: 3, view: 'plan', name: 'CARE ROOM', areaSqFt: 0, stamped: true, layer: 'ROOM-IDS-AREA' }] },
  ...over });
const house = holograms => ({ version: 1, levels: LEVELS, walls: ring('m', 0, 0, 40, 30), holograms });

async function open(page, saved) {
  await h.suppressEntryCoach(page);
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => !!window.SharedFileStore, null, { timeout: 15000 });
  await page.evaluate(async ({ bucket, saved }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: h.STORAGE_BUCKET, saved });
  await page.addInitScript(() => {
    window.__ink = [];
    const P = CanvasRenderingContext2D.prototype, fillText = P.fillText;
    P.fillText = function (text) { window.__ink.push(String(text)); return fillText.apply(this, arguments); };
  });
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => window.__ink.includes('MAIN FL'), null, { timeout: 20000 });
  await page.waitForTimeout(300);
}

test('a suite placed in the house is on the plan, with its room name', async ({ page }) => {
  await open(page, house([holo()]));
  expect(await page.evaluate(() => window.__ink)).toContain('CARE ROOM');
});

test('a hidden one stays off it', async ({ page }) => {
  await open(page, house([holo({ hidden: true })]));
  expect(await page.evaluate(() => window.__ink)).not.toContain('CARE ROOM');
});

test('a drawing of brought in buildings alone gets its plan', async ({ page }) => {
  await open(page, { version: 1, levels: LEVELS, walls: [], holograms: [holo({ mode: 'building' })] });
  expect(await page.evaluate(() => window.__ink)).toContain('CARE ROOM');
});

// The painter by itself, written down stroke by stroke as a customer's copy
// is: solid walls in the page's own ink, where the suite stands, and TEXT OFF
// writing no words into the copy either.
test('drawn in the house\'s ink, where it stands, and TEXT OFF is off in a customer\'s copy', async ({ page }) => {
  await open(page, house([holo()]));
  const run = over => page.evaluate(([drawing, over]) => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 300;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const rec = window.DraftSheetStyles.record(ctx);
    drawing.holograms.forEach(x => Object.assign(x, over));
    const drew = window.DraftHologram.paintListing(rec.ctx, p => ({ x: p.x * 10, y: p.z * 10 }), drawing, 3, {});
    const d = ctx.getImageData(0, 0, 400, 300).data;
    const at = (x, y) => { const i = (y * 400 + x) * 4; return d[i + 3] > 128 && d[i] < 80 && d[i + 1] < 80 && d[i + 2] < 80; };
    let blue = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128 && d[i + 2] > d[i] + 40) blue += 1;
    return { drew, blue, wall: at(200, 100), empty: at(80, 100),
      words: rec.ops().filter(o => o[0] === 'fillText').map(o => o[1]) };
  }, [house([holo()]), over]);
  for (const mode of ['suite', 'building']) {
    const on = await run({ mode });
    expect(on.drew).toBe(true);
    expect(on.wall, `${mode} wall, solid`).toBe(true);
    expect(on.empty).toBe(false);
    expect(on.blue, `${mode} not in a file's colour`).toBe(0);
    expect(on.words).toContain('CARE ROOM');
  }
  const off = await run({ layersOwn: true, layersOff: ['HOLO-TEXT'] });
  expect(off.wall).toBe(true);
  expect(off.words).toEqual([]);
});
