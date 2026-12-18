// THE BUILDING ON THE SITE PLAN, AND THE SITE PLAN ON THE BUILDING (jb, 18
// Dec 2026, North Point: "i drew the site plan in its own file... i'd like the
// site plan to show the outline of where the building is", "for when the site
// plan loads the compiled plan we only need the outline", and "can the
// compiled plan get rid of showing the outline but use the outline to
// position itself properly"). site-footprint.js.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const { buildCompiled } = require('../proto/suite-planner-fixture');

const BUCKET = 'model-drawing';
const SITE = 8;
const wall = (id, sx, sz, ex, ez) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x6',
  refLine: 'left', baseHeight: 0, topHeight: 8, start: { x: sx, y: 0, z: sz }, end: { x: ex, y: 0, z: ez } });
const LEVELS = [{ id: SITE, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
  { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }];
const EMPTY = {
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], shapes: [], surfaceOpenings: [],
  stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [],
  levelLocks: [], underlays: [],
};
const LOT = [[-30, -140], [30, -140], [30, 33], [-30, 33]];
// An L-shaped house: 40 x 26 with a 16 x 10 wing, interior wall inside.
const HOUSE = {
  version: 1, board: 'drafting', planTurn: 0, levels: LEVELS, activeLevelIdx: 3, ...EMPTY,
  walls: [
    wall(1, -20, -13, 20, -13), wall(2, 20, -13, 20, 13), wall(3, 20, 13, 4, 13), wall(4, 4, 13, 4, 23),
    wall(5, 4, 23, -20, 23), wall(6, -20, 23, -20, -13), wall(7, 0, -13, 0, 13),
  ],
  outlines: [{ id: 'lot', levelId: SITE, site: true, closed: true, points: LOT.map(([x, z]) => ({ x, y: 0, z })) }],
  lot: { widthFt: 60, depthFt: 173, tier: null },
};
const SITE_PLAN = {
  version: 1, board: 'drafting', planTurn: 0, standalone: 'site', levels: LEVELS, activeLevelIdx: 0, ...EMPTY,
  walls: [],
  outlines: [{ id: 'lot', levelId: SITE, site: true, closed: true,
    points: [[0, 0], [200, 0], [200, 150], [0, 150]].map(([x, z]) => ({ x, y: 0, z })) }],
};

async function open(page, drawing, level) {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, f }) => {
    try { localStorage.removeItem('draft.trace.on'); } catch { /* fine */ }
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f: drawing });
  await page.goto(`/MODEL.html?level=${level}`);
  await expect.poll(() => page.evaluate(n => {
    try { return window.DraftSiteFootprint ? globalThis.eval('drawing').walls.length === n && globalThis.eval('drawing').outlines.length > 0 : false; } catch { return false; }
  }, drawing.walls.length), { timeout: 10000 }).toBe(true);
}
const bringIn = async (page, name, drawing) => {
  await h.underlayPick(page, 'hologram');
  await page.locator('[data-hologram-ask-upload]').click();
  await page.locator('[data-hologram-file]').setInputFiles(
    { name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(drawing)) });
  await expect.poll(() => page.evaluate(() => (globalThis.eval('drawing').holograms || []).length)).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
};
const bbox = pts => {
  const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
};

test('a house\'s footprint is one outline round the outside of its ground floor walls, corners on the wall faces', async ({ page }) => {
  await open(page, HOUSE, 3);
  const got = await page.evaluate(f => window.DraftSiteFootprint.footprintOf(f, 'HOUSE'), HOUSE);
  expect(got.ground).toBe(3);
  expect(got.loops).toHaveLength(1);
  const [loop] = got.loops;
  expect(loop.label).toBe('HOUSE');
  // The L: six corners, the interior wall and the rooms leave no mark.
  expect(loop.points).toHaveLength(6);
  const b = bbox(loop.points);
  const t = await page.evaluate(w => window.DraftHologram.wallThicknessFt(w), HOUSE.walls[0]);
  // The outside face of a 2x6 wall, one way or the other of its line.
  expect(b.x1 - b.x0).toBeGreaterThanOrEqual(40 - 1e-6);
  expect(b.x1 - b.x0).toBeLessThanOrEqual(40 + 2 * t + 1e-6);
  expect(b.z1 - b.z0).toBeGreaterThanOrEqual(36 - 1e-6);
  expect(b.z1 - b.z0).toBeLessThanOrEqual(36 + 2 * t + 1e-6);
  // Every corner sits exactly on a wall face corner, not on the grid.
  const fit = v => Math.abs(v * 4 - Math.round(v * 4)) > 1e-6 || Math.abs(v - Math.round(v)) < 1e-6;
  loop.points.forEach(p => { expect(fit(p.x) || fit(p.z)).toBe(true); });
});

