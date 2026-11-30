// BULKHEADS ON THE CEILING PLAN (jb, 30 Nov 2026): "let him draw the trays
// and fill the rest of the ceiling with the dropped part to the edges of the
// ceiling (int of ext wall) and then allow the user to move it" -- "when he
// clicks on it fill in the ceiling and allow him to draw the tray holes" --
// "and then adjust the 'filled in ceiling' if he only wanted a few rooms" --
// "TRAY up cavity / BULKHEAD down". BULKHEAD on the CEILING key fills the
// ceiling with one shape built down 12", to the inside face of the outside
// walls; each loop drawn after is a HOLE left at the ceiling height.
//
// The fixture is the two-storey with the garage: 2ND FL walls are 2x6 (5 1/2"
// thick) on centrelines x -31..9 / z -1..31 and a wing 8..27 / -5..19.
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const h = require('./helpers');

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(ROOT, 'proto', 'repro-movie-2storey-garage.draft');
const PLATE = 9.145833333333334 + 8 + 1.125 / 12;
const sq = (x0, z0, x1, z1) => [{ x: x0, y: 0, z: z0 }, { x: x1, y: 0, z: z0 }, { x: x1, y: 0, z: z1 }, { x: x0, y: 0, z: z1 }];
const withBulkhead = () => {
  const d = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  const roofAt = d.levels.findIndex(l => Number(l.id) === 7);
  d.levels.splice(roofAt + 1, 0, { id: 6, name: 'CEILING', elev: d.levels[roofAt].elev, visible: true });
  d.shapes = [
    { id: 'bulk', levelId: 6, points: sq(-30, 0, 8, 30), layer: 'SHAPE', ceiling: { kind: 'drop', dropIn: 12 } },
    { id: 'hole', levelId: 6, points: sq(-25, 5, -15, 15), layer: 'SHAPE', ceiling: { kind: 'hole' } },
    { id: 'tray', levelId: 6, points: sq(-10, 5, 0, 15), layer: 'SHAPE', ceiling: { kind: 'tray', edges: 'raise', riseIn: 12 } },
  ];
  return d;
};

test('a bulkhead holds the ceiling down, a hole in it stays at the ceiling, a tray in it goes up', async ({ page: p }) => {
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  const r = await p.evaluate(drawing => {
    const F = window.DraftDrawingFormat, G = window.DraftGeometry2D;
    const read = c => F.shapes([{ id: 's', levelId: 6, points: [{ x: 0, z: 0 }, { x: 9, z: 0 }, { x: 9, z: 9 }], ceiling: c }], new Set([6]))[0].ceiling;
    const env = window.DraftCutViewEnv.buildCutViewEnv(drawing, F.levels(drawing.levels));
    const list = env.ceilings();
    const at = (x, z) => Number(G.ceilingOffsetAt(list, { x, z }).toFixed(4));
    const pieces = G.ceilingPieces(list);
    const marks = G.ceilingMarksFor(drawing, 6);
    const bulkTag = marks.find(m => m.id === 'bulk').at;
    return {
      fmt: [read({ kind: 'drop' }), read({ kind: 'drop', dropIn: 99 }), read({ kind: 'hole', riseIn: 4 })],
      bulk: at(-28, 25), hole: at(-20, 10), tray: at(-5, 10), outside: at(20, 10),
      flats: pieces.flats.map(f => Number(f.off.toFixed(3))).sort(),
      lines: marks.map(m => [m.id, m.lines.join(' / ')]),
      tagInBulk: !G.pointInLoop(bulkTag, drawing.shapes[1].points) && !G.pointInLoop(bulkTag, drawing.shapes[2].points),
      fill: G.ceilingFillRings(drawing).map(r => r.map(q => [Number(q.x.toFixed(3)), Number(q.z.toFixed(3))])),
    };
  }, withBulkhead());
  expect(r.fmt).toEqual([{ kind: 'drop', dropIn: 12 }, { kind: 'drop', dropIn: 48 }, { kind: 'hole' }]);
  expect([r.bulk, r.hole, r.tray, r.outside]).toEqual([-1, 0, 1, 0]);
  // The bulkhead's underside, the hole at the plate, the tray's lid.
  expect(r.flats).toEqual([-1, 0, 1]);
  expect(r.lines).toEqual([['bulk', 'BULKHEAD / DOWN 1\'-0"'], ['hole', 'FLAT CEILING / AT CEILING HEIGHT'], ['tray', 'TRAY CEILING / RAISED 1\'-0"']]);
  expect(r.tagInBulk).toBe(true);
  // The fill: the 2ND FL's rooms put together, 2 3/4" in from each 2x6's
  // centreline -- the inside face of the outside walls.
  const t = 5.5 / 24;
  expect(r.fill).toEqual([[[-31 + t, -1 + t], [-31 + t, 31 - t], [9 - t, 31 - t], [9 - t, 19 - t], [27 - t, 19 - t],
    [27 - t, -5 + t], [8 + t, -5 + t], [8 + t, -1 + t]].map(q => q.map(v => Number(v.toFixed(3))))]);
});

