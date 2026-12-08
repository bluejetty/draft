// A PENINSULA (jb, 8 Dec 2026): "this is an ISLAND, can you make a similar
// peice but call it PENINSULA and put a 'corner' on the sink side on one end
// so it will 'attach' to the cabinets along the wall or the edge of the stove
// could also be in that position. and then the DW was placing on the wrong
// side and the sink i will need to change size and move side to side in
// order to fit" -- "place the sink so it is a little bit into that 2ft corner
// area" (up to 12", "perfect") -- "DW will sit on outside" -- "it will be 4"
// by 24" like the corner cabinets" -- the 2x4 pony wall at the back.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8 });
const F = (id, kind, offset, width, extra = {}) => ({ id, wallId: 'a', levelId: 3, view: 'plan', kind, layer: 'A-FIXT',
  offset, width, depth: 2, side: 1, ...extra });
// A 30' wall along z = 0, the room on +z; two cabinets on it ending at x 6.5
// (its half inch off the side wall at x = 0 aside).
const drawing = () => ({
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 20,
  walls: [W('a', [0, 0], [30, 0]), W('b', [0, 0], [0, 14]), W('c', [30, 0], [30, 14])],
  fixtures: [F('c1', 'cabinet', 2, 3), F('c2', 'cabinet', 5, 3)],
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
async function open(page) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: drawing(), bucket: 'model-drawing', url: '/MODEL.html?left=1&lpane=build&level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(250);
}
const arm = async (page, kind) => { await page.locator(`[data-fixture-kind="${kind}"]`).click(); };
const press = async (page, x, z) => {
  const fr = await h.planFrame(page);
  await page.mouse.click(...fr.at(x, z));
  await page.waitForTimeout(150);
};
const peninsula = page => page.evaluate(() => {
  const FG = window.DraftFixtureGeometry;
  const f = drawing.fixtures.find(x => FG.peninsulaOf(x));
  if (!f) return null;
  const g = FG.fixtureGeometry(drawing.walls, f);
  const xs = g.corners.map(p => p.x), zs = g.corners.map(p => p.z);
  const deck = g.decks[0];
  const along = p => (p.x - g.frame.at(0, 0).x) * g.frame.ux + (p.z - g.frame.at(0, 0).z) * g.frame.uz;
  const span = FG.islandSinkSpan(f);
  const toWorld = a => g.frame.at(a - Number(f.offset) + g.along, g.backOff).z;
  return {
    id: f.id, kind: f.kind, pen: f.peninsula, sink: f.sink, kneeWall: f.kneeWall, overhang: f.overhang, width: f.width,
    sinkShift: f.sinkShift, sinkSize: f.sinkSize,
    box: { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) },
    deck: { x0: Math.min(...deck.map(p => p.x)), x1: Math.max(...deck.map(p => p.x)), z0: Math.min(...deck.map(p => p.z)), z1: Math.max(...deck.map(p => p.z)) },
    ring: FG.islandCounterRing(f, g).map(p => [+p.x.toFixed(4), +p.z.toFixed(4)]),
    // The sink's rim in world z, nearer and farther from the wall.
    sinkZ: span ? [toWorld(span[0]), toWorld(span[1])].sort((a, b) => a - b) : null,
    rim: FG.islandSinkRimFt(f),
    lowAlongZ: along(g.frame.at(g.alongStart, 0)),
  };
});
const dishes = page => page.evaluate(() => {
  const FG = window.DraftFixtureGeometry;
  return drawing.fixtures.filter(f => f.kind === 'dish').map(f => {
    const g = FG.fixtureGeometry(drawing.walls, f);
    const zs = g.corners.map(p => p.z);
    return { held: FG.islandHolding(drawing.fixtures, f)?.id || null, z0: Math.min(...zs), z1: Math.max(...zs) };
  });
});
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

