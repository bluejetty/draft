// THE CORNER CABINET'S VIEWS AND ITS LANDING (jb, 4 Dec 2026): "the sections
// for the corner cabinet don't look right" -- OBJ / PROP drew a plain box
// for its TOP, a 28" panel with no top for its FRONT and 24" boxes for its
// sides, and a section seeing it from its side drew nothing. And "the
// corner isn't fitting into the corner its flipping itself": let go against
// a wall, its leg stayed at the end its free line had it, out of the room
// corner. It is an L, each leg 28" along its wall and 24" deep.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const W = (id, a, b, levelId = 3, view = 'plan') => ({ id, levelId, view, wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6',
  refLine: 'left', baseHeight: 0, topHeight: 8, start: P(...a), end: P(...b) });
// A ROOM 20 x 14, drawn clockwise: the back wall along z = 0, the side wall along x = 0.
const room = (levelId, view, pre = '') => [W(`${pre}back`, [0, 0], [20, 0], levelId, view), W(`${pre}right`, [20, 0], [20, 14], levelId, view),
  W(`${pre}front`, [20, 14], [0, 14], levelId, view), W(`${pre}side`, [0, 14], [0, 0], levelId, view)];
const IN = 1 / 12, FACE = 5.5 * IN, GAP = 0.5 * IN, LEG = 28 * IN;
const CORNER = { id: 'c', wallId: 'back', levelId: 3, view: 'plan', kind: 'cornerbase', offset: FACE + GAP + LEG / 2,
  width: LEG, depth: 2, side: 1, corner: -1 };
const FILE = fixtures => ({
  version: 1, board: 'drafting', nextDrawingItemId: 50,
  levels: [{ id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true }, { id: 1, name: 'FOUNDATION', elev: -10, visible: true }],
  activeLevelIdx: 2, walls: [...room(3, 'plan'), ...room(1, 'foundation', 'f-')], fixtures,
  fenestrations: [], lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [], shapes: [], surfaceOpenings: [],
  stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [{ id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521, points: [P(0, 0), P(20, 0), P(20, 14), P(0, 14)] }],
});
const xs = flats => flats.flatMap(f => f.filter((v, i) => i % 2 === 0));
const ys = flats => flats.flatMap(f => f.filter((v, i) => i % 2 === 1));

test.describe('faces', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/MODEL.html');
    await page.waitForFunction(() => window.DraftObjViews && window.DraftFixtureProfiles && window.DraftCutView);
  });

  test('OBJ / PROP: the front and both sides are 28" wide and 35 1/2" tall to the counter top', async ({ page }) => {
    const got = await page.evaluate(c => ['front', 'left', 'right'].map(view => {
      const f = window.DraftObjViews.faceOf(c, view, window.DraftFixtureProfiles);
      return { view, w: f.widthIn, h: f.heightIn, n: f.polys.length };
    }), CORNER);
    got.forEach(f => {
      expect(f.w, `${f.view} wide`).toBeCloseTo(28, 3);
      expect(f.h, `${f.view} tall`).toBeCloseTo(35.5, 3);
    });
  });

  test('the side away from the corner shows the toe kick and the other leg\'s 4" face; the corner end is plain', async ({ page }) => {
    const got = await page.evaluate(() => {
      const FP = window.DraftFixtureProfiles;
      const c = { kind: 'cornerbase', width: 28 / 12, depth: 2, corner: 1 };
      return { open: FP.cornerFace(c, 'open').polys, closed: FP.cornerFace(c, 'closed').polys,
        front: FP.cornerFace(c, 'front').polys, flip: FP.cornerFace({ ...c, corner: -1 }, 'front').polys };
    });
    // The kick line at 3 1/2" and the joint at the 24" depth.
    expect(got.open.some(f => f.length === 4 && f[0] === 24 && f[2] === 24)).toBe(true);
    expect(ys(got.open)).toContain(3.5);
    expect(ys(got.closed)).not.toContain(3.5);
    // The front's 4" face is at the end away from the corner.
    const kickFront = got.front.find(f => f.length === 6);
    const kickFlip = got.flip.find(f => f.length === 6);
    expect(Math.min(...xs([kickFront]))).toBeLessThan(0);
    expect(Math.max(...xs([kickFlip]))).toBeGreaterThan(0);
  });

  test('a section looking along the back wall toward the corner draws it; it drew nothing before', async ({ page }) => {
    const cut = { id: 5, name: 'S2', startPt: { x: 8, z: -2 }, endPt: { x: 8, z: 16 }, dirVec: { x: 1, z: 0 }, levelId: 3 };
    const got = await page.evaluate(({ s, cut }) => {
      const env = window.DraftCutViewEnv.buildCutViewEnv(s, s.levels);
      const canvas = document.createElement('canvas');
      canvas.width = 1400; canvas.height = 900;
      window.DraftCutView.drawCutView(env, canvas.getContext('2d'), 1400, 900, cut, { pxPerFt: 50 });
      return JSON.parse(canvas.getAttribute('data-section-fixtures') || 'null');
    }, { s: FILE([CORNER]), cut });
    const seen = (got || []).find(f => f.id === 'c');
    expect(seen, 'drawn').toBeTruthy();
    // Across its 28" leg (u runs along z here), a hair past each edge.
    const [lo, hi] = seen.spans[0];
    expect(hi - lo).toBeGreaterThan(LEG);
  });
});

