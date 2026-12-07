// THE ELECTRIC ON THE SHEETS (jb, 6 Dec 2026), step 4 of the AUTO ELECTRIC
// PLAN: "make the ELECTRIC PLAN a seperetate Layout Viewport" a floor, dealt
// "last"; the electric sheet shows "just the walls and fixtures etc and the
// electric stuff", no dims; the legend on it; RED in colour, "thin-med black
// in b/w"; the smoke alarms on the floor plan sheets too ("BOTH").
const { test, expect } = require('@playwright/test');

const BUCKET = 'model-drawing';
const point = (x, z) => ({ x, y: 0, z });
const wall = (id, levelId, sx, sz, ex, ez) => ({ id, start: point(sx, sz), end: point(ex, ez), levelId, view: 'plan',
  wallType: 'stud_2x6', baseHeight: 0, topHeight: 8 });
const box = (levelId, p) => [wall(`${p}n`, levelId, 0, 0, 24, 0), wall(`${p}e`, levelId, 24, 0, 24, 16),
  wall(`${p}s`, levelId, 24, 16, 0, 16), wall(`${p}w`, levelId, 0, 16, 0, 0)];
const DEVICES = [
  { id: 's1', levelId: 3, kind: 'switch', wallId: 'mw', offset: 3, side: 1 },
  { id: 'l1', levelId: 3, kind: 'light', at: point(12, 8), switchId: 's1' },
  { id: 'o1', levelId: 3, kind: 'outlet', wallId: 'mn', offset: 6, side: 1 },
  { id: 'sd', levelId: 3, kind: 'smoke', at: point(6, 6) },
  { id: 'u1', levelId: 5, kind: 'light', at: point(10, 8) },
  { id: 'u2', levelId: 5, kind: 'co-smoke', at: point(14, 8) },
];
const saved = () => ({
  version: 1,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  walls: [...box(5, 'u'), ...box(3, 'm')],
  fenestrations: [{ id: 'd1', wallId: 'ms', levelId: 3, view: 'plan', type: 'door', offset: 8, width: 3, sillHeight: 0, headHeight: 6.67, doorType: 'ext' }],
  fixtures: [], roomTags: [{ id: 1, levelId: 3, name: 'GREAT ROOM', at: point(12, 10) }],
  dimensions: [{ id: 7, levelId: 3, view: 'plan', layer: 'A-DIMS-EXT', auto: true, start: point(0, -3), end: point(24, -3) }],
  electricDevices: DEVICES,
});

// What drawPlan lays down for one viewport: every word, the red ink on the
// sheet, and the ink at the light's and the smoke alarm's spots.
const sheetOf = (page, levelId, view, env = {}) => page.evaluate(({ saved, levelId, view, env }) => {
  const canvas = document.createElement('canvas');
  canvas.width = 1200; canvas.height = 900;
  const ctx = canvas.getContext('2d');
  const words = [];
  const fill = ctx.fillText.bind(ctx);
  ctx.fillText = (text, ...rest) => { words.push(String(text)); return fill(text, ...rest); };
  const toS = p => ({ x: 100 + p.x * 30, y: 100 + p.z * 30 });
  window.DraftLayoutPlan.drawPlan(ctx, toS, saved, levelId, { view, inkScale: 1, ...env, layersOff: env.layersOff ? new Set(env.layersOff) : null });
  const px = ctx.getImageData(0, 0, 1200, 900).data;
  let red = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    if (px[i] > 150 && px[i + 1] < 80 && px[i + 2] < 80) red += 1;
  }
  // The ink at a spot (the walls are far from both).
  const at = (x, z) => { const s = toS(point(x, z)); const d = ctx.getImageData(s.x - 12, s.y - 12, 24, 24).data;
    let n = 0, r = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; if (d[i] < 60 && d[i + 1] < 60 && d[i + 2] < 60) n += 1; if (d[i] > 150 && d[i + 1] < 80) r += 1; }
    return { black: n, red: r }; };
  function point(x, z) { return { x, y: 0, z }; }
  return { words: words.join(' | '), red, light: at(12, 8), smoke: at(6, 6) };
}, { saved: saved(), levelId, view, env });

