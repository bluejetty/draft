// A DOOR'S PANEL AND KNOB IN 3D, AND THE HALF GLASS DOOR (jb, 29 Nov 2026).
//
// "on 2d the front door has a panel and handle but 3D didn't notice those",
// "show them how they are drawn in 3D", "in 2D in 3D should match". Then a
// new door: "add a stile at the midpoint where the door handle is, and make
// the top panel glass bottom solid", "2 panels side by side with middle
// stile", "i should make this as a new door".
//
// Both the elevation and the viewer take the leaf from geometry-2d
// doorLeafPartsFt, so these check that one rule and that 3D builds it.
const { test, expect } = require('@playwright/test');

const P = (x, z) => ({ x, y: 0, z });
const door = more => ({ id: 'd', wallId: 'n', levelId: 3, view: 'plan', type: 'door',
  layer: 'A-DOOR', offset: 10, width: 50 / 12, sillHeight: 0, headHeight: 80 / 12,
  garage: false, doorType: 'ext', doorStyle: 'sidelight', auto: false, ...more });
const drawing = more => ({
  version: 1, board: 'drafting',
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [{ id: 'n', start: P(0, 0), end: P(20, 0), levelId: 3, view: 'plan',
    wallType: 'stud_2x6', refLine: 'center', baseHeight: 0, topHeight: 8 }],
  fenestrations: [door(more)],
  lines: [], fixtures: [], dimensions: [], floors: [], roofs: [], outlines: [], shapes: [],
  surfaceOpenings: [], notes: [], stairs: [], roomTags: [], columns: [], beams: [],
  boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});

