// A WINDOW RUN UP INTO THE WALL ABOVE (jb, 2 Dec 2026).
//
// "in this case i need to move the window up for the stairs and will go
// into the upper adjacent wall surface, can we allow the window to cut an
// opening for that adjacent wall in cases where the window moves onto 2
// adjacent surfaces up or down". Asked: any wall on another level over the
// same spot counts, with tolerance for offset walls; as many walls as it
// crosses; and the FLOOR BAND between them is cut too, one opening from sill
// to head (jb: "no floor band in the window area for adjacent 'floor band'
// for elevations", having first said to leave it, thinking of the plan).
//
// cut-view.js stackedWindowPieces is the one rule; the elevation
// (paintFace + the foundation faces), the section (drawSectionWall +
// paintSectionWindow) and the 3D viewer (house-mesh holesFor) draw from it.
const { test, expect } = require('@playwright/test');

const STOCK = 'wt_stock_conc8_bsmt';
const loop = [['n', [0, 0], [20, 0]], ['e', [20, 0], [20, 16]], ['s', [20, 16], [0, 16]], ['w', [0, 16], [0, 0]]];
const F = (id, a, b) => ({ id: 'f' + id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 1, view: 'foundation', wallType: STOCK, widthIn: 14, refLine: 'left', baseHeight: 0, topHeight: 8 });
const M = (id, a, b, more) => ({ id: 'm' + id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'left', baseHeight: 0, topHeight: 9, ...more });
// The basement window on the back foundation wall: 36" wide at x 8, its
// sill 6' and head 10'-8" off the wall's foot -- run up past the concrete
// into the main floor wall.
const drawing = (sill = 6, head = 10 + 8 / 12, mainMore = {}) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 4, nextDrawingItemId: 40,
  walls: [...loop.map(([i, a, b]) => F(i, a, b)), ...loop.map(([i, a, b]) => M(i, a, b, i === 'n' ? mainMore : {}))],
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [],
  fenestrations: [{ id: 'bw', wallId: 'fn', levelId: 1, view: 'foundation', type: 'window',
    offset: 8, width: 3, sillHeight: sill, headHeight: head }],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});

