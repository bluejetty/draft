// + ADD FLOORS (jb, 2 Jan 2027): "allow them to '+add floors' and ask how
// many" -- "draw one floor and copy all the way up". floor-copy.js and
// model/44-add-floors.js.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', `${name}.draft`), 'utf8'));
// Two storeys, a garage, and a second floor that came with no stair.
const GARAGE_HOUSE = read('repro-2storey-garage');
// jb's own: rooms, fixtures, stairs and their wells, groups, 9 ft walls.
const TIMBER = read('repro-jb-timberhouse-5dec');
// A bungalow with a garage: what is built on 2ND FL taken off the file above,
// its roof on the main floor.
const BUNGALOW = (() => {
  const d = JSON.parse(JSON.stringify(GARAGE_HOUSE));
  ['walls', 'floors', 'outlines', 'fenestrations', 'dimensions'].forEach(k => {
    d[k] = d[k].filter(i => Number(i.levelId) !== 5);
  });
  d.roofs.forEach(r => { r.sourceLevelId = 3; });
  return { ...d, buildType: 'bungalow', garagePlan: 'attached' };
})();

const open = (page, drawing) => h.openEditor(page, { drawing, bucket: BUCKET, webgl: false,
  url: '/MODEL.html?mode=night&right=1' });
async function add(page, count, press = 'copy') {
  await page.locator('[data-add-level]').click();
  await page.locator('[data-add-floors-count]').fill(String(count));
  await page.locator(`[data-add-floors-${press}]`).click();
  await expect(page.locator('#add-floors')).toBeHidden();
  await expect(page.locator('#readout')).toContainText('walls');
}
const saved = page => page.evaluate(() => JSON.parse(JSON.stringify(serializeDrawing({ trim: false }))));
const on = (d, list, id) => (d[list] || []).filter(i => Number(i.levelId) === id);
const names = d => d.levels.filter(l => ![1, 6, 7, 8].includes(l.id)).map(l => l.name);

test('two floors copied up: each holds what 2ND FL holds, and the roof is on top', async ({ page }) => {
  await open(page, GARAGE_HOUSE);
  const was = await saved(page);
  await add(page, 2);
  await expect.poll(async () => (await saved(page)).levels.length).toBe(was.levels.length + 2);
  const d = await saved(page);
  expect(names(d)).toEqual(['4TH FL', '3RD FL', '2ND FL', 'MAIN FL']);
  const ids = d.levels.filter(l => l.id > 8).map(l => l.id).reverse();
  for (const id of ids) {
    for (const list of ['walls', 'floors', 'fenestrations', 'outlines']) {
      expect(on(d, list, id).length, `${list} on ${id}`).toBe(on(was, list, 5).length);
    }
    // EVERY WINDOW IS ON A WALL OF ITS OWN FLOOR.
    const walls = new Set(on(d, 'walls', id).map(w => w.id));
    expect(on(d, 'fenestrations', id).every(f => walls.has(f.wallId))).toBe(true);
  }
  // NO ID IS USED TWICE.
  for (const list of ['walls', 'fenestrations', 'dimensions', 'floors']) {
    const all = d[list].map(i => String(i.id));
    expect(new Set(all).size, list).toBe(all.length);
  }
  const main = d.roofs.find(r => !r.garage), garage = d.roofs.find(r => r.garage);
  expect(main.sourceLevelId).toBe(ids[1]);
  expect(garage.sourceLevelId).toBe(was.roofs.find(r => r.garage).sourceLevelId);
  // THE FLOORS THAT WERE THERE ARE AS THEY WERE.
  for (const id of [3, 5]) expect(on(d, 'walls', id)).toEqual(on(was, 'walls', id));
  // AND THE ELEVATION STANDS FOUR STOREYS, the roof over the top one.
  const tops = await page.evaluate(() => window.DraftCutView.sectionLevelStack(cutEnv()).floors.map(f => f.floorTop));
  expect(tops.length).toBe(4);
  const steps = tops.slice().sort((a, b) => a - b).map((t, i, a) => (i ? t - a[i - 1] : 0)).slice(1);
  steps.forEach(s => expect(s).toBeGreaterThan(8));
});

