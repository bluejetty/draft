// ROOF PLAN AUTO DIMS READ EACH EDGE'S OWN OVERHANG (jb, 12 Dec 2026: "for
// roof plan can we show autodimensions outer one - full roof dimension, next
// inward, the outer corners of roofs, and then 3rd in (closest) show the
// overhangs, and wall to wall dims"). The closest row is overhang / wall to
// wall / overhang. The wall line used to be the eave pulled in by the roof's
// one OVERHANG on every edge, so a 6" gable end read 1'-0" and the wall to
// wall piece was out by the difference; a lean-to flush (0) against the house
// put a wall where there is none. Each edge now comes in by its own figure.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
// Main gable: walls 0..41'-6" x 0..20'-6", 1'-0" eaves (N, S), 6" gable ends.
const MAIN = {
  id: 'roof-main', levelId: 7, sourceLevelId: 3, pitch: 8, overhang: 1, garage: false, follows: 'none', layer: 'A-ROOF',
  points: [P(-0.5, -1), P(42, -1), P(42, 21.5), P(-0.5, 21.5)],
  edges: ['eave', 'gable', 'eave', 'gable'],
  edgeOverhang: [1, 0.5, 1, 0.5],
  footprint: [P(0, 0), P(41.5, 0), P(41.5, 20.5), P(0, 20.5)],
};
const HOUSE = {
  version: 1, board: 'drafting',
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 },
    { id: 7, name: 'ROOF', elev: 9 }],
  walls: [], fenestrations: [], dimensions: [], lines: [], floors: [], roofs: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [],
  levelLocks: [], underlays: [],
};

// Per side, the rows closest first, each its pieces in order along the side.
const rows = page => page.evaluate(() => {
  const by = {};
  (drawing.dimensions || []).filter(d => d.auto && Number(d.levelId) === 7).forEach(d => {
    const side = autoDimSide(d);
    const ns = side === 'N' || side === 'S';
    const across = Math.round((ns ? d.start.z : d.start.x) * 100) / 100;
    const along = Math.min(ns ? d.start.x : d.start.z, ns ? d.end.x : d.end.z);
    const len = Math.round(Math.hypot(d.end.x - d.start.x, d.end.z - d.start.z) * 96) / 96;
    by[side] = by[side] || {};
    (by[side][across] = by[side][across] || []).push({ along, len });
  });
  const out = {};
  Object.entries(by).forEach(([side, rowsAt]) => {
    const outward = side === 'N' || side === 'W' ? -1 : 1;
    out[side] = Object.keys(rowsAt).map(Number).sort((a, b) => (a - b) * outward)
      .map(at => rowsAt[at].sort((a, b) => a.along - b.along).map(p => p.len));
  });
  return out;
});

async function open(page, roofs) {
  await h.openEditor(page, { drawing: { ...HOUSE, roofs }, url: '/MODEL.html?level=7', webgl: false });
  await page.waitForFunction(() => typeof pressAutoDims === 'function' && drawing && (drawing.roofs || []).length > 0);
  await page.evaluate(() => { pressAutoDims(); paint(); });
}

test('a 6" gable end reads 6", the eaves 1\'-0", wall to wall between them', async ({ page }) => {
  await open(page, [MAIN]);
  const r = await rows(page);
  expect(r.N).toEqual([[0.5, 41.5, 0.5], [42.5]]);
  expect(r.S).toEqual([[0.5, 41.5, 0.5], [42.5]]);
  expect(r.W).toEqual([[1, 20.5, 1], [22.5]]);
  expect(r.E).toEqual([[1, 20.5, 1], [22.5]]);
  // REGENERATE lays the same rows.
  const before = r;
  await page.evaluate(() => regenerateAutoDims(7, 'plan'));
  expect(await rows(page)).toEqual(before);
});

test('a lean-to flush (0) against the house wall adds no phantom wall; its outer corners read on the roof row', async ({ page }) => {
  // Lean-to walls -6'-6"..0 x 4'..20'-6"; 0 on the house side, 1'-0" elsewhere.
  const LEAN = {
    id: 'roof-lean', levelId: 7, sourceLevelId: 3, pitch: 3, overhang: 1, garage: false, follows: 'none', layer: 'A-ROOF',
    points: [P(-7.5, 3), P(0, 3), P(0, 21.5), P(-7.5, 21.5)],
    edges: ['eave', 'eave', 'eave', 'eave'],
    edgeOverhang: [1, 0, 1, 1],
  };
  await open(page, [MAIN, LEAN]);
  const r = await rows(page);
  // N, three rows: overhang / walls / overhang; the roofs' outer corners;
  // the whole roof, eave to eave.
  expect(r.N).toEqual([[1, 6.5, 41.5, 0.5], [7, 42.5], [49.5]]);
  // W: the lean-to's eave, its 16'-6" wall, eave; then the main roof's corner
  // standing past the lean-to's; then the whole side.
  expect(r.W).toEqual([[1, 4, 16.5, 1], [4, 18.5], [22.5]]);
});