test('3D: the bulkhead hangs 12" under the plate with plumb sides, the hole is left at the plate', async ({ page: p }, info) => {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  const file = info.outputPath('bulkhead.draft');
  fs.writeFileSync(file, JSON.stringify(withBulkhead()));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', file);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  const r = await p.evaluate(plate => {
    const M = window.DraftHouseMesh;
    const ceil = DraftViewer.state.faces.filter(f => f.kind === 'ceiling' && f.group === 'L5');
    const flatAt = y => ceil.filter(f => f.pts.every(q => Math.abs(q.y - y) < 1e-6));
    const inBox = (f, x0, z0, x1, z1) => f.pts.every(q => q.x >= x0 - 1e-6 && q.x <= x1 + 1e-6 && q.z >= z0 - 1e-6 && q.z <= z1 + 1e-6);
    const plumb = ceil.filter(f => Math.abs(M.normalOf(f.pts).y) < 1e-6);
    return {
      under: flatAt(plate - 1).filter(f => inBox(f, -30, 0, 8, 30)).length,
      underOverHole: flatAt(plate - 1).filter(f => inBox(f, -24.9, 5.1, -15.1, 14.9)).length,
      hole: flatAt(plate).filter(f => inBox(f, -25, 5, -15, 15)).length,
      holeSides: plumb.filter(f => inBox(f, -25, 5, -15, 15) && f.pts.some(q => Math.abs(q.y - (plate - 1)) < 1e-6)).length,
      outerSides: plumb.filter(f => f.pts.every(q => q.x <= -29.99 || q.x >= 7.99 || q.z <= 0.01 || q.z >= 29.99)).length,
      down: ceil.filter(f => !plumb.includes(f)).every(f => M.normalOf(f.pts).y < 0),
    };
  }, PLATE);
  expect(r.under).toBeGreaterThan(0);
  expect(r.underOverHole).toBe(0);
  expect(r.hole).toBeGreaterThan(0);
  expect(r.holeSides).toBe(4);
  expect(r.outerSides).toBe(4);
  expect(r.down).toBe(true);
  expect(errors).toEqual([]);
});

test('MODEL: BULKHEAD fills the ceiling to the outside walls, then each loop is a hole; its panel types the drop', async ({ page: p }) => {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  const drawing = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  await h.openEditor(p, { drawing, url: '/MODEL.html?level=5&left=1&lpane=build', webgl: false });
  const key = p.locator('[data-ceiling-key]');
  await key.hover();
  await p.locator('[data-ceiling-pop-choice="drop"]').click();
  expect(await p.evaluate(() => [Number(activeLevelId()), activeTool, floorChoice])).toEqual([6, 'shape', 'hole']);
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  const fill = await p.evaluate(() => drawing.shapes.filter(s => s.ceiling?.kind === 'drop').map(s => [Number(s.levelId), s.points.length, s.ceiling]));
  expect(fill).toEqual([[6, 8, { kind: 'drop', dropIn: 12 }]]);
  await p.mouse.move(700, 400);
  const frame = await h.planFrame(p);
  for (const [x, z] of [[-25, 5], [-15, 5], [-15, 15], [-25, 15], [-25, 5]]) {
    const [px, py] = frame.at(x, z);
    await p.mouse.click(px, py);
    await p.waitForTimeout(100);
  }
  const hole = await p.evaluate(() => drawing.shapes[drawing.shapes.length - 1]);
  expect([Number(hole.levelId), hole.ceiling]).toEqual([6, { kind: 'hole' }]);
  await expect(p.locator('[data-shape-ceiling="hole"]')).toHaveAttribute('aria-pressed', 'true');
  // A second press keeps the fill the drafter has (maybe dragged in).
  await key.hover();
  await p.locator('[data-ceiling-pop-choice="drop"]').click();
  expect(await p.evaluate(() => drawing.shapes.filter(s => s.ceiling?.kind === 'drop').length)).toBe(1);
  // The bulkhead's own panel: BULKHEAD lit, DOWN in inches.
  await p.evaluate(() => { setTool('select'); selectPlaced('shape', drawing.shapes.find(s => s.ceiling?.kind === 'drop')); });
  await expect(p.locator('[data-shape-ceiling="drop"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(p.locator('[data-ceiling-drop]')).toHaveValue('12');
  await p.locator('[data-ceiling-drop]').fill('16');
  await p.locator('[data-ceiling-drop]').press('Enter');
  expect(await p.evaluate(() => drawing.shapes.find(s => s.ceiling?.kind === 'drop').ceiling)).toEqual({ kind: 'drop', dropIn: 16 });
  await h.pickModelLevel(p, 5);
  await h.pickModelLevel(p, 7);
  expect(errors).toEqual([]);
});
