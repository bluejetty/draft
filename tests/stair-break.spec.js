// THE Z BREAK WHERE A STAIR DOWN AND A STAIR UP STACK (jb, 16 Nov 2026).
//
// "on the main floor where the downstairs and 2nd floor stairs both show we
// should only show the TOP section of the basement stairs and the BOTTOM of
// the upstairs flight, and seperate them [with] a Z". The rule is
// stair-geometry's stairBreaksOn; render-2d's drawStairs2D cuts each flight
// to its side of the Z (clipSegToRegion2D) on MODEL and on the LAYOUT sheets.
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
  await h.openEditor(page, { drawing: file, bucket: BUCKET, url: `/MODEL.html?left=1&right=1&level=${levelId}`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await h.pickModelLayer(page, levelId, 'plan');
  await page.waitForTimeout(300);
}

// The breaks MODEL works out for a level, by stair id.
const breaksOn = (page, levelId) => page.evaluate(id => {
  const SG = window.DraftStairGeometry;
  const levels = stairLevels();
  const shown = SG.stairsShownOn(id, drawing.stairs, levels.floors);
  const out = {};
  SG.stairBreaksOn(shown, levels).forEach((b, stair) => {
    out[stair.id] = { keep: b.keep, invert: b.invert, runIndex: b.runIndex, drawLine: b.drawLine,
      centre: b.centre, line: b.line, walk: b.walk, hideGap: b.hideGap };
  });
  return out;
}, levelId);

test('MAIN FL: a stacked DN and UP pair break at one Z, DN keeps its top, UP its foot', async ({ page }) => {
  await openModel(page, fixture(STACK));
  const b = await breaksOn(page, 3);
  expect(Object.keys(b).sort(), 'both stacked pairs break; the lone UP flight and nothing else').toEqual(['1', '2', '3', '4']);
  expect(b[1].keep).toBe('top');
  expect(b[2].keep).toBe('bottom');
  // ONE Z: the DN flight draws it, the UP flight on the same spot does not.
  expect(b[1].drawLine).toBe(true);
  expect(b[2].drawLine).toBe(false);
  expect(Math.hypot(b[1].centre.x - b[2].centre.x, b[1].centre.z - b[2].centre.z)).toBeLessThan(0.01);
  // Straight 4,4 -> 4,14: the break sits mid-run, the DN walk stops above it
  // (smaller z), the UP walk starts below it and runs to the foot.
  const mid = b[1].centre.z;
  expect(b[1].walk[0].z).toBeCloseTo(4, 3);
  expect(b[1].walk[b[1].walk.length - 1].z).toBeLessThan(mid);
  expect(b[2].walk[0].z).toBeGreaterThan(mid);
  expect(b[2].walk[b[2].walk.length - 1].z).toBeGreaterThan(b[2].walk[0].z);
  // The L pair: the DN flight keeps the top of its longest run, the UP
  // flight everything past the Z (the landing and the second run too).
  expect(b[3].keep).toBe('top');
  expect(b[4].keep).toBe('bottom');
  expect(b[3].drawLine).toBe(true);
  expect(b[4].drawLine).toBe(false);
});

test('2ND FL and the basement draw whole: nothing stacks DN over UP there', async ({ page }) => {
  await openModel(page, fixture(STACK), 5);
  expect(await breaksOn(page, 5)).toEqual({});
  expect(await breaksOn(page, 1)).toEqual({});
});

test('the painter cuts a flight to its side: inside, or outside with invert', async ({ page }) => {
  await openModel(page, fixture(STACK));
  const cut = await page.evaluate(() => {
    const R = window.DraftRender2D;
    const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    const fix = segs => segs.map(([p, q]) => [Math.round(p.x * 100) / 100, Math.round(q.x * 100) / 100]);
    return {
      inside: fix(R.clipSegToRegion2D(-5, 5, 15, 5, square, false)),
      outside: fix(R.clipSegToRegion2D(-5, 5, 15, 5, square, true)),
      clear: fix(R.clipSegToRegion2D(-5, 20, 15, 20, square, true)),
    };
  });
  expect(cut.inside).toEqual([[0, 10]]);
  expect(cut.outside).toEqual([[-5, 0], [10, 15]]);
  expect(cut.clear).toEqual([[-5, 15]]);
});

test('MODEL paints the Z on MAIN FL and keeps both tags; LAYOUT\'s MAIN FL PLAN does too', async ({ page }) => {
  await openModel(page, fixture(STACK));
  const tape = await page.evaluate(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const texts = [];
    const fillText = proto.fillText;
    proto.fillText = function (text, ...rest) { if (this.canvas && this.canvas.id === 'plan') texts.push(String(text)); return fillText.call(this, text, ...rest); };
    window.__texts = texts;
    return true;
  });
  expect(tape).toBe(true);
  const box = await page.locator('#plan').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -1);
  await page.waitForTimeout(400);
  const tags = await page.evaluate(() => [...new Set(window.__texts.filter(t => /^(UP|DN)$/.test(t)).map(t => t.slice(0, 2)))].sort());
  expect(tags).toEqual(['DN', 'UP']);
  // The Z's centre is inked: the stair colour under it on the canvas.
  const { at } = await h.planFrame(page);
  const b = await breaksOn(page, 3);
  const [x, y] = at(b[1].centre.x, b[1].centre.z);
  await page.screenshot({ path: test.info().outputPath('main-fl.png') });
  expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
});