test('a compiled plan\'s footprint reaches into its phases, each building named', async ({ page }) => {
  await open(page, HOUSE, 3);
  const got = await page.evaluate(f => window.DraftSiteFootprint.footprintOf(f, 'COMPILED'), buildCompiled());
  expect(got.loops.length).toBeGreaterThan(0);
  const labels = got.loops.map(l => l.label).join(' ');
  expect(labels).toContain('PHASE1');
  expect(labels).toContain('PHASE2');
});

test('the inverse placement undoes a hologram\'s move, turn and mirror', async ({ page }) => {
  await open(page, HOUSE, 3);
  const worst = await page.evaluate(() => {
    const F = window.DraftDrawingFormat, SF = window.DraftSiteFootprint;
    let worst = 0;
    [{ x: 37, z: -12, angleDeg: 0 }, { x: 5, z: 90, angleDeg: 33, pivotX: 4, pivotZ: -7 },
      { x: -60, z: 14, angleDeg: 270, pivotX: 1, pivotZ: 2, flip: true }, { x: 2, z: 3, angleDeg: 125, flip: true }]
      .forEach(T => {
        const U = SF.inverseOf(T, { x: 50, z: 70 });
        [{ x: 0, z: 0 }, { x: 10, z: -4 }, { x: -33, z: 21 }].forEach(c => {
          const back = F.hologramPoint(U, F.hologramPoint(T, c));
          worst = Math.max(worst, Math.hypot(back.x - c.x, back.z - c.z));
        });
      });
    return worst;
  });
  expect(worst).toBeLessThan(1e-9);
});

test('a house brought into a SITE PLAN comes in as its footprint and lot on SITE; brought back, the site plan places itself by it', async ({ page }) => {
  // 1. The site plan takes the house: footprint only.
  await open(page, SITE_PLAN, SITE);
  await bringIn(page, 'HOUSE.draft', HOUSE);
  const fp = await page.evaluate(() => globalThis.eval('drawing').holograms[0]);
  expect(fp.source.footprintOf.name).toBe('HOUSE');
  expect(fp.source.walls || []).toHaveLength(0);
  const feet = fp.source.outlines.filter(o => o.footprint);
  expect(feet).toHaveLength(1);
  expect(feet[0].levelId).toBe(SITE);
  expect(feet[0].label).toBe('HOUSE');
  expect(fp.source.outlines.some(o => o.site)).toBe(true);
  // It is grabbed and snapped by on SITE: its edges are there.
  const edges = await page.evaluate(id => window.DraftHologram.edgesOn(
    globalThis.eval('drawing').holograms.find(x => x.id === id), 8).length, fp.id);
  expect(edges).toBe(feet[0].points.length);
  // Placed on the lot somewhere, turned and mirrored.
  const site = await page.evaluate(() => {
    const d = globalThis.eval('drawing');
    Object.assign(d.holograms[0], { x: 80, z: 60, angleDeg: 30, flip: true });
    return JSON.parse(JSON.stringify(d));
  });

  // 2. The house takes the site plan: placed by its own footprint, which is hidden.
  await open(page, HOUSE, 3);
  await bringIn(page, 'SITEPLAN.draft', site);
  const placed = await page.evaluate(() => {
    const d = globalThis.eval('drawing');
    const s = d.holograms[0];
    const F = window.DraftDrawingFormat;
    const inner = s.source.holograms[0];
    const corners = inner.source.outlines.filter(o => o.footprint)[0].points;
    const off = corners.map(c => {
      const p = F.hologramPoint(s, F.hologramPoint(inner, c));
      return Math.hypot(p.x - c.x, p.z - c.z);
    });
    return { hiddenInside: s.hiddenInside, worst: Math.max(...off), inMotion: Boolean(globalThis.eval('traceMoving')) };
  });
  expect(placed.hiddenInside).toEqual([fp.id]);
  expect(placed.worst).toBeLessThan(1e-6);
  expect(placed.inMotion).toBe(false);
  await expect(page.locator('#strip-message')).toContainText('footprint');
});
