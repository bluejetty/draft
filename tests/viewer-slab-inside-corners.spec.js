// SLAB WEBS AT INSIDE CORNERS (jb, 3 Dec 2026: "the slabs in the basement
// overlap at the interior coners creating webs"). The 3D faces are cut into
// triangles by DraftHouseMesh.triangulate; an inside corner lying exactly on
// an ear's long side was let through, and the ear spread a sheet across the
// notch outside the outline. PHASE2's basement slab (a hologram in jb's
// COMPILEDPLAN2 / NORTH file) is the ring below; it webbed across the
// (-331, -58) step. Every triangle must now lie inside its face and the
// triangles must add up to the face's own area.
const { test, expect } = require('@playwright/test');
const path = require('path');

const PHASE2 = [[1, 0], [-12, 0], [-12, 11], [-331, 11], [-331, 46], [-381, 46], [-381, -94],
  [-331, -94], [-331, -58], [1, -58]];

async function check(p, rings) {
  return p.evaluate(rings => {
    const M = window.DraftHouseMesh;
    const inPoly = (pts, x, z) => {
      let c = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
        if ((pts[i].z > z) !== (pts[j].z > z)
          && x < (pts[j].x - pts[i].x) * (z - pts[i].z) / (pts[j].z - pts[i].z) + pts[i].x) c = !c;
      }
      return c;
    };
    const area = pts => Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p.x * q.z - q.x * p.z; }, 0) / 2);
    return rings.map(r => {
      const pts = r.map(([x, z]) => ({ x, y: -2, z }));
      const res = [];
      [pts, pts.slice().reverse()].forEach(ring => {
        let sum = 0, outside = 0;
        M.triangulate(ring).forEach(([a, b, c]) => {
          const t = [ring[a], ring[b], ring[c]];
          const ar = area(t);
          sum += ar;
          const m = { x: (t[0].x + t[1].x + t[2].x) / 3, z: (t[0].z + t[1].z + t[2].z) / 3 };
          if (ar > 1e-9 && !inPoly(ring, m.x, m.z)) outside += 1;
        });
        res.push({ off: Math.abs(sum - area(ring)), outside });
      });
      return res;
    });
  }, rings);
}

test('a stepped slab is cut into triangles inside its own outline', async ({ page: p }) => {
  await p.goto('/viewer/index.html?painter=canvas');
  await p.waitForSelector('body[data-ready="1"]');
  // jb's PHASE2 slab, and stepped outlines: an L, a T, a comb of jogs.
  const rings = [
    PHASE2,
    [[0, 0], [40, 0], [40, 12], [24, 12], [24, 30], [0, 30]],
    [[0, 0], [10, 0], [10, 4], [20, 4], [20, 0], [30, 0], [30, 10], [0, 10]],
    [[0, 0], [3, 0], [3, 2], [6, 2], [6, 0], [9, 0], [9, -3], [12, -3], [12, 5], [0, 5]],
  ];
  (await check(p, rings)).forEach(both => both.forEach(r => {
    expect(r.outside).toBe(0);
    expect(r.off).toBeLessThan(1e-6);
  }));
});

test('every flat face of the built house triangulates to its own area', async ({ page: p }) => {
  await p.goto('/viewer/index.html?painter=canvas');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', path.join(__dirname, '..', 'proto', 'repro-L-house.draft'));
  await p.waitForFunction(() => document.body.dataset.loaded);
  const bad = await p.evaluate(() => {
    const M = window.DraftHouseMesh;
    const area = pts => Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p.x * q.z - q.x * p.z; }, 0) / 2);
    return DraftViewer.state.faces
      .filter(f => f.pts.length > 3 && f.pts.every(q => Math.abs(q.y - f.pts[0].y) < 1e-9))
      .filter(f => {
        const sum = M.triangulate(f.pts).reduce((s, [a, b, c]) => s + area([f.pts[a], f.pts[b], f.pts[c]]), 0);
        return Math.abs(sum - area(f.pts)) > 1e-6 * Math.max(1, area(f.pts));
      }).map(f => f.kind);
  });
  expect(bad).toEqual([]);
});
