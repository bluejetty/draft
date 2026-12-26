// THE INTERIOR ROW LANDS ON THE SUITES' WALLS (jb, 26 Dec 2026, his 2ND FL with
// every suite placed: "looks like the INTERIOR WALL line doesn't pick up the
// suites.. can we get it to find those walls too"). It read one 297'-11" piece
// past all of them.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const P = (x, z) => ({ x, y: 0, z });
const LEVELS = [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 }, { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }];
const W = (id, a, b, levelId = 3, type = 'stud_2x4') => ({ id, start: P(...a), end: P(...b), levelId, view: 'plan', wallType: type,
  refLine: 'center', baseHeight: 0, topHeight: 8 });
const EMPTY = { version: 1, board: 'drafting', levels: LEVELS, lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [] };
const T = 3.5 / 24, IN = 1 / 12;
// 12 ft between its two side walls; a partition at 6 that meets the outside
// wall, and one at 9 that stops short of it.
const suite = { ...EMPTY, suiteKind: 'residential',
  walls: [W('l', [0, 0], [0, 12]), W('r', [12, 0], [12, 12]), W('p', [6, 0], [6, 5]), W('in', [9, 5], [9, 9])] };
const holo = (id, x, over = {}) => ({ id, name: 'A', mode: 'suite', x, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, source: suite, ...over });
const NEXT = 4 + 12 + 2 * T + IN;   // back to back, an inch between
const box = level => [W(`n${level}`, [0, 0], [40, 0], level, 'stud_2x6'), W(`e${level}`, [40, 0], [40, 30], level, 'stud_2x6'),
  W(`s${level}`, [40, 30], [0, 30], level, 'stud_2x6'), W(`w${level}`, [0, 30], [0, 0], level, 'stud_2x6')];
const shell = holograms => ({ ...EMPTY, activeLevelIdx: 3, walls: [...box(3), ...box(5)], holograms });

