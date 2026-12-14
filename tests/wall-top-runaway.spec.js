// TWO DARK LINES ACROSS THE SITE PLAN THAT CAN'T BE PICKED.
//
// jb, 14 Dec 2026: "these 2 dark lines appeared on the site plan and i can't
// delete it what is it". The SITE footprint is the roof plan, and the roof
// plan draws the top plates of the walls the roof rests on
// (render-2d drawWallTops2D). Where one wall ends on another that is a hair
// off parallel -- a fraction of a degree, a wall drawn over or into another
// -- the corner join ran each face on to where it crossed the other wall's
// face, which can be hundreds of feet away. Those face lines are not a wall
// or a line of their own, so nothing picks them.
//
// THE RULE: a face runs on only as far as a real corner could carry it, a
// few wall thicknesses from the joint; past that it ends at its own end.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const facesOf = (page, walls) => page.evaluate(walls => {
  const segs = [];
  const ctx = {
    save() {}, restore() {}, setLineDash() {}, beginPath() {}, stroke() {},
    moveTo(x, y) { this.p = { x, y }; },
    lineTo(x, y) { segs.push([this.p, { x, y }]); },
  };
  window.DraftRender2D.drawWallTops2D(ctx, p => ({ x: p.x, y: p.z }), walls,
    { thicknessFt: () => 0.5 }, { wallFaceOffsets: window.DraftGeometry2D.wallFaceOffsets });
  return segs;
}, walls);

