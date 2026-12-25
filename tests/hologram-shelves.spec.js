// EACH SUITE OF A COMPILED PLAN ON A SHELF OF ITS OWN (hologram-shelves.js).
//
// jb, 24 Dec 2026: "show all the 'holograms' loaded up into the shelfs when
// the file is opened so the user can edit them all easily ... and saving them
// will update the upper level 'shell plans' and the highest level 'compiled
// plan'" -- "this way the user won't need to worry about his other file".
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const LEVELS = [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
  { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }];
const W = (id, a, b, view = 'plan', levelId = 3) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId, view, wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8 });
const suite = (len, next = 40) => ({ version: 1, suiteKind: 'residential', levels: LEVELS, nextDrawingItemId: next,
  walls: [W('wall-1', [0, 0], [len, 0]), W('wall-2', [len, 0], [len, 12]), W('wall-3', [len, 12], [0, 12]),
    W('wall-4', [0, 12], [0, 0]), W('wall-9', [0, 0], [len, 0], 'foundation')],
  fenestrations: [{ id: 'fen-5', kind: 'window', wallId: 'wall-1', levelId: 3, view: 'plan', offset: 5, width: 3, height: 4, sill: 3 }],
  lines: [], floors: [], dimensions: [], roofs: [], fixtures: [], notepad: 'KEEP ME' });
const holo = (id, name, source, x = 0) => ({ id, name, x, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, mode: 'suite', source });
const shell = (...holograms) => ({ version: 1, levels: LEVELS, walls: [W('h1', [0, 0], [90, 0])], lines: [], floors: [], holograms });
const plan = () => ({ version: 1, board: 'drafting', planTurn: 0, levels: LEVELS, activeLevelIdx: 3, nextDrawingItemId: 7,
  walls: [W('wall-1', [0, 40], [30, 40])], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [], groups: [], underlays: [],
  holograms: [
    { ...holo('hologram-1', 'PHASE1', shell(holo('a', '1BD', suite(20)), holo('b', '1BD', suite(20, 41), 30), holo('c', 'SUITE', suite(14), 60))), mode: undefined },
    { ...holo('hologram-2', 'PHASE2', shell(holo('d', '1BD', suite(20)))), mode: undefined, x: 100 },
  ] });

async function open(page, f = plan()) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, f }) => {
    await window.SharedFileStore.saveSharedFile(new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f });
  await page.goto('/MODEL.html?level=3&view=plan');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const names = page => page.evaluate(() => shelves().map(s => s.name));
const stored = page => page.evaluate(async b => JSON.parse(await (await window.SharedFileStore.loadSharedFile(b)).text()), BUCKET);
const stand = (page, name) => page.evaluate(n => enterShelf(shelves().find(s => s.name === n).id), name);
// A wall drawn on the shelf stood on, the way the WALL tool files one.
const drawWall = page => page.evaluate(() => {
  const owner = activeLevelId();
  const like = drawing.walls.find(w => w.levelId === owner);
  const wall = { ...like, id: newDrawingItemId('wall'), start: poolVertex({ x: 5, y: 0, z: 0 }, owner, 'plan'),
    end: poolVertex({ x: 5, y: 0, z: 12 }, owner, 'plan') };
  drawing.walls.push(wall);
  markDirty();
  return wall.id;
});
const suites = (file, shellAt, name) => file.holograms[shellAt].source.holograms.filter(x => x.name === name).map(x => x.source);

test('a compiled plan opens with one shelf for each suite type, and saves back as it came', async ({ page }) => {
  await open(page);
  // 1BD stands in both phases, so its shelves say which; one shelf for two copies.
  expect(await names(page)).toEqual(['SHELF 1', 'PHASE1 1BD', 'SUITE', 'PHASE2 1BD']);
  const onShelf = await page.evaluate(() => holoShelves.list.map(l => [
    drawing.walls.filter(w => w.levelId === -l.shelfId).length,
    drawing.fenestrations.filter(f => f.levelId === -l.shelfId
      && drawing.walls.some(w => w.id === f.wallId && w.levelId === -l.shelfId)).length]));
  expect(onShelf, 'the four plan walls and the window on its own wall').toEqual([[4, 1], [4, 1], [4, 1]]);
  expect(await page.evaluate(() => { const ids = drawing.walls.map(w => w.id); return ids.length === new Set(ids).size; })).toBe(true);
  await page.evaluate(() => markDirty());
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const file = await stored(page);
  expect(file.holograms).toEqual(await page.evaluate(list => window.DraftDrawingFormat.holograms(list), plan().holograms));
  expect(file.walls.map(w => w.id)).toEqual(['wall-1']);
  expect(file.fenestrations).toEqual([]);
  expect(file.boneyardShelves).toBeUndefined();
  expect(file.nextDrawingItemId).toBe(7);
});