test.describe('landing', () => {
  async function open(page, fixture, { level = 3, walls = [] } = {}) {
    page.__errors = [];
    page.on('pageerror', err => page.__errors.push(String(err)));
    await page.setViewportSize({ width: 1000, height: 700 });
    await h.openModel(page, { webgl: false });
    await page.evaluate(async f => window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing'),
    (f => ({ ...f, walls: [...f.walls, ...walls] }))(FILE([fixture])));
    await page.goto(`/MODEL.html?level=${level}&view=plan`);
    await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
    await page.keyboard.press('0');
    await page.waitForTimeout(250);
    return h.planFrame(page);
  }
  test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
  // A FREE CORNER, its line running +x, so its corner end (corner 1) is on its right.
  // `up`: its line running up the sheet (-z) instead, its corner end at the
  // top, its back to the left.
  const free = (x, z, levelId = 3, up = false) => ({ id: 'c', wallId: null, levelId, view: 'plan', kind: 'cornerbase', layer: 'A-FIXT',
    host: { id: 'free:c', start: up ? P(x, z + LEG) : P(x - LEG, z), end: up ? P(x, z - LEG) : P(x + LEG, z),
      wallType: 'stud_2x4', refLine: 'center', levelId, view: 'plan' },
    offset: LEG, width: LEG, depth: 2, side: 1 });
  // IT KEEPS THE WAY IT IS TURNED (jb, 9 Dec 2026): its corner end is never
  // swapped to the other end. Near the corner its own end is at, it sits
  // tight in it; near the other corner it stays where it is let go.
  for (const [name, x0, x1, corner, offset] of [
    ['the back-left corner', 5, 3.6, 1, 3.6],
    ['the back-right corner', 12, 16.4, 1, 20 - (FACE + GAP + LEG / 2)],
  ]) {
    test(`let go against the back wall near ${name}, its corner end stays where it was and only its own corner seats it`, async ({ page }) => {
      const { at } = await open(page, free(x0, 5));
      const c = await page.evaluate(() => window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, drawing.fixtures[0]).center);
      await page.keyboard.press('s');
      const from = at(c.x, c.z);
      await page.mouse.click(...from);
      await page.waitForTimeout(100);
      await page.mouse.down();
      await page.mouse.move(from[0] + 5, from[1] + 5, { steps: 2 });
      await page.mouse.move(...at(c.x + (x1 - x0), c.z + (0.5 - 5)), { steps: 12 });
      await page.waitForTimeout(80);
      await page.mouse.up();
      await page.waitForTimeout(200);
      const got = await page.evaluate(() => drawing.fixtures[0]);
      expect(got.wallId).toBe('back');
      expect(got.corner).toBe(corner);
      expect(got.offset).toBeCloseTo(offset, 1);
    });
  }

  // THE BASEMENT (jb, 4 Dec 2026: "THE CORNER CABINET keeps flipping ...
  // on main floor it worked no problem, just problem in basement"): the
  // room's corner there is a FOUNDATION wall, drawn on the FOUNDATION plan
  // and only ghosted under the basement's own stud walls, so the corner
  // never saw it and kept its leg at the wrong end.
  for (const [how, a, b] of [['drawn toward the concrete', [6, 10], [6, 0]], ['drawn away from it', [6, 0], [6, 10]]]) test(`in the basement, let go on a stud wall (${how}) by the foundation wall, its corner end sits tight to the concrete`, async ({ page }) => {
    // A basement stud wall at x = 6, running from z = 10 up to the back
    // foundation wall (8" concrete, its room face at z = 8").
    const stud = { id: 'bside', levelId: 1, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
      baseHeight: 0, topHeight: 8, start: P(...a), end: P(...b) };
    // Held up the sheet, its back to the stud wall, its corner end at the top.
    const { at } = await open(page, free(10, 5, 1, true), { level: 1, walls: [stud] });
    const c = await page.evaluate(() => window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, drawing.fixtures[0]).center);
    // Its back to just off the stud wall's face, its corner end 6" off the concrete.
    const to = { x: 6 + 1.75 / 12 + 0.05 + 1, z: 8 / 12 + 0.5 + LEG / 2 };
    await page.keyboard.press('s');
    const from = at(c.x, c.z);
    await page.mouse.click(...from);
    await page.waitForTimeout(100);
    await page.mouse.down();
    await page.mouse.move(from[0] + 5, from[1] + 5, { steps: 2 });
    await page.mouse.move(...at(to.x, to.z), { steps: 12 });
    await page.waitForTimeout(80);
    await page.mouse.up();
    await page.waitForTimeout(200);
    const got = await page.evaluate(() => {
      const f = drawing.fixtures[0];
      const g = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, f);
      return { f, end: g.cornerAlong != null ? g.frame.at(g.cornerAlong, (g.backOff + g.frontOff) / 2) : null };
    });
    expect(got.f.wallId).toBe('bside');
    // Its corner end at the concrete's face, the half inch off it.
    expect(got.end.z).toBeCloseTo(8 / 12 + GAP, 3);
  });
});

