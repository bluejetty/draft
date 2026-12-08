// A DOOR THAT IS ONLY AN OPENING, SQUARE OR ROUNDED (jb, 8 Dec 2026).
//
// "i need a DOOR that is just an OPENING (no door) thats size can be
// adjusted. and can we offer SQUARE arch, rounded arch." INT – OPENING in
// the DOOR list: no leaf, no swing, no threshold; ARCH SQUARE / ROUNDED in
// OBJ / PROP and on the tool before it is placed. ROUNDED is a half round,
// flatter on a wide opening (rise held to a third of the height), its crown
// at the set HEIGHT. The plan draws the header dashed across both faces.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const H = require('../proto/harness-env.js');

const BUCKET = 'model-drawing';
const P = (x, z) => ({ x, y: 0, z });
const HEAD = 6 + 8 / 12;
const wall = (id, a, b, levelId, view) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8 });
const ring = (prefix, levelId, view) => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => wall(`${prefix}-${i}`, a, c[(i + 1) % 4], levelId, view));
};
const door = (id, offset, more = {}) => ({ id, wallId: 'm-0', levelId: 3, view: 'plan', type: 'door',
  offset, width: 3, sillHeight: 0, headHeight: HEAD, doorType: 'int', doorStyle: 'opening', ...more });
const FILE = (fens = [door('round', 10, { archHead: 'round' }), door('square', 20)]) => ({
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true }, { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation')],
  fenestrations: fens,
  lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [{ id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521,
    points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] }],
});

test('the list and the reader: INT – OPENING; ROUNDED kept only on an opening, SQUARE carries no key', () => {
  const win = H.loadDraftModules();
  const G = win.DraftGeometry2D, F = win.DraftDrawingFormat;
  const entry = G.DOOR_CATALOG.find(e => e.id === 'int-opening');
  expect(entry && entry.label).toBe('INT – OPENING');
  expect(G.doorCatalogEntry({ type: 'door', doorType: 'int', doorStyle: 'opening' }).id).toBe('int-opening');
  const one = extra => F.fenestrations([{ id: 'a', wallId: 'w', levelId: 3, type: 'door', offset: 2, width: 3,
    sillHeight: 0, headHeight: HEAD, doorType: 'int', ...extra }], new Set([3]))[0];
  expect(one({ doorStyle: 'opening', archHead: 'round' }).archHead).toBe('round');
  expect(one({ doorStyle: 'opening', archHead: 'square' }).archHead).toBeUndefined();
  expect(one({ doorStyle: 'opening' }).doorStyle).toBe('opening');
  expect(one({ doorStyle: 'single', archHead: 'round' }).archHead).toBeUndefined();
});

test('the arch: a half round on a 36" opening, flatter on a 6\'-0" one, crown at the height', () => {
  const G = H.loadDraftModules().DraftGeometry2D;
  expect(G.openingArchRiseFt(3, HEAD)).toBeCloseTo(1.5, 6);
  expect(G.openingArchRiseFt(6, HEAD)).toBeCloseTo(HEAD / 3, 6);
  expect(G.openingArchRiseFt(3, HEAD, 'square')).toBe(0);
  expect(G.openingArchDropFt(3, HEAD, 0)).toBeCloseTo(0, 6);
  expect(G.openingArchDropFt(3, HEAD, 1.5)).toBeCloseTo(1.5, 6);
  // A half round: 9" off centre, the head is down 1.5 - sqrt(1.5^2 - 0.75^2).
  expect(G.openingArchDropFt(3, HEAD, 0.75)).toBeCloseTo(1.5 - Math.sqrt(1.5 ** 2 - 0.75 ** 2), 6);
  const prof = G.openingArchProfileFt(3, HEAD, 'round', 12);
  expect(prof.length).toBe(13);
  expect(Math.max(...prof.map(p => p.y))).toBeCloseTo(HEAD, 6);
  expect(prof[0].y).toBeCloseTo(HEAD - 1.5, 6);
});

test('plan: an OPENING has no leaf or swing, its header dashed across both faces', () => {
  const win = H.loadDraftModules();
  const R = win.DraftRender2D;
  const tape = [];
  const ctx = new Proxy({ setLineDash: a => tape.push(['dash', a.length]), arc: () => tape.push(['arc']) }, {
    get(t, k) { return k in t ? t[k] : () => {}; }, set(t, k, v) { t[k] = v; return true; },
  });
  const pz = (x, z) => ({ x, y: 0, z });
  R.drawOpening2D(ctx, p => ({ x: p.x * 10, y: p.z * 10 }), { id: 'o', type: 'door', width: 3, doorStyle: 'opening' }, {
    geometry: { corners: [pz(-1.5, -0.25), pz(1.5, -0.25), pz(1.5, 0.25), pz(-1.5, 0.25)],
      jambs: [[pz(-1.5, -0.25), pz(-1.5, 0.25)], [pz(1.5, -0.25), pz(1.5, 0.25)]],
      glazing: [pz(-1.5, 0), pz(1.5, 0)], center: pz(0, 0) },
  }, { isPrinting: true });
  expect(tape.filter(e => e[0] === 'arc').length, 'no swing').toBe(0);
  expect(tape.some(e => e[0] === 'dash' && e[1] > 0), 'dashed header').toBe(true);
});

