// EACH SIDE MEASURES ONLY ITS OWN EDGE (jb, 12 Dec 2026): "for the dimensions
// (all kinds) but exspecially the int. ones and the roof one. currently it is
// dimensiong stuff on the other side of the plan, can we just take like a 2ft
// cut from where the edge of the nearts wall / roof is on each side and don't
// measure stuff on the other side". His marked-up roof plan: a porch roof at
// the left end of a 48' main roof lent its wall line to the RIGHT side's rows.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
// Main: walls 6..47'-6" x 0..20'-6", 1'-0" eaves N/S, 6" gable ends.
const MAIN = {
  id: 'roof-main', levelId: 7, sourceLevelId: 3, pitch: 8, overhang: 1, garage: false, follows: 'none', layer: 'A-ROOF',
  points: [P(5.5, -1), P(48, -1), P(48, 21.5), P(5.5, 21.5)],
  edges: ['eave', 'gable', 'eave', 'gable'],
  edgeOverhang: [1, 0.5, 1, 0.5],
};
// Porch on the main roof's west end, north half: walls 1..5'-6" x 0..11',
// flush (0) against the main roof, 1'-0" elsewhere.
const PORCH = {
  id: 'roof-porch', levelId: 7, sourceLevelId: 3, pitch: 4, overhang: 1, garage: false, follows: 'none', layer: 'A-ROOF',
  points: [P(0, -1), P(5.5, -1), P(5.5, 12), P(0, 12)],
  edges: ['eave', 'eave', 'eave', 'eave'],
  edgeOverhang: [1, 0, 1, 1],
};
const HOUSE = {
  version: 1, board: 'drafting',
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 },
    { id: 7, name: 'ROOF', elev: 9 }],
  walls: [], fenestrations: [], dimensions: [], lines: [], floors: [], roofs: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [],
  levelLocks: [], underlays: [],
};

// Per side, the coordinates each row marks along it, closest row first.
const marks = page => page.evaluate(() => {
  const by = {};
  (drawing.dimensions || []).filter(d => d.auto && Number(d.levelId) === 7).forEach(d => {
    const side = autoDimSide(d);
    const ns = side === 'N' || side === 'S';
    const across = Math.round((ns ? d.start.z : d.start.x) * 100) / 100;
    const r = v => Math.round(v * 100) / 100;
    by[side] = by[side] || {};
    const row = (by[side][across] = by[side][across] || new Set());
    row.add(r(ns ? d.start.x : d.start.z)); row.add(r(ns ? d.end.x : d.end.z));
  });
  const out = {};
  Object.entries(by).forEach(([side, rowsAt]) => {
    const outward = side === 'N' || side === 'W' ? -1 : 1;
    out[side] = Object.keys(rowsAt).map(Number).sort((a, b) => (a - b) * outward)
      .map(at => [...rowsAt[at]].sort((a, b) => a - b));
  });
  return out;
});

test('a porch roof at the far end lends nothing to the near side; each side reads its own 2 ft band', async ({ page }) => {
  await h.openEditor(page, { drawing: { ...HOUSE, roofs: [MAIN, PORCH] }, url: '/MODEL.html?level=7', webgl: false });
  await page.waitForFunction(() => typeof pressAutoDims === 'function' && drawing && (drawing.roofs || []).length > 0);
  await page.evaluate(() => { pressAutoDims(); paint(); });
  const m = await marks(page);
  // RIGHT (E): only the main roof's own eave and wall line -- the porch's
  // wall corners (0, 11) 40' across the plan are gone.
  expect(m.E).toEqual([[-1, 0, 20.5, 21.5], [-1, 21.5]]);
  // LEFT (W): the porch's eave + walls, then, below the porch, the main
  // roof's own wall line and eave (jb's left-side picture).
  expect(m.W[0]).toEqual([-1, 0, 11, 20.5, 21.5]);
  // BOTTOM (S): the porch's bottom eave and walls are still its own edge
  // where it stands (jb's bottom picture), then the main roof's.
  expect(m.S[0]).toEqual([0, 1, 5.5, 6, 47.5, 48]);
  // REGENERATE lays the same.
  await page.evaluate(() => regenerateAutoDims(7, 'plan'));
  expect(await marks(page)).toEqual(m);
});
