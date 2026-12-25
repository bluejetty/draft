// A SHEET VIEWPORT'S TEXT SIZE. jb, 25 Dec 2026, of room names piling up on a
// small scale sheet: "i might need to adjust the sizes of text for drawings,
// don't take out tight names automatically, allow the user to adjust it or
// turn it off if he wants too".
const { test, expect } = require('@playwright/test');

const BUCKET = 'model-drawing';
const V = (x, z) => ({ x, y: 0, z });
const LEVELS = [{ id: 1, name: 'FOUNDATION', elev: -8 }, { id: 3, name: 'MAIN FL', elev: 0 }];
const ring = (p, x0, z0, x1, z1) => [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]
  .map(([a, b, c, d], i) => ({ id: `${p}${i}`, start: V(a, b), end: V(c, d), levelId: 3, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8 }));
const tag = (id, name, x, z, over) => ({ id, at: V(x, z), levelId: 3, view: 'plan', name, areaSqFt: 0, stamped: true,
  layer: 'ROOM-IDS-AREA', ...over });
const drawing = (viewports, over = {}) => ({
  version: 1, levels: LEVELS, walls: ring('m', 0, 0, 40, 30),
  fenestrations: ['m0', 'm1', 'm2', 'm3'].map((wallId, i) => ({ id: `w${i}`, wallId, levelId: 3, view: 'plan', type: 'window',
    layer: 'A-GLAZ', offset: 15, width: 6, sillHeight: 2, headHeight: 7 })),
  roomTags: [tag(1, 'KITCHEN', 8, 8), tag(2, 'TALL TAG', 30, 25, { heightFt: 1 })],
  notes: [{ id: 1, levelId: 3, view: 'plan', anchor: V(30, 6), text: V(33, 8), end: 'arrow', value: 'SEE NOTE', body: 'SEE NOTE', layer: 'A-ANNO-NOTE' }],
  dimensions: [{ id: 5, start: V(0, 15), end: V(12, 15), levelId: 3, view: 'plan', layer: 'A-DIMS-HAND', offset: 0 }],
  holograms: [{ id: 'h1', name: '1BD', mode: 'suite', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0,
    source: { version: 1, levels: LEVELS, walls: ring('s', 15, 10, 25, 20), roomTags: [tag(1, 'SUITE BED', 20, 15)] } }],
  layout: { auto: false, nextViewportId: 9, sheets: [{ title: '' }], viewports },
  ...over });
const PLAN = { id: 1, kind: 'plan', levelId: 3, view: 'plan', pif: 0.125, xIn: 8, yIn: 5, sheet: 1 };
const ELEV = { id: 2, kind: 'elevation', elevId: 'E1', pif: 0.25, xIn: 8, yIn: 5, sheet: 1 };

