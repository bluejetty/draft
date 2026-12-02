// THE CORNER SEATS AGAINST BOTH WALLS AND ITS COUNTER BLENDS (jb, 2 Dec
// 2026): "the back of the CORNER cab isn't seeming to find the 'ext
// sidewall, for snapping/magnetic it will need to BLEND the counter with the
// counter beside it on each side (or maybe no side or just one of the
// sides)". Walls as in his TIMBER file: 2x6, drawn on their outside face.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'left',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
// A ROOM 20 x 14, drawn clockwise so every wall stands inside its line: the
// back wall along z = 0, the side wall along x = 0 (running -z, room +x).
const drawing = (fixtures = []) => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 50,
  walls: [W('back', [0, 0], [20, 0]), W('right', [20, 0], [20, 14]), W('front', [20, 14], [0, 14]), W('side', [0, 14], [0, 0])],
  fixtures, fenestrations: [], lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], groups: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});
const IN = 1 / 12;
const FACE = 5.5 * IN;        // a 2x6's room face off its outside line
const GAP = 0.5 * IN;         // the half inch off a wall
const LEG = 28 * IN;
// The CORNER in the back-left corner, on the back wall; DRAWERS beside it on
// each wall, each against its end.
const CORNER = { id: 'c', wallId: 'back', levelId: 3, view: 'plan', kind: 'cornerbase', offset: FACE + GAP + LEG / 2,
  width: LEG, depth: 2, side: 1, corner: -1 };
const BACK_DRAWERS = { id: 'b', wallId: 'back', levelId: 3, view: 'plan', kind: 'cabinet', offset: FACE + GAP + LEG + 1.5,
  width: 3, depth: 2, side: 1 };
// The side wall runs from z = 14 to z = 0, so along it is 14 - z.
const SIDE_DRAWERS = { id: 's', wallId: 'side', levelId: 3, view: 'plan', kind: 'cabinet', offset: 14 - (FACE + LEG + 1.5),
  width: 3, depth: 2, side: 1 };