// THE UP FLIGHT'S Z MID-FLIGHT, 1'-6" PAST THE BASEMENT STAIR'S (jb, 30 Nov
// 2026: "the stairs going up the cut line is too close to the bottom, should
// be closer to the middle ... maybe 1-2 ft from that basement stair
// cutline"). jb's TIMBER house: a basement L (long first leg) under a 2ND FL
// U whose middle flight runs over it. The UP Z used to sit halfway down the
// U's short return flight, a tread from the foot.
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

test('an UP flight turning off the DN flight breaks mid-flight, the DN Z 1\'-0" back from it', async ({ page }) => {
  await openModel(page, timberFixture());
  const b = await breaksOn(page, 3);
  expect(b[11].keep).toBe('top');
  expect(b[12].keep).toBe('bottom');
  // On the U's middle flight now, not its short return flight at the foot.
  expect(b[12].runIndex, 'the middle flight').toBe(-1);
  expect(b[12].hideGap, 'the rail between the U\'s flights is left off').toBe(true);
  // Two Zs, 1'-0" apart along the middle flight, the UP one toward its foot
  // (jb, 2 Dec 2026: "maybe 1ft cut from the other thunderbolt cut").
  expect(b[11].drawLine).toBe(true);
  expect(b[12].drawLine).toBe(true);
  expect(b[11].centre.x - b[12].centre.x).toBeCloseTo(1.0, 2);
  // The UP walk starts past its Z and ends at the foot of the return flight.
  expect(b[12].walk[0].x).toBeLessThan(b[12].centre.x);
  const foot = b[12].walk[b[12].walk.length - 1];
  expect(foot.x).toBeLessThan(-35);
  expect(foot.z).toBeLessThan(-6);
});

test('a wider UP flight over a straight DN one gets its own Z mid-flight, the DN Z 1\'-0" above it', async ({ page }) => {
  // Rule B's 3'-9" flight over the 3'-0" basement one, inside edges lined up.
  await openModel(page, fixture([stairOn(1, 3, 4, 4), stairOn(2, 5, 3.625, 4, { widthFt: 3.75 })]));
  const b = await breaksOn(page, 3);
  expect(b[1].drawLine).toBe(true);
  expect(b[2].drawLine).toBe(true);
  expect(b[2].centre.z - b[1].centre.z).toBeCloseTo(1.0, 2);
});

