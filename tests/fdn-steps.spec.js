// STEPPED FOUNDATION WALLS (jb, 21 Dec 2026).
//
// "i will want to mark on the foundation where the steps down will be
// myself"; "the top and bottom of the stepped foundation walls will need to
// have two entry options one for each in properties"; "a typical step down
// is 2ft down". His forms: 4"x4" inside corners and 2'-0" panels, so the
// joints fall at 1'-0", 3'-0", 5'-0" ... from an outside corner, and the
// steps he suggests at 3'-0" and every 4'-0" after. The FOUNDATION sheet
// "identify the drop of both the top and bot of the concrete at each line".
//
// model/39-fdn-steps.js is the tool; footing-outline.js STEPPED FOUNDATION
// holds the run, the joints and the marks; cut-view.js draws the steps on
// the elevations and the pony wall a section cuts over a lowered piece.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const point = (x, z) => ({ x, y: 0, z });
const wall = (id, levelId, view, sx, sz, ex, ez, top) => ({
  id, start: point(sx, sz), end: point(ex, ez), levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6',
  refLine: 'left', baseHeight: 0, topHeight: top,
});
const ring = (base, levelId, view, top) => [
  wall(base + 1, levelId, view, 0, 0, 30, 0, top),
  wall(base + 2, levelId, view, 30, 0, 30, 20, top),
  wall(base + 3, levelId, view, 30, 20, 0, 20, top),
  wall(base + 4, levelId, view, 0, 20, 0, 0, top),
];
const outline = [point(0, 0), point(30, 0), point(30, 20), point(0, 20)];
const house = () => ({
  version: 1,
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -9 }],
  walls: [...ring(100, 3, 'plan', 8.09), ...ring(200, 1, 'foundation', 8)],
  floors: [{ id: 'f1', levelId: 1, view: 'foundation', points: outline },
    { id: 'f3', levelId: 3, view: 'floor', points: outline }],
});

async function open(page, drawing = house()) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing, bucket: 'model-drawing', url: '/MODEL.html?mode=day&level=1', webgl: false });
  await page.evaluate(() => {
    const w = drawing.walls.find(x => String(x.id) === '201');
    view.cx = 15; view.cz = 0; view.scale = 30; paint();
    setSelection([{ type: 'wall', item: w }]);
  });
}
const screenAt = (page, x, z) => page.evaluate(([x, z]) => {
  const s = toS({ x, z }); const r = canvas.getBoundingClientRect();
  return { x: s.x + r.left, y: s.y + r.top };
}, [x, z]);
const click = async (page, x, z) => { const p = await screenAt(page, x, z); await page.mouse.click(p.x, p.y); };
const pieces = page => page.evaluate(() => drawing.walls
  .filter(w => w.levelId === 1 && w.start.z === 0 && w.end.z === 0)
  .map(w => ({ id: w.id, a: +Math.min(w.start.x, w.end.x).toFixed(3), b: +Math.max(w.start.x, w.end.x).toFixed(3),
    top: w.topHeight, base: w.baseHeight, step: w.fdnStep === true }))
  .sort((p, q) => p.a - q.a));

test('the red lines fall on the form joints from each corner, the 3\'/7\'/11\' ones suggested', async ({ page }) => {
  await open(page);
  const lines = await page.evaluate(() => {
    const FO = window.DraftFootingOutline;
    const run = FO.stepRun(drawing.walls, drawing.walls.find(w => String(w.id) === '201'));
    return { len: run.len, lines: FO.stepLines(run).map(l => [+l.t.toFixed(3), l.suggested]) };
  });
  expect(lines.len).toBeCloseTo(30, 3);
  const ts = lines.lines.map(l => l[0]);
  // From the start corner: 1, 3, 5 ... up to the middle; from the far one the same.
  expect(ts.filter(t => t <= 15)).toEqual([1, 3, 5, 7, 9, 11, 13, 15]);
  expect(ts.filter(t => t > 15)).toEqual([17, 19, 21, 23, 25, 27, 29]);
  expect(lines.lines.filter(l => l[1]).map(l => l[0])).toEqual([3, 7, 11, 15, 19, 23, 27]);
});

