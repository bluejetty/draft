// A VENTED SOFFIT UNDER EVERY OVERHANG, IN 3D.
//
// jb, 29 Nov 2026: "can you pit a 'soffit' peice from the bottom of the
// fascia back to the house, make it PFM same color as the fascia trim", then
// "can we make it look like 'vented' soffit with the little cut holes" and
// "the soffits are installed in strips maybe show lines for the peices too".
// Level under an eave, up the slope under a rake, from the back of the board
// in to the wall line, in the fascia's colour, wearing the 'vented' pattern
// (finish-texture.js: strips with a joint line, little holes across each).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
// A 2 ft overhang all round: eaves and rakes.
const L_HOUSE = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-L-house.draft'), 'utf8'));
// No overhang at the rakes, 0 at the eaves: no soffit at all.
const TIMBER = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));

const open = async page => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
};

test('a soffit runs from the fascia\'s foot in to the wall, in the fascia colour, vented', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const M = window.DraftHouseMesh;
    const d = JSON.parse(JSON.stringify(saved));
    d.roofs.forEach(roof => { roof.fasciaColor = '#1f2022'; });
    const faces = M.build(d).faces;
    const soffit = faces.filter(f => f.kind === 'soffit');
    const fasciaFoot = Math.min(...faces.filter(f => f.kind === 'fascia').flatMap(f => f.pts.map(p => p.y)));
    // The eave along z = -25.447 (the roof's edge), its wall line 2 ft in:
    // one piece the length of the eave, its ends mitred at the corners.
    const EDGE = -25.4473;
    const eave = soffit.filter(f => f.tex && f.pts.every(p => Math.abs(p.y - f.pts[0].y) < 0.02)
      && f.pts.every(p => p.z < EDGE + 2.1) && Math.max(...f.pts.map(p => p.x)) - Math.min(...f.pts.map(p => p.x)) > 10);
    const zs = eave.flatMap(f => f.pts.map(p => p.z));
    return {
      n: soffit.length,
      colours: [...new Set(soffit.map(f => f.colour.join(',')))],
      vented: soffit.filter(f => f.tex).every(f => f.finish && f.finish.pattern === 'vented'),
      twoSided: soffit.every(f => f.twoSided),
      eave: eave.length,
      inner: Math.max(...zs), outer: Math.min(...zs),
      level: eave.length ? eave[0].pts[0].y : null, fasciaFoot,
      sloped: soffit.some(f => f.tex && Math.abs(f.pts[0].y - f.pts[1].y) > 0.05),
    };
  }, L_HOUSE);
  expect(r.n).toBeGreaterThan(3);
  expect(r.colours).toEqual(['31,32,34']);
  expect(r.vented).toBe(true);
  expect(r.twoSided).toBe(true);
  expect(r.eave).toBeGreaterThan(0);
  // From the back of the 1 1/2" board to the wall line 2 ft in.
  expect(r.outer).toBeCloseTo(-25.4473 + 1.5 / 12, 2);
  expect(r.inner).toBeCloseTo(-25.4473 + 2, 2);
  // At the board's foot (a hair under it).
  expect(r.level).toBeLessThan(r.fasciaFoot + 0.05);
  expect(r.level).toBeGreaterThan(r.fasciaFoot - 0.05);
  // And up the slope under the rakes.
  expect(r.sloped).toBe(true);
});

test('no overhang, no soffit', async ({ page }) => {
  await open(page);
  // (The porch gable here stands 2 ft out past the wall below, and that
  // underside has its own soffit since 1 Dec 2026: tests/gable-soffit.)
  const n = await page.evaluate(saved => window.DraftHouseMesh.build(saved).faces
    .filter(f => f.kind === 'soffit' && !f.gableSoffit && !f.canopySoffit).length, TIMBER);
  expect(n).toBe(0);
});

test('the vented pattern: a joint line between strips, little holes in them', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const FT = window.DraftFinishTexture;
    const V = { id: 'soffit_vented', pattern: 'vented', params: [] };
    const px = 0.002;   // close up
    return {
      joint: FT.shadeAt(V, 0, 0.3, px),
      hole: FT.shadeAt(V, 0.5 - 1 / 24, 1 / 24, px),
      flat: FT.shadeAt(V, 0.5, 0, px),
      tile: FT.tileOf(V),
    };
  });
  expect(r.joint).toBeLessThan(0.8);
  expect(r.hole).toBeLessThan(0.6);
  expect(r.flat).toBeGreaterThan(0.95);
  expect(r.tile.w).toBeCloseTo(2, 3);
});

test('round an outside corner the two eaves meet on a mitre, not one over the other', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const faces = window.DraftHouseMesh.build(saved).faces.filter(f => f.kind === 'soffit' && f.tex);
    // The hip corner at x -48.02, z -25.45: the eave along z and the eave
    // along x. A point just inside the corner on the bisector is under one
    // of them; a point off it toward one eave is under that eave only.
    const under = (x, z) => faces.filter(f => {
      const P = f.pts; let inside = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        if ((P[i].z > z) !== (P[j].z > z) && x < (P[j].x - P[i].x) * (z - P[i].z) / (P[j].z - P[i].z) + P[i].x) inside = !inside;
      }
      return inside;
    }).length;
    return { nearZEave: under(-46.5, -25.1), nearXEave: under(-47.7, -24.0) };
  }, L_HOUSE);
  expect(r.nearZEave).toBe(1);
  expect(r.nearXEave).toBe(1);
});