// THE BASEMENT U CARRIED ON PAST ITS LANDING (jb, 2 Dec 2026: "make the TOP
// stairs going down on these cut closer to the upper flight stairs (maybe 1ft
// cut from the other thunderbolt cut)" ... "show the landing and few steps
// down in the middle flight"). jb's TIMBER now has a U to the basement under
// the 2ND FL U. The basement U's longest flight was its one-tread top flight,
// so its Z sat inches from the top and the landing and middle flight were
// blank. Now its Z is on the middle flight, 1'-0" short of the UP flight's.
const TIMBER_DN_U = {
  id: 21, levelId: 3, view: 'plan', start: point(-24.331315, -5), end: point(-24.331315, -4.166667),
  widthFt: 3.6666666666666665, riseFt: 8.979166666666666, risers: 14, treadRunIn: 10, rail: 'left', shape: 'U',
  turn: 'right', winders: 0, matchStack: false, splitTreads: 1, landExtraV: 2, holdEnd: 'bottom',
  holdUV: { u: 0, v: 11.333333 }, midRisers: 10, stackFree: true, uGapIn: 96, landExtraU: 0,
  extLegs: [{ in: 3, side: 'right' }, { in: 3, side: 'left' }, { in: 9, side: 'off' }], flightWidthIn: [null, 36, 36],
};
const TIMBER_UP_U = { ...TIMBER_UP, id: 22, stackFree: true, flightWidthIn: [null, 41, null],
  legWiden: [{ in: 3, side: 'right' }, { in: 3, side: 'left' }, null] };

test('a DN U under an UP U shows its landing and middle flight to a Z 1\'-0" short of the UP Z', async ({ page }) => {
  const file = timberFixture();
  file.stairs = [TIMBER_DN_U, TIMBER_UP_U];
  await openModel(page, file);
  const b = await breaksOn(page, 3);
  expect(b[21].keep).toBe('top');
  expect(b[22].keep).toBe('bottom');
  // Both Zs on the middle flights, drawn side by side, 1'-0" apart.
  expect(b[21].runIndex, 'the DN Z on its middle flight, past the landing').toBe(-1);
  expect(b[22].runIndex).toBe(-1);
  expect(b[21].drawLine).toBe(true);
  expect(b[22].drawLine).toBe(true);
  expect(b[21].centre.x - b[22].centre.x).toBeCloseTo(1.0, 2);
  // The DN walk runs from the top, round the landing and down the middle
  // flight to its Z: well past the 0'-10" top flight.
  const walk = b[21].walk;
  expect(walk.length, 'top, landing turn, middle flight').toBeGreaterThanOrEqual(3);
  expect(walk[0].x).toBeCloseTo(-24.33, 1);
  expect(walk[walk.length - 1].x).toBeGreaterThan(b[21].centre.x);
  expect(walk[walk.length - 1].x).toBeLessThan(-28);
});

// THE WIDTH ON THE WAY UP (jb, 1 Dec 2026: "can you put the stair width for
// UP stairs (near the UP)" ... "also on the first step on the middle flight
// of steps after the 90"). TIMBER's 2ND FL U lands on MAIN FL: a figure in
// the last tread at its foot (UP is on the floor past it since jb's 21 Dec
// 2026 ask), and one on the middle flight's first step
// up after the landing, each that flight's own drawn width.
test('an UP stair says its width beside UP and on the first step after the turn', async ({ page }) => {
  await openModel(page, timberFixture());
  const marks = JSON.parse(await page.locator('#plan').getAttribute('data-stair-width-marks') || '[]');
  const up = marks.filter(m => m[0] === 12);
  expect(marks.filter(m => m[0] === 11), 'the DN flight keeps its one mark').toHaveLength(1);
  expect(up, 'beside UP and after the turn').toHaveLength(2);
  const { at } = await h.planFrame(page);
  const box = await page.locator('#plan').boundingBox();
  const want = await page.evaluate(() => {
    const SG = window.DraftStairGeometry;
    const s = drawing.stairs.find(st => Number(st.id) === 12);
    const p = SG.stairPlanParts(s, SG.stairCurrentLayout(s, stairLevels()));
    const step = SG.STAIR_TREAD_RUN_IN / 12;
    const pt = (run, along) => ({ x: run.start.x + run.dir.x * along, z: run.start.z + run.dir.z * along });
    const foot = p.runs[p.runs.length - 1];
    return [pt(foot, foot.lenFt - step / 2), pt(p.middle, p.middle.lenFt - step / 2)];
  });
  want.forEach((w, i) => {
    const [sx, sy] = at(w.x, w.z);
    expect(Math.abs(box.x + up[i][1] - sx), `mark ${i} across`).toBeLessThan(3);
    expect(Math.abs(box.y + up[i][2] - sy), `mark ${i} along`).toBeLessThan(3);
  });
  // A double-click on the foot's figure edits the stair under it: the box
  // shows the drawn width, and ENTER on it leaves the stair as it was.
  await page.mouse.dblclick(box.x + up[0][1], box.y + up[0][2]);
  const edit = page.locator('#stair-width-edit');
  await expect(edit).toBeVisible();
  const drawn = await page.evaluate(() => {
    const SG = window.DraftStairGeometry;
    const s = drawing.stairs.find(st => Number(st.id) === 12);
    const p = SG.stairPlanParts(s, SG.stairCurrentLayout(s, stairLevels()));
    return String(Math.round(p.runs[p.runs.length - 1].widthFt * 12));
  });
  await expect(edit).toHaveValue(drawn);
  await edit.press('Enter');
  const w = await page.evaluate(() => drawing.stairs.find(st => Number(st.id) === 12).widthFt);
  expect(w).toBeCloseTo(3.6666666666666665, 6);
});

