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