test('a copy is a floor of its own, and UNDO takes them all back', async ({ page }) => {
  await open(page, GARAGE_HOUSE);
  const was = await saved(page);
  await page.waitForTimeout(300);
  await add(page, 3);
  await expect.poll(async () => (await saved(page)).levels.length).toBe(was.levels.length + 3);
  // STANDING ON THE FIRST NEW FLOOR.
  expect(await page.evaluate(() => activeLevelId())).toBe(9);
  // ONE FLOOR'S CORNER MOVED MOVES NO OTHER'S.
  const before = await saved(page);
  await page.evaluate(() => { drawing.walls.find(w => w.levelId === 9).start.x -= 2; markDirty(); });
  const after = await saved(page);
  for (const id of [5, 10, 11]) expect(on(after, 'walls', id)).toEqual(on(before, 'walls', id));
  await page.waitForTimeout(300);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => JSON.stringify(on(await saved(page), 'walls', 9))).toBe(JSON.stringify(on(before, 'walls', 9)));
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await saved(page)).levels.length).toBe(was.levels.length);
  expect((await saved(page)).walls).toEqual(was.walls);
});

test('rooms, fixtures, stairs and wells come up joined to their own floor', async ({ page }) => {
  await open(page, TIMBER);
  const was = await saved(page);
  await add(page, 1);
  await expect.poll(async () => (await saved(page)).levels.length).toBe(was.levels.length + 1);
  const d = await saved(page);
  for (const list of ['walls', 'fixtures', 'roomTags', 'stairs', 'surfaceOpenings', 'lines', 'dimensions']) {
    expect(on(d, list, 9).length, list).toBe(on(was, list, 5).length);
  }
  const ids = list => new Set(on(d, list, 9).map(i => i.id));
  const well = on(d, 'surfaceOpenings', 9)[0];
  expect(ids('floors').has(well.hostId)).toBe(true);
  expect(ids('stairs').has(well.stairId)).toBe(true);
  on(d, 'fixtures', 9).filter(f => f.wallId).forEach(f => expect(ids('walls').has(f.wallId)).toBe(true));
  // THE STAIR CLIMBS ITS OWN STOREY, in risers no higher than the office's.
  const stair = await page.evaluate(() => {
    const st = drawing.stairs.find(s => s.levelId === 9);
    const drop = window.DraftStairGeometry.stairDescent(9, stairLevels());
    const own = (drawing.levels.find(l => l.id === 9).elev - drawing.levels.find(l => l.id === 5).elev);
    return { rise: drop.riseFt, own, riser: window.DraftStairGeometry.stairLayout(drop.riseFt, null, st).riserIn };
  });
  expect(stair.rise).toBeCloseTo(stair.own, 1);
  expect(stair.riser).toBeLessThanOrEqual(7.875 + 0.001);
  // GROUPS COME TOO.
  const inside = g => g.members.every(m => String(m.id) && [...['walls', 'lines', 'fixtures', 'floors', 'dimensions'].flatMap(k => on(d, k, 9))].some(i => i.id === m.id));
  const whole = was.groups.filter(g => g.members.every(m => ['walls', 'lines', 'fixtures', 'floors', 'dimensions']
    .flatMap(k => on(was, k, 5)).some(i => i.id === m.id))).length;
  expect(whole).toBeGreaterThan(0);
  expect(d.groups.filter(inside).length).toBeGreaterThanOrEqual(whole);
});

