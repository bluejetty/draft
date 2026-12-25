// WHAT FLIP, MIRROR, ROTATE AND THEIR UNDO LEAVE BEHIND (the full audit, 25
// Dec 2026): every pickable item put through every command and its undo, the
// drawing read back record by record. What it found, pinned here one each.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const V = (x, z) => ({ x, y: 0, z });
const wall = (id, a, b, levelId = 3, view = 'plan', wallType = 'stud_2x6') => ({ id, start: V(...a), end: V(...b),
  levelId, view, wallType, baseHeight: 0, topHeight: 8 });
const FILE = (extra = {}) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 }, { id: 5, name: '2ND FL', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -9 }],
  activeLevelIdx: 3, nextDrawingItemId: 90,
  walls: [wall('w', [10, 10], [20, 10]), wall('f', [0, 0], [30, 0], 1, 'foundation', 'concrete_8')],
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [], fenestrations: [], outlines: [], shapes: [],
  surfaceOpenings: [], notes: [], stairs: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  levelLocks: [], underlays: [], groups: [], ...extra,
});
async function open(page, file) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: file, url: '/MODEL.html?left=1&right=1&level=3&view=plan&mode=day', webgl: false });
  return errors;
}

test('an arc turned over bends the other way: a line and a shape\'s edge, by FLIP and by MIRROR, and UNDO bends it back', async ({ page }) => {
  await open(page, FILE({
    lines: [{ id: 'arc', levelId: 3, view: 'plan', layer: 'draft', start: V(0, 20), end: V(10, 20), weight: 2, style: 'solid', bulge: 4 }],
    shapes: [{ id: 'sh', levelId: 3, view: 'plan', points: [V(0, 30), { ...V(10, 30), bulge: 3 }, V(10, 36), V(0, 36)] }],
  }));
  const got = await page.evaluate(() => {
    const G = window.DraftGeometry2D;
    const mid = () => G.pointOnLineSeg(drawing.lines[0], 0.5);
    const corner = () => G.pointOnLineSeg(G.loopSegment(drawing.shapes[0].points, 1), 0.5);
    const take = (type, item, go) => { setSelection([{ type, item }]); go(); };
    const line = drawing.lines[0], shape = drawing.shapes[0];
    const out = { was: mid().z, edge: corner().x };
    take('line', line, () => flipSelection('z')); out.flip = mid().z; undoOnce(); out.back = mid().z;
    // Across the line it runs along: the ends stay and the bow goes over.
    take('line', line, () => mirrorAcross({ x: 0, z: 20 }, { x: 10, z: 20 }, false)); out.mirror = mid().z; undoOnce(); out.back2 = mid().z;
    take('shape', shape, () => flipSelection('x')); out.edgeFlip = corner().x; undoOnce(); out.edgeBack = corner().x;
    // A turn is no mirror: it keeps its bend.
    take('line', line, () => rotateSelection(180)); out.turned = drawing.lines[0].bulge; undoOnce();
    return out;
  });
  expect(Math.abs(got.was - 20)).toBeCloseTo(2, 3);
  expect(got.flip - 20).toBeCloseTo(-(got.was - 20), 4);
  expect(got.mirror - 20).toBeCloseTo(-(got.was - 20), 4);
  expect(got.back).toBeCloseTo(got.was, 6);
  expect(got.back2).toBeCloseTo(got.was, 6);
  // The edge at x = 10 bowed by 1.5; flipped about x = 5 it is at 0, bowed as much the other way.
  expect(got.edgeFlip).toBeCloseTo(10 - got.edge, 4);
  expect(got.edgeBack).toBeCloseTo(got.edge, 6);
  expect(got.turned).toBe(4);
});

