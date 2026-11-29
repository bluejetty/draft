// @ts-check
// A SECTION CUT SHOWS WHAT EACH WALL IS MADE OF (jb, 29 Nov 2026): "is it
// possible to show the 'cut of the foundation with the 8" conc air space and
// 2x6 wall, or ICF thicknesses when its ICF, in section (right now looks
// empty in there". house-mesh.js wallCaps closes the cut with one face per
// slice of the wall's own type; the air space stays a gap.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TIMBER = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-footings.draft'), 'utf8'));

async function open(p, saved, painter = 'plain') {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto(`/viewer/index.html?painter=${painter}`);
  await p.waitForSelector('body[data-ready="1"]');
  await p.evaluate(s => DraftViewer.loadDrawing(s, 'timber'), saved);
  return errors;
}

// The cut through the front foundation wall (0,0)->(-41.5,0), drawn on its
// outside face line ('left': the body runs to -z), crossed ACROSS at x.
const across = (p, x, flip = false) => p.evaluate(([x, flip]) => {
  const V = DraftViewer.state, M = DraftHouseMesh;
  const caps = M.wallCaps(V.cutWalls, { axis: 'x', value: x, keepBelow: !flip })
    .filter(f => f.group === 'fdn' && f.pts.every(q => q.z > -1.5 && q.z < 0.1));
  return caps.map(f => {
    const zs = f.pts.map(q => q.z), ys = f.pts.map(q => q.y);
    return { kind: f.kind, colour: f.colour, hatch: f.finish ? f.finish.id : null, flat: !!f.flat,
      nx: M.normalOf(f.pts).x, z0: Math.min(...zs), z1: Math.max(...zs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }).sort((a, b) => b.z1 - a.z1);
}, [x, flip]);

test('the stock 8" CONC + 2X6 BSMT wall cuts as 8" concrete, a 1/2" air gap and 5 1/2" of studs', async ({ page: p }) => {
  const errors = await open(p, TIMBER);
  const caps = await across(p, -20);
  expect(errors).toEqual([]);
  // Two faces: the air space is left open.
  expect(caps.length).toBe(2);
  const [conc, studs] = caps;
  expect(conc.z1).toBeCloseTo(0, 3);
  expect(conc.z0).toBeCloseTo(-8 / 12, 3);
  expect(conc.hatch).toBe('cut-concrete');
  expect(studs.z1).toBeCloseTo(-8.5 / 12, 3);
  expect(studs.z0).toBeCloseTo(-14 / 12, 3);
  expect(studs.hatch).toBe(null);
  // Wood, not concrete grey; lit flat; facing the side the cut took away.
  expect(studs.colour[0]).toBeGreaterThan(studs.colour[2] + 40);
  expect(conc.colour[0]).toBe(conc.colour[2] + 4);
  expect(caps.every(c => c.flat && c.kind === 'cut' && c.nx > 0.99)).toBe(true);
  // The full height of the wall.
  expect(conc.y1 - conc.y0).toBeGreaterThan(7);
  // FLIP faces the other way.
  const flipped = await across(p, -20, true);
  expect(flipped.length).toBe(2);
  expect(flipped.every(c => c.nx < -0.99)).toBe(true);
});

test('an ICF foundation wall cuts as foam, concrete core, foam', async ({ page: p }) => {
  const saved = JSON.parse(JSON.stringify(TIMBER));
  saved.walls.forEach(w => { if (w.view === 'foundation' && w.wallType === 'wt_stock_conc8_bsmt') w.wallType = 'icf_13'; });
  await open(p, saved);
  const caps = await across(p, -20);
  expect(caps.map(c => c.hatch)).toEqual(['cut-foam', 'cut-concrete', 'cut-foam']);
  const widths = caps.map(c => +((c.z1 - c.z0) * 12).toFixed(3));
  expect(widths).toEqual([2.625, 8, 2.625]);
});

test('a made wall type cuts slice by slice, FLIP SLICES kept', async ({ page: p }) => {
  const saved = JSON.parse(JSON.stringify(TIMBER));
  saved.wallTypes = [...(saved.wallTypes || []), { id: 'wt_cuttest', name: 'CUT TEST', kind: 'foundation', layers: [
    { name: 'FOAM', in: 2, fill: 'insulation' }, { name: 'CONC', in: 8, fill: 'concrete' }, { name: 'GYP', in: 0.5, fill: 'white' }] }];
  saved.walls.forEach(w => { if (w.view === 'foundation' && w.wallType === 'wt_stock_conc8_bsmt') w.wallType = 'wt_cuttest'; });
  await open(p, saved);
  let caps = await across(p, -20);
  expect(caps.map(c => c.hatch)).toEqual(['cut-foam', 'cut-concrete', null]);
  expect(caps.map(c => +((c.z1 - c.z0) * 12).toFixed(3))).toEqual([2, 8, 0.5]);
  saved.walls.forEach(w => { if (w.wallType === 'wt_cuttest') w.sliceFlip = true; });
  await p.evaluate(s => DraftViewer.loadDrawing(s, 'timber'), saved);
  caps = await across(p, -20);
  expect(caps.map(c => c.hatch)).toEqual([null, 'cut-concrete', 'cut-foam']);
});

test('ALONG and PLAN cuts show the slices too, with the openings left open', async ({ page: p }) => {
  await open(p, TIMBER);
  const r = await p.evaluate(() => {
    const V = DraftViewer.state, M = DraftHouseMesh;
    // Along the front wall, inside its concrete.
    const along = M.wallCaps(V.cutWalls, { axis: 'z', value: -0.3, keepBelow: true });
    const fdnConc = along.filter(f => f.group === 'fdn' && f.finish && f.finish.id === 'cut-concrete');
    const len = fdnConc.reduce((s, f) => { const xs = f.pts.map(q => q.x); return s + Math.max(...xs) - Math.min(...xs); }, 0);
    // A plan cut half way up the foundation walls: the basement's walls, flat, facing up.
    const fdn = V.cutWalls.filter(c => c.slices.some(s => s.fill === 'concrete'));
    const y = (Math.max(...fdn.map(c => c.bottom)) + Math.min(...fdn.map(c => c.top))) / 2;
    const plan = M.wallCaps(V.cutWalls, { axis: 'y', value: y, keepBelow: true });
    // Upper walls with windows: an ALONG cut through them is holed.
    const upper = along.filter(f => f.group !== 'fdn');
    return { len, plan: plan.length, planUp: plan.every(f => M.normalOf(f.pts).y > 0.99 && f.pts.every(q => Math.abs(q.y - y) < 1e-9)),
      // Flat on top, so plain colours (no hatch): concrete grey and wood.
      planFills: [...new Set(plan.filter(f => f.group === 'fdn').map(f => (f.colour[0] === f.colour[2] + 4 ? 'concrete' : 'wood')))].sort(),
      upper: upper.length };
  });
  // The whole 41'-6" run of concrete (no openings in it).
  expect(r.len).toBeGreaterThan(41);
  expect(r.planUp).toBe(true);
  expect(r.planFills).toEqual(['concrete', 'wood']);
  // The upper storeys' front walls have windows: more than one piece each.
  expect(r.upper).toBeGreaterThan(2);
});

test('the viewer shows the slices when SECTION is on, on both painters', async ({ page: p }) => {
  for (const painter of ['plain', 'webgl']) {
    const errors = await open(p, TIMBER, painter);
    await p.locator('[data-cut="x"]').click();
    const shown = await p.evaluate(() => DraftViewer.state.shown.filter(f => f.kind === 'cut').length);
    expect(shown).toBeGreaterThan(4);
    await p.locator('[data-cut="off"]').click();
    expect(await p.evaluate(() => DraftViewer.state.shown.filter(f => f.kind === 'cut').length)).toBe(0);
    expect(errors).toEqual([]);
  }
});

test('the section hatch is lines on a plain ground, and tiles for WebGL', async ({ page: p }) => {
  await open(p, TIMBER);
  const r = await p.evaluate(() => {
    const FT = DraftFinishTexture;
    const f = { id: 'cut-concrete', pattern: 'hatch', spacingFt: 1 / 3, lean: 1 };
    const vals = [];
    for (let i = 0; i < 200; i += 1) vals.push(FT.shadeAt(f, i * 0.005, 0, 0.001));
    const tile = FT.tileOf(f);
    return { lo: Math.min(...vals), hi: Math.max(...vals), tile, far: FT.shadeAt(f, 0, 0, 1) };
  });
  expect(r.hi).toBe(1);
  expect(r.lo).toBeLessThan(0.6);
  expect(r.tile.w).toBeCloseTo(Math.SQRT2 / 3, 6);
  // Far off, the hatch fades to the plain colour instead of shimmering.
  expect(r.far).toBe(1);
});