test('a bungalow goes up: 2ND FL is filled first, and the garage stays on the ground', async ({ page }) => {
  await open(page, BUNGALOW);
  const was = await saved(page);
  await page.locator('[data-add-level]').click();
  await expect(page.locator('[data-add-floors-copy]')).toHaveText('COPY MAIN FL UP');
  await page.locator('[data-add-floors-cancel]').click();
  await add(page, 2);
  await expect.poll(async () => (await saved(page)).levels.length).toBe(was.levels.length + 1);
  const d = await saved(page);
  expect(names(d)).toEqual(['3RD FL', '2ND FL', 'MAIN FL']);
  const house = on(was, 'walls', 3).filter(w => (w.body || 'house') === 'house').length;
  expect(house).toBeLessThan(on(was, 'walls', 3).length);
  for (const id of [5, 9]) {
    expect(on(d, 'walls', id).length).toBe(house);
    expect(on(d, 'fenestrations', id).some(f => f.garage)).toBe(false);
    // NO FRONT DOOR ON THE 3RD FLOOR: the windows come, the doors out do not.
    expect(on(d, 'fenestrations', id).some(f => f.type === 'door')).toBe(false);
    expect(on(d, 'fenestrations', id).filter(f => f.type === 'window').length)
      .toBe(on(was, 'fenestrations', 3).filter(f => f.type === 'window').length);
    expect(on(d, 'floors', id).every(f => f.structure !== 'slab' && !f.garage)).toBe(true);
  }
  // THE STRINGS ARE THIS FLOOR'S: none runs out to where the garage is.
  const out = Math.max(...on(d, 'floors', 5)[0].points.map(p => p.z)), lowest = Math.max(...on(d, 'walls', 5).flatMap(w => [w.start.z, w.end.z]));
  expect(out).toBeCloseTo(lowest, 0);
  const strings = on(d, 'dimensions', 5).filter(x => x.auto);
  expect(strings.length).toBeGreaterThan(0);
  strings.filter(x => Math.abs(x.start.x - x.end.x) < 0.01).forEach(x => expect(Math.max(x.start.z, x.end.z)).toBeLessThanOrEqual(lowest + 1));
  expect(d.roofs.find(r => !r.garage).sourceLevelId).toBe(9);
  expect(d.buildType).toBe('twoStorey');
});

test('a main floor copied up keeps its inside doors', async ({ page }) => {
  const d0 = JSON.parse(JSON.stringify(BUNGALOW));
  const house = d0.floors.find(f => f.levelId === 3);
  const xs = house.points.map(p => p.x), zs = house.points.map(p => p.z);
  const z = (Math.min(...zs) + Math.max(...zs)) / 2;
  d0.walls.push({ ...d0.walls.find(w => w.levelId === 3), id: 'wall-900', wallType: 'stud_2x4',
    start: { x: Math.min(...xs), y: 0, z }, end: { x: Math.max(...xs), y: 0, z } });
  d0.fenestrations.push({ id: 'fenestration-901', wallId: 'wall-900', levelId: 3, view: 'plan', type: 'door',
    offset: 8, width: 2.67, sillHeight: 0, headHeight: 6.83 });
  await open(page, d0);
  await add(page, 1);
  await expect.poll(async () => on(await saved(page), 'walls', 5).length).toBeGreaterThan(0);
  expect(on(await saved(page), 'fenestrations', 5).filter(f => f.type === 'door').length).toBe(1);
});

test('the NAME is asked for one floor, not for several', async ({ page }) => {
  await open(page, GARAGE_HOUSE);
  await page.locator('[data-add-level]').click();
  await expect(page.locator('[data-add-floors-name-row]')).toBeVisible();
  await page.locator('[data-add-floors-count]').fill('4');
  await expect(page.locator('[data-add-floors-name-row]')).toBeHidden();
});

test('LEAVE EMPTY adds as many as asked, and CANCEL adds none', async ({ page }) => {
  await open(page, GARAGE_HOUSE);
  const was = await saved(page);
  await page.locator('[data-add-level]').click();
  await page.locator('[data-add-floors-cancel]').click();
  await expect(page.locator('#add-floors')).toBeHidden();
  expect((await saved(page)).levels).toEqual(was.levels);
  await add(page, 3, 'empty');
  const d = await saved(page);
  expect(names(d)).toEqual(['5TH FL', '4TH FL', '3RD FL', '2ND FL', 'MAIN FL']);
  expect(d.walls.length).toBe(was.walls.length);
  expect(d.roofs).toEqual(was.roofs);
  const elevs = d.levels.filter(l => l.id > 8).map(l => l.elev);
  expect(elevs[0]).toBeGreaterThan(elevs[1]);
  expect(elevs[1]).toBeGreaterThan(elevs[2]);
});