test('a wall turned square to its dimension takes the dimension round with it, and UNDO puts both back', async ({ page }) => {
  await open(page, FILE({ dimensions: [{ id: 5, start: V(10, 14), end: V(20, 14), levelId: 3, view: 'plan', layer: 'A-DIMS', offset: 0 }] }));
  const got = await page.evaluate(() => {
    const read = () => { const d = drawing.dimensions.find(x => x.id === 5); return [d.start.x, d.start.z, d.end.x, d.end.z].map(n => Math.round(n * 1e4) / 1e4); };
    const out = { held: !!drawing.dimensions[0].startRef, was: read() };
    const turn = go => { setSelection([{ type: 'wall', item: drawing.walls[0] }]); go(); paint(); const at = read(); undoOnce(); paint(); return { at, back: read() }; };
    out.quarter = turn(() => rotateSelection(90));
    out.mirror = turn(() => mirrorAcross({ x: 0, z: 0 }, { x: 10, z: 10 }, false));
    return out;
  });
  expect(got.held).toBe(true);
  // The wall now runs down x = 15; its dimension runs beside it, 4 ft off, 10 ft long.
  expect(got.quarter.at).toEqual([11, 5, 11, 15]);
  expect(Math.hypot(got.mirror.at[2] - got.mirror.at[0], got.mirror.at[3] - got.mirror.at[1])).toBeCloseTo(10, 3);
  expect(got.quarter.back).toEqual(got.was);
  expect(got.mirror.back).toEqual(got.was);
});

test('a wall flipped or mirrored takes its sign, its outlet and its window well to the other side, and UNDO brings them back', async ({ page }) => {
  await open(page, FILE({
    signs: [{ id: 'sign-1', levelId: 3, wallId: 'w', alongFt: 4, side: -1 }],
    electricDevices: [{ id: 'e1', levelId: 3, view: 'plan', kind: 'outlet', wallId: 'w', offset: 6, side: 1 }],
    windowWells: [{ id: 'windowwell-1', levelId: 1, wallId: 'f', alongFt: 8, side: -1 }],
  }));
  const got = await page.evaluate(() => {
    const sides = () => [drawing.signs[0].side, drawing.electricDevices[0].side, drawing.windowWells[0].side];
    const take = go => { setSelection(drawing.walls.map(item => ({ type: 'wall', item }))); go(); const at = sides(); undoOnce(); return { at, back: sides() }; };
    return { was: sides(), flip: take(() => flipSelection('x')), mirror: take(() => mirrorAcross({ x: 0, z: 0 }, { x: 0, z: 9 }, false)),
      turn: take(() => rotateSelection(90)) };
  });
  expect(got.was).toEqual([-1, 1, -1]);
  expect(got.flip).toEqual({ at: [1, -1, 1], back: got.was });
  expect(got.mirror).toEqual({ at: [1, -1, 1], back: got.was });
  expect(got.turn.at).toEqual(got.was);
});

test('a ceiling light goes with the set it is picked in, and with the arrows', async ({ page }) => {
  await open(page, FILE({ electricDevices: [{ id: 'l1', levelId: 3, view: 'plan', kind: 'light', at: V(15, 14) }] }));
  const got = await page.evaluate(() => {
    const at = () => { const p = drawing.electricDevices[0].at; return [p.x, p.z]; };
    const light = { type: 'electric', item: drawing.electricDevices[0] };
    setSelection([light]); nudgeSelection(1, 0); const nudged = at(); undoOnce();
    setSelection([{ type: 'wall', item: drawing.walls[0] }, light]);
    flipSelection('z'); const flipped = { at: at(), wall: drawing.walls[0].start.z }; undoOnce();
    return { nudged, flipped, back: at() };
  });
  expect(got.nudged).toEqual([16, 14]);
  expect(got.flipped).toEqual({ at: [15, 10], wall: 14 });
  expect(got.back).toEqual([15, 14]);
});