test('click beside a line steps that side 2\'-0", TOP/BOTTOM DOWN set each piece, a joint drags by the foot', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page);
  const regular = await page.evaluate(() => window.DraftFootingOutline.regularPourFt(drawing.levelAssemblies, 1));
  await page.evaluate(() => document.querySelector('[data-fdn-step-lines]').click());
  await expect(page.locator('#plan')).toHaveAttribute('data-fdn-step-mode', '1');
  // Step down past 23' (7' from the x=30 corner), then again past 27' (3'):
  // the clicked side goes 2'-0" under the side across the line.
  await click(page, 23.3, 0);
  await click(page, 27.3, 0);
  let ps = await pieces(page);
  expect(ps.map(p => [p.a, p.b])).toEqual([[0, 23], [23, 27], [27, 30]]);
  expect(ps.every(p => p.step)).toBe(true);
  expect(ps[0].top).toBeCloseTo(regular, 3);
  expect(ps[1].top).toBeCloseTo(regular - 2, 3);
  expect(ps[2].top).toBeCloseTo(regular - 4, 3);

  // The picked piece (the last stepped) has both boxes; the bottom goes down 2'.
  await page.evaluate(() => {
    const w = drawing.walls.find(x => x.levelId === 1 && Math.min(x.start.x, x.end.x) === 27 && x.start.z === 0);
    setSelection([{ type: 'wall', item: w }]);
  });
  await page.keyboard.press('Escape');
  for (const [key, val] of [['top', '3'], ['bottom', '2']]) {
    await expect(page.locator(`[data-fdn-step-drop="${key}"]`)).toHaveCount(1);
    await page.evaluate(([key, val]) => {
      const box = document.querySelector(`[data-fdn-step-drop="${key}"]`);
      box.value = val; box.dispatchEvent(new Event('blur'));
    }, [key, val]);
  }
  ps = await pieces(page);
  expect(ps[2].top).toBeCloseTo(regular - 3, 3);
  expect(ps[2].base).toBeCloseTo(-2, 3);
  // A raised or deepened step piece still stands on a footing.
  expect(await page.evaluate(() => window.DraftFootingOutline.isFooted({
    ...drawing.walls.find(x => x.levelId === 1 && Math.min(x.start.x, x.end.x) === 27 && x.start.z === 0), baseHeight: 1 }))).toBe(true);

  // The plan writes a mark at each of the two steps, and one at the x=30
  // corner, where the dropped end piece meets the regular side wall.
  await expect(page.locator('#plan')).toHaveAttribute('data-fdn-step-marks', '3');

  // Drag the joint at 23' two feet toward 20': it lands on 21'.
  await page.evaluate(() => {
    setSelection([{ type: 'wall', item: drawing.walls.find(x => String(x.id) === '201') }]);
    document.querySelector('[data-fdn-step-lines]').click();
  });
  const a = await screenAt(page, 23, 0), b = await screenAt(page, 20.8, 0);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up();
  ps = await pieces(page);
  expect(ps.map(p => [p.a, p.b])).toEqual([[0, 21], [21, 27], [27, 30]]);

  // The FOUNDATION sheet writes the T/C and B/C drops too.
  const said = await page.evaluate(() => {
    const out = [];
    const c = document.createElement('canvas'); c.width = 900; c.height = 700;
    const ctx = c.getContext('2d');
    const fill = ctx.fillText.bind(ctx);
    ctx.fillText = (t, ...rest) => { out.push(String(t)); return fill(t, ...rest); };
    window.DraftLayoutPlan.drawPlan(ctx, p => ({ x: 50 + p.x * 20, y: 200 + p.z * 20 }), drawing, 1, { view: 'foundation' });
    return out;
  });
  expect(said.some(t => /T\/C/.test(t))).toBe(true);
  expect(said.some(t => /B\/C/.test(t))).toBe(true);
  expect(errors).toEqual([]);
});

test('a section through a lowered piece cuts the pony wall over it', async ({ page }) => {
  const d = house();
  // Pieces by hand: 0..23 regular, 23..30 down 2' top and bottom.
  d.walls = d.walls.filter(w => w.id !== 201).concat([
    { ...wall(201, 1, 'foundation', 0, 0, 23, 0, 8), fdnStep: true },
    { ...wall(205, 1, 'foundation', 23, 0, 30, 0, 6), baseHeight: -2, fdnStep: true },
  ]);
  await open(page, d);
  const out = await page.evaluate(() => {
    const F = window.DraftDrawingFormat, CV = window.DraftCutView;
    const env = window.DraftCutViewEnv.buildCutViewEnv(drawing, F.levels(drawing.levels));
    const paintCut = (x) => {
      const c = document.createElement('canvas'); c.width = 1200; c.height = 900;
      CV.drawCutView(env, c.getContext('2d'), 1200, 900,
        { id: 9, name: 'S9', levelId: 3, startPt: { x, z: -5 }, endPt: { x, z: 25 }, dirVec: { x: -1, z: 0 } },
        { frame: { pxPerFt: 20, x0: 0, y0: 0, uMin: -6, yTop: 20 } });
      return JSON.parse(c.getAttribute('data-section-step-ponies') || '[]');
    };
    return { lowered: paintCut(27), regular: paintCut(10), fdn: CV.sectionLevelStack(env).foundation };
  });
  expect(out.regular).toEqual([]);
  expect(out.lowered).toHaveLength(1);
  expect(out.lowered[0].id).toBe('205');
  // From a plate over the lowered concrete up to where the floor bears.
  expect(out.lowered[0].top).toBeCloseTo(out.fdn.wallTop, 3);
  expect(out.lowered[0].bottom).toBeCloseTo(out.fdn.wallBottom + 6 + 1.5 / 12, 3);
});

