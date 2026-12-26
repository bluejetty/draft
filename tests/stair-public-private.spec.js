// PRIVATE AND PUBLIC STAIRS (jb, 26 Dec 2026): "in the STANDARDS we should
// add PUBLIC and a PRIVATE stairs are and can be different and user can just
// pick PRIVATE or PUBLIC" -- STANDARDS holds a set of numbers for each, a
// stair says which it is (`use`), and it is laid out by that set. And the
// nosing is a number of its own: "why no nosing? don't we need nosing".
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const MAIN = 3, SECOND = 5;
const ring = [{ x: -20, y: 0, z: -16 }, { x: 20, y: 0, z: -16 }, { x: 20, y: 0, z: 16 }, { x: -20, y: 0, z: 16 }];
const floor = (id, levelId) => ({ id, levelId, view: 'plan', structure: 'floor', garage: false,
  slopeInPerFt: 0, thickness: 0.9583333333333334, thickenedEdge: false, points: ring });
const house = () => ({
  version: 1,
  levels: [
    { id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 }, { id: 5, name: '2ND FL', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3,
  walls: [], lines: [], floors: [floor('f-main', MAIN), floor('f-2nd', SECOND)], roofs: [], fenestrations: [], dimensions: [],
  outlines: [{ id: 'o-main', levelId: MAIN, garage: false, points: ring }, { id: 'o-2nd', levelId: SECOND, garage: false, points: ring }],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [],
  boneyardOutlines: [], boneyardShelves: [], groups: [], levelLocks: [], underlays: [],
});

test.beforeEach(({ page }) => { page.__errors = []; page.on('pageerror', err => page.__errors.push(String(err))); });
test.afterEach(({ page }) => { expect(page.__errors, 'no page errors').toEqual([]); });

async function open(page, file) {
  await page.setViewportSize({ width: 1366, height: 760 });
  await h.openEditor(page, { drawing: file, bucket: BUCKET, url: '/MODEL.html?left=1&lpane=build&right=1', webgl: false });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
const saved = page => page.evaluate(async bucket => {
  const file = await window.SharedFileStore.loadSharedFile(bucket);
  return file ? JSON.parse(await file.text()) : null;
}, BUCKET);
async function save(page) {
  await expect(page.locator('#save')).toBeEnabled({ timeout: 4000 });
  await page.locator('#save').click();
  await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
  return (await saved(page)).stairs;
}
async function press(page, at, x, z) {
  await page.mouse.move(...at(x, z));
  await page.waitForTimeout(60);
  await page.mouse.click(...at(x, z));
  await page.waitForTimeout(100);
}
// A straight flight down from MAIN FL, `use` picked on the card when given.
async function place(page, use = null) {
  await open(page, house());
  const { at } = await h.planFrame(page);
  await page.locator('[data-tool-key="stair"]').click();
  await page.waitForTimeout(150);
  if (use) await page.locator(`#stair-pick [data-stair-use="${use}"]`).click();
  await press(page, at, 0, -8);
  await press(page, at, 0, 4);
  await expect(page.locator('#strip-message')).toContainText('STAIR placed');
  return at;
}
const runOf = st => Math.hypot(st.end.x - st.start.x, st.end.z - st.start.z) * 12;
// The wells cut on a level, how long each is.
const wellLens = file => file.surfaceOpenings.map(o => {
  const zs = o.points.map(p => p.z);
  return Math.max(...zs) - Math.min(...zs);
});

const box = (page, key, use = 'public') => page.locator(use === 'public' ? `[data-stair-public="${key}"]` : `[data-stair-std="${key}"]`);
async function type(page, key, text, use) {
  await box(page, key, use).fill(text);
  await box(page, key, use).press('Enter');
  await box(page, key, use).blur();
  await page.waitForTimeout(80);
}
const model = page => page.evaluate(() => window.DraftProfileManager.getActive('standards')?.content?.model || null);

test('STANDARDS has a PUBLIC box beside each PRIVATE one, held inside its own code limits, and RESET puts both back', async ({ page }) => {
  await page.goto('/STANDARDS.html');
  const said = async use => Promise.all(['maxRiserIn', 'minRiserIn', 'treadRunIn', 'nosingIn', 'minWidthIn', 'guardIn']
    .map(key => box(page, key, use).inputValue()));
  const PRIVATE = ['7 7/8"', '6"', '10 1/2"', '1/2"', '36"', "3'-0\""];
  const PUBLIC = ['7 1/16"', '6"', '11 1/16"', '15/16"', '44"', "3'-6 1/8\""];
  expect(await said('private')).toEqual(PRIVATE);
  expect(await said('public')).toEqual(PUBLIC);
  await expect(page.locator('[data-stair-tread-say]')).toHaveText('TREAD 11" PRIVATE \u00b7 12" PUBLIC');
  await expect(page.locator('[data-stair-code="maxRiserIn"]')).toContainText('PUBLIC: 7 1/16" (180 mm) MOST');

  // PUBLIC's own limits, and PRIVATE untouched by them.
  await type(page, 'maxRiserIn', '7 7/8');
  await expect(page.locator('#status')).toContainText('PUBLIC MAX RISER is 7 1/16" -- held at the code\'s limit');
  await type(page, 'treadRunIn', '10 1/2');
  await expect(page.locator('#status')).toContainText('PUBLIC TREAD RUN is 11 1/16" -- held');
  await type(page, 'maxRiserIn', '7');
  await type(page, 'minWidthIn', '48');
  expect(await said('private')).toEqual(PRIVATE);
  const kept = await model(page);
  expect(kept.publicStairStandards).toMatchObject({ maxRiserIn: 7, minWidthIn: 48, treadRunIn: 11.0625 });
  expect(kept.stairStandards).toMatchObject({ maxRiserIn: 7.875, minWidthIn: 36, treadRunIn: 10.5 });

  // THE NOSING, typed: the tread is the run and it; 0 is a nosing too.
  await type(page, 'nosingIn', '3/4', 'private');
  await expect(page.locator('[data-stair-tread-say]')).toHaveText('TREAD 11 1/4" PRIVATE \u00b7 12" PUBLIC');
  await type(page, 'nosingIn', '0');
  await expect(page.locator('[data-stair-tread-say]')).toHaveText('TREAD 11 1/4" PRIVATE \u00b7 11 1/16" PUBLIC');
  await page.reload();
  await expect(box(page, 'nosingIn', 'private')).toHaveValue('3/4"');
  await expect(box(page, 'maxRiserIn')).toHaveValue('7"');

  page.once('dialog', d => d.accept());
  await page.locator('#reset').click();
  await page.waitForTimeout(150);
  expect(await said('private')).toEqual(PRIVATE);
  expect(await said('public')).toEqual(PUBLIC);
});

test('a run changed with no nosing typed keeps the 11" PRIVATE tread it always had', async ({ page }) => {
  await page.goto('/STANDARDS.html');
  await type(page, 'treadRunIn', '10', 'private');
  await expect(box(page, 'nosingIn', 'private')).toHaveValue('1"');
  await type(page, 'treadRunIn', '10 1/2', 'private');
  await expect(box(page, 'nosingIn', 'private')).toHaveValue('1/2"');
});

test('PUBLIC picked on the STAIR card places a stair by the PUBLIC numbers', async ({ page }) => {
  await place(page, 'public');
  const [st] = (await save(page)).filter(s => s.levelId === MAIN);
  expect(st.use).toBe('public');
  expect(st.risers).toBe(Math.ceil(st.riseFt * 12 / 7.0625 - 1e-9));
  expect(st.treadRunIn).toBe(11.0625);
  expect(st.widthFt * 12, 'its width starts at PUBLIC\'s least').toBeCloseTo(44, 6);
  expect(runOf(st)).toBeCloseTo((st.risers - 1) * 11.0625, 2);
  // THE SAME STAIR ON EVERY OTHER FLOOR is PUBLIC with it.
  (await saved(page)).stairs.forEach(other => expect(other.use).toBe('public'));
});

test('USE in OBJ / PROP turns a drawn PRIVATE stair PUBLIC, says when it is too narrow, and UNDO turns it back', async ({ page }) => {
  const at = await place(page);
  const before = (await save(page)).find(s => s.levelId === MAIN);
  expect(before, 'a stair is PRIVATE and says nothing').not.toHaveProperty('use');
  expect(before.risers).toBe(Math.ceil(before.riseFt * 12 / 7.875 - 1e-9));
  const wellBefore = Math.max(...wellLens(await saved(page)));
  await page.keyboard.press('Escape');
  await page.keyboard.press('s');
  await press(page, at, 0, -4);
  const use = page.locator('#objprop [data-prop-row="USE"], #objprop [data-prop-row="use"]').first();
  await use.locator('[data-prop-value="public"]').click();
  await expect(page.locator('#strip-message')).toContainText('STAIR PUBLIC');
  await expect(page.locator('#strip-message')).toContainText('36" wide, under the 44" least');
  const after = (await save(page)).find(s => s.levelId === MAIN);
  expect(after.use).toBe('public');
  expect(after.risers).toBe(Math.ceil(before.riseFt * 12 / 7.0625 - 1e-9));
  expect(runOf(after)).toBeCloseTo((after.risers - 1) * 11.0625, 2);
  expect(after.widthFt).toBe(before.widthFt);
  expect(Math.max(...wellLens(await saved(page))), 'its well is cut again, longer').toBeGreaterThan(wellBefore + 0.2);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  const back = (await save(page)).find(s => s.levelId === MAIN);
  expect(back).not.toHaveProperty('use');
  expect(back.risers).toBe(before.risers);
});

test('two stairs in one drawing, one of each: each is laid out, drawn and noted by its own numbers', async ({ page }) => {
  await open(page, house());
  const got = await page.evaluate(() => {
    const SG = window.DraftStairGeometry;
    const mk = use => ({ start: { x: 0, z: 0 }, end: { x: 0, z: 10 }, widthFt: 4, riseFt: 10.5, shape: 'U', ...(use ? { use } : {}) });
    const levels = { floors: [], riseFtFor: () => ({ riseFt: 10.5 }) };
    return [null, 'public'].map(use => {
      const st = mk(use), lay = SG.stairCurrentLayout(st, levels), parts = SG.stairPlanParts(st, lay);
      const fl = window.DraftStairSection.stairFlights(lay, parts.split);
      return { risers: lay.risers, run: lay.treadRunIn, depth: lay.treadDepthIn, t1: parts.split.t1,
        first: parts.runs[0].lenFt * 12, unfolded: (fl.flights[1].u0 - fl.flats[0].u1) };
    });
  });
  expect(got[0]).toMatchObject({ risers: 16, run: 10.5, depth: 11 });
  expect(got[1]).toMatchObject({ risers: 18, run: 11.0625, depth: 12 });
  got.forEach(g => { expect(g.first).toBeCloseTo(g.t1 * g.run, 3); expect(g.unfolded).toBeCloseTo(0, 6); });
});