test('pressed by the wall beside the run it runs out from the wall, its 4" x 24" corner deck flush on the run\'s end', async ({ page }) => {
  await open(page);
  await expect(page.locator('[data-fixture-kind="peninsula"]')).toHaveText('PENINSULA');
  await arm(page, 'peninsula');
  await press(page, 8, 1);
  const p = await peninsula(page);
  expect(p.kind).toBe('island');
  expect(p.sink).toBe('double');
  expect(p.kneeWall).toBe(true);
  expect(p.width).toBe(8);
  // The wall's room face is z = 1.75"; the cabinet runs 8' out from it.
  const face = 1.75 / 12;
  expect(p.box.z0).toBeCloseTo(face, 4);
  expect(p.box.z1).toBeCloseTo(face + 8, 4);
  // The run ends at x 6.5; the deck's face is on it, 4" deep, 24" long at
  // the wall; the cabinet starts 4" past it.
  expect(p.deck.x0).toBeCloseTo(6.5, 4);
  expect(p.deck.x1).toBeCloseTo(6.5 + 4 / 12, 4);
  expect(p.deck.z0).toBeCloseTo(face, 4);
  expect(p.deck.z1).toBeCloseTo(face + 2, 4);
  expect(p.box.x0).toBeCloseTo(6.5 + 4 / 12, 4);
  expect(p.box.x1).toBeCloseTo(6.5 + 4 / 12 + 2, 4);
  // No overhang at the corner end; the top turns the corner over the deck.
  expect(Object.values(p.overhang).filter(v => v === 0).length).toBe(1);
  expect(p.ring.length).toBe(6);
  expect(Math.min(...p.ring.map(q => q[0]))).toBeCloseTo(6.5, 4);
  expect(Math.min(...p.ring.map(q => q[1]))).toBeCloseTo(face, 4);
  // One UNDO takes it out.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect(await peninsula(page)).toBeNull();
});

test('pressed far from any run it is centred on the press; in the room it drops free', async ({ page }) => {
  await open(page);
  await arm(page, 'peninsula');
  await press(page, 18, 1);
  const p = await peninsula(page);
  expect((p.box.x0 + p.box.x1) / 2).toBeCloseTo(18, 1);
  expect(p.box.z0).toBeCloseTo(1.75 / 12, 4);
});

test('the DW goes on the OUTSIDE of the sink, away from the corner; the sink slides a foot into the corner at most', async ({ page }) => {
  await open(page);
  await arm(page, 'peninsula');
  await press(page, 8, 1);
  const before = await peninsula(page);
  const midX = (before.box.x0 + before.box.x1) / 2;
  // A DW pressed between the sink and the corner still goes outside it.
  await arm(page, 'dish');
  await press(page, midX, 1.2);
  const [dw] = await dishes(page);
  expect(dw.held).toBe(before.id);
  const p = await peninsula(page);
  expect(dw.z0).toBeGreaterThanOrEqual(p.sinkZ[1] - 1e-6);
  // Out of the corner: never inside the first 2' off the wall.
  expect(dw.z0).toBeGreaterThan(2);
  // The sink slid all the way toward the corner stops 12" into it.
  const got = await page.evaluate(id => {
    const FG = window.DraftFixtureGeometry;
    const f = drawing.fixtures.find(x => x.id === id);
    const want = FG.peninsulaOf(f) * 100;
    const r = FG.islandSinkSlide(drawing.fixtures, f, want, 0);
    f.sinkShift = r.shift;
    const span = FG.islandSinkSpan(f);
    const corner = FG.peninsulaOf(f) > 0 ? Number(f.offset) + f.width / 2 : Number(f.offset) - f.width / 2;
    return Math.min(Math.abs(span[0] - corner), Math.abs(span[1] - corner));
  }, p.id);
  expect(got).toBeCloseTo(1, 6);
});

test('OBJ / PROP: PENINSULA, SINK SIZE, CORNER END flips the whole top; it saves', async ({ page }) => {
  await open(page);
  await arm(page, 'peninsula');
  await press(page, 8, 1);
  await page.keyboard.press('Escape');
  await h.armFromRail(page, 'select');
  const before = await peninsula(page);
  await press(page, (before.box.x0 + before.box.x1) / 2, 7.5);
  await expect(page.locator('#objprop')).toContainText('PENINSULA');
  await page.locator('#objprop [data-prop-select="sink size"]').selectOption('24');
  let p = await peninsula(page);
  expect(p.sinkSize).toBe(24);
  expect(p.rim).toBeCloseTo(2, 6);
  const row = page.locator('#objprop [data-prop-row="corner end"]');
  const now = await row.locator('[aria-pressed="true"]').getAttribute('data-prop-value');
  await row.locator(`[data-prop-value="${now === 'left' ? 'right' : 'left'}"]`).click();
  p = await peninsula(page);
  expect(p.pen).toBe(-before.pen);
  // The corner is now at the far end: the deck there, no overhang there.
  expect(p.deck.z1).toBeCloseTo(before.box.z1, 4);
  expect(p.deck.z0).toBeCloseTo(before.box.z1 - 2, 4);
  expect(p.overhang.left + p.overhang.right).toBeCloseTo(before.overhang.left + before.overhang.right, 6);
  // drawing-format keeps it.
  const saved = await page.evaluate(id => {
    const D = window.DraftDrawingFormat;
    const fx = D.fixtures(drawing.fixtures, new Set([3]));
    const list = Array.isArray(fx) ? fx : fx.items || fx.value || [];
    return list.find(f => f.id === id);
  }, p.id);
  expect(saved.peninsula).toBe(p.pen);
  expect(saved.sinkSize).toBe(24);
});

