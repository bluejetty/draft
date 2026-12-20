// EACH FLIGHT ITS OWN WIDTH, THE U'S SPARE SHARED, AND FLIGHTS COUNTED IN
// RISERS (jb, 1 Dec 2026).
//
// "when i change middle landing width the bottom changes, should stay as
// is"; "i expanded the stairs and extra should go to the top and bottom
// landings even it out or allow the user to adjust that"; "the landing
// purple line should go to the stair (no gap)"; "the top risers i asked for
// 1 rise which should only be 1 step only need 1.5\" backing and 0.5\"
// nosing, but it shows the entire top tread" -- "tread is basically number
// of nosings".
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const point = (x, z) => ({ x, y: 0, z });
const rect = (x0, z0, x1, z1) => [point(x0, z0), point(x1, z0), point(x1, z1), point(x0, z1)];
const HOUSE = rect(0, 0, 24, 30);
const wallsOf = (levelId, startId, pts, view = 'plan') => pts.map((pt, i) => ({
  id: startId + i, start: pt, end: pts[(i + 1) % pts.length], levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left',
}));
const stairOn = (id, levelId, x, z, extra = {}) => ({
  id, levelId, view: 'plan', layer: 'A-STR', start: point(x, z), end: point(x, z + 10),
  widthFt: 3, riseFt: 9, rail: 'left', shape: 'straight', turn: 'right', winders: 0, ...extra,
});
const fixture = stairs => ({
  version: 1,
  levels: [
    { id: 8, name: 'SITE', elev: 0 },
    { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 },
  ],
  activeLevelIdx: 3,
  walls: [...wallsOf(5, 200, HOUSE), ...wallsOf(3, 100, HOUSE), ...wallsOf(1, 300, HOUSE),
    ...wallsOf(1, 310, HOUSE, 'foundation')],
  outlines: [{ id: 1, levelId: 3, points: HOUSE }, { id: 2, levelId: 5, points: HOUSE }],
  stairs,
  lines: [], roofs: [], fenestrations: [], dimensions: [], shapes: [], notes: [], floors: [],
  roomTags: [], columns: [], beams: [], surfaceOpenings: [], boneyardOutlines: [], boneyardShelves: [],
  groups: [], levelLocks: [], underlays: [],
  layout: { auto: true },
});
// MAIN -> basement and 2ND -> MAIN on one spot, an L pair beside them, and a
// 2ND -> MAIN flight across the house with nothing under it.
const STACK = [
  stairOn(1, 3, 4, 4), stairOn(2, 5, 4, 4),
  stairOn(3, 3, 12, 4, { shape: 'L', turn: 'right' }), stairOn(4, 5, 12, 4, { shape: 'L', turn: 'right' }),
  stairOn(5, 5, 4, 18),
];

