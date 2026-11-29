// THE CEILING PLAN AND THE FLAT CEILING (jb, 29 Nov 2026): "we don't have a
// 'ceiling' on the 2nd floor ... maybe add another 'plan' for the ceiling
// between 2nd floor and roof plan". Every drawing with a ROOF gets a CEILING
// level (id 6) under it, and the 3D viewer gives each top storey a FLAT
// white ceiling at its plate. The fixture is the two-storey with the garage:
// main floor at 0, the second at 9.146 ft.
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const h = require('./helpers');

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(ROOT, 'proto', 'repro-movie-2storey-garage.draft');
const SECOND = 9.145833333333334;

test('MODEL reads a drawing with a ROOF with a CEILING level under it, once', async ({ page: p }) => {
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  const r = await p.evaluate(() => {
    const F = window.DraftDrawingFormat;
    const old = [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
      { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }];
    const ids = list => list.map(l => l.id).join(',');
    const raw = F.withCeilingLevel(old);
    return {
      read: ids(F.levels(old)),
      readCeiling: ids(F.levels(raw)),
      raw: ids(raw),
      rawName: raw[2].name,
      again: ids(F.withCeilingLevel(F.levels(raw))),
      kept: F.withCeilingLevel(raw) === raw,
      noRoof: ids(F.withCeilingLevel([{ id: 8, name: 'SITE' }])),
      // The storeys the sections, elevations and 3D stack (cut-view-env.js).
      floors: window.DraftCutViewEnv.buildCutViewEnv({ levels: raw }, F.levels(raw))
        .floorLevels().map(l => l.id).join(','),
    };
  });
  // The shared reader leaves the list as stored (the old page keeps an
  // index into it); MODEL's load puts the CEILING in.
  expect(r.read).toBe('8,7,5,3');
  expect(r.readCeiling).toBe('8,7,6,5,3');
  expect(r.raw).toBe('8,7,6,5,3');
  expect(r.rawName).toBe('CEILING');
  expect(r.again).toBe('8,7,6,5,3');
  expect(r.kept).toBe(true);
  expect(r.noRoof).toBe('8');
  // Not a storey: nothing stacks on it.
  expect(r.floors).toBe('3,5');
});

test('the top floor has a flat white ceiling at its plate, seen from below only', async ({ page: p }) => {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  const r = await p.evaluate(() => {
    const M = window.DraftHouseMesh;
    const ceil = DraftViewer.state.faces.filter(f => f.kind === 'ceiling');
    const wallTop = Math.max(...DraftViewer.state.faces.filter(f => f.kind === 'wall' && f.group === 'L5')
      .flatMap(f => f.pts.map(q => q.y)));
    const area = ceil.reduce((s, f) => {
      let a = 0;
      f.pts.forEach((q, i) => { const n = f.pts[(i + 1) % f.pts.length]; a += q.x * n.z - n.x * q.z; });
      return s + Math.abs(a) / 2;
    }, 0);
    return {
      n: ceil.length,
      ys: [...new Set(ceil.map(f => f.pts[0].y.toFixed(4)))],
      flat: ceil.every(f => f.pts.every(q => Math.abs(q.y - f.pts[0].y) < 1e-9)),
      down: ceil.every(f => M.normalOf(f.pts).y < -0.99),
      noBack: ceil.every(f => f.noBack === true),
      white: ceil.every(f => f.colour.join() === M.COLOURS.drywall.join()),
      groups: [...new Set(ceil.map(f => f.group))],
      area,
      wallTop,
    };
  });
  expect(r.n).toBeGreaterThan(0);
  expect(r.flat).toBe(true);
  expect(r.down).toBe(true);
  expect(r.noBack).toBe(true);
  expect(r.white).toBe(true);
  // The 2ND FL's plate: 9.146 + 8'-0" walls, the heel and gables above it.
  expect(r.groups).toEqual(['L5']);
  expect(r.ys).toHaveLength(1);
  // The storey's plate as the sections and the roof take it: 8'-0" walls
  // read as PROJECT's 8'-1 1/8" (level-assembly.js storeyWallHeightFt).
  expect(Number(r.ys[0])).toBeCloseTo(SECOND + 8 + 1.125 / 12, 3);
  expect(Number(r.ys[0])).toBeGreaterThan(r.wallTop - 1e-6);
  // Most of a 40' x 32' floor.
  expect(r.area).toBeGreaterThan(1000);
  expect(errors).toEqual([]);
});

test('WALK: a press from above drops through the ceiling onto the floor under it', async ({ page: p }) => {
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  const r = await p.evaluate(() => {
    const V = DraftViewer, W = DraftViewerWalk;
    // The roof lifted off, the camera looking down on the middle of the
    // 2nd floor's ceiling from well above.
    const ceil = V.state.faces.filter(f => f.kind === 'ceiling');
    const big = ceil.slice().sort((a, b) => b.pts.length - a.pts.length)[0];
    const mid = { x: big.pts.reduce((s, q) => s + q.x, 0) / big.pts.length, y: big.pts[0].y,
      z: big.pts.reduce((s, q) => s + q.z, 0) / big.pts.length };
    V.state.shown = V.state.shown.filter(f => f.group !== 'roof');
    V.state.camera = { ...V.state.camera, target: mid, dist: 40, pitch: 85 };
    const st = document.getElementById('stage');
    const hit = W.pick(st.clientWidth / 2, st.clientHeight / 2);
    return { hit, ceilingY: mid.y };
  });
  expect(r.hit).not.toBeNull();
  expect(r.hit.ok).toBe(true);
  expect(r.hit.group).toBe('L5');
  expect(r.hit.y).toBeLessThan(r.ceilingY - 7);
});

test('MODEL: CEILING sits between ROOF and 2ND FL, has no delete, and shows the 2nd floor faint', async ({ page: p }) => {
  const drawing = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await h.openEditor(p, { drawing, url: '/MODEL.html?left=1' });
  const ids = await p.evaluate(() => drawing.levels.map(l => Number(l.id)));
  expect(ids.indexOf(6)).toBe(ids.indexOf(7) + 1);
  expect(ids.indexOf(5)).toBe(ids.indexOf(6) + 1);
  await h.openRails(p);
  await expect(p.locator('[data-level-row="6"]')).toHaveText(/CEILING/);
  await expect(p.locator('[data-delete-level="6"]')).toHaveCount(0);
  await p.locator('[data-level-row="6"]').click();
  // The fit frames the 2nd floor's walls rather than the world origin.
  const fitted = await p.evaluate(() => allPoints().length);
  expect(fitted).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
