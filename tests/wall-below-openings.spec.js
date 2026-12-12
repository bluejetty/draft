// THE WALL BELOW A WINDOW OR AN OUTSIDE DOOR, SEEN ON THE PLAN (jb, 12 Dec 2026).
//
// "on the windows and ext doors can we show the wall lines below (the ext
// and int lines, can make them gray or lighterweight" -- "about 5.5" apart
// parallel", "more in the basement". render-2d.js drawOpening2D draws the
// wall's two faces across the hole, thin and grey; an inside door, a garage
// door and a cased opening get none.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const SHOTS = process.env.WALL_BELOW_SHOTS || '';
const W = (id, a, b, extra = {}) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', widthIn: 5.5, refLine: 'left', baseHeight: 0, topHeight: 8, ...extra });
const STOCK = 'wt_stock_conc8_bsmt';
const F = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 1, view: 'foundation', wallType: STOCK, widthIn: 14, refLine: 'left', baseHeight: 0, topHeight: 8 });
const drawing = () => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 60,
  walls: [
    ...[['n', [0, 0], [20, 0]], ['e', [20, 0], [20, 16]], ['s', [20, 16], [0, 16]], ['w', [0, 16], [0, 0]]]
      .map(([id, a, b]) => W(id, a, b)),
    W('p', [10, 0], [10, 16], { refLine: 'center', widthIn: 3.5 }),
    ...[['fn', [0, 0], [20, 0]], ['fe', [20, 0], [20, 16]], ['fs', [20, 16], [0, 16]], ['fw', [0, 16], [0, 0]]]
      .map(([id, a, b]) => F(id, a, b)),
  ],
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [],
  fenestrations: [
    { id: 'win', wallId: 'n', levelId: 3, view: 'plan', type: 'window', offset: 5, width: 4, sillHeight: 3, headHeight: 6.667 },
    { id: 'ext', wallId: 's', levelId: 3, view: 'plan', type: 'door', doorType: 'ext', offset: 15, width: 3, headHeight: 6.667 },
    { id: 'old', wallId: 'w', levelId: 3, view: 'plan', type: 'door', offset: 8, width: 3, headHeight: 6.667 },
    { id: 'int', wallId: 'p', levelId: 3, view: 'plan', type: 'door', doorType: 'int', offset: 8, width: 2.667, headHeight: 6.667 },
    { id: 'bw', wallId: 'fe', levelId: 1, view: 'foundation', type: 'window', offset: 8, width: 3, sillHeight: 3, headHeight: 7.667 },
  ],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});
async function open(page, level, view) {
  await h.openEditor(page, { drawing: { ...drawing(), activeLevelIdx: level === 1 ? 4 : 3 }, bucket: BUCKET,
    url: `/MODEL.html?left=1&right=1&level=${level}&view=${view}&mode=day`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
}
// The darkest pixel along a run from (x0, z0) to (x1, z1).
const darkest = async (page, x0, z0, x1, z1) => {
  const { at } = await h.planFrame(page);
  const a = at(x0, z0), b = at(x1, z1);
  return page.evaluate(([ax, ay, bx, by]) => {
    const c = document.querySelector('#plan');
    const r = c.getBoundingClientRect();
    const k = c.width / r.width;
    const ctx = c.getContext('2d');
    const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) * k));
    let min = 255 * 3;
    for (let i = 0; i <= n; i += 1) {
      const px = ax + (bx - ax) * i / n, py = ay + (by - ay) * i / n;
      const d = ctx.getImageData(Math.round((px - r.left) * k), Math.round((py - r.top) * k), 1, 1).data;
      min = Math.min(min, d[0] + d[1] + d[2]);
    }
    return min / 3;
  }, [...a, ...b]);
};
const shot = async (page, name, x, z, size = 220) => {
  if (!SHOTS) return;
  const { at } = await h.planFrame(page);
  const [sx, sy] = at(x, z);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, clip: { x: sx - size / 2, y: sy - size / 2, width: size, height: size } });
};

test('MAIN FL plan: a window and an outside door show the wall faces across them, grey; an inside door does not', async ({ page }) => {
  await open(page, 3, 'plan');
  await shot(page, 'main-window', 5, 0);
  await shot(page, 'main-ext-door', 5, 16);
  await shot(page, 'main-old-door', 0, 8);
  await shot(page, 'main-int-door', 10, 8);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/main-whole.png` });
  // Window in n (z 0 .. 5.5" in): the faces at z = 0 and z = 5.5", run across x 3..7.
  // Walking ACROSS the wall at x 5 meets both: something grey, not paper and not black.
  expect(await darkest(page, 3.5, -0.2, 3.5, 0.65)).toBeLessThan(215);
  // Outside door in s: the faces cross it too.
  expect(await darkest(page, 5, 15.35, 5, 15.5)).toBeGreaterThan(200); // between the faces: paper
  expect(await darkest(page, 4.5, 16.2, 4.5, 15.3)).toBeLessThan(215);
  // Untyped door in an outside wall reads as outside.
  expect(await darkest(page, -0.2, 7.5, 0.65, 7.5)).toBeLessThan(215);
  // Inside door in the partition: the hole stays clear between its jambs.
  expect(await darkest(page, 9.8, 7.5, 10.2, 7.5)).toBeGreaterThan(200);
});

test('FOUNDATION and BASEMENT: the window shows the concrete faces across the hole', async ({ page }) => {
  await open(page, 1, 'plan');
  await shot(page, 'bsmt-window', 19.4, 8, 180);
  await open(page, 1, 'foundation');
  await shot(page, 'fdn-window', 19.4, 8, 180);
  expect(await darkest(page, 19.1, 8.5, 20.2, 8.5)).toBeLessThan(215);
});

test('on the LAYOUT sheet the faces cross a window too', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const res = await page.evaluate(saved => {
    const canvas = document.createElement('canvas');
    canvas.width = 800; canvas.height = 800;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 800, 800);
    const toS = p => ({ x: (p.x + 1) * 40, y: (p.z + 1) * 40 });
    window.DraftLayoutPlan.drawPlan(ctx, toS, saved, 3, { view: 'plan' });
    const col = (x, z0, z1) => {
      let min = 255;
      for (let z = z0; z <= z1; z += 1 / 160) {
        const s = toS({ x, z });
        const d = ctx.getImageData(Math.round(s.x), Math.round(s.y), 1, 1).data;
        min = Math.min(min, (d[0] + d[1] + d[2]) / 3);
      }
      return min;
    };
    return { win: col(5, -0.1, 0.55), intDoor: col(9.85, 8, 8) };
  }, drawing());
  expect(res.win).toBeLessThan(215);
});
