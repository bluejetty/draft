// @ts-check
// SHELL, THE THIRD KIND OF HOLOGRAM (jb, 27 Dec 2026, North Point's compiled
// plan of PHASE 1 and PHASE 2: "maybe we should add a second type called
// SHELLS"). A whole building in the normal colours, on its own heights and
// its own foundation: a SUITE takes this drawing's heights and cuts no
// ground, a HOLOGRAM is tinted as existing work.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-movie-2storey-garage.draft');
const W = (id, levelId, a, b, extra = {}) => ({ id, levelId, view: 'plan', wallType: 'stud_2x6', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] }, ...extra });
const ringOf = (p, lv, w, d) => [W(`${p}1`, lv, [0, 0], [w, 0]), W(`${p}2`, lv, [w, 0], [w, d]),
  W(`${p}3`, lv, [w, d], [0, d]), W(`${p}4`, lv, [0, d], [0, 0])];
const LEVELS = [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 },
  { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }];
const EMPTY = { walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [],
  beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [] };
const drawing = (extra = {}) => ({ version: 1, board: 'drafting', planTurn: 0, levels: LEVELS, activeLevelIdx: 2, ...EMPTY, ...extra });
// A building: main floor walls over foundation walls, holding one suite.
const suite = drawing({ walls: ringOf('s', 3, 20, 15) });
const building = drawing({ walls: [...ringOf('m', 3, 60, 30), ...ringOf('f', 1, 60, 30)],
  holograms: [{ id: 'in', name: '1BD', mode: 'suite', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, source: suite }] });
const holo = (source, mode, extra = {}) => ({ id: 'h1', name: 'PHASE1', ...(mode ? { mode } : {}), x: 0, z: 0, angleDeg: 0,
  pivotX: 30, pivotZ: 15, source, ...extra });

