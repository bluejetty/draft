// THE ROOF COVERS THE FASCIA, IN 3D.
//
// jb, 2 Dec 2026, on his TIMBERHOUSE in ROUGH 3D (PLAIN painter): the white
// top of the entry canopy's fascia showed through as a ragged strip along
// the roof's edge, worst up the rake. "can we make it so the roof covers the
// fascia board (the shingles would overlap the edge with a drip edge at the
// edge that would be same color as fascia and overlap the fascia for drip
// edge" -- "it will blend with the fascia", "same material".
//
// Built in viewer/house-mesh.js dressRoof: the board's top is left out, the
// roof surface runs on in its own plane past the board (the lip, faces
// flagged `lip`), 1/4" past a drip edge that stands 1/4" off the board's face
// and laps 2" down it in the fascia's colour and finish (faces flagged
// `drip`), and the roof sheet's own edge under the lip is not inked. PRINT
// MODEL keeps its closed solids: no lip, no drip edge there.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TIMBER = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-fascia-cover.draft'), 'utf8'));

const open = async page => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
};

test('the roofing runs out over the fascia and a drip edge in the fascia colour laps its face', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const M = window.DraftHouseMesh;
    const built = M.build(saved);
    const faces = built.faces;
    // The entry canopy (roof-633, PFM fascia 5 1/2", 6/12): its front rake
    // stands on x = -45.5 (the roof's edge), z -6.96 .. -19.04.
    // (A hair past each end: at an outside corner the lip and the drip edge
    // run on round it to meet the eave's on a mitre.)
    const near = (f, x0, x1) => f.pts.every(q => q.x > x0 && q.x < x1 && q.z < -6.8 && q.z > -19.2 && q.y > 8 && q.y < 13);
    const fascia = faces.filter(f => f.kind === 'fascia' && near(f, -45.7, -45.3));
    const boards = fascia.filter(f => !f.drip), drips = fascia.filter(f => f.drip);
    const lips = faces.filter(f => f.lip && near(f, -45.7, -45.3));
    const up = f => M.normalOf(f.pts).y;
    return {
      boardTops: boards.filter(f => up(f) > 0.2).length,
      boardFace: Math.min(...boards.map(f => Math.min(...f.pts.map(q => q.x)))),
      lipOut: Math.min(...lips.map(f => Math.min(...f.pts.map(q => q.x)))),
      dripFront: Math.min(...drips.map(f => Math.min(...f.pts.map(q => q.x)))),
      dripTall: Math.max(...drips.filter(f => Math.abs(M.normalOf(f.pts).x) > 0.99)
        .map(f => Math.max(...f.pts.map(q => q.y)) - Math.min(...f.pts.map(q => q.y)))),
      dripColours: [...new Set(drips.map(f => f.colour.join(',')))],
      boardColours: [...new Set(boards.map(f => f.colour.join(',')))],
      dripTops: drips.filter(f => up(f) > 0.2).length,
      // No board top anywhere on the house, and every roof's lip is there.
      anyTop: faces.filter(f => f.kind === 'fascia' && !f.drip && up(f) > 0.2).length,
      lipCount: faces.filter(f => f.lip).length,
      drips: built.counts.dripEdges || 0, boardsCount: built.counts.fascia,
    };
  }, TIMBER);
  expect(r.boardTops).toBe(0);
  expect(r.anyTop).toBe(0);
  // Board face on the roof's edge; drip 1/4" off it; shingles 1/2" past that.
  expect(r.boardFace).toBeCloseTo(-45.5, 3);
  expect(r.dripFront).toBeCloseTo(-45.5 - 0.25 / 12, 3);
  expect(r.lipOut).toBeCloseTo(-45.5 - 0.75 / 12, 3);
  // Laps 2" down the board, the fascia's own colour, its top under the shingles.
  expect(r.dripTall).toBeCloseTo(2 / 12, 3);
  expect(r.dripColours).toEqual(r.boardColours);
  expect(r.dripTops).toBe(0);
  expect(r.lipCount).toBeGreaterThan(10);
  expect(r.drips).toBe(r.boardsCount);
});

test('from straight above, nothing of the fascia shows past the roof: the lip covers it', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const faces = window.DraftHouseMesh.build(saved).faces;
    // Plan points of every board (not the drip edge): each lies under a roof
    // sheet or the lip -- a plan point inside some roof-kind face.
    const roofs = faces.filter(f => f.kind === 'roof');
    const inPlan = (p, f) => {
      let c = false;
      for (let i = 0, j = f.pts.length - 1; i < f.pts.length; j = i, i += 1) {
        const a = f.pts[i], b = f.pts[j];
        if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) c = !c;
      }
      return c;
    };
    let open = 0, n = 0;
    faces.filter(f => f.kind === 'fascia' && !f.drip).forEach(f => {
      const c = f.pts.reduce((m, q) => ({ x: m.x + q.x / f.pts.length, z: m.z + q.z / f.pts.length }), { x: 0, z: 0 });
      // Each corner pulled a hair toward the face's middle.
      f.pts.forEach(q => {
        const p = { x: q.x + (c.x - q.x) * 0.02, z: q.z + (c.z - q.z) * 0.02 };
        n += 1;
        if (!roofs.some(o => inPlan(p, o))) open += 1;
      });
    });
    return { open, n };
  }, TIMBER);
  expect(r.n).toBeGreaterThan(100);
  expect(r.open).toBe(0);
});

test('PRINT MODEL keeps its closed pieces: no lip and no drip edge', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(saved => {
    const faces = window.DraftHouseMesh.build(saved, { print: { minFt: 0.05 } }).faces;
    return { lips: faces.filter(f => f.lip).length, drips: faces.filter(f => f.drip).length };
  }, TIMBER);
  expect(r).toEqual({ lips: 0, drips: 0 });
});