// Every word painted, with the pixel height it was painted at.
async function open(page, saved, url = '/LAYOUT.html') {
  await page.addInitScript(() => {
    window.__words = {};
    const P = CanvasRenderingContext2D.prototype, fillText = P.fillText;
    P.fillText = function (text) {
      const t = this.getTransform();
      window.__words[String(text)] = parseFloat(/([\d.]+)px/.exec(this.font)[1]) * Math.hypot(t.a, t.b);
      return fillText.apply(this, arguments);
    };
  });
  await page.goto(url);
  await page.waitForFunction(() => !!window.SharedFileStore);
  await page.evaluate(async ({ bucket, s }) => {
    await window.SharedFileStore.saveSharedFile(new File([JSON.stringify(s)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, s: saved });
  await page.reload();
  if (url === '/LAYOUT.html') await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.waitForFunction(() => Object.keys(window.__words).length > 3);
  await page.waitForTimeout(400);
}
const savedFile = page => page.evaluate(async b => JSON.parse(await (await window.SharedFileStore.loadSharedFile(b)).text()), BUCKET);
const words = async (page, act) => {
  await page.evaluate(() => { window.__words = {}; });
  if (act) await act();
  await page.waitForTimeout(400);
  return page.evaluate(() => window.__words);
};
async function openCard(page) {
  const box = await page.locator('[data-layout-canvas]').boundingBox();
  const zoom = Math.min((box.width - 120) / 17, (box.height - 120) / 11);
  await page.mouse.click(box.x + (box.width - 17 * zoom) / 2 + 8 * zoom, box.y + (box.height - 11 * zoom) / 2 + 5 * zoom, { button: 'right' });
  await page.locator('[data-context-item="text-size"]').click();
  await expect(page.locator('[data-layers-card]')).toContainText('TEXT SIZE');
}
const near = (a, b) => expect(a / b, `${a} over ${b}`).toBeCloseTo(1, 2);

test('room names shrink on their own, a suite\'s too, kept in the file and undone', async ({ page }) => {
  await open(page, drawing([PLAN]));
  await openCard(page);
  const row = page.locator('[data-text-kind="names"]');
  const before = await words(page, () => row.locator('[data-text-step="1"]').click().then(() => row.locator('[data-text-step="-1"]').click()));
  await expect(row.locator('[data-text-now]')).toHaveText('100%');
  near(before['SUITE BED'], before.KITCHEN);
  for (let i = 0; i < 5; i += 1) await row.locator('[data-text-step="-1"]').click();
  await expect(row.locator('[data-text-now]')).toHaveText('50%');
  const after = await words(page, () => row.locator('[data-text-step="-1"]').click().then(() => row.locator('[data-text-step="1"]').click()));
  for (const name of ['KITCHEN', 'TALL TAG', 'SUITE BED']) near(after[name], before[name] / 2);
  near(after['SEE NOTE'], before['SEE NOTE']);
  near(after["12'-0\""], before["12'-0\""]);
  await page.waitForTimeout(600);
  expect((await savedFile(page)).layout.viewports[0].textSize).toEqual({ names: 0.5 });
  const reset = await words(page, () => page.locator('[data-text-reset]').click());
  near(reset.KITCHEN, before.KITCHEN);
  await page.waitForTimeout(600);
  expect((await savedFile(page)).layout.viewports[0].textSize).toBeUndefined();
});

test('dimensions and notes each have their own size', async ({ page }) => {
  await open(page, drawing([PLAN]));
  const before = await words(page, () => page.reload().then(() => page.waitForFunction(() => document.body.dataset.layoutReady === '1')));
  await open(page, drawing([{ ...PLAN, textSize: { dims: 2, other: 0.5 } }]));
  const after = await page.evaluate(() => window.__words);
  near(after["12'-0\""], before["12'-0\""] * 2);
  near(after['SEE NOTE'], before['SEE NOTE'] / 2);
  near(after.KITCHEN, before.KITCHEN);
});

test('OFF takes the names away and is SHOW LAYERS\' own switch', async ({ page }) => {
  await open(page, drawing([PLAN]));
  await openCard(page);
  const off = await words(page, () => page.locator('[data-text-kind="names"] [data-text-onoff]').click());
  expect(off.KITCHEN).toBeUndefined();
  expect(off['SUITE BED']).toBeUndefined();
  expect(off['SEE NOTE']).toBeGreaterThan(0);
  await page.waitForTimeout(600);
  expect((await savedFile(page)).layout.viewports[0].layersOff).toEqual(['ROOM-IDS-AREA']);
});

test('an elevation\'s window sizes shrink or go off, its other words stay', async ({ page }) => {
  const size = w => Object.entries(w).find(([k]) => /^W \d+/.test(k));
  await open(page, drawing([ELEV]));
  const before = await page.evaluate(() => window.__words);
  expect(size(before)).toBeTruthy();
  await openCard(page);
  const row = page.locator('[data-text-kind="sizes"]');
  for (let i = 0; i < 4; i += 1) await row.locator('[data-text-step="-1"]').click();
  const small = await words(page, () => row.locator('[data-text-step="-1"]').click());
  near(size(small)[1], size(before)[1] / 2);
  const off = await words(page, () => row.locator('[data-text-onoff]').click());
  expect(size(off)).toBeUndefined();
  const other = Object.keys(before).find(k => /^\+?\d+'-/.test(k));
  expect(other).toBeTruthy();
  near(off[other], before[other]);
});

test('the REAL ESTATE PLAN has it too', async ({ page }) => {
  await open(page, drawing([]), '/REALESTATEPLAN.html');
  const before = await page.evaluate(() => window.__words);
  const canvas = page.locator('#sheet, canvas').first();
  const at = await page.evaluate(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await canvas.waitFor();
  await page.mouse.click(at.x + at.w * 0.3, at.y + at.h * 0.7, { button: 'right' });
  await page.getByText('TEXT SIZE', { exact: true }).click();
  const row = page.locator('#rp-card [data-text-kind="names"]');
  for (let i = 0; i < 4; i += 1) await row.locator('[data-text-step="-1"]').click();
  const after = await words(page, () => row.locator('[data-text-step="-1"]').click());
  await expect(row.locator('[data-text-now]')).toHaveText('50%');
  near(after.KITCHEN, before.KITCHEN / 2);
  near(after['SUITE BED'], before['SUITE BED'] / 2);
});