async function open(page, holograms) {
  page.__errors = [];
  page.on('pageerror', e => page.__errors.push(String(e)));
  await h.openEditor(page, { drawing: shell(holograms), bucket: 'model-drawing', url: '/MODEL.html?level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.evaluate(() => { placeAutoDims(3, 'plan'); placeAutoDims(5, 'plan'); paint(); });
}
test.afterEach(({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
// Every point on the top side's interior row, to the sixteenth.
const row = (page, level = 3) => page.evaluate(id => [...new Set(drawing.dimensions
  .filter(d => d.auto && d.layer === 'A-DIMS-INT' && Number(d.levelId) === id && Math.abs(d.start.z - d.end.z) < 1e-6 && d.start.z < 0)
  .flatMap(d => [d.start.x, d.end.x]).map(x => Math.round(x * 192)))].sort((a, b) => a - b), level);
const at = (...xs) => xs.map(x => Math.round(Math.round(x * 192)));
const E = 5.5 / 24;
const SHELL = at(-E, E, 40 - E, 40 + E);
const withSuites = (...xs) => [...SHELL.slice(0, 2), ...at(...xs), ...SHELL.slice(2)];
const TWO = withSuites(4 - T, 4 + T, 10 - T, 10 + T, 16 - T, NEXT + T, NEXT + 6 - T, NEXT + 6 + T, NEXT + 12 - T, NEXT + 12 + T);
const ONE = x => withSuites(x - T, x + T, x + 6 - T, x + 6 + T, x + 12 - T, x + 12 + T);

test('the row stops at each suite\'s walls and the partitions that meet the side; back to back is one party wall', async ({ page }) => {
  await open(page, [holo('h1', 4), holo('h2', NEXT)]);
  expect(await row(page)).toEqual(TWO);
  expect(await row(page, 5), 'the floor with no suites is as it was').toEqual(SHELL);
  // The row is one unbroken run, so its pieces still add up to the whole.
  const sum = await page.evaluate(() => drawing.dimensions.filter(d => d.auto && d.layer === 'A-DIMS-INT' && Number(d.levelId) === 3
    && Math.abs(d.start.z - d.end.z) < 1e-6 && d.start.z < 0).reduce((n, d) => n + Math.abs(d.end.x - d.start.x), 0));
  expect(sum).toBeCloseTo(40 + 2 * E, 2);
});

test('walls of ONE suite an inch apart stay two walls', async ({ page }) => {
  const twin = { ...suite, walls: [W('a', [0, 0], [0, 12]), W('b', [2 * T + IN, 0], [2 * T + IN, 12])] };
  await open(page, [holo('h1', 4, { source: twin })]);
  expect(await row(page)).toEqual(withSuites(4 - T, 4 + T, 4 + T + IN, 4 + 3 * T + IN));
});

test('the SUITES switch is the screen\'s: OFF, the row still measures them; a HIDDEN one or a blue HOLOGRAM is not strung', async ({ page }) => {
  await open(page, [holo('h1', 4), holo('h2', 22, { hidden: true }), holo('h3', 24, { mode: undefined })]);
  expect(await row(page)).toEqual(ONE(4));
  await page.evaluate(() => { setSuitesSeen('off'); regenerateAutoDims(3, 'plan'); paint(); });
  expect(await row(page)).toEqual(ONE(4));
});

test('a suite put down, slid, hidden or deleted takes the row with it, each one UNDO', async ({ page }) => {
  await open(page, [holo('h1', 4)]);
  const undo = () => page.evaluate(() => { undoOnce(); });
  const hand = await page.evaluate(() => drawing.dimensions.length);
  // Put down on the plan, then carried to its place.
  await page.evaluate(x => { const copy = { ...drawing.holograms[0], id: 'h2', x: 24 };
    addItem(drawing.holograms, copy);
    traceMoving = { underlay: copy, from: { x: 0, z: 0 }, before: { ...copy }, hologram: true };
    copy.x = x; endTraceMove(true); }, NEXT);
  expect(await row(page)).toEqual(TWO);
  await undo();
  expect(await row(page), 'back where it was put down').toEqual(at(...[...ONE(4).slice(0, 8).map(v => v / 192),
    24 - T, 24 + T, 30 - T, 30 + T, 36 - T, 36 + T, ...SHELL.slice(2).map(v => v / 192)]));
  await undo();
  expect(await row(page)).toEqual(ONE(4));
  expect(await page.evaluate(() => drawing.dimensions.length)).toBe(hand);

  await page.evaluate(() => hologramEdit(drawing.holograms[0], { hidden: true }));
  expect(await row(page)).toEqual(SHELL);
  await undo();
  expect(await row(page)).toEqual(ONE(4));

  await page.evaluate(() => { setSelection([{ type: 'hologram', item: drawing.holograms[0] }]); deleteEntry(selection[0]); });
  expect(await row(page)).toEqual(SHELL);
  await undo();
  expect(await row(page)).toEqual(ONE(4));
  expect(await page.evaluate(() => drawing.dimensions.length)).toBe(hand);
});

test('a suite off the shelf: let go, one UNDO takes it and its marks off; Esc leaves the row as it was', async ({ page }) => {
  await open(page, [holo('h1', 4)]);
  const drop = commit => page.evaluate(([x, keep]) => { const copy = { ...drawing.holograms[0], id: 'h2', x: 24 };
    addItem(drawing.holograms, copy);
    traceMoving = { underlay: copy, from: { x: 0, z: 0 }, before: { ...copy }, hologram: true, shelfDrop: true };
    copy.x = x; endTraceMove(keep); return drawing.holograms.length; }, [NEXT, commit]);
  const count = () => page.evaluate(() => drawing.dimensions.length);
  const was = await count();
  expect(await drop(false)).toBe(1);
  expect(await row(page)).toEqual(ONE(4));
  expect(await count()).toBe(was);
  expect(await drop(true)).toBe(2);
  expect(await row(page)).toEqual(TWO);
  await page.evaluate(() => { undoOnce(); });
  expect(await row(page)).toEqual(ONE(4));
  expect(await count()).toBe(was);
});

test('FLOOR up re-lays both floors, whichever is on the screen', async ({ page }) => {
  await open(page, [holo('h1', 4)]);
  await page.evaluate(() => moveSuiteFloor(drawing.holograms[0], 1));
  expect(await row(page)).toEqual(SHELL);
  expect(await row(page, 5)).toEqual(ONE(4));
  await page.evaluate(() => { undoOnce(); });
  expect(await row(page)).toEqual(ONE(4));
  expect(await row(page, 5)).toEqual(SHELL);
});

test('a plan never strung is not strung by a suite', async ({ page }) => {
  await open(page, [holo('h1', 4)]);
  const n = await page.evaluate(() => { drawing.dimensions = []; hologramEdit(drawing.holograms[0], { angleDeg: 90 }); return drawing.dimensions.length; });
  expect(n).toBe(0);
});

test('two moves of a wall, two UNDOs: the strings are the first ones again', async ({ page }) => {
  await open(page, []);
  const sig = () => page.evaluate(() => drawing.dimensions.map(d => [d.levelId, d.layer, d.start.x, d.start.z, d.end.x, d.end.z].join()).sort());
  const was = await sig();
  const move = dx => page.evaluate(by => { setSelection([{ type: 'wall', item: drawing.walls.find(w => w.id === 'e3') }]);
    transformSelection({ pt: v => { v.x += by; }, vec: v => v }); }, dx);
  await move(4);
  const once = await sig();
  expect(once).not.toEqual(was);
  await move(2);
  expect(await sig()).not.toEqual(once);
  await page.evaluate(() => { undoOnce(); });
  expect(await sig()).toEqual(once);
  await page.evaluate(() => { undoOnce(); });
  expect(await sig()).toEqual(was);
});
