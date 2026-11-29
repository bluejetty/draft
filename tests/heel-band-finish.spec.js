// THE HEEL BAND AND THE SPLIT GABLE, AS FINISH SURFACES.
//
// jb, 28 Nov 2026, after RAISE HEEL: "i guess that top band can we allow the
// user to select the band between the top of ceiling and bottom of soffit
// and select a type of siding (like any other surface) and for gable split it
// to 2 surface, a ractangle at the bottom and then the triangle gable area as
// 2nd surface to choose seperately - that way the user can extend the siding
// up easily". The plan he OK'd: a HEEL BAND on every wall under a raised
// heel (`wall.heelFinish`, "Same as the wall" until picked), the gable's
// bottom rectangle the same height as the eave walls' band, the triangle over
// it keeping its `gableFinish`; a line only where two different finishes
// meet; shown on EXT. FINISH, the elevations, LAYOUT, and 3D.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');
const H = require('../proto/harness-env.js');

const BUCKET = 'model-drawing';
const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-siding-bands.draft');
const REPRO = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const RAISE_IN = 12;
const raised = (mutate = () => {}) => {
  const c = JSON.parse(JSON.stringify(REPRO));
  c.roofs.forEach(r => { r.heelIn = RAISE_IN; });
  mutate(c);
  return c;
};
const GABLE_WALL = 'wall-28';
const wallOf = (d, id) => d.walls.find(w => String(w.id) === id);

const paint = (saved, id) => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, saved);
  const cut = H.standardElevationCuts(env).find(c => c.id === id);
  const faceOutlines = [];
  const view = H.paintElevation(win, env, cut, { finishes: true, faceOutlines });
  return { view, faceOutlines };
};
const HATCH = '#1d1f20';
const headOf = o => Math.max(...o.tops.map(t => t.top));
const plateOf = o => o.lines[o.lines.length - 1];
// Hatch strokes clipped to an area whose bottom and top are e0..e1.
const hatchIn = (view, e0, e1) => view.strokes.filter(s => s.ink === HATCH && s.clip && s.clip.length >= 3
  && Math.abs(Math.min(...s.clip.map(p => p.e)) - e0) < 0.03
  && Math.abs(Math.max(...s.clip.map(p => p.e)) - e1) < 0.03);
// One-pixel ink lines level at e, longer than `min` ft.
const seamsAt = (view, e, min = 5) => view.strokes.filter(s => s.w === 1 && s.pts.length === 2
  && s.pts.every(p => Math.abs(p.e - e) < 0.03) && Math.abs(s.pts[0].u - s.pts[1].u) > min);

test('the faces hand out the top of the heel band: plate + the raise, the plate with no raise', () => {
  const up = paint(raised(), 'E4').faceOutlines;
  const gable = up.find(o => o.wallId === GABLE_WALL);
  expect(headOf(gable)).toBeGreaterThan(plateOf(gable) + 3);
  expect(gable.heelTop, 'gable wall: plate + 12"').toBeCloseTo(plateOf(gable) + RAISE_IN / 12, 2);
  // An eave wall climbs to its soffit, and the whole climb is the band.
  const eave = paint(raised(), 'E1').faceOutlines
    .filter(o => !o.gable && plateOf(o) > 15 && headOf(o) > plateOf(o) + 0.5 && headOf(o) < plateOf(o) + 2)
    .pop();   // the nearest: outlines come far to near
  expect(eave, 'an eave wall under the raised heel on E1').toBeTruthy();
  expect(eave.heelTop).toBeCloseTo(headOf(eave), 3);
  // NO RAISE, NO BAND.
  const flat = paint(REPRO, 'E4').faceOutlines.find(o => o.wallId === GABLE_WALL);
  expect(flat.heelTop).toBeCloseTo(plateOf(flat), 3);
});

test('a gable under a raised heel is two areas: its own rectangle, then the triangle, a seam between',
  () => {
    const { view, faceOutlines } = paint(raised(d => {
      wallOf(d, GABLE_WALL).gableFinish = 'shake';
      wallOf(d, GABLE_WALL).heelFinish = 'brick';
    }), 'E4');
    const o = faceOutlines.find(x => x.wallId === GABLE_WALL);
    const plate = plateOf(o), heelTop = o.heelTop, head = headOf(o);
    expect(hatchIn(view, plate, heelTop).length, 'brick in the rectangle').toBeGreaterThan(0);
    expect(hatchIn(view, heelTop, head).length, 'shake in the triangle, starting at the band top')
      .toBeGreaterThan(0);
    expect(hatchIn(view, plate, head), 'nothing spans plate to apex any more').toEqual([]);
    expect(seamsAt(view, plate).length, 'brick over siding: a line at the plate').toBeGreaterThan(0);
    expect(seamsAt(view, heelTop).length, 'shake over brick: a line at the band top').toBeGreaterThan(0);
  });