test('elevation E1: the ROUNDED opening is arched to its crown, the SQUARE one a plain rectangle, no threshold', () => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, FILE());
  const cut = H.standardElevationCuts(env).find(c => c.id === 'E1');
  const got = H.paintElevation(win, env, cut);
  const holes = got.modelFills.map(f => {
    const us = f.pts.map(p => p.u), es = f.pts.map(p => p.e);
    return { n: f.pts.length, lo: Math.min(...us), hi: Math.max(...us), bottom: Math.min(...es), top: Math.max(...es), pts: f.pts };
  }).filter(r => Math.abs(r.hi - r.lo - 3) < 0.05 && r.top - r.bottom > 6 && r.top - r.bottom < 7);
  const arched = holes.find(r => r.n > 8);
  const square = holes.find(r => r.n === 4);
  expect(arched, 'an arched fill').toBeTruthy();
  expect(square, 'a square fill').toBeTruthy();
  expect(Math.abs(arched.top - arched.bottom - HEAD)).toBeLessThan(0.02);
  expect(Math.abs(square.top - square.bottom - HEAD)).toBeLessThan(0.02);
  // At the jamb the arched head is down by its 18" rise.
  const jamb = arched.pts.filter(p => Math.abs(p.u - arched.lo) < 0.01).map(p => p.e);
  expect(Math.abs(Math.max(...jamb) - arched.bottom - (HEAD - 1.5))).toBeLessThan(0.02);
});

test('3D: no leaf in either opening; the ROUNDED one\'s wall comes down to the arch at its jambs', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const got = await page.evaluate(saved => {
    const faces = window.DraftHouseMesh.build(saved).faces;
    const leaves = faces.filter(f => f.swing && f.swing.door).length;
    const doorFill = faces.filter(f => f.kind === 'door').length;
    // The front wall runs along z = 0 from x 0 to -30; the round opening is
    // x -8.5 .. -11.5, the square one -18.5 .. -21.5.
    const near = (f, x0, x1) => f.pts.every(p => p.x <= x1 + 1e-3 && p.x >= x0 - 1e-3 && Math.abs(p.z) < 0.6);
    const lowAt = (x0, x1) => {
      const ys = faces.filter(f => near(f, x0, x1)).flatMap(f => f.pts.filter(p => p.y > 3 && p.y < HEAD_IN).map(p => p.y));
      return ys.length ? Math.min(...ys) : null;
    };
    const HEAD_IN = 20;
    return { leaves, doorFill, round: lowAt(-11.5, -8.5), square: lowAt(-21.5, -18.5) };
  }, FILE());
  expect(got.leaves).toBe(0);
  expect(got.doorFill).toBe(0);
  // Something of the wall stands lower than the head inside the round
  // opening's width (the arch), and not in the square one's.
  expect(got.round).not.toBeNull();
  expect(got.square === null || got.square > got.round + 1).toBe(true);
});

test('OBJ / PROP: pick a door, choose INT – OPENING, ARCH ROUNDED saves; no FLIP HINGE row', async ({ page }) => {
  const file = FILE([{ ...door('d', 10), doorType: 'int', doorStyle: 'single' }]);
  await h.openEditor(page, { drawing: file, bucket: BUCKET, url: '/MODEL.html?left=1&right=1&level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const f = await h.planFrame(page);
  await h.armFromRail(page, 'select');
  await page.mouse.click(...f.at(-10, 0));
  await page.waitForTimeout(150);
  const slot = page.locator('#props-slot');
  await slot.locator('[data-prop-row="door"] select').selectOption('int-opening');
  await page.waitForTimeout(150);
  await expect(slot.locator('[data-prop-row="arch"]')).toBeVisible();
  await expect(slot.locator('[data-door-flip]')).toHaveCount(0);
  await slot.locator('[data-prop-row="arch"] [data-prop-value="round"]').click();
  await page.waitForTimeout(150);
  await expect(page.locator('#save')).toBeEnabled({ timeout: 4000 });
  await page.locator('#save').click();
  await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
  const saved = await page.evaluate(async bucket => {
    const s = await window.SharedFileStore.loadSharedFile(bucket);
    const raw = JSON.parse(await s.text());
    return window.DraftDrawingFormat.fenestrations(raw.fenestrations, new Set([3]));
  }, BUCKET);
  expect(saved[0].doorStyle).toBe('opening');
  expect(saved[0].archHead).toBe('round');
  expect(saved[0].width).toBeCloseTo(3, 6);
});