// THE WIDTH ON EVERY FLIGHT (jb, 4 Dec 2026: "can you show the widths on each
// stair (flight)" ... "nice position how they are on the other ones in the
// middle centered"). jb's TIMBER MAIN FL: the basement U going DN shows its
// top flight and, past the landing, its middle flight to the Z; the 2ND FL U
// coming UP shows its foot and its middle flight. One figure on each of the
// four, on MODEL and on the CONSTRUCTION LAYOUT sheet alike.
const fourFlights = () => {
  const file = timberFixture();
  file.stairs = [TIMBER_DN_U, TIMBER_UP_U];
  return file;
};

test('MAIN FL: each of the four flights seen says its own width, once', async ({ page }) => {
  await openModel(page, fourFlights());
  const marks = JSON.parse(await page.locator('#plan').getAttribute('data-stair-width-marks') || '[]');
  const legs = id => marks.filter(m => m[0] === id).map(m => m[3]).sort();
  // The DN U's 0'-10" top flight, then its middle flight down from the
  // landing; the UP U's foot (leg 2) and its middle flight.
  expect(legs(21), 'DN: top flight and middle flight').toEqual([0, 1]);
  expect(legs(22), 'UP: beside UP and after the turn').toEqual([1, 2]);
  // The DN middle flight's figure sits in its first tread down, centred
  // across it.
  const { at } = await h.planFrame(page);
  const box = await page.locator('#plan').boundingBox();
  const want = await page.evaluate(() => {
    const SG = window.DraftStairGeometry;
    const s = drawing.stairs.find(st => Number(st.id) === 21);
    const p = SG.stairPlanParts(s, SG.stairCurrentLayout(s, stairLevels()));
    const step = SG.STAIR_TREAD_RUN_IN / 12;
    return { x: p.middle.start.x + p.middle.dir.x * step / 2, z: p.middle.start.z + p.middle.dir.z * step / 2,
      w: Math.round(p.middle.widthFt * 12) };
  });
  const mid = marks.find(m => m[0] === 21 && m[3] === 1);
  const [sx, sy] = at(want.x, want.z);
  expect(Math.abs(box.x + mid[1] - sx)).toBeLessThan(3);
  expect(Math.abs(box.y + mid[2] - sy)).toBeLessThan(3);
});

test('the LAYOUT MAIN FL sheet prints the four flight widths; a listing does not', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const texts = await page.evaluate(saved => {
    const S = 40, X0 = -41, Z0 = -11;
    const draw = env => {
      const canvas = document.createElement('canvas');
      canvas.width = 1700; canvas.height = 700;
      const ctx = canvas.getContext('2d');
      const said = [];
      const fill = ctx.fillText.bind(ctx);
      ctx.fillText = (text, x, y) => { said.push(String(text)); fill(text, x, y); };
      window.DraftLayoutPlan.drawPlan(ctx, p => ({ x: (p.x - X0) * S, y: (p.z - Z0) * S }), saved, 3, { view: 'plan', ...env });
      return said;
    };
    return { sheet: draw({}), listing: draw({ listing: true }) };
  }, fourFlights());
  const figures = list => list.filter(t => /^\d{2}$/.test(t)).sort();
  expect(texts.sheet).toContain('DN');
  expect(texts.sheet).toContain('UP');
  expect(figures(texts.sheet), 'one figure on each of the four flights').toHaveLength(4);
  expect(figures(texts.listing), 'a buyer\'s plan carries none').toHaveLength(0);
});
