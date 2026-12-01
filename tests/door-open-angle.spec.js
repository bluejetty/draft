// 2D OPEN ANGLE (jb, 1 Dec 2026).
//
// "for DOORS in OBJ PROP can you put a 2D OPEN ANGLE (default 90 as they
// are) but allow to go down to 0 closed, or 180 i guess if they want fully
// open" -- then "lets go 175 fully open". The plan draws the leaf that far
// open; 90 is how every door has always been drawn and is not stored.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const V = (x, z) => ({ x, y: 0, z });
const MAIN_FL = 3;
const file = () => ({
  version: 1,
  levels: [{ id: MAIN_FL, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0,
  board: 'drafting',
  walls: [
    ['n', V(-10, -10), V(10, -10)], ['e', V(10, -10), V(10, 10)],
    ['s', V(10, 10), V(-10, 10)], ['w', V(-10, 10), V(-10, -10)],
  ].map(([id, start, end]) => ({ id, start, end, levelId: MAIN_FL, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' })),
  lines: [], floors: [], roofs: [], dimensions: [],
  fenestrations: [{ id: 'd1', wallId: 'n', levelId: MAIN_FL, view: 'plan', type: 'door', offset: 10, width: 3,
    sillHeight: 0, headHeight: 6 + 8 / 12, doorType: 'ext', doorStyle: 'single' }],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [],
  groups: [], levelLocks: [], underlays: [],
});

async function save(page) {
  await expect(page.locator('#save')).toBeEnabled({ timeout: 4000 });
  await page.locator('#save').click();
  await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
}
const survives = page => page.evaluate(async bucket => {
  const f = await window.SharedFileStore.loadSharedFile(bucket);
  const raw = JSON.parse(await f.text());
  const levelIds = new Set((raw.levels || []).map(level => Number(level.id)));
  return window.DraftDrawingFormat.fenestrations(raw.fenestrations, levelIds);
}, BUCKET);

test('the reader: absent is 90, 0..175 kept, outside clamped, 90 not stored', async ({ page }) => {
  await h.openEditor(page, { drawing: file(), bucket: BUCKET, url: '/MODEL.html?left=1&right=1', webgl: false });
  const read = await page.evaluate(() => {
    const F = window.DraftDrawingFormat;
    const one = extra => F.fenestrations([{ id: 'a', wallId: 'w', levelId: 3, type: 'door', offset: 2, width: 3,
      sillHeight: 0, headHeight: 6.67, ...extra }], new Set([3]))[0].openAngle;
    return [one({}), one({ openAngle: 45 }), one({ openAngle: 0 }), one({ openAngle: 175 }),
      one({ openAngle: 200 }), one({ openAngle: -5 }), one({ openAngle: 90 }), one({ openAngle: 'x' })];
  });
  expect(read).toEqual([undefined, 45, 0, 175, 175, 0, undefined, undefined]);
});

test('a picked door: 2D OPEN ANGLE shows 90, takes 45, 0 and 175, refuses 200, and saves', async ({ page }) => {
  await h.openEditor(page, { drawing: file(), bucket: BUCKET, url: '/MODEL.html?left=1&right=1', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const f = await h.planFrame(page);
  await h.armFromRail(page, 'select');
  await page.mouse.click(...f.at(0, -10));
  await page.waitForTimeout(150);
  const panel = page.locator('#props-slot');
  const box = panel.locator('[data-prop-field="2d open angle"]');
  await expect(box).toHaveValue('90°');
  const type = async text => { await box.fill(text); await box.press('Enter'); await page.waitForTimeout(120); };

  await type('45');
  await expect(box).toHaveValue('45°');
  await save(page);
  expect((await survives(page))[0].openAngle).toBe(45);

  await type('200');
  await expect(page.locator('body')).toContainText('2D OPEN ANGLE is 0');
  await expect(box).toHaveValue('45°');

  await type('0');
  await save(page);
  expect((await survives(page))[0].openAngle).toBe(0);

  await type('175°');
  await save(page);
  expect((await survives(page))[0].openAngle).toBe(175);

  await type('90');
  await save(page);
  expect((await survives(page))[0].openAngle, '90 is the default and is not kept').toBeUndefined();
});

test('the plan draws the leaf at the angle: 45 puts its tip half way round, 0 lays it in the opening', async ({ page }) => {
  // The leaf and arc are painted by render-2d; read the leaf line it strokes.
  await h.openEditor(page, { drawing: file(), bucket: BUCKET, url: '/MODEL.html?left=1&right=1', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const tipFor = async deg => page.evaluate(async angle => {
    const d = drawing; // eslint-disable-line no-undef
    const door = d.fenestrations.find(o => o.id === 'd1');
    if (angle === 90) delete door.openAngle; else door.openAngle = angle;
    const canvas = document.querySelector('#plan');
    const ctx = canvas.getContext('2d');
    const seen = [];
    const { moveTo, lineTo, arc } = ctx;
    let last = null;
    ctx.moveTo = function (x, y) { last = [x, y]; return moveTo.call(this, x, y); };
    ctx.lineTo = function (x, y) { if (last && this.lineWidth === 1.5) seen.push([last, [x, y]]); return lineTo.call(this, x, y); };
    ctx.arc = function (...a) { seen.push(['arc', a[2], a[3], a[4]]); return arc.apply(this, a); };
    paint(); // eslint-disable-line no-undef
    await new Promise(r => requestAnimationFrame(() => r()));
    ctx.moveTo = moveTo; ctx.lineTo = lineTo; ctx.arc = arc;
    return seen;
  }, deg);
  const f = await h.planFrame(page);
  const leafOf = seen => seen.filter(s => s[0] !== 'arc');
  // Leaf length on screen: 3 ft.
  const [ax, ay] = f.at(0, 0), [bx, by] = f.at(3, 0);
  const ftPx = Math.hypot(bx - ax, by - ay) / 3;
  const angleOf = seg => {
    const [[x0, y0], [x1, y1]] = seg;
    const len = Math.hypot(x1 - x0, y1 - y0);
    return { len: len / ftPx, deg: Math.abs(Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI) };
  };
  const leaves = async deg => leafOf(await tipFor(deg)).map(angleOf).filter(a => Math.abs(a.len - 3) < 0.35);
  const at90 = await leaves(90);
  expect(at90.length).toBeGreaterThan(0);
  // The wall runs along x on screen, so a 90 leaf is vertical.
  expect(at90.some(a => Math.abs(a.deg - 90) < 2)).toBe(true);
  const at45 = await leaves(45);
  expect(at45.some(a => Math.abs(a.deg - 45) < 2 || Math.abs(a.deg - 135) < 2)).toBe(true);
  const at0 = await leaves(0);
  expect(at0.some(a => a.deg < 2 || a.deg > 178)).toBe(true);
});