test('"same as the wall": the rectangle carries the wall up under the gable\'s own finish, no line at the plate',
  () => {
    const { view, faceOutlines } = paint(raised(d => { wallOf(d, GABLE_WALL).gableFinish = 'shake'; }), 'E4');
    const o = faceOutlines.find(x => x.wallId === GABLE_WALL);
    const plate = plateOf(o), heelTop = o.heelTop;
    expect(hatchIn(view, plate, heelTop).length, 'the wall\'s siding in the rectangle').toBeGreaterThan(0);
    expect(seamsAt(view, plate), 'siding on siding: no line at the plate').toEqual([]);
    expect(seamsAt(view, heelTop).length, 'shake over siding: a line at the band top').toBeGreaterThan(0);
  });

test('an eave wall\'s heel band takes its own finish; with no raise the key does nothing', () => {
  const pick = saved => paint(saved, 'E1');
  const base = pick(raised());
  const eave = base.faceOutlines
    .filter(o => !o.gable && plateOf(o) > 15 && headOf(o) > plateOf(o) + 0.5 && headOf(o) < plateOf(o) + 2)
    .pop();   // the nearest: outlines come far to near
  const own = pick(raised(d => { wallOf(d, eave.wallId).heelFinish = 'shake'; }));
  expect(hatchIn(own.view, plateOf(eave), eave.heelTop).length, 'shake under the fascia').toBeGreaterThan(0);
  expect(hatchIn(base.view, plateOf(eave), eave.heelTop), 'none before').toEqual([]);
  // NOT RAISED: the same drawing with and without the key.
  const flat = pick(REPRO).view.strokes.length;
  const flatKeyed = pick((() => { const c = JSON.parse(JSON.stringify(REPRO));
    wallOf(c, eave.wallId).heelFinish = 'shake'; return c; })()).view.strokes.length;
  expect(flatKeyed).toBe(flat);
});

test('the file keeps heelFinish, and drops one that is not a finish', () => {
  const win = H.loadDraftModules();
  const F = win.DraftDrawingFormat, WT = win.DraftWallTypes;
  const walls = d => F.walls(d.walls, new Set(d.levels.map(l => l.id)), {
    wallTypes: WT.WALL_TYPES, legacyWallTypes: WT.LEGACY_WALL_TYPES,
    finishIds: WT.EXTERIOR_FINISHES.map(f => f.id), legacyFinishes: WT.LEGACY_FINISH_IDS,
    finishAnchors: WT.FINISH_ANCHORS, defaultWallTopFt: 8 });
  const kept = walls(raised(d => { wallOf(d, GABLE_WALL).heelFinish = 'brick'; }));
  expect(wallOf({ walls: kept }, GABLE_WALL).heelFinish).toBe('brick');
  const junk = walls(raised(d => { wallOf(d, GABLE_WALL).heelFinish = 'gold'; }));
  expect(wallOf({ walls: junk }, GABLE_WALL).heelFinish).toBeUndefined();
});

// ── ON THE PAGE ───────────────────────────────────────────────────────
async function openPage(page, saved, elev = 'E3') {
  await h.suppressEntryCoach(page);
  await page.goto('/EXTFINISH.html');
  await page.waitForFunction(() => !!window.SharedFileStore, null, { timeout: 10000 });
  await page.evaluate(async ({ bucket, drawing }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(drawing)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, drawing: saved });
  await page.goto(`/EXTFINISH.html?elev=${elev}`);
  await page.waitForFunction(() => !!window.__extFinishFrame && window.__extFinishFaceOutlines().length > 0,
    null, { timeout: 10000 });
}
const screenAt = (page, u, e) => page.evaluate(([u, e]) => {
  const f = window.__extFinishFrame;
  const c = document.getElementById('elev');
  const box = c.getBoundingClientRect();
  return { x: box.left + (f.x0 + (u - f.uMin) * f.pxPerFt) * box.width / c.width,
    y: box.top + (f.y0 + (f.yTop - e) * f.pxPerFt) * box.height / c.height };
}, [u, e]);
const stored = (page, key) => page.evaluate(async ({ bucket, key }) => {
  const file = await window.SharedFileStore.loadSharedFile(bucket);
  return JSON.parse(await file.text()).walls.filter(w => w[key]).map(w => ({ id: String(w.id), v: w[key] }));
}, { bucket: BUCKET, key });