test('SAVE SHELF puts the change in every copy of the type in its building, and nowhere else', async ({ page }) => {
  await open(page);
  await stand(page, 'PHASE1 1BD');
  await drawWall(page);
  // The window goes to another place on its wall.
  await page.evaluate(() => { drawing.fenestrations.find(f => f.levelId === activeLevelId()).offset = 9; markDirty(); });
  await page.locator('[data-shelf-tab]').waitFor();
  await page.locator('#shelf-save-suite').click();
  await expect(page.locator('#shelf-suite'), 'no file is asked for').toBeHidden();
  await h.waitForSaved(page);
  await expect(page.locator('body')).toContainText('all 2 copies in PHASE1 updated');
  const file = await stored(page);
  const was = suite(20);
  for (const got of suites(file, 0, '1BD')) {
    expect(got.walls.length).toBe(6);
    expect(got.walls.slice(0, 5), 'what was not touched is the same record').toEqual(was.walls);
    expect(got.walls[5]).toMatchObject({ levelId: 3, view: 'plan', start: { x: 5, z: 0 }, end: { x: 5, z: 12 } });
    expect(got.fenestrations).toMatchObject([{ id: 'fen-5', wallId: 'wall-1', levelId: 3, offset: 9 }]);
    expect(got.notepad).toBe('KEEP ME');
  }
  expect(suites(file, 0, 'SUITE')).toEqual([suite(14)]);
  expect(suites(file, 1, '1BD'), 'the other phase keeps its own').toEqual([suite(20)]);
  expect(file.holograms[0].source.holograms.map(x => x.x), 'each stays where it sat').toEqual([0, 30, 60]);
  // The plan on screen has it too, and a second change follows the first.
  expect(await page.evaluate(() => drawing.holograms[0].source.holograms[0].source.walls.length)).toBe(6);
  await page.evaluate(() => { const o = activeLevelId(); const w = drawing.walls.filter(x => x.levelId === o).pop(); drawing.walls = drawing.walls.filter(x => x !== w); markDirty(); });
  await page.locator('#save').click();
  await h.waitForSaved(page);
  expect(suites(await stored(page), 0, '1BD').map(s => s.walls)).toEqual([was.walls, was.walls]);
  // Opened again, the shelf is the suite as it stands.
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  expect(await names(page)).toEqual(['SHELF 1', 'PHASE1 1BD', 'SUITE', 'PHASE2 1BD']);
});

test('an emptied shelf leaves the plan alone; a changed one whose suite is gone is kept as a shelf', async ({ page }) => {
  await open(page);
  await stand(page, 'SUITE');
  await page.evaluate(() => {
    const o = activeLevelId();
    ['walls', 'fenestrations'].forEach(k => { drawing[k] = drawing[k].filter(i => i.levelId !== o); });
    markDirty();
  });
  await page.locator('#shelf-save-suite').click();
  await expect(page.locator('body')).toContainText('the plan keeps the one it has');
  await stand(page, 'PHASE2 1BD');
  await drawWall(page);
  await page.evaluate(() => { drawing.holograms = drawing.holograms.filter(x => x.name !== 'PHASE2'); markDirty(); });
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const file = await stored(page);
  expect(suites(file, 0, 'SUITE')).toEqual([suite(14)]);
  expect(file.boneyardShelves.map(s => s.name)).toEqual(['SHELF 1', 'PHASE2 1BD']);
  const kept = -file.boneyardShelves[1].id;
  expect(file.walls.filter(w => w.levelId === kept).length).toBe(5);
});

test('a shelf of the drafter\'s own still writes its own file, and is kept', async ({ page }) => {
  const f = plan();
  f.boneyardShelves = [{ id: 1, name: 'MINE' }];
  f.walls.push(W('wall-6', [0, 0], [9, 0], 'plan', -1));
  await open(page, f);
  expect(await names(page)).toEqual(['MINE', 'PHASE1 1BD', 'SUITE', 'PHASE2 1BD']);
  await stand(page, 'MINE');
  await page.locator('#shelf-save-suite').click();
  await expect(page.locator('#shelf-suite')).toBeVisible();
  await page.locator('[data-shelf-suite-cancel]').click();
  await page.evaluate(() => markDirty());
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const file = await stored(page);
  expect(file.boneyardShelves).toEqual([{ id: 1, name: 'MINE' }]);
  expect(file.walls.map(w => [w.id, w.levelId])).toEqual([['wall-1', 3], ['wall-6', -1]]);
});