const W = (a, b) => ({ start: a, end: b, levelId: 2 });
const box = [
  W({ x: 40, z: 0 }, { x: 40, z: 24 }),
  W({ x: 40, z: 24 }, { x: 0, z: 24 }),
  W({ x: 0, z: 24 }, { x: 0, z: 0 }),
];
const span = segs => {
  const xs = segs.flatMap(([a, b]) => [a.x, b.x]);
  const zs = segs.flatMap(([a, b]) => [a.y, b.y]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
};

test('a wall ending on another a hair off parallel draws no runaway plate line', async ({ page }) => {
  await h.openModel(page, { webgl: false });
  // The back wall, and a second wall starting on its middle and running on
  // at 0.08 degrees off it: before the fix one face ran to x = 358 ft.
  const segs = await facesOf(page, [
    W({ x: 0, z: 0 }, { x: 40, z: 0 }),
    W({ x: 20, z: 0.001 }, { x: 60, z: 0.06 }),
    ...box,
  ]);
  const s = span(segs);
  expect(s.maxX).toBeLessThan(62);
  expect(s.minX).toBeGreaterThan(-2);
  // Every face still drawn: two per wall.
  expect(segs.length).toBe(10);
});

// JB'S OWN FILE (TIMBER, 14 Dec 2026): the 2 ft back stub on 2ND FL that
// carries the porch column (wall-80, 1 ft thick) has one end 3/64" off the
// back wall line, so it lies 0.11 degrees off the back wall (wall-27) it
// meets. Its two faces ran on across the whole plan: the two lines 1 ft apart.
test('jb\'s TIMBER back stub draws its faces at the stub, not across the plan', async ({ page }) => {
  await h.openModel(page, { webgl: false });
  const segs = await page.evaluate(() => {
    const out = [];
    const ctx = {
      save() {}, restore() {}, setLineDash() {}, beginPath() {}, stroke() {},
      moveTo(x, y) { this.p = { x, y }; },
      lineTo(x, y) { out.push([this.p, { x, y }]); },
    };
    const walls = [
      { id: 'wall-27', levelId: 5, start: { x: -39.5, z: -19.5 }, end: { x: 2, z: -19.5 } },
      { id: 'wall-80', levelId: 5, start: { x: -39.50000728090149, z: -19.49618401389196 }, end: { x: -41.5, z: -19.5 } },
    ];
    window.DraftRender2D.drawWallTops2D(ctx, p => ({ x: p.x, y: p.z }), walls,
      { thicknessFt: w => (w.id === 'wall-80' ? 1 : 0.5) },
      { wallFaceOffsets: window.DraftGeometry2D.wallFaceOffsets });
    return out;
  });
  const s = span(segs);
  expect(s.minX).toBeGreaterThan(-43);
  expect(s.maxX).toBeLessThan(3);
});

test('real corners still meld: an L, a tee and a slight kink', async ({ page }) => {
  await h.openModel(page, { webgl: false });
  const k = 20 * Math.tan(0.5 * Math.PI / 180);
  const segs = await facesOf(page, [
    W({ x: 0, z: 0 }, { x: 20, z: k }),
    W({ x: 20, z: k }, { x: 40, z: 0 }),
    ...box,
    // a tee: a partition from the back wall's middle down to the front
    W({ x: 10, z: 0 }, { x: 10, z: 24 }),
  ]);
  const round = v => Math.round(v * 100) / 100;
  const ends = segs.flatMap(([a, b]) => [a, b]).map(p => `${round(p.x)},${round(p.y)}`);
  // The L at the back-left corner: the outside faces meet at the outer
  // corner of the plates (the 0.5 ft wall straddles its line).
  expect(ends).toContain('-0.25,-0.25');
  expect(ends).toContain('0.25,0.25');
  // Nothing runs off the house.
  const s = span(segs);
  expect(s.minX).toBeGreaterThan(-1);
  expect(s.maxX).toBeLessThan(41);
  expect(s.minZ).toBeGreaterThan(-1);
  expect(s.maxZ).toBeLessThan(25);
});

// AND THE WALLS PLAN ITSELF (jb, 14 Dec 2026: the same two lines "on the roof
// plan and some floor plans"). The plan painter (render-2d drawWallSeg2D)
// melds a wall ending on another's middle as a tee, and its faces ran on to
// the host's face line wherever that crossed -- for a stem a hair off its
// host, far off the screen on both sides.
test('the walls plan draws no runaway face for a stem a hair off its host', async ({ page }) => {
  test.setTimeout(120000);
  const fs = require('fs');
  const path = require('path');
  await h.openModel(page, { webgl: false });
  const d = JSON.parse(fs.readFileSync(
    path.join(__dirname, '..', 'proto', 'repro-movie-detached-2storey.draft'), 'utf8'));
  const host = d.walls.filter(w => w.levelId === 3 && (w.view || 'plan') === 'plan'
    && Math.abs(w.start.z - w.end.z) < 0.01)
    .sort((a, b) => Math.abs(b.end.x - b.start.x) - Math.abs(a.end.x - a.start.x))[0];
  const mid = { x: (host.start.x + host.end.x) / 2, z: host.start.z + 0.001 };
  const dir = Math.sign(host.end.x - host.start.x);
  const run = Math.abs(host.end.x - host.start.x) / 2 - 0.5;
  d.walls.push({ ...host, id: 'wall-hair-off', start: mid,
    end: { x: mid.x + dir * run, z: mid.z + run * 0.0015 } });
  await page.evaluate(async ({ saved }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'drawing.json', { type: 'application/json' }), 'model-drawing');
  }, { saved: d });
  await page.goto('/MODEL.html?mode=day&level=3&view=plan');
  await expect(page.locator('#readout')).toContainText(/scale|walls/, { timeout: 10000 });
  await page.waitForTimeout(500);
  const long = await page.evaluate(() => {
    const el = document.getElementById('plan');
    const found = [];
    const P = CanvasRenderingContext2D.prototype;
    const oL = P.lineTo, oM = P.moveTo;
    let last = null;
    P.moveTo = function (x, y) { last = { x, y }; return oM.call(this, x, y); };
    P.lineTo = function (x, y) {
      if (this.canvas === el && last && Math.hypot(x - last.x, y - last.y) > el.width * 0.9
        && /drawWallSeg2D/.test(new Error().stack)) found.push({ a: last, b: { x, y } });
      last = { x, y };
      return oL.call(this, x, y);
    };
    try { paint(); } finally { P.lineTo = oL; P.moveTo = oM; }
    return found;
  });
  expect(long).toEqual([]);
});
