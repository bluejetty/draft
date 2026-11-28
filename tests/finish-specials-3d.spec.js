// SPECIAL FINISH SHAPES IN 3D (jb, 28 Nov 2026).
//
// The audit of the SPECIAL shapes: a ledgestone base and a brick patch drawn
// in EXT. FINISH showed on every elevation and not at all in 3D. jb: "all
// three, one PR each". The shape is the wall's (`finishSpecials`, `s` feet
// along from its start, `h` feet above its floor); in 3D it is the finish of
// the skin it covers, in both painters. Its colour and pattern only -- a
// shape's own thickness is the later job -- so it stands as thick as the
// finish under it.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const REPRO = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-floor-strip-jog.draft'), 'utf8'));
const WALL = 'wall-14';   // TIMBERHOUSE's window wall: (0, 0) -> (-41.5, 0), siding
const RECT = (id, finishId, s0, s1, h0, h1) => ({ id, finishId,
  pts: [{ s: s0, h: h0 }, { s: s1, h: h0 }, { s: s1, h: h1 }, { s: s0, h: h1 }] });
const clad = specials => {
  const d = JSON.parse(JSON.stringify(REPRO));
  d.walls = Object.values(d.walls);
  d.walls.find(w => w.id === WALL).finishSpecials = specials;
  return d;
};

async function build(page, saved) {
  return page.evaluate(saved => {
    const faces = window.DraftHouseMesh.build(saved).faces.filter(f => f.kind === 'finish');
    // Only the faces lying along the window wall, on its outside (z < 0 is in).
    return faces.filter(f => f.pts.every(p => p.z > 0.01 && p.z < 0.5)).map(f => ({
      finish: f.finish,
      x0: Math.min(...f.pts.map(p => p.x)), x1: Math.max(...f.pts.map(p => p.x)),
      y0: Math.min(...f.pts.map(p => p.y)), y1: Math.max(...f.pts.map(p => p.y)),
      zMax: Math.max(...f.pts.map(p => p.z)),
    }));
  }, saved);
}

test('a SPECIAL rectangle wears its own finish on the 3D wall, over the siding and only inside its shape', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const before = await build(page, clad([]));
  expect(before.filter(f => f.finish === 'brick'), 'no brick before').toEqual([]);
  // s 25..31 along a wall run from x 0 toward -41.5 is x -25..-31; h 1..4.
  const after = await build(page, clad([RECT('sp1', 'brick', 25, 31, 1, 4)]));
  const brick = after.filter(f => f.finish === 'brick');
  expect(brick.length, 'brick skin faces').toBeGreaterThan(0);
  const x0 = Math.min(...brick.map(f => f.x0)), x1 = Math.max(...brick.map(f => f.x1));
  const y0 = Math.min(...brick.map(f => f.y0)), y1 = Math.max(...brick.map(f => f.y1));
  expect([x0, x1].map(v => Math.round(v * 100) / 100)).toEqual([-31, -25]);
  expect(Math.round((y1 - y0) * 100) / 100, '3 ft high').toBe(3);
  // AS THICK AS THE SIDING IT COVERS: its face flush with the siding beside it.
  const sidingOut = Math.max(...after.filter(f => f.finish === 'siding_h').map(f => f.zMax));
  expect(Math.abs(Math.max(...brick.map(f => f.zMax)) - sidingOut)).toBeLessThan(1e-6);
  // And the siding is still there round it.
  expect(after.filter(f => f.finish === 'siding_h').length).toBeGreaterThan(before.filter(f => f.finish === 'siding_h').length);
});

test('a sloped SPECIAL steps finely; PFM shows; the last shape laid wins', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const tri = { id: 'tri', finishId: 'ledgestone', pts: [{ s: 2, h: 0 }, { s: 10, h: 0 }, { s: 2, h: 4 }] };
  const faces = await build(page, clad([tri, RECT('pfm1', 'pfm', 6, 12, 0, 2)]));
  const stone = faces.filter(f => f.finish === 'ledgestone');
  // Under a 1:2 slope, quarter-foot steps: well over a handful of cells.
  expect(stone.length).toBeGreaterThan(8);
  // Never past the slope (x = -2 - 2*(4 - y)... i.e. at height y the shape
  // reaches s = 10 - 2y): every stone cell's far edge is inside it.
  stone.forEach(f => expect(-f.x0).toBeLessThanOrEqual(10 + 1e-6));
  const pfm = faces.filter(f => f.finish === 'pfm');
  expect(pfm.length, 'PFM laid last').toBeGreaterThan(0);
  expect(Math.min(...pfm.map(f => f.x0))).toBeCloseTo(-12, 3);
  expect(stone.some(f => f.x0 < -6.01 && f.y1 < 2), 'no stone under the PFM laid over it').toBe(false);
});

test('the window wall with SPECIAL shapes paints in both painters without an error', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const file = path.join(test.info().outputDir, 'specials.draft');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(clad([RECT('a', 'ledgestone', 0, 41.5, 0, 2), RECT('b', 'brick', 25, 31, 3, 7), RECT('c', 'pfm', 12, 14, 3, 5)])));
  for (const painter of ['plain', 'webgl']) {
    await page.goto(`/viewer/index.html?painter=${painter}`);
    await page.waitForSelector('body[data-ready="1"]');
    await page.setInputFiles('#file', file);
    await page.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
    await page.waitForTimeout(300);
  }
  expect(errors).toEqual([]);
});