test('a whole wall drops from its boxes, turns GRADE BEAM ON PILES, and the corners are marked', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page);
  const regular = await page.evaluate(() => window.DraftFootingOutline.regularPourFt(drawing.levelAssemblies, 1));
  const back = () => page.evaluate(() => {
    const w = drawing.walls.find(x => String(x.id) === '203');
    return { top: w.topHeight, base: w.baseHeight, step: w.fdnStep === true, hung: w.fdnHung === true,
      footed: window.DraftFootingOutline.isFooted(w) };
  });
  const type = (key, val) => page.evaluate(([key, val]) => {
    const box = document.querySelector(`[data-fdn-step-drop="${key}"]`);
    box.value = val; box.dispatchEvent(new Event('blur'));
  }, [key, val]);
  await page.evaluate(() => setSelection([{ type: 'wall', item: drawing.walls.find(x => String(x.id) === '203') }]));
  // No step line: the back wall's own TOP DOWN takes the whole wall down.
  await type('top', '4');
  let w = await back();
  expect(w.step).toBe(true);
  expect(w.top).toBeCloseTo(regular - 4, 3);
  expect(w.footed).toBe(true);
  // Both corners, where it meets the side walls, get a mark.
  await expect(page.locator('#plan')).toHaveAttribute('data-fdn-step-marks', '2');

  // GRADE BEAM ON PILES: no footing, 2'-0" deep under its top.
  await page.evaluate(() => document.querySelector('[data-fdn-grade-beam]').click());
  w = await back();
  expect(w.hung).toBe(true);
  expect(w.footed).toBe(false);
  expect(w.top - w.base).toBeCloseTo(2, 3);
  // BEAM DEPTH takes its place of BOTTOM DOWN, and TOP DOWN moves the whole beam.
  await expect(page.locator('[data-fdn-step-drop="bottom"]')).toHaveCount(0);
  await type('depth', '3');
  w = await back();
  expect(w.top - w.base).toBeCloseTo(3, 3);
  await type('top', '2');
  w = await back();
  expect(w.top).toBeCloseTo(regular - 2, 3);
  expect(w.top - w.base).toBeCloseTo(3, 3);
  // The footing outline leaves it out; the sections treat it as hung.
  const fo = await page.evaluate(() => {
    const F = window.DraftDrawingFormat;
    const env = window.DraftCutViewEnv.buildCutViewEnv(drawing, F.levels(drawing.levels));
    const kept = env.walls().find(x => String(x.id) === '203');
    return { hung: kept.fdnHung === true, step: kept.fdnStep === true };
  });
  expect(fo).toEqual({ hung: true, step: true });

  // Off again: back on a footing at the regular bottom.
  await page.evaluate(() => document.querySelector('[data-fdn-grade-beam]').click());
  w = await back();
  expect(w.hung).toBe(false);
  expect(w.base).toBe(0);
  expect(w.footed).toBe(true);
  expect(errors).toEqual([]);
});

// jb, 22 Dec 2026, on TIMBER E2: "draw a background foundation wall dotted
// ... make it grey", "from grade to the footing straight down" -- the right
// side wall stops a foot short of the front line, behind the left wall.
test('the end of a foundation wall behind a nearer one is drawn, grey dotted, on the elevation', async ({ page }) => {
  const raw = JSON.parse(require('fs').readFileSync('proto/repro-jb-timberhouse-5dec.draft', 'utf8'));
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: raw.drawing || raw, bucket: 'model-drawing', url: '/MODEL.html?mode=day&view=cut%3AE2', webgl: false });
  await expect.poll(() => page.locator('#plan').getAttribute('data-elevation-fdn-back-edges')).not.toBeNull();
  const edges = JSON.parse(await page.locator('#plan').getAttribute('data-elevation-fdn-back-edges'));
  // One: the right side wall's front end, a foot back from the left wall's.
  expect(edges).toHaveLength(1);
});