async function open(page, file) {
  page.__errors = [];
  page.on('pageerror', e => page.__errors.push(e.message));
  await h.openEditor(page, { drawing: file, bucket: BUCKET, url: '/MODEL.html?level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
const saved = async page => {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
};
// Coloured pixels of a hologram painted alone, on the plan or in E1.
const coloured = (page, mode, what, paper = '#ffffff', level = 3, source = building) => page.evaluate(([src, m, w, ground, lv]) => {
  const H = window.DraftHologram;
  const c = document.createElement('canvas');
  c.width = 700; c.height = 400;
  const ctx = c.getContext('2d');
  const s = { ...src, walls: [], holograms: [{ id: 'h1', name: 'P', ...(m ? { mode: m } : {}), x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, source: src }] };
  if (w === 'plan') H.paint(ctx, p => ({ x: 50 + p.x * 10, y: 50 + p.z * 10 }), s, lv, { view: lv === 7 ? null : 'plan', paperColor: ground });
  else {
    // E1 of a drawing of holograms alone, framed as the page frames it.
    const cut = window.DraftCutMarks.autoElevationCuts({ walls: src.walls, dimensions: [], autoElevations: true, planTurn: 0 })[0];
    const env = window.DraftCutViewEnv.buildCutViewEnv(s, window.DraftDrawingFormat.levels(s.levels));
    window.DraftCutView.drawCutView(env, ctx, 700, 400, cut, { paperColor: ground, ...H.cutOptions(ctx, 700, 400, cut, s, { paperColor: ground }) });
  }
  const d = ctx.getImageData(0, 0, 700, 400).data;
  let ink = 0, blue = 0, light = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 60) continue;
    ink += 1;
    if (d[i + 2] - d[i] > 25) blue += 1;
    if (d[i] + d[i + 1] + d[i + 2] > 600) light += 1;
  }
  return { ink, blue, light };
}, [source, mode, what, paper, level]);

test('the card has HOLOGRAM, SUITE and SHELL; SHELL sticks through a save, and UNDO takes it back', async ({ page }) => {
  await open(page, drawing({ holograms: [holo(building)] }));
  await h.underlayPick(page, 'hologram');
  const card = page.locator('#hologram-ask');
  const kind = k => card.locator(`[data-hologram-mode="h1"][data-kind="${k}"]`);
  await expect(card.locator('[data-hologram-mode="h1"]')).toHaveText(['HOLOGRAM', 'SUITE', 'SHELL']);
  await expect(kind('hologram')).toHaveAttribute('aria-pressed', 'true');
  await expect(kind('shell')).toHaveAttribute('aria-pressed', 'false');
  await kind('shell').click();
  await expect(kind('shell')).toHaveAttribute('aria-pressed', 'true');
  await expect(kind('hologram')).toHaveAttribute('aria-pressed', 'false');
  await expect(kind('shell')).toHaveCSS('color', 'rgb(82, 151, 218)');
  await expect(kind('hologram')).not.toHaveCSS('color', 'rgb(82, 151, 218)');
  await expect(card.locator('[data-hologram-row="h1"] [data-hologram-where]')).toHaveText('SHELL');
  await expect(card.locator('[data-hologram-count]')).toContainText('(1 SHELL)');
  await expect(card.locator('[data-hologram-demo="h1"]')).toHaveCount(0);
  await card.locator('[data-hologram-close]').click();
  expect((await saved(page)).holograms[0].mode).toBe('shell');
  // And read back off the file: the page opened again.
  await page.goto('/MODEL.html?level=3');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await h.underlayPick(page, 'hologram');
  await kind('suite').click();
  await card.locator('[data-hologram-close]').click();
  await page.keyboard.press('Control+z');
  expect((await saved(page)).holograms[0].mode).toBe('shell');
  expect(page.__errors).toEqual([]);
});

test('a SHELL is drawn in the normal colours, on the plan and in an elevation; a HOLOGRAM keeps its tint', async ({ page }) => {
  await open(page, drawing());
  for (const what of ['plan', 'cut']) {
    const shell = await coloured(page, 'shell', what), blue = await coloured(page, null, what);
    expect(shell.ink).toBeGreaterThan(300);
    expect(shell.blue).toBe(0);
    expect(blue.blue).toBeGreaterThan(300);
  }
  // A night page turns its black over to light ink, as it does a suite's.
  expect((await coloured(page, 'shell', 'plan', '#202224')).light).toBeGreaterThan(300);
  // And keeps the roof's own brown there: a plain invert drew it blue.
  const roofed = { ...building, roofs: [{ id: 'r1', levelId: 7, pitch: 4, roofing: 'asphalt', overhang: 2, edges: ['eave', 'eave', 'eave', 'eave'], points: [[-2, -2], [62, -2], [62, 32], [-2, 32]].map(([x, z]) => ({ x, y: 0, z })) }] };
  const roof = await coloured(page, 'shell', 'plan', '#202224', 7, roofed);
  expect(roof.ink).toBeGreaterThan(300);
  expect(roof.blue).toBe(0);
});

test('a building brought into a plan with no walls is a SHELL; beside a house here it is a HOLOGRAM; a suite file a SUITE', async ({ page }) => {
  await open(page, drawing());
  const bring = (source, name) => page.evaluate(([s, n]) => { bringInHologram(JSON.parse(JSON.stringify(s)), n); return drawing.holograms.at(-1).mode || null; }, [source, name]);
  expect(await bring(building, 'PHASE1')).toBe('shell');
  expect(await bring(drawing({ walls: ringOf('m', 3, 60, 30) }), 'NO FOUNDATION')).toBe(null);
  expect(await bring({ ...building, suiteKind: 'residential' }, '1BD')).toBe('suite');
  await page.evaluate(walls => { drawing.walls.push(...walls); }, ringOf('own', 3, 40, 20));
  expect(await bring(building, 'OLD HOUSE')).toBe(null);
});

test('a site plan brought in is called SITE PLAN on the card', async ({ page }) => {
  const lot = drawing({ outlines: [{ id: 'o1', levelId: 8, site: true, points: [{ x: 0, z: 0 }, { x: 90, z: 0 }, { x: 90, z: 60 }, { x: 0, z: 60 }] }] });
  await open(page, drawing({ holograms: [holo(lot)] }));
  await h.underlayPick(page, 'hologram');
  await expect(page.locator('#hologram-ask [data-hologram-row="h1"] [data-hologram-where]')).toHaveText('SITE PLAN');
});

test('the SUITE PLANNER takes a SHELL as a building, its suites as suites', async ({ page }) => {
  await page.goto('/suites/index.html');
  await page.waitForFunction(() => window.DraftSuitePlan);
  const r = await page.evaluate(s => {
    const all = window.DraftSuitePlan.planOf ? window.DraftSuitePlan.planOf(s) : null;
    return { buildings: window.DraftSuitePlan.buildingsOn(s, 3).map(b => b.name), all: Boolean(all) };
  }, drawing({ holograms: [holo(building, 'shell')] }));
  expect(r.buildings).toEqual(['PHASE1']);
});

// 3D: the fixture house brought into a drawing with no walls of its own.
const inThreeD = async (page, mode, change = {}) => {
  const house = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  return page.evaluate(([s, m, over]) => {
    const copy = () => JSON.parse(JSON.stringify(s));
    const bare = { ...copy(), walls: [], roofs: [], floors: [], fenestrations: [], stairs: [], fixtures: [], levelAssemblies: {} };
    const src = { ...copy(), ...over };
    const mesh = window.DraftHouseMesh;
    const alone = mesh.build(src);
    const held = mesh.build({ ...bare, holograms: [{ id: 'p1', name: 'P', ...(m ? { mode: m } : {}), x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, source: src }] });
    const ys = r => r.faces.filter(f => f.group === 'ground').flatMap(f => f.pts.map(p => p.y));
    const wall = r => { const w = r.faces.filter(f => f.kind === 'wall'); return { n: w.length, top: Math.max(...w.flatMap(f => f.pts.map(p => p.y))), colours: [...new Set(w.map(f => f.colour.join()))].sort() }; };
    return { ground: Math.max(...ys(held)), own: Math.max(...ys(alone)), wall: wall(held), ownWall: wall(alone) };
  }, [house, mode, change]);
};
test('in 3D a SHELL stands on its own heights in its own colours, and sets the ground of a plan with no walls', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  // Its main floor framed inside its walls, so its ground is not the stock
  // house's, and those walls 11', so its heights are not either.
  const own = { levelAssemblies: { 3: { framing: 'balloon', joistDepthIn: 11.875, wallHeightFt: 11 } } };
  const shell = await inThreeD(page, 'shell', own);
  expect(shell.ground).toBeCloseTo(shell.own, 6);
  expect(shell.wall).toEqual(shell.ownWall);
  // A suite file made a SHELL keeps its own heights too.
  const file = await inThreeD(page, 'shell', { ...own, suiteKind: 'residential' });
  expect(file.wall.top).toBeCloseTo(shell.ownWall.top, 6);
  // A HOLOGRAM is tinted, and leaves the ground where it was.
  const blue = await inThreeD(page, null, own);
  expect(Math.abs(blue.ground - blue.own), 'the stock ground, not its own').toBeGreaterThan(0.05);
  expect(blue.wall.colours).not.toEqual(blue.ownWall.colours);
});