async function open(page, fixtures) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'), drawing(fixtures));
  await page.goto('/MODEL.html?level=3&left=1');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
  return h.planFrame(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

const offsetOf = (page, id) => page.evaluate(id => drawing.fixtures.find(f => f.id === id).offset, id);
async function selectDrag(page, from, via, to) {
  await page.keyboard.press('s');
  await page.mouse.click(...from);
  await page.waitForTimeout(100);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.waitForTimeout(120);
  await page.mouse.move(from[0] + 4, from[1] + 4, { steps: 2 });
  await page.mouse.move(...via, { steps: 8 });
  await page.mouse.move(...to, { steps: 8 });
  await page.waitForTimeout(80);
}
// WHAT drawCounters2D STROKES at full weight, in plan feet.
const counterLines = page => page.evaluate(() => {
  const FG = window.DraftFixtureGeometry, R = window.DraftRender2D, K = window.DraftFixtureKinds;
  const segs = [];
  let dashed = false;
  const ctx = new Proxy({}, { get: (o, k) => {
    if (k === 'setLineDash') return a => { dashed = a.length > 0; };
    if (k === 'moveTo') return (x, y) => { segs.push({ a: [x, y], dashed }); };
    if (k === 'lineTo') return (x, y) => { segs[segs.length - 1].b = [x, y]; };
    if (k === 'save' || k === 'restore') return () => { if (k === 'restore') dashed = false; };
    return o[k] || (() => {});
  }, set: (o, k, v) => { o[k] = v; return true; } });
  R.drawCounters2D(ctx, p => ({ x: p.x, y: p.z }), drawing.fixtures, {
    fixtureGeometry: fx => FG.fixtureGeometry(drawing.walls, fx), wallFrame: w => FG.wallFrame(w), walls: drawing.walls,
    COUNTER_OVERHANG_FT: FG.COUNTER_OVERHANG_FT, FIXTURE_COLOR: '#000', hasUppers: fx => K.hasUppers(fx),
  });
  return segs.filter(s => !s.dashed).map(s => ({ a: s.a, b: s.b }));
});
// A line straight across the counter at x (or z) = v, within the counter's depth.
const across = (segs, axis, v) => segs.filter(s => Math.abs(s.a[axis] - v) < 0.01 && Math.abs(s.b[axis] - v) < 0.01
  && Math.min(s.a[1 - axis], s.b[1 - axis]) < 2.2);

test('a CORNER slid along its wall and let go 5" short of the side wall seats against it, its half inch off', async ({ page }) => {
  const { at } = await open(page, [{ ...CORNER, offset: CORNER.offset + 1 }]);
  const was = CORNER.offset + 1;
  const grab = at(FACE + 1 + 1.2, 1.2);
  await selectDrag(page, grab, at(FACE + 1 + 2.5, 1.2), at(FACE + 1 + 1.2 - (1 - 5 * IN), 1.2));
  expect(await offsetOf(page, 'c'), 'caught while held').toBeCloseTo(CORNER.offset, 4);
  expect(JSON.parse(await page.locator('#plan').getAttribute('data-snap-magnet') || 'null'), 'the orange ring').toBeTruthy();
  await page.mouse.up();
  await page.waitForTimeout(150);
  expect(await offsetOf(page, 'c'), 'let go, still there').toBeCloseTo(CORNER.offset, 4);
  expect(was).not.toBeCloseTo(CORNER.offset, 2);
});

test('let go more than 6" short, a CORNER stays where it was put', async ({ page }) => {
  const { at } = await open(page, [{ ...CORNER, offset: CORNER.offset + 2 }]);
  const grab = at(FACE + 2 + 1.2, 1.2);
  await selectDrag(page, grab, at(FACE + 2 + 2.5, 1.2), at(FACE + 2 + 1.2 - (2 - 8 * IN), 1.2));
  await page.mouse.up();
  await page.waitForTimeout(150);
  expect(await offsetOf(page, 'c')).toBeCloseTo(CORNER.offset + 8 * IN, 2);
});

test('cabinets on the side wall slid back to the CORNER\'s leg catch its end, and the counter turns the corner as one', async ({ page }) => {
  const { at } = await open(page, [CORNER, BACK_DRAWERS, { ...SIDE_DRAWERS, offset: SIDE_DRAWERS.offset - 1 }]);
  let segs = await counterLines(page);
  expect(across(segs, 1, FACE + LEG + 1), 'a gap off the leg: its own edges').not.toEqual([]);
  // Grab the drawers and bring them back to 4" short of the leg's end.
  const z0 = FACE + LEG + 1 + 1.5;
  await selectDrag(page, at(1.2, z0), at(1.2, z0 + 1), at(1.2, z0 - 1 + 4 * IN));
  await page.mouse.up();
  await page.waitForTimeout(150);
  expect(await offsetOf(page, 's'), 'against the leg').toBeCloseTo(SIDE_DRAWERS.offset, 4);
  segs = await counterLines(page);
  expect(across(segs, 1, FACE + LEG), 'no joint where the side drawers meet the leg').toEqual([]);
  expect(across(segs, 0, FACE + GAP + LEG), 'no joint where the back drawers meet the corner').toEqual([]);
});

test('the CORNER\'s counter blends with a cabinet on one side only, and draws its own edges with none', async ({ page }) => {
  await open(page, [CORNER]);
  let segs = await counterLines(page);
  expect(across(segs, 0, FACE + GAP + LEG), 'alone: its end on the back wall drawn').not.toEqual([]);
  expect(across(segs, 1, FACE + LEG), 'alone: its leg\'s end drawn').not.toEqual([]);
  await page.evaluate(f => { drawing.fixtures.push(f); }, BACK_DRAWERS);
  segs = await counterLines(page);
  expect(across(segs, 0, FACE + GAP + LEG), 'back side: no joint').toEqual([]);
  expect(across(segs, 1, FACE + LEG), 'the leg\'s end still drawn').not.toEqual([]);
  await page.evaluate(() => { drawing.fixtures = drawing.fixtures.filter(f => f.id === 'c'); });
  await page.evaluate(f => { drawing.fixtures.push(f); }, SIDE_DRAWERS);
  segs = await counterLines(page);
  expect(across(segs, 1, FACE + LEG), 'side wall: no joint').toEqual([]);
  expect(across(segs, 0, FACE + GAP + LEG), 'the back end still drawn').not.toEqual([]);
});