test.beforeEach(async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
});

test('the ELECTRIC sheet draws the marks in red, the wires, and no auto dims or room tags', async ({ page }) => {
  const r = await sheetOf(page, 3, 'e-power');
  expect(r.light.red).toBeGreaterThan(10);
  expect(r.smoke.red).toBeGreaterThan(10);
  expect(r.words).toContain('$');
  expect(r.words).toContain('SD');
  expect(r.words).not.toContain(`24'-0"`);      // the auto dim is not on it
  expect(r.words).not.toContain('GREAT ROOM'); // nor the room tag
  // The FLOOR PLAN sheet of the same floor: the dim and the tag, the SD, and
  // none of the rest.
  const plan = await sheetOf(page, 3, 'plan');
  expect(plan.words).toContain('GREAT ROOM');
  expect(plan.smoke.red).toBeGreaterThan(10);
  expect(plan.light.red).toBe(0);
  expect(plan.words).not.toContain('$');
});

test('B&W: the electric prints a black line, no red; SHOW LAYERS E-POWER off takes it away', async ({ page }) => {
  const mono = await sheetOf(page, 3, 'e-power', { electricMono: true });
  expect(mono.red).toBe(0);
  expect(mono.light.black).toBeGreaterThan(10);
  const off = await sheetOf(page, 3, 'e-power', { layersOff: ['E-POWER'] });
  expect(off.light.red).toBe(0);
  expect(off.smoke.red).toBeGreaterThan(10); // the alarms ride E-SAFETY
});

async function openLayout(page, drawing) {
  await page.evaluate(async ({ bucket, saved }) => {
    localStorage.clear();
    const file = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(file, bucket);
  }, { bucket: BUCKET, saved: drawing });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.waitForFunction(() => Number(document.body.dataset.layoutSaveSeq || 0) > 0
    && document.body.dataset.layoutSaveDirty !== '1');
}
const savedLayout = page => page.evaluate(async bucket => {
  const file = await window.SharedFileStore.loadSharedFile(bucket);
  return file ? JSON.parse(await file.text()).layout : null;
}, BUCKET);

test('one ELECTRIC PLAN a wired floor, top floor first, last in the set, its legend beside it', async ({ page }) => {
  await openLayout(page, saved());
  const layout = await savedLayout(page);
  const titles = layout.sheets.map(s => s.title);
  expect(titles.slice(-2)).toEqual(['2ND FL ELECTRIC PLAN', 'MAIN FL ELECTRIC PLAN']);
  const onSheet = n => layout.viewports.filter(v => v.sheet === n).map(v => [v.kind, v.levelId, v.view]);
  expect(onSheet(titles.length - 1)).toEqual([['plan', 5, 'e-power']]);
  expect(onSheet(titles.length)).toEqual([['plan', 3, 'e-power']]);
  // The legend, on the sheet as it prints, in colour and in B&W.
  const legend = await page.evaluate(n => {
    const lp = window.__layoutPage;
    const words = [];
    const canvas = document.createElement('canvas');
    canvas.width = 2000; canvas.height = 1400;
    const ctx = canvas.getContext('2d');
    const fill = ctx.fillText.bind(ctx);
    ctx.fillText = (t, ...r) => { words.push(String(t)); return fill(t, ...r); };
    lp._paintSheet(ctx, canvas, { zoom: 40, panX: 0, panY: 0 }, n, { print: true });
    return words;
  }, titles.length);
  expect(legend).toContain('ELECTRICAL LEGEND');
  expect(legend).toContain('110V AC POWER OUTLET');
  expect(legend).toContain('SWITCH/LIGHT WIRE');
});

test('the print package offers COLOUR and B&W, kept between visits', async ({ page }) => {
  await openLayout(page, saved());
  await page.locator('[data-layout-print]').click();
  await expect(page.locator('[data-print-ink="colour"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-print-ink="bw"]').click();
  await expect(page.locator('[data-print-ink="bw"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.__layoutPage._printInk())).toBe('bw');
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  expect(await page.evaluate(() => window.__layoutPage._printInk())).toBe('bw');
});
