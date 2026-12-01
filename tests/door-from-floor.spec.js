// A DOOR SET DOWN (OR UP) OFF ITS FLOOR (jb, 1 Dec 2026).
//
// The side door over a dropped landing: "the door needs to be down 14"",
// "so i will basically need a OBJ / PROP for exterior door (maybe interior
// too) default at floor level but can move up and down". FROM FLOOR in OBJ /
// PROP, feet, minus down; the whole door moves and keeps its height. The
// elevations, the sections and the 3D viewer all stand it there.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const H = require('../proto/harness-env.js');

const BUCKET = 'model-drawing';
const P = (x, z) => ({ x, y: 0, z });
const DROP = -14 / 12;
const HEAD = 6 + 8 / 12;
const wall = (id, a, b, levelId, view) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8 });
const ring = (prefix, levelId, view) => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => wall(`${prefix}-${i}`, a, c[(i + 1) % 4], levelId, view));
};
const door = (id, offset, more = {}) => ({ id, wallId: 'm-0', levelId: 3, view: 'plan', type: 'door',
  offset, width: 3, sillHeight: 0, headHeight: HEAD, doorType: 'ext', doorStyle: 'single', ...more });
const FILE = (fromFloor = DROP) => ({
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true }, { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation')],
  // The dropped door at 10 ft along the front, a plain one at 20 ft.
  fenestrations: [door('down', 10, { fromFloor }), door('flat', 20)],
  lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [{ id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521,
    points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] }],
});

test('the reader: FROM FLOOR kept, held to 4 ft either way, 0 and garage doors carry none', async ({ page }) => {
  await h.openEditor(page, { drawing: FILE(), bucket: BUCKET, url: '/MODEL.html?left=1&right=1', webgl: false });
  const read = await page.evaluate(() => {
    const F = window.DraftDrawingFormat;
    const one = extra => F.fenestrations([{ id: 'a', wallId: 'w', levelId: 3, type: 'door', offset: 2, width: 3,
      sillHeight: 0, headHeight: 6.67, ...extra }], new Set([3]))[0].fromFloor;
    return [one({}), one({ fromFloor: -14 / 12 }), one({ fromFloor: 0.5 }), one({ fromFloor: -9 }),
      one({ fromFloor: 0 }), one({ fromFloor: 'x' }), one({ fromFloor: -1, garage: true })];
  });
  expect(read).toEqual([undefined, -14 / 12, 0.5, -4, undefined, undefined, undefined]);
});

test('OBJ / PROP: a picked door shows FROM FLOOR 0, takes -1-2 (14" down) and saves it; 0 takes it off', async ({ page }) => {
  const file = FILE(0);
  await h.openEditor(page, { drawing: file, bucket: BUCKET, url: '/MODEL.html?left=1&right=1&level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const f = await h.planFrame(page);
  await h.armFromRail(page, 'select');
  await page.mouse.click(...f.at(-10, 0));
  await page.waitForTimeout(150);
  const box = page.locator('#props-slot [data-prop-field="from floor"]');
  await expect(box).toHaveValue(`0'-0"`);
  const save = async () => {
    await expect(page.locator('#save')).toBeEnabled({ timeout: 4000 });
    await page.locator('#save').click();
    await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
    return page.evaluate(async bucket => {
      const s = await window.SharedFileStore.loadSharedFile(bucket);
      const raw = JSON.parse(await s.text());
      return window.DraftDrawingFormat.fenestrations(raw.fenestrations, new Set([3]));
    }, BUCKET);
  };
  await box.fill('-1-2'); await box.press('Enter'); await page.waitForTimeout(120);
  await expect(box).toHaveValue(`-1'-2"`);
  let saved = await save();
  expect(saved.find(o => o.id === 'down').fromFloor).toBeCloseTo(DROP, 6);
  expect(saved.find(o => o.id === 'down').headHeight, 'the door keeps its height').toBeCloseTo(HEAD, 6);
  await box.fill('-5'); await box.press('Enter'); await page.waitForTimeout(120);
  await expect(page.locator('body')).toContainText('FROM FLOOR goes');
  await expect(box).toHaveValue(`-1'-2"`);
  await box.fill('0'); await box.press('Enter'); await page.waitForTimeout(120);
  saved = await save();
  expect(saved.find(o => o.id === 'down').fromFloor).toBeUndefined();
});

test('elevation E1: the dropped door stands 14" lower, its whole height with it; the other stays', () => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, FILE());
  const cut = H.standardElevationCuts(env).find(c => c.id === 'E1');
  const got = H.paintElevation(win, env, cut);
  // Each door's slab fill: 3 ft wide, about its height tall.
  const doors = got.modelFills.filter(f => f.pts.length === 4).map(f => {
    const us = f.pts.map(p => p.u), es = f.pts.map(p => p.e);
    return { lo: Math.min(...us), hi: Math.max(...us), bottom: Math.min(...es), top: Math.max(...es) };
  }).filter(r => Math.abs(r.hi - r.lo - 3) < 0.05 && r.top - r.bottom > 6 && r.top - r.bottom < 7);
  expect(doors.length).toBeGreaterThanOrEqual(2);
  const sorted = doors.slice().sort((a, b) => a.bottom - b.bottom);
  const [low, flat] = [sorted[0], sorted[sorted.length - 1]];
  expect(Math.abs(low.bottom - flat.bottom - DROP)).toBeLessThan(0.03);
  expect(Math.abs(low.top - flat.top - DROP)).toBeLessThan(0.03);
});

test('3D: the dropped door\'s leaf and its hole stand 14" lower than the plain one', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const spans = await page.evaluate(saved => {
    const faces = window.DraftHouseMesh.build(saved).faces.filter(f => f.swing && f.swing.door);
    const byX = new Map();
    faces.forEach(f => {
      const x = Math.round(Math.min(...f.pts.map(p => p.x)) > -15 ? -10 : -20);
      const ys = f.pts.map(p => p.y);
      const was = byX.get(x) || { y0: Infinity, y1: -Infinity };
      byX.set(x, { y0: Math.min(was.y0, ...ys), y1: Math.max(was.y1, ...ys) });
    });
    return Object.fromEntries(byX);
  }, FILE());
  expect(spans['-10'].y0 - spans['-20'].y0).toBeCloseTo(DROP, 3);
  expect(spans['-10'].y1 - spans['-20'].y1).toBeCloseTo(DROP, 3);
});

test('the 4" drip-edge blank stays on the siding: under the dropped door it would land on the foundation, so it is not drawn', () => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, FILE());
  const cut = H.standardElevationCuts(env).find(c => c.id === 'E1');
  const got = H.paintElevation(win, env, cut, { finishes: true });
  // The blank: a fill about 4" tall, a little wider than its 3 ft door.
  const blanks = got.modelFills.filter(f => f.pts.length === 4).map(f => {
    const us = f.pts.map(p => p.u), es = f.pts.map(p => p.e);
    return { lo: Math.min(...us), hi: Math.max(...us), h: Math.max(...es) - Math.min(...es) };
  }).filter(r => r.hi - r.lo > 2.95 && r.hi - r.lo < 3.6 && Math.abs(r.h - 4 / 12) < 0.03);
  // The plain door (20 ft along) keeps its blank; the dropped one (10 ft) has none.
  const at = u => blanks.filter(r => r.lo < u && r.hi > u).length;
  expect(at(-20), 'the plain door keeps its blank').toBe(1);
  expect(at(-10), 'none under the dropped door').toBe(0);
});