test('a suite right on the plan: EDIT ON SHELF goes to its shelf, named apart from one of his own', async ({ page }) => {
  const f = plan();
  f.holograms = [holo('hologram-1', '1BD', suite(20)), holo('hologram-2', '1BD', suite(20), 30)];
  f.boneyardShelves = [{ id: 1, name: '1BD' }];
  await open(page, f);
  expect(await names(page)).toEqual(['1BD', '1BD (IN PLAN)']);
  await page.evaluate(() => editOnShelf(drawing.holograms[1]));
  expect(await names(page), 'no second copy of it').toEqual(['1BD', '1BD (IN PLAN)']);
  expect(await page.evaluate(() => [boneyardActive, activeShelfId()])).toEqual([true, 2]);
  await drawWall(page);
  await page.locator('#shelf-save-suite').click();
  await h.waitForSaved(page);
  expect((await stored(page)).holograms.map(x => x.source.walls.length)).toEqual([6, 6]);
});

test('UNDO on the shelf and SAVE takes the change back out of every copy; a quarter turn changes no suite', async ({ page }) => {
  await open(page);
  const was = suite(14);
  await stand(page, 'SUITE');
  await page.evaluate(() => {
    const w = drawing.walls.find(x => x.levelId === activeLevelId());
    undoStack.push({ kind: 'props', edits: [{ item: w, before: { ...w } }] });
    w.topHeight = 9; markDirty();
  });
  await page.locator('#shelf-save-suite').click();
  await h.waitForSaved(page);
  expect(suites(await stored(page), 0, 'SUITE')[0].walls[0].topHeight).toBe(9);
  await page.locator('#model-undo').click();
  await page.locator('#save').click();
  await h.waitForSaved(page);
  expect(suites(await stored(page), 0, 'SUITE')).toEqual([was]);
  await page.evaluate(() => rotateChip.click());
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const file = await stored(page);
  expect(file.planTurn).toBe(1);
  expect(suites(file, 0, 'SUITE')).toEqual([was]);
});

// jb, 24 Dec 2026: "when i REFRESH it should replace the wider previous ...
// it looks like the update happened on the actual plan, but the suite file
// still looks like the old wider one".
const refresh = (page, len, name = '1BD') => page.evaluate(async ({ source, name }) => {
  const at = drawing.holograms.find(x => x.name === '1BD');
  await takeHologramFile(new File([JSON.stringify(source)], `${name}.draft`, { type: 'application/json' }), at);
}, { source: suite(len), name });
const onPlan = () => { const f = plan(); f.holograms = [holo('hologram-1', '1BD', suite(30)), holo('hologram-2', '1BD', suite(30), 40), holo('hologram-3', 'SUITE', suite(14), 90)]; return f; };
// How long each suite's shelf is drawn, by the shelf's name.
const lengths = page => page.evaluate(() => Object.fromEntries(shelves().map(s => [s.name,
  Math.max(0, ...drawing.walls.filter(w => w.levelId === -s.id).flatMap(w => [w.start.x, w.end.x]))])));

test('REFRESH puts the newer drawing on the suite\'s shelf too, and SAVE SHELF follows it', async ({ page }) => {
  await open(page, onPlan());
  expect(await lengths(page)).toEqual({ 'SHELF 1': 0, '1BD': 30, SUITE: 14 });
  await stand(page, '1BD');
  await refresh(page, 20);
  await expect(page.locator('body')).toContainText('1BD is refreshed on all 2 copies');
  expect(await lengths(page)).toEqual({ 'SHELF 1': 0, '1BD': 20, SUITE: 14 });
  expect(await page.evaluate(() => [boneyardActive, shelves().find(s => s.id === activeShelfId()).name]), 'still on its shelf').toEqual([true, '1BD']);
  await drawWall(page);
  await page.locator('#shelf-save-suite').click();
  await expect(page.locator('#shelf-suite'), 'the plan\'s own suite, no file asked for').toBeHidden();
  await h.waitForSaved(page);
  expect((await stored(page)).holograms.map(x => [x.source.walls[0].end.x, x.source.walls.length, x.x])).toEqual([[20, 6, 0], [20, 6, 40], [14, 5, 90]]);
  // A newer file by another name: the shelf goes by that name.
  await refresh(page, 24, '1BD-20');
  expect(await lengths(page)).toEqual({ 'SHELF 1': 0, '1BD-20': 24, SUITE: 14 });
});