async function viewer(page) {
  page.__errors = [];
  page.on('pageerror', e => page.__errors.push(String(e)));
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

const pieces = (page, saved) => page.evaluate(saved => {
  const env = window.DraftHouseMesh.envFor ? window.DraftHouseMesh.envFor(saved) : null;
  return env;
}, saved);

test('the rule: the window keeps its piece in the concrete and cuts the main floor wall over it, and nothing else', async ({ page }) => {
  await viewer(page);
  const saved = drawing();
  // The main floor over the basement, out to the walls' outside faces.
  saved.floors = [{ id: 'mf', levelId: 3, view: 'plan', points: [{ x: 0, z: 0 }, { x: 20, z: 0 }, { x: 20, z: 16 }, { x: 0, z: 16 }] }];
  const got = await page.evaluate(saved => {
    const built = window.DraftHouseMesh.build(saved);
    const glass = built.faces.filter(f => f.kind === 'glass');
    const floorIn = built.faces.filter(f => f.kind === 'floor'
      && Math.min(...f.pts.map(p => p.x)) < 8 && Math.max(...f.pts.map(p => p.x)) > 8 && Math.min(...f.pts.map(p => p.z)) < 0.1);
    const box = f => ({ x0: Math.min(...f.pts.map(p => p.x)), x1: Math.max(...f.pts.map(p => p.x)),
      y0: Math.min(...f.pts.map(p => p.y)), y1: Math.max(...f.pts.map(p => p.y)),
      z0: Math.min(...f.pts.map(p => p.z)), z1: Math.max(...f.pts.map(p => p.z)) });
    return { glass: glass.map(box), floorIn: floorIn.length, windows: built.counts.windows, stack: {
      fdnTop: built.stack.foundation.wallTop, main: built.stack.floors.find(l => l.id === 3).floorTop } };
  }, saved);
  // Two pieces of glass, both at x 6.5..9.5 on the back (z near 0): one in
  // the concrete up to its top, one in the main floor wall, down through the floor band.
  const back = got.glass.filter(b => b.z1 < 1.5 && b.x0 > 6 && b.x1 < 10);
  expect(back.length).toBeGreaterThanOrEqual(2);
  const ys = back.map(b => [b.y0, b.y1]).sort((a, b) => a[0] - b[0]);
  expect(ys[0][1]).toBeLessThanOrEqual(got.stack.fdnTop + 0.01);
  // The upper piece starts down at the concrete's top, under the floor.
  expect(ys[ys.length - 1][0]).toBeLessThan(got.stack.main - 0.2);
  expect(ys[ys.length - 1][1]).toBeGreaterThan(got.stack.main + 0.5);
  // Through the band between: the glass runs on unbroken from the concrete
  // into the wall above, and the floor's edge is notched out of the hole.
  let reach = ys[0][1];
  ys.slice(1).forEach(([y0, y1]) => { if (y0 <= reach + 0.02) reach = Math.max(reach, y1); });
  expect(reach).toBeGreaterThan(got.stack.main + 0.5);
  expect(got.floorIn).toBe(0);
});

test('a window that stays in its wall cuts nothing above it, and a wall set well off the line is not cut', async ({ page }) => {
  await viewer(page);
  const count = saved => page.evaluate(saved => window.DraftHouseMesh.build(saved).faces
    .filter(f => f.kind === 'glass' && Math.max(...f.pts.map(p => p.y)) > 0.5).length, saved);
  expect(await count(drawing(3, 7 + 8 / 12))).toBe(0);
  // The main wall 2' inside the foundation line: too far to be the wall above.
  const off = drawing();
  off.walls = off.walls.map(w => (w.id === 'mn' ? { ...w, start: { ...w.start, z: 2 }, end: { ...w.end, z: 2 } } : w));
  expect(await count(off)).toBe(0);
  // Set off 3" (an offset wall): still the wall above.
  const near = drawing();
  near.walls = near.walls.map(w => (w.id === 'mn' ? { ...w, start: { ...w.start, z: 0.25 }, end: { ...w.end, z: 0.25 } } : w));
  expect(await count(near)).toBeGreaterThan(0);
});

// THE PLAN ABOVE SHOWS ITS PIECE DASHED (jb: "try it first i'll check it"):
// the jambs across the main floor wall and the glass along its middle.
test('the MAIN FL plan shows the piece in its wall dashed', async ({ page }) => {
  const h = require('./helpers');
  page.__errors = [];
  await h.openEditor(page, { drawing: drawing(), bucket: 'model-drawing', url: '/MODEL.html?left=1&right=1&level=3&view=plan&mode=day', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  const darkest = async (x0, x1, z) => {
    const { at } = await h.planFrame(page);
    const a = at(x0, z), b = at(x1, z);
    return page.evaluate(([ax, ay, bx, by]) => {
      const c = document.querySelector('#plan');
      const r = c.getBoundingClientRect();
      const k = c.width / r.width;
      const ctx = c.getContext('2d');
      const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) * k));
      let min = 255;
      for (let i = 0; i <= n; i += 1) {
        const d = ctx.getImageData(Math.round((ax + (bx - ax) * i / n - r.left) * k), Math.round((ay + (by - ay) * i / n - r.top) * k), 1, 1).data;
        min = Math.min(min, (d[0] + d[1] + d[2]) / 3);
      }
      return min;
    }, [...a, ...b]);
  };
  // Along the middle of the 2x6 (z 0 .. 5 1/2"): dashes over the window,
  // plain wall either side of it.
  expect(await darkest(6.8, 9.2, 2.75 / 12)).toBeLessThan(150);
  expect(await darkest(2, 5, 2.75 / 12)).toBeGreaterThan(200);
  // A window that stays in the concrete leaves the wall above plain.
  await h.openEditor(page, { drawing: drawing(3, 7 + 8 / 12), bucket: 'model-drawing', url: '/MODEL.html?left=1&right=1&level=3&view=plan&mode=day', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  expect(await darkest(6.8, 9.2, 2.75 / 12)).toBeGreaterThan(200);
});

// ON A SECTION, UNDER THE WALL'S OWN WINDOW (jb, 2 Dec 2026, TIMBER S3: "the
// window on the section missing top where it goes under the band/upper
// wall"). The main floor wall has its own window over the basement one, and
// the section cut only that: the wall stood solid down through the band, so
// the basement window had no top. Both are cut now.
test('a section through both windows cuts the basement one up into the wall above, under the wall\'s own', async ({ page }) => {
  const h = require('./helpers');
  page.__errors = [];
  const saved = drawing();
  saved.fenestrations.push({ id: 'mw', wallId: 'mn', levelId: 3, view: 'plan', type: 'window',
    offset: 8, width: 3, sillHeight: 4, headHeight: 7 });
  saved.cuts = [{ id: 1, name: 'S1', startPt: { x: 8, z: -3 }, endPt: { x: 8, z: 19 }, dirVec: { x: 1, z: 0 }, elev: 0, levelId: null }];
  await h.openEditor(page, { drawing: saved, bucket: 'model-drawing', url: '/MODEL.html?left=1&right=1&level=3&view=cut%3A1&mode=day', webgl: false });
  const says = () => page.evaluate(() => JSON.parse(document.getElementById('plan').getAttribute('data-section-stacked-windows') || 'null'));
  await expect.poll(says).not.toBeNull();
  const got = (await says()).filter(s => s.wall === 'mn');
  expect(got.length).toBe(1);
  const [cut] = got;
  // From the top of the concrete, through the band, up to the basement
  // window's head (10'-8" off the concrete's foot), under the own sill.
  expect(cut.head).toBe(true);
  expect(cut.bottom).toBeLessThan(-0.5);
  expect(cut.top).toBeGreaterThan(0.3);
  expect(cut.top).toBeLessThan(cut.ownSill);
});

// A HEAD PARTWAY UP THE FLOOR BAND (jb, 2 Dec 2026: "i moved the basement
// window down a bit, i think its only halfway through the floor band ... its
// not showing right anymore"). The window runs past the concrete's top but
// stops in the band, short of the main floor: the wall over the band still
// takes the piece, its head below its own floor, and nothing goes above.
test('a head partway up the floor band: the glass goes on from the concrete to the head in the band, and no higher', async ({ page }) => {
  await viewer(page);
  const got = await page.evaluate(saved => {
    const built = window.DraftHouseMesh.build(saved);
    const box = f => ({ x0: Math.min(...f.pts.map(p => p.x)), x1: Math.max(...f.pts.map(p => p.x)),
      y0: Math.min(...f.pts.map(p => p.y)), y1: Math.max(...f.pts.map(p => p.y)), z1: Math.max(...f.pts.map(p => p.z)) });
    return { glass: built.faces.filter(f => f.kind === 'glass').map(box),
      fdnTop: built.stack.foundation.wallTop, main: built.stack.floors.find(l => l.id === 3).floorTop };
  }, drawing(6, 8.6));
  const back = got.glass.filter(b => b.z1 < 1.5 && b.x0 > 6 && b.x1 < 10);
  const top = Math.max(...back.map(b => b.y1));
  // The head is 8'-7 1/4" off the concrete's foot (-9.18): -0.58, in the band.
  expect(top).toBeGreaterThan(got.fdnTop + 0.2);
  expect(top).toBeLessThan(got.main - 0.3);
  // And unbroken from the concrete up to it.
  const ys = back.map(b => [b.y0, b.y1]).sort((a, b) => a[0] - b[0]);
  let reach = ys[0][1];
  ys.slice(1).forEach(([y0, y1]) => { if (y0 <= reach + 0.02) reach = Math.max(reach, y1); });
  expect(reach).toBeCloseTo(top, 2);
});

// jb, 3 Dec 2026, on TIMBER in 3D: "the band on the 2D elev shows but doesn't
// seem to appear on the 3D ... top of window where floorband is". The main
// floor wall had its own window straight over the basement one, and two
// openings in the same stretch of wall were taken for a drafting slip: the
// band's hole was dropped and the siding ran down over the window's top.
test('a head in the floor band under a main floor window over it: the band is still cut, both windows glazed', async ({ page }) => {
  await viewer(page);
  const saved = drawing(6, 8.6);
  saved.fenestrations.push({ id: 'mw', wallId: 'mn', levelId: 3, view: 'plan', type: 'window',
    offset: 8, width: 3, sillHeight: 3, headHeight: 7 });
  const got = await page.evaluate(saved => {
    const built = window.DraftHouseMesh.build(saved);
    const box = f => ({ kind: f.kind, x0: Math.min(...f.pts.map(p => p.x)), x1: Math.max(...f.pts.map(p => p.x)),
      y0: Math.min(...f.pts.map(p => p.y)), y1: Math.max(...f.pts.map(p => p.y)),
      z0: Math.min(...f.pts.map(p => p.z)), z1: Math.max(...f.pts.map(p => p.z)) });
    return { faces: built.faces.map(box),
      fdnTop: built.stack.foundation.wallTop, main: built.stack.floors.find(l => l.id === 3).floorTop };
  }, saved);
  const back = got.faces.filter(b => b.z1 < 1.5 && b.x0 > 6 && b.x1 < 10);
  const glass = back.filter(b => b.kind === 'glass');
  // The main floor window's glass, up in its own wall.
  expect(glass.some(b => b.y0 > got.main + 2.5 && b.y1 < got.main + 7.1)).toBe(true);
  // The basement window's glass goes on up into the band...
  const head = Math.max(...glass.filter(b => b.y1 < got.main).map(b => b.y1));
  expect(head).toBeGreaterThan(got.fdnTop + 0.2);
  // ...and no wall or finish face stands across it there.
  const y = (got.fdnTop + head) / 2;
  const over = back.filter(b => (b.kind === 'wall' || b.kind === 'finish')
    && b.x0 < 8 && b.x1 > 8 && b.y0 < y && b.y1 > y && b.z1 - b.z0 < 0.05);
  expect(over).toEqual([]);
});

// jb, 3 Dec 2026: "always have it sized for 2x6 ext wall if the upper floor
// is 2x6 ... in the basement too and frame around any extra depth needed
// ... the glass will all line up"; asked, "should be a flush window that is
// same width as main floor wall all the way down, extra in the basement
// framed out with a ledge", and a 2x4 wall over it gives a 2x4 deep window.
test('a basement window is as deep as the wall over it, flush with it: 2x6 over gives 5 1/2", 2x4 over gives 3 1/2"', async ({ page }) => {
  await viewer(page);
  const band = mainType => page.evaluate(saved => {
    const CV = window.DraftCutView, format = window.DraftDrawingFormat;
    window.DraftWallTypes.adoptDrawing(saved);
    const env = window.DraftCutViewEnv.buildCutViewEnv(saved, format.levels(saved.levels));
    const b = CV.windowDepthBands(env, CV.sectionLevelStack(env)).get('bw');
    return b ? { lo: b.lo, hi: b.hi, wallLo: b.wallLo, wallHi: b.wallHi, above: b.above.id } : null;
  }, (() => { const d = drawing(3, 7); d.walls = d.walls.map(w => (w.levelId === 3 ? { ...w, wallType: mainType } : w)); return d; })());
  const six = await band('stud_2x6');
  expect(six.above).toBe('mn');
  expect(six.lo).toBeCloseTo(six.wallLo, 3);              // flush with the outside face
  expect((six.hi - six.lo) * 12).toBeCloseTo(5.5, 1);
  expect((six.wallHi - six.wallLo) * 12).toBeCloseTo(14, 1);
  const four = await band('stud_2x4');
  expect((four.hi - four.lo) * 12).toBeCloseTo(3.5, 1);
  // No wall over it: the window keeps the concrete's whole depth.
  const bare = drawing(3, 7);
  bare.walls = bare.walls.filter(w => w.levelId !== 3);
  expect(await page.evaluate(saved => {
    const CV = window.DraftCutView, format = window.DraftDrawingFormat;
    const env = window.DraftCutViewEnv.buildCutViewEnv(saved, format.levels(saved.levels));
    return CV.windowDepthBands(env, CV.sectionLevelStack(env)).has('bw');
  }, bare)).toBe(false);
});

test('in 3D the basement window\'s glass stands in the main floor wall\'s plane and runs on into the band with no line across it', async ({ page }) => {
  await viewer(page);
  const got = await page.evaluate(saved => {
    const built = window.DraftHouseMesh.build(saved);
    return built.faces.filter(f => f.kind === 'glass' && Math.max(...f.pts.map(p => p.z)) < 1.5
      && Math.min(...f.pts.map(p => p.x)) > 6 && Math.max(...f.pts.map(p => p.x)) < 10)
      .map(f => ({ z: f.pts.map(p => p.z), y0: Math.min(...f.pts.map(p => p.y)), y1: Math.max(...f.pts.map(p => p.y)), seams: f.seams || null }));
  }, drawing(6, 8.6));
  expect(got.length).toBeGreaterThanOrEqual(2);
  // Every pane at the middle of the 2x6 wall's 5 1/2", not the concrete's 14".
  got.forEach(g => g.z.forEach(z => expect(z * 12).toBeCloseTo(2.75, 1)));
  // Where the two panes meet, neither inks the edge.
  const ys = got.slice().sort((a, b) => a.y0 - b.y0);
  expect(ys[0].seams && ys[0].seams[2]).toBe(true);
  expect(ys[1].seams && ys[1].seams[0]).toBe(true);
});