async function viewer(page) {
  page.__errors = [];
  page.on('pageerror', e => page.__errors.push(String(e)));
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

// The door's own faces out of a build, measured: x along the wall, y up.
const doorFaces = (page, saved) => page.evaluate(saved => {
  const faces = window.DraftHouseMesh.build(saved).faces.filter(f => f.swing && f.swing.door);
  const box = f => ({ kind: f.kind,
    x0: Math.min(...f.pts.map(p => p.x)), x1: Math.max(...f.pts.map(p => p.x)),
    y0: Math.min(...f.pts.map(p => p.y)), y1: Math.max(...f.pts.map(p => p.y)),
    z0: Math.min(...f.pts.map(p => p.z)), z1: Math.max(...f.pts.map(p => p.z)) });
  return { all: faces.map(box), hinge: faces.map(f => [f.swing.hx, f.swing.hz, f.swing.mode]) };
}, saved);
const spanOf = list => ({ x0: Math.min(...list.map(f => f.x0)), x1: Math.max(...list.map(f => f.x1)),
  y0: Math.min(...list.map(f => f.y0)), y1: Math.max(...list.map(f => f.y1)),
  z0: Math.min(...list.map(f => f.z0)), z1: Math.max(...list.map(f => f.z1)) });

test('the leaf rule: a framed panel, or HALF GLASS with its lock rail at the knob and two panels under', async ({ page }) => {
  await viewer(page);
  const got = await page.evaluate(() => {
    const G = window.DraftGeometry2D;
    const inches = r => [r.x0, r.x1, r.y0, r.y1].map(v => Math.round(v * 12 * 100) / 100);
    const slab = G.doorLeafPartsFt(3, 80 / 12, { framed: false });
    const framed = G.doorLeafPartsFt(3, 80 / 12, { framed: true });
    const glass = G.doorLeafPartsFt(3, 80 / 12, { leaf: 'halfglass' });
    return {
      slab: [slab.members.length, slab.panels.length, inches({ x0: slab.knob.x, x1: 0, y0: slab.knob.y, y1: 0 })],
      framed: framed.panels.map(inches),
      glass: glass.panels.map(p => [p.glass, ...inches(p)]),
      rails: glass.members.length,
      catalog: G.DOOR_CATALOG.filter(e => e.leaf).map(e => [e.id, e.style, e.label]),
      // jb: "make them SLATE trim and door material".
      slate: G.DOOR_CATALOG.filter(e => e.leaf).map(e => [e.id, e.look.frameColor, e.look.slabColor]),
      slateListed: window.DraftDrawingFormat.OPENING_COLOURS.some(([id, hex]) => id === 'slate' && hex === '#4a5058'),
      leafOf: [G.doorLeafOf({ doorLeaf: 'halfglass' }), G.doorLeafOf({ doorLeaf: 'halfglass', doorStyle: 'french' }),
        G.doorLeafOf({ doorLeaf: 'halfglass', garage: true }), G.doorLeafOf({})],
      entry: G.doorCatalogEntry({ type: 'door', doorType: 'ext', doorStyle: 'sidelight', doorLeaf: 'halfglass' }).id,
      read: window.DraftDrawingFormat.fenestrations([{ id: 'a', wallId: 'w', levelId: 3, type: 'door', width: 3,
        offset: 5, sillHeight: 0, headHeight: 80 / 12, doorLeaf: 'halfglass' }], new Set([3]))[0].doorLeaf,
    };
  });
  // A plain slab: no panel, the knob 2-1/2" in from the latch edge, 3'-0" up.
  expect(got.slab).toEqual([0, 0, [33.5, 0, 36, 0]]);
  // Framed: one panel 4" in all round, as the elevations always drew it.
  expect(got.framed).toEqual([[4, 32, 4, 76]]);
  // HALF GLASS: a 6" lock rail centred on the knob (33" to 39"), glass over
  // it to the top rail, two panels under it each side of a 4" centre stile.
  expect(got.glass).toEqual([[false, 4, 16, 4, 33], [false, 20, 32, 4, 33], [true, 4, 32, 39, 76]]);
  expect(got.rails).toBe(6);   // two stiles, top and bottom rail, lock rail, centre stile
  expect(got.slate).toEqual([['ext-halfglass', '#4a5058', '#4a5058'], ['ext-sidelight-halfglass', '#4a5058', '#4a5058']]);
  expect(got.slateListed).toBe(true);
  expect(got.catalog).toEqual([['ext-halfglass', 'single', 'EXT – HALF GLASS'],
    ['ext-sidelight-halfglass', 'sidelight', 'EXT – SIDELIGHT HALF GLASS']]);
  expect(got.leafOf).toEqual(['halfglass', 'panel', 'panel', 'panel']);
  expect(got.entry).toBe('ext-sidelight-halfglass');
  expect(got.read).toBe('halfglass');
});

test('3D: the sidelight leaf has its stiles and rails and a brushed aluminium knob on the latch side, 3 ft up, both faces', async ({ page }) => {
  await viewer(page);
  const { all } = await doorFaces(page, drawing());
  // The leaf runs from the hinge at x = 10 - 25" to 36" on; the light after.
  const hinge = 10 - 25 / 12;
  const knob = spanOf(all.filter(f => f.kind === 'hardware'));
  expect((knob.x0 + knob.x1) / 2).toBeCloseTo(hinge + 3 - 2.5 / 12, 2);
  expect((knob.y0 + knob.y1) / 2).toBeCloseTo(3, 2);
  // Through the door, proud of both faces.
  expect(knob.z0).toBeLessThan(-0.2);
  expect(knob.z1).toBeGreaterThan(0.2);
  // The leaf's stiles and rails stand a 1-3/4" door thick round a panel in
  // the middle of it; no glass in a panel leaf.
  const wood = all.filter(f => f.kind === 'door');
  expect(spanOf(wood).z1 - spanOf(wood).z0).toBeCloseTo(1.75 / 12, 3);
  expect(all.some(f => f.kind === 'glass')).toBe(false);
});

test('3D: a single door has only its knob, at the latch, and FLIP HINGE moves it to the other side', async ({ page }) => {
  await viewer(page);
  const plain = await doorFaces(page, drawing({ doorStyle: 'single', width: 3 }));
  const flipped = await doorFaces(page, drawing({ doorStyle: 'single', width: 3, hingeFlip: true }));
  const kx = r => { const k = spanOf(r.all.filter(f => f.kind === 'hardware')); return (k.x0 + k.x1) / 2; };
  expect(kx(plain)).toBeCloseTo(11.5 - 2.5 / 12, 2);
  expect(kx(flipped)).toBeCloseTo(8.5 + 2.5 / 12, 2);
  // One flat slab, and the knob.
  expect(plain.all.filter(f => f.kind === 'door').length).toBe(1);
});

test('3D: SIDELIGHT HALF GLASS has glass over the lock rail in the leaf, and every piece swings on the one hinge', async ({ page }) => {
  await viewer(page);
  const { all, hinge } = await doorFaces(page, drawing({ doorLeaf: 'halfglass' }));
  const glass = all.filter(f => f.kind === 'glass');
  expect(glass.length).toBe(1);
  const g = spanOf(glass);
  expect(g.y0).toBeCloseTo(39 / 12, 2);   // the rail centred 3'-0" off the floor
  expect(g.x1).toBeLessThan(10 - 25 / 12 + 3);       // inside the leaf, not the light
  // Panel, glass, stiles, rails and knob all hang on the same hinge.
  expect(new Set(hinge.map(h => h.map(v => (typeof v === 'number' ? v.toFixed(3) : v)).join())).size).toBe(1);
});

test('WALK: the knob and panels swing open with the leaf', async ({ page }) => {
  await viewer(page);
  const got = await page.evaluate(saved => {
    const faces = window.DraftHouseMesh.build(saved).faces.filter(f => f.swing && f.swing.door);
    const D = window.DraftWalkDoors;
    // Each face 90 degrees open, as walk-doors.js stands it.
    const open = faces.map(f => {
      f.swing.base = f.pts.map(p => ({ ...p }));
      return { kind: f.kind, pts: D.moved(f.swing, 1) };
    });
    const zs = list => list.flatMap(f => f.pts.map(p => p.z));
    const xs = list => list.flatMap(f => f.pts.map(p => p.x));
    const knob = open.filter(f => f.kind === 'hardware');
    return { leafX: [Math.min(...xs(open)), Math.max(...xs(open))], knobZ: Math.max(...zs(knob).map(Math.abs)) };
  }, drawing());
  // Open, the whole leaf stands across the wall near its hinge jamb, and the
  // knob is out at the far edge of it, about 2'-9" from the wall.
  expect(got.leafX[1] - got.leafX[0]).toBeLessThan(0.6);
  expect(got.knobZ).toBeGreaterThan(2.5);
});

test('the leaf paints in both painters without an error', async ({ page }) => {
  await viewer(page);
  for (const painter of ['plain', 'webgl']) {
    await page.goto(`/viewer/index.html?painter=${painter}`);
    await page.waitForSelector('body[data-ready="1"]');
    await page.evaluate(saved => window.DraftViewer.loadDrawing(saved, 'door.draft'), drawing({ doorLeaf: 'halfglass' }));
    await page.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  }
});
