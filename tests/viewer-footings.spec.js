// THE 3D STRIP FOOTING (jb, 29 Nov 2026, TIMBER seen from underneath): "the
// footings should be centered under the 8" conc part of the wall (or the
// center of a ICF wall). and the stub walls are alligned with the
// foundation so the footing should also align, and the corners shouldnt
// show sams. the front innder corner is missing a small peice too".
//
// proto/repro-jb-timber-footings.draft is jb's file: stock 8" CONC + 2X6
// BSMT walls (14" over all, 8" of concrete at the outside), a 1' jog at the
// front, and two 8" concrete stubs off the front carrying the columns.
const { test, expect } = require('@playwright/test');
const path = require('path');

const FILE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');

async function footings(p, painter) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto(`/viewer/index.html?painter=${painter}`);
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', FILE);
  await p.waitForFunction(() => document.body.dataset.loaded);
  const r = await p.evaluate(() => {
    const faces = DraftViewer.state.faces.filter(f => f.kind === 'footing');
    const low = Math.min(...faces.flatMap(f => f.pts.map(q => q.y)));
    const bottoms = faces.filter(f => f.pts.every(q => Math.abs(q.y - low) < 1e-6));
    const inPoly = (pts, x, z) => {
      let c = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
        if ((pts[i].z > z) !== (pts[j].z > z)
          && x < (pts[j].x - pts[i].x) * (z - pts[i].z) / (pts[j].z - pts[i].z) + pts[i].x) c = !c;
      }
      return c;
    };
    const hits = (x, z) => bottoms.filter(f => inPoly(f.pts, x, z)).length;
    // How deep the footing is under a line across the front wall at x, in z.
    const spanZ = (x, z0, z1) => {
      const on = [];
      for (let z = z0; z <= z1; z += 1 / 96) if (hits(x, z)) on.push(z);
      return on.length ? [Math.min(...on), Math.max(...on)] : null;
    };
    // The footing rectangles the FOUNDATION plan dashes round.
    const rects = DraftFootingOutline.footingRects({ walls: DraftViewer.state.saved.walls, levelId: 1,
      levelAssemblies: DraftViewer.state.saved.levelAssemblies }).map(r => r.ring);
    let gaps = 0, doubles = 0;
    const where = [];
    // Off the inch grid, so no sample lands on an edge.
    for (let x = -3.0037; x <= 3; x += 1 / 32) {
      for (let z = -15.0041; z <= 2; z += 1 / 32) {
        const want = rects.some(r => inPoly(r, x, z));
        const n = hits(x, z);
        if (want && n === 0) { gaps += 1; where.push([+x.toFixed(3), +z.toFixed(3)]); }
        if (n > 1) doubles += 1;
      }
    }
    return {
      // The strip's underside (a basement column's own pad is a box apart).
      inked: bottoms.filter(f => {
        const c = f.pts.reduce((m, q) => ({ x: m.x + q.x / f.pts.length, z: m.z + q.z / f.pts.length }), { x: 0, z: 0 });
        return rects.some(r => inPoly(r, c.x, c.z));
      }).reduce((n, f) => n + f.pts.filter((_, i) => !(f.seams && f.seams[i])).length, 0),
      front: spanZ(-20, -3, 2),
      jogStub: spanZ(1, -15, -11),
      gaps, doubles, where: where.slice(0, 5),
    };
  });
  return { r, errors };
}

for (const painter of ['plain', 'webgl']) {
  test(`${painter}: one footing, centred on the 8" concrete, stubs in line, no seams or gaps`, async ({ page: p }) => {
    const { r, errors } = await footings(p, painter);
    expect(errors).toEqual([]);
    // Front wall: concrete z 0 to -8"; a 20" footing 6" past each face.
    expect(r.front[1]).toBeCloseTo(0.5, 1);
    expect(r.front[0]).toBeCloseTo(-(8 + 6) / 12, 1);
    // The 8" stub runs on in line with the 1' jog wall's concrete (z -13 to
    // -12'-4"), and its footing is that concrete's: 6" past each face, the
    // same lines the house's footing keeps.
    expect(r.jogStub[0]).toBeCloseTo(-13.5, 1);
    expect(r.jogStub[1]).toBeCloseTo(-13 + (8 + 6) / 12, 1);
    // One solid: the underside is cut in bands with no line between them,
    // every bit of footing is there once (no notch at the front jog's inner
    // corner, no boxes lapping at a corner).
    expect(r.inked).toBe(0);
    expect(r.gaps, JSON.stringify(r.where)).toBe(0);
    expect(r.doubles).toBe(0);
  });
}