test('UNDO after a REFRESH brings back the plan and the shelf together', async ({ page }) => {
  await open(page, onPlan());
  await page.waitForTimeout(100);
  await refresh(page, 20);
  await page.waitForTimeout(100);
  await page.keyboard.press('Control+z');
  await expect.poll(() => lengths(page)).toEqual({ 'SHELF 1': 0, '1BD': 30, SUITE: 14 });
  expect(await page.evaluate(() => drawing.holograms.map(x => x.source.walls[0].end.x))).toEqual([30, 30, 14]);
});

test('REFRESH keeps a shelf changed and not saved, brings a closed one back new, and leaves another closed', async ({ page }) => {
  await open(page, onPlan());
  await stand(page, '1BD');
  await drawWall(page);
  await page.evaluate(() => closeShelf(shelves().find(s => s.name === 'SUITE').id));
  await refresh(page, 20);
  expect(await lengths(page), 'his change is not lost').toEqual({ 'SHELF 1': 0, '1BD': 30, '1BD (IN PLAN)': 20 });
  await page.evaluate(() => closeShelf(shelves().find(s => s.name === '1BD (IN PLAN)').id));
  await refresh(page, 22);
  expect(await lengths(page)).toEqual({ 'SHELF 1': 0, '1BD': 30, '1BD (IN PLAN)': 22 });
});

// jb, 24 Dec 2026: "delete all of one certain TYPE of hologram and take them
// all out of the drawing" -- "so i can see that it is gone before i bring in
// another one".
const bringIn = (page, len, name = '1BD') => page.evaluate(({ source, name }) =>
  takeHologramFile(new File([JSON.stringify(source)], `${name}.draft`, { type: 'application/json' }), null), { source: suite(len), name });
const onSheet = page => page.evaluate(() => drawing.holograms.map(x => [x.name, x.source.walls[0].end.x]));

test('DELETE ALL on the card takes every copy of a file and its shelf; UNDO brings them back', async ({ page }) => {
  await open(page, onPlan());
  await page.evaluate(() => { hologramAsk.hidden = false; renderHologramList(); });
  await page.locator('[data-hologram-delete-all="1BD"]').click();
  await expect.poll(() => lengths(page)).toEqual({ 'SHELF 1': 0, SUITE: 14 });
  expect(await onSheet(page)).toEqual([['SUITE', 14]]);
  await expect(page.locator('[data-hologram-delete-all]')).toHaveCount(1);
  await expect(page.locator('#strip-message')).toContainText('all 2 copies are off the plan');
  await page.evaluate(() => closeHologramCards());
  await page.waitForTimeout(100);
  await page.keyboard.press('Control+z');
  await expect.poll(() => lengths(page)).toEqual({ 'SHELF 1': 0, '1BD': 30, SUITE: 14 });
  expect(await onSheet(page)).toEqual([['1BD', 30], ['1BD', 30], ['SUITE', 14]]);
});

test('the X on a suite\'s shelf offers its copies too, even with a change on it', async ({ page }) => {
  await open(page, onPlan());
  await stand(page, '1BD');
  await drawWall(page);
  await page.evaluate(() => askShelfClose(shelves().find(s => s.name === '1BD').id));
  await expect(page.locator('[data-shelf-close-copies]')).toHaveText('DELETE IT AND ALL 2 COPIES ON THE PLAN');
  await page.locator('[data-shelf-close-copies]').click();
  await expect.poll(() => lengths(page)).toEqual({ 'SHELF 1': 0, SUITE: 14 });
  expect(await onSheet(page)).toEqual([['SUITE', 14]]);
  await page.evaluate(() => askShelfClose(shelves().find(s => s.name === 'SHELF 1').id));
  await expect(page.locator('[data-shelf-close-copies]')).toBeHidden();
});

test('its copies gone, the newer file brought in is on the plan, in hand, and on its shelf', async ({ page }) => {
  await open(page, onPlan());
  // Deleted one at a time, as before: the shelf still holds the old drawing.
  await page.evaluate(() => { drawing.holograms.splice(0, 2); markDirty(); });
  await bringIn(page, 20);
  expect(await lengths(page)).toEqual({ 'SHELF 1': 0, SUITE: 14, '1BD': 20 });
  expect(await onSheet(page)).toEqual([['SUITE', 14], ['1BD', 20]]);
  expect(await page.evaluate(() => traceMoving?.underlay === drawing.holograms[1])).toBe(true);
  // Older copies still there: it says how to bring them up to date.
  await page.evaluate(() => { traceMoving = null; });
  await bringIn(page, 24);
  await expect(page.locator('#strip-message')).toContainText('REFRESH on the HOLOGRAM card');
});