test('a hologram with nothing on this level is flipped and turned about its own pivot, never lost', async ({ page }) => {
  const source = { ...FILE({ walls: [wall('up', [0, 0], [10, 0], 5)] }) };
  await open(page, FILE({ holograms: [{ id: 'h', name: 'UP', x: 40, z: 5, angleDeg: 0, pivotX: 5, pivotZ: 0, source }] }));
  const got = await page.evaluate(() => {
    const read = () => [drawing.holograms[0].x, drawing.holograms[0].z];
    return [() => flipSelection('x'), () => flipSelection('z'), () => rotateSelection(90)].map(go => {
      setSelection([{ type: 'hologram', item: drawing.holograms[0] }]); go(); const at = read(); undoOnce(); return at;
    });
  });
  expect(got).toEqual([[40, 5], [40, 5], [40, 5]]);
});

test('a mirrored hologram reads as the drawing mirrored: every record with a hand, turned over the same', async ({ page }) => {
  await open(page, FILE({
    lines: [{ id: 'arc', levelId: 3, view: 'plan', layer: 'draft', start: V(0, 20), end: V(10, 20), weight: 2, style: 'solid', bulge: 4 }],
    stairs: [{ id: 1, levelId: 5, view: 'plan', start: V(25, 25), end: V(25, 14), widthFt: 3, riseFt: 9, risers: 14, treadRunIn: 10.5, rail: 'left', shape: 'L', turn: 'right', winders: 0, splitTreads: 7 }],
    signs: [{ id: 'sign-1', levelId: 3, wallId: 'w', alongFt: 4, side: -1 }],
    elevators: [{ id: 'elevator-1', levelId: 3, at: { x: 40, z: 20 }, turn: 1, doorSide: 'left' }],
    fixtures: [{ id: 'f1', wallId: 'w', levelId: 3, view: 'plan', kind: 'vanity', layer: 'A-FIXT', offset: 5, width: 3, depth: 1.8, side: 1 }],
  }));
  const got = await page.evaluate(() => {
    const src = JSON.parse(JSON.stringify(serializeWhole({ trim: false })));
    const KEYS = { walls: ['start', 'end', 'refLine'], lines: ['start', 'end', 'bulge'], stairs: ['start', 'end', 'turn'],
      signs: ['side'], elevators: ['at', 'turn', 'doorSide'], fixtures: ['side'] };
    const part = Object.fromEntries(Object.keys(KEYS).map(k => [k, src[k]]));
    const holo = { id: 'x', x: 0, z: 0, pivotX: 0, pivotZ: 0, angleDeg: 0, flip: true, source: src };
    const placed = window.DraftHologram.placed(holo, part);
    setSelection(['wall', 'line', 'stair', 'elevator'].flatMap(t => drawing[`${t}s`].map(item => ({ type: t, item }))));
    mirrorAcross({ x: 0, z: 0 }, { x: 0, z: 10 }, false);
    const now = JSON.parse(JSON.stringify(serializeWhole({ trim: false })));
    const word = v => JSON.stringify(v, (k, x) => (typeof x === 'number' ? Math.round(x * 1e4) / 1e4 + 0 : x));
    const read = set => Object.entries(KEYS).flatMap(([k, fields]) => set[k].map(i => `${k} ${i.id} ${fields.map(f => word(i[f]?.x === undefined ? i[f] : [i[f].x, i[f].z])).join(' ')}`));
    // And a deck stair's direction turns; it is not carried off as a point.
    const deck = window.DraftHologram.placed({ ...holo, x: 50, angleDeg: 90, flip: false }, { deckStairs: [{ id: 'd', start: { x: 0, z: 0 }, dir: { x: 1, z: 0 } }] }).deckStairs[0];
    return { placed: read(placed), now: read(now), dir: [deck.dir.x, deck.dir.z].map(n => Math.round(n * 1e6) / 1e6 + 0) };
  });
  expect(got.placed.length).toBe(7);
  expect(got.placed).toEqual(got.now);
  expect(got.dir).toEqual([0, 1]);
});