test('plan and 3D draw it without error; the plan top is an L round the deck', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const d = drawing();
  d.fixtures.push({ id: 'pen', wallId: null, levelId: 3, view: 'plan', kind: 'island', layer: 'A-FIXT', offset: 24, width: 8, depth: 2, side: -1,
    host: { id: 'free:pen', start: { x: 7, y: 0, z: -20 }, end: { x: 7, y: 0, z: 30 }, wallType: 'stud_2x4', refLine: 'center', levelId: 3, view: 'plan' },
    overhang: { front: 13.5 / 12, back: 1 / 12, left: 0, right: 1 / 12 }, kneeWall: true, sink: 'double', peninsula: -1 });
  await page.setInputFiles('#file', { name: 'pen.draft', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) });
  await page.waitForFunction(() => document.body.dataset.loaded);
  const r = await page.evaluate(() => {
    const s = DraftViewer.state, C = window.DraftFixtures3D.COLOURS;
    const same = (a, b) => a && b && a.every((v, i) => v === b[i]);
    const fx = s.faces.filter(f => f.kind === 'fixture');
    return { counter: fx.filter(f => same(f.colour, C.counter)).length, pen: !!s.saved.fixtures.find(f => f.id === 'pen' && f.peninsula === -1) };
  });
  expect(errors).toEqual([]);
  expect(r.pen).toBe(true);
  expect(r.counter).toBeGreaterThan(0);
});

test('dragged and let go by the wall it keeps standing out from it, its corner end on the wall, its deck on the run end -- never lying along the wall', async ({ page }) => {
  // jb, 8 Dec 2026: "the peninsulat should attach at the 2ft edge to the
  // cabinet but it is flipping sideways and attaching to the wall".
  await open(page);
  await arm(page, 'peninsula');
  await press(page, 9, 1);
  await page.keyboard.press('Escape');
  await h.armFromRail(page, 'select');
  const was = await peninsula(page);
  const fr = await h.planFrame(page);
  const cx = (was.box.x0 + was.box.x1) / 2;
  // Picked, then dragged a foot off the run (ends at x 6.5) and 7" off
  // the wall, let go there.
  await page.mouse.click(...fr.at(cx, 7));
  await page.waitForTimeout(150);
  await page.mouse.move(...fr.at(cx, 7));
  await page.mouse.down();
  const dx = 1, dz = 7 / 12;
  await page.mouse.move(...fr.at(cx + dx / 2, 7 + dz / 2), { steps: 6 });
  await page.mouse.move(...fr.at(cx + dx, 7 + dz), { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const p = await peninsula(page);
  const onWall = await page.evaluate(id => drawing.fixtures.find(f => f.id === id).wallId, p.id);
  expect(onWall).toBeNull();
  // Still 8' out from the wall, 2' across: not turned onto the wall.
  expect(p.box.z1 - p.box.z0).toBeCloseTo(8, 4);
  expect(p.box.x1 - p.box.x0).toBeCloseTo(2, 4);
  // Its corner end on the wall's face, its deck on the run's end.
  expect(p.box.z0).toBeCloseTo(1.75 / 12, 4);
  expect(p.deck.x0).toBeCloseTo(6.5, 4);
  await expect(page.locator('#strip-message')).toContainText('corner end is against the wall');
  // One UNDO puts it back where it was.
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect((await peninsula(page)).box).toEqual(was.box);
});