test('EXT. FINISH: a click in the heel band picks the HEEL BAND; over it, the gable', async ({ page }) => {
  await openPage(page, raised());
  const at = await page.evaluate(() => {
    const o = window.__extFinishFaceOutlines();
    const climbing = o.filter(x => x.tops.some(t => t.top > x.heelTop + 2) && x.heelTop > x.lines[x.lines.length - 1] + 0.5);
    const g = climbing[climbing.length - 1];
    const apex = g.tops.reduce((a, t) => (t.top > a.top ? t : a));
    const plate = g.lines[g.lines.length - 1];
    return { wallId: g.wallId, u: apex.u, band: (plate + g.heelTop) / 2, tri: g.heelTop + 1.5 };
  });
  let pt = await screenAt(page, at.u, at.band);
  await page.mouse.click(pt.x, pt.y);
  await expect(page.locator('#status')).toContainText('Heel band');
  await expect(page.locator('#heel-props')).toBeVisible();
  await expect(page.locator('#gable-props')).toBeHidden();
  await expect(page.locator('#heel-finish')).toHaveValue('');
  await page.locator('#heel-finish').selectOption('stucco_dark');
  await expect.poll(() => stored(page, 'heelFinish')).toEqual([{ id: at.wallId, v: 'stucco_dark' }]);
  await page.locator('#heel-finish').selectOption('');
  await expect.poll(() => stored(page, 'heelFinish')).toEqual([]);

  pt = await screenAt(page, at.u, at.tri);
  await page.mouse.click(pt.x, pt.y);
  await expect(page.locator('#gable-props')).toBeVisible();
  await expect(page.locator('#heel-props')).toBeHidden();
});

test('3D: the heel band climbs the wall in its own finish; the gable over it is the triangle in the gable finish',
  async ({ page }) => {
    // jb, 29 Nov 2026: "the heel height on the 3D shouldn't go past the
    // corner below the eave" -- the rectangle under a raised heel is now the
    // gable-end wall itself, climbed like the eave walls, wearing the HEEL
    // BAND finish; the gable slab over it is only the triangle.
    await page.goto('/viewer/index.html?painter=plain');
    await page.waitForSelector('body[data-ready="1"]');
    const got = await page.evaluate(({ s, id }) => {
      const M = window.DraftHouseMesh;
      const w = s.walls.find(x => String(x.id) === id);
      const dx = w.end.x - w.start.x, dz = w.end.z - w.start.z, L = Math.hypot(dx, dz);
      const near = f => f.pts.every(p => Math.abs((p.x - w.start.x) * dz - (p.z - w.start.z) * dx) / L < 1.2);
      const faces = M.build(s).faces.filter(near);
      const brick = faces.filter(f => f.kind !== 'gable' && Array.isArray(f.colour)
        && f.colour.join() === '166,88,66').flatMap(f => f.pts.map(p => p.y));
      const shake = faces.filter(f => f.kind === 'gable' && f.wears === 'shake').flatMap(f => f.pts.map(p => p.y));
      const gableLow = Math.min(...faces.filter(f => f.kind === 'gable').flatMap(f => f.pts.map(p => p.y)));
      return { brick: [Math.min(...brick), Math.max(...brick)], shake: [Math.min(...shake), Math.max(...shake)], gableLow };
    }, { s: raised(d => { wallOf(d, GABLE_WALL).gableFinish = 'shake'; wallOf(d, GABLE_WALL).heelFinish = 'brick'; }), id: GABLE_WALL });
    // From the wall's own plate (this file's walls stop 1 1/8" under the
    // storey's) to the roof's base plus the 12" raise.
    expect(got.brick[1] - got.brick[0], 'the wall climbs the 12" raise in brick').toBeGreaterThan(RAISE_IN / 12 - 1e-3);
    expect(got.brick[1] - got.brick[0]).toBeLessThan(RAISE_IN / 12 + 0.1);
    expect(got.shake[0], 'the triangle starts where the wall stops').toBeCloseTo(got.brick[1], 3);
    expect(got.gableLow, 'no gable slab below the climbed wall').toBeGreaterThan(got.brick[1] - 1e-3);
    expect(got.shake[1]).toBeGreaterThan(got.shake[0] + 3);
  });