async function openModel(page, file, levelId = 3) {
  // jb's TIMBER stairs as drawn at a 10" tread run (before 14 Dec 2026).
  await h.pinStairStandards(page, { treadRunIn: 10 });
  await h.openEditor(page, { drawing: file, bucket: BUCKET, url: `/MODEL.html?left=1&right=1&level=${levelId}`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await h.pickModelLayer(page, levelId, 'plan');
  await page.waitForTimeout(300);
}

const TIMBER_DN = {
  id: 11, levelId: 3, view: 'plan', start: point(-25.5, -2.625), end: point(-33.833333, -2.625),
  widthFt: 3, riseFt: 8.979166666666666, risers: 14, treadRunIn: 10, rail: 'left', shape: 'L', turn: 'right',
  winders: 0, matchStack: false, splitTreads: 10, landExtraV: 2,
  extLegs: [{ in: 3, side: 'right' }, { in: 3, side: 'left' }, { in: 9, side: 'off' }],
};
// 16 risers as on jb's file (whose taller floor assemblies this fixture
// doesn't carry), a 10-riser middle flight, the landings 8 ft apart.
const TIMBER_UP = {
  id: 12, levelId: 5, view: 'plan', start: point(-23.916667, -5.208333), end: point(-23.916667, -4.375),
  widthFt: 3.6666666666666665, riseFt: 9.322916666666666, risers: 16, riserCount: 16, treadRunIn: 10,
  rail: 'left', shape: 'U', turn: 'right', winders: 0, matchStack: false, splitTreads: 1, holdEnd: 'lower',
  holdUV: { u: 0.833333333333333, v: 14.125 }, midRisers: 10, landExtraU: 0, uGapIn: 96,
  legWiden: [null, { in: 3, side: 'right' }, { in: 3, side: 'left' }], flightShift: [-4, 3, 0.5],
};
const timberFixture = () => {
  const file = fixture([TIMBER_DN, TIMBER_UP]);
  const box = rect(-40, -10, 0, 6);
  file.walls = [...wallsOf(5, 200, box), ...wallsOf(3, 100, box), ...wallsOf(1, 300, box), ...wallsOf(1, 310, box, 'foundation')];
  file.outlines = [{ id: 1, levelId: 3, points: box }, { id: 2, levelId: 5, points: box }];
  file.levels = file.levels.map(level => (level.id === 1 ? { ...level, elev: -10 } : level));
  const floor = (id, levelId, view, structure, thickness) => ({ id, levelId, view, structure, garage: false,
    slopeInPerFt: 0, thickness, thickenedEdge: false, points: box });
  file.floors = [floor('f3', 3, 'floor', 'floor', 1.0520833333333333), floor('f5', 5, 'floor', 'floor', 1.0520833333333333),
    floor('f1', 1, 'foundation', 'slab', 0.25)];
  return file;
};


const UP_ID = 12;
// These pin every flight's FIXED side to WELL -- how a width change worked
// before 20 Dec 2026 (the inside edge held). WALL, the default now, is in
// stair-flight-fixed-side.spec.js.
const fileWith = (extra = {}) => {
  const f = timberFixture();
  f.stairs = f.stairs.filter(s => s.id === UP_ID).map(s => ({ flightFix: ['well', 'well', 'well'], ...s, ...extra }));
  return f;
};
// Each flight's two edges and width, each landing's ring, in inches.
const parts = page => page.evaluate(id => {
  const SG = window.DraftStairGeometry;
  const s = drawing.stairs.find(st => Number(st.id) === id);
  const p = SG.stairPlanParts(s, SG.stairCurrentLayout(s, stairLevels()));
  const r = v => Math.round(v * 1200) / 100;
  const run = x => {
    const n = { x: -x.dir.z, z: x.dir.x }, h = x.widthFt / 2;
    return { w: r(x.widthFt), len: r(x.lenFt), treads: x.treads,
      a: [r(x.start.x + n.x * h), r(x.start.z + n.z * h)], b: [r(x.start.x - n.x * h), r(x.start.z - n.z * h)],
      foot: [r(x.start.x + x.dir.x * x.lenFt), r(x.start.z + x.dir.z * x.lenFt)] };
  };
  return { runs: p.runs.map(run), middle: p.middle && run(p.middle), split: p.split,
    lands: p.landings.map(l => l.poly.map(q => [r(q.x), r(q.z)])) };
}, UP_ID);
// Double-click the width figure on flight `leg` and type `to`.
const typeWidth = async (page, leg, to) => {
  const marks = JSON.parse(await page.locator('#plan').getAttribute('data-stair-width-marks') || '[]');
  const mark = marks.find(m => m[0] === UP_ID && m[3] === leg);
  expect(mark, `a width figure on flight ${leg}`).toBeTruthy();
  const box = await page.locator('#plan').boundingBox();
  await page.mouse.dblclick(box.x + mark[1], box.y + mark[2]);
  const edit = page.locator('#stair-width-edit');
  await expect(edit).toBeVisible();
  const was = Number(await edit.inputValue());
  await edit.fill(String(to));
  await edit.press('Enter');
  await page.waitForTimeout(150);
  return was;
};

test('the middle flight\'s figure changes the middle flight only; the top and bottom stay put', async ({ page }) => {
  await openModel(page, fileWith());
  const was = await parts(page);
  expect(await typeWidth(page, 1, was.middle.w - 3)).toBe(was.middle.w);
  const now = await parts(page);
  expect(now.middle.w).toBeCloseTo(was.middle.w - 3, 2);
  expect(now.runs, 'top and bottom flights exactly as they were').toEqual(was.runs);
  // UNDO puts it back.
  await page.evaluate(() => { undoOnce(); paint(); });
  expect(await parts(page)).toEqual(was);
});

test('the bottom flight\'s figure changes the bottom flight only', async ({ page }) => {
  await openModel(page, fileWith());
  const was = await parts(page);
  const foot = was.runs[1];
  await typeWidth(page, 2, foot.w - 4);
  const now = await parts(page);
  expect(now.runs[1].w).toBeCloseTo(foot.w - 4, 2);
  expect(now.runs[0]).toEqual(was.runs[0]);
  expect(now.middle).toEqual(was.middle);
});

test('the top flight\'s figure grows it on its outer side; the middle and bottom flights stay put', async ({ page }) => {
  await openModel(page, fileWith());
  const was = await parts(page);
  await typeWidth(page, 0, was.runs[0].w + 2);
  const now = await parts(page);
  expect(now.runs[0].w).toBeCloseTo(was.runs[0].w + 2, 2);
  expect(now.runs[1]).toEqual(was.runs[1]);
  expect(now.middle).toEqual(was.middle);
  // One edge of the top flight (the one toward the turn) did not move.
  const kept = [was.runs[0].a, was.runs[0].b].filter(e => [now.runs[0].a, now.runs[0].b].some(n => n[0] === e[0] && n[1] === e[1]));
  expect(kept).toHaveLength(1);
});

test('a U wider between its flights than its middle flight shares the spare between the landings, no gap', async ({ page }) => {
  // TIMBER: 96" between the flights, a 90" middle flight -- 6" spare (no
  // flight slid sideways, which stretches a landing on its own).
  await openModel(page, fileWith({ flightShift: undefined }));
  const p = await parts(page);
  const span = ring => { const xs = ring.map(q => q[0]); return [Math.min(...xs), Math.max(...xs)]; };
  const [up, low] = p.lands.map(span);
  // The middle flight runs from the upper landing's edge to the lower's.
  const midStart = (p.middle.a[0] + p.middle.b[0]) / 2;
  const ends = [midStart, p.middle.foot[0]].sort((a, b) => a - b);
  const near = (a, b) => Math.abs(a - b) < 0.05;
  expect(near(ends[1], up[0]) || near(ends[1], up[1]), 'the middle flight meets the upper landing').toBe(true);
  expect(near(ends[0], low[0]) || near(ends[0], low[1]), 'the middle flight meets the lower landing').toBe(true);
  // 3" each side: both landings 3" deeper than their flights are wide.
  const upW = up[1] - up[0], lowW = low[1] - low[0];
  expect(upW - p.runs[0].w).toBeCloseTo(3, 1);
  expect(lowW - p.runs[1].w).toBeCloseTo(3, 1);
  // UPPER LANDING EXTRA 6: all of it to the upper landing.
  await openModel(page, fileWith({ flightShift: undefined, upperLandExtraIn: 6 }));
  const q = await parts(page);
  const [up2, low2] = q.lands.map(span);
  expect((up2[1] - up2[0]) - q.runs[0].w).toBeCloseTo(6, 1);
  expect((low2[1] - low2[0]) - q.runs[1].w).toBeCloseTo(0, 1);
});

test('FLIGHTS counts risers; UPPER 1 is no tread, only the nosing at the floor', async ({ page }) => {
  await openModel(page, fileWith(), 5);
  const { at } = await h.planFrame(page);
  const [sx, sy] = at(-35, -4.5);
  await page.mouse.click(sx, sy);
  const was = await parts(page);
  expect(was.split.t1).toBe(1);
  const said = page.locator('#props-slot [data-stair-step-said="flights"]');
  if (await said.count()) {
    await expect(said).toHaveText(`UPPER 2 · LOWER ${was.split.t2 + 1}`);
    await page.locator('#props-slot [data-stair-step="flights-less"]').click();
    await expect(said).toHaveText(`UPPER 1 · LOWER ${was.split.t2 + 2}`);
  } else {
    await page.evaluate(id => { drawing.stairs.find(s => Number(s.id) === id).splitTreads = 0; paint(); }, UP_ID);
  }
  const now = await parts(page);
  expect(now.split.t1).toBe(0);
  expect(now.runs[0].len, 'the top flight takes no run').toBe(0);
  // The section: the first flight is the one riser down to the landing.
  const firstRisers = await page.evaluate(id => {
    const SG = window.DraftStairGeometry, SS = window.DraftStairSection;
    const s = drawing.stairs.find(st => Number(st.id) === id);
    const layout = SG.stairCurrentLayout(s, stairLevels());
    return SS.stairUnfold(layout, SG.stairShapeSplit(s, layout)).flights[0].risers;
  }, UP_ID);
  expect(firstRisers).toBe(1);
});

// In 3D the one-riser top flight is the floor's backing and nosing over a
// riser board down to the landing -- no tread.
test('3D: a top flight of one riser builds the nosing and a riser board, no tread', async ({ page }) => {
  const fs = require('fs');
  const path = require('path');
  const saved = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-movie-2storey-garage.draft'), 'utf8'));
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const r = await page.evaluate(s => {
    const count = src => {
      const built = DraftViewer.loadDrawing(src, 'test');
      const of = kind => built.faces.filter(f => f.kind === kind && !f.hologram);
      const top = built.stack.floors.find(l => l.id === 5).floorTop;
      // The floor's own backing and nosing, not a landing's nosing lower down.
      const near = f => Math.max(...f.pts.map(q => q.y)) > top - 0.1;
      return { head: of('stair-head').filter(near).length, risersUp: of('riser').filter(f => f.pts.some(q => Math.abs(q.y - (top - 1 / 12)) < 1e-3)).length };
    };
    const two = JSON.parse(JSON.stringify(s));
    two.stairs.forEach(st => { if (st.levelId === 5) Object.assign(st, { shape: 'L', splitTreads: 1, auto: false }); });
    const one = JSON.parse(JSON.stringify(two));
    one.stairs.forEach(st => { if (st.levelId === 5) st.splitTreads = 0; });
    return { two: count(two), one: count(one) };
  }, saved);
  expect(r.one.head, 'the nosing and backing at the floor').toBeGreaterThan(0);
  expect(r.one.head).toBe(r.two.head);
  expect(r.one.risersUp, 'a riser board up under the nosing').toBeGreaterThan(0);
});

// OBJ/PROP HAS A BOX PER FLIGHT TOO (jb, 12 Dec 2026: "can you add a
// selection in OBJ prop for those too so i have multiple ways to change
// it"). Each box reads what its plan figure reads and changes that flight
// alone, as the double-click does.
test('OBJ/PROP: TOP / MIDDLE / BOTTOM FLIGHT WIDTH read the plan figures and change one flight each', async ({ page }) => {
  await openModel(page, fileWith(), 5);
  await page.evaluate(id => {
    selection = [{ type: 'stair', item: drawing.stairs.find(s => Number(s.id) === id) }];
    showSelectionProps();
  }, UP_ID);
  const names = await page.locator('[data-prop-row^="flight width "]').evaluateAll(rows => rows.map(r => r.dataset.propName));
  expect([...new Set(names)]).toEqual(['TOP FLIGHT WIDTH', 'MIDDLE FLIGHT WIDTH', 'BOTTOM FLIGHT WIDTH']);
  const boxFor = leg => page.locator(`[data-prop-row="flight width ${leg + 1}"] input[data-stair-flight-width]`).first();
  const marks = JSON.parse(await page.locator('#plan').getAttribute('data-stair-width-marks') || '[]');
  const was = await parts(page);
  const drawnW = [was.runs[0].w, was.middle.w, was.runs[1].w];
  for (const leg of [0, 1, 2]) {
    expect(Number(await boxFor(leg).inputValue()), `flight ${leg} box`).toBeCloseTo(drawnW[leg], 1);
  }
  expect(marks.some(m => m[0] === UP_ID)).toBe(true);
  // Middle wider by 4: the top and bottom stay put.
  await boxFor(1).fill(String(Math.round(drawnW[1]) + 4));
  await boxFor(1).press('Enter');
  await page.waitForTimeout(150);
  let now = await parts(page);
  expect(now.middle.w).toBeCloseTo(Math.round(drawnW[1]) + 4, 2);
  expect(now.runs).toEqual(was.runs);
  // Top narrower by 3 (it reads its drawn width, legWiden counted): the
  // middle and bottom flights stay where they are.
  const mid = now.middle;
  await boxFor(0).fill(String(Math.round(drawnW[0]) - 3));
  await boxFor(0).press('Enter');
  await page.waitForTimeout(150);
  now = await parts(page);
  expect(now.runs[0].w).toBeCloseTo(Math.round(drawnW[0]) - 3, 2);
  expect(now.runs[1]).toEqual(was.runs[1]);
  expect(now.middle).toEqual(mid);
  expect(Number(await boxFor(0).inputValue())).toBeCloseTo(Math.round(drawnW[0]) - 3, 1);
});
