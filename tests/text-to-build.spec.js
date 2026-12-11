// TEXT TO BUILD (jb, 10 Dec 2026): "add to the right of CLASSIC DRAFTING.
// another button TEXT TO BUILD and then give a fresh window to past text
// with a button on the bottom BUILD.. and also in the area for TEXT TO BUILD
// give them a button to press that will give them a TEXT FILE they can use
// with their photographs / plans and explain what they should do".
//
// What is pinned: the button stands right of CLASSIC DRAFTING; it opens the
// window; a text with mistakes builds nothing and lists every one there; a
// clean text puts the board down, builds the house in a NEW drawing (the
// pad's own BUILD FROM TEXT) and keeps the text on an empty NOTES page; and
// the file button hands out the AI instructions file. The file's examples
// are read clean in proto/house-text-harness.js.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const SHOTS = process.env.DRAFT_SHOTS || '';
const empty = () => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
});

async function open(page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, f }) => {
    localStorage.removeItem('draft.notepad');
    localStorage.removeItem('draft.notepad.pages');
    localStorage.removeItem('draft.notepad.page');
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f: empty() });
  await page.goto('/MODEL.html');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await h.openDriveThru(page);
}

const HOUSE = `ROUGH-DRAFTER HOUSE
NAME     TEXT TO BUILD BUNGALOW
TYPE     BUNGALOW
GARAGE   NONE
FRONT    S

OUTLINE
 1  W  40'-0"
 2  N  28'-0"
 3  E  40'-0"
 4  S  28'-0"

DOORS
EXT 36" X 80"   WALL 1  AT 20'-0"

WINDOWS
48" X 48"  WALL 1  AT 8'-0"   SILL 3'-0"
`;

test('TEXT TO BUILD stands right of CLASSIC DRAFTING and opens the paste window', async ({ page }) => {
  await open(page);
  const classic = page.locator('[data-drivethru-classic-row] [data-build-entry="classic-drafting"]');
  const press = page.locator('[data-drivethru-classic-row] [data-drivethru-text-build]');
  await expect(press).toBeVisible();
  await expect(press).toHaveText('TEXT TO BUILD');
  const a = await classic.boundingBox(), b = await press.boundingBox();
  expect(b.x, 'on the right').toBeGreaterThan(a.x + a.width - 1);
  expect(Math.abs(a.y - b.y), 'on the same row').toBeLessThan(2);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '1-text-to-build-button.png') });

  await press.click();
  const win = page.locator('[data-text-build]');
  await expect(win).toBeVisible();
  await expect(win.locator('[data-text-build-text]')).toBeFocused();
  await expect(win.locator('[data-text-build-file]')).toBeVisible();
  await expect(win.locator('.text-build-steps li')).toHaveCount(4);
  // BUILD at the foot, under the box.
  const box = await win.locator('[data-text-build-text]').boundingBox();
  const go = await win.locator('[data-text-build-go]').boundingBox();
  expect(go.y).toBeGreaterThan(box.y + box.height);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '2-text-to-build-window.png') });
  // CLOSE (and Escape) put the window down and leave the board up.
  await win.locator('[data-text-build-close]').click();
  await expect(win).toBeHidden();
  await expect(page.locator('#drivethru')).not.toHaveAttribute('data-shut', '');
  await press.click();
  await page.keyboard.press('Escape');
  await expect(win).toBeHidden();
  await expect(page.locator('#drivethru')).not.toHaveAttribute('data-shut', '');
});

test('a text with mistakes builds nothing and lists every one in the window', async ({ page }) => {
  await open(page);
  await page.locator('[data-drivethru-text-build]').click();
  const win = page.locator('[data-text-build]');
  const bad = HOUSE.replace(" 2  N  28'-0\"", " 2  N  27'-0\"").replace('AT 20\'-0"', 'AT 39\'-6"');
  await win.locator('[data-text-build-text]').fill(bad);
  await win.locator('[data-text-build-go]').click();
  const list = win.locator('[data-text-build-errors]');
  await expect(list).toBeVisible();
  await expect(list).toContainText('NOTHING BUILT');
  await expect(list.locator('[data-text-build-error]').first()).toContainText('LINE');
  await expect(win, 'the window stays up to fix the text').toBeVisible();
  expect(await page.evaluate(() => drawing.walls.length)).toBe(0);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '3-text-to-build-mistakes.png') });
  // CLEAR empties the box and the list.
  await win.locator('[data-text-build-clear]').click();
  await expect(win.locator('[data-text-build-text]')).toHaveValue('');
  await expect(list).toBeHidden();
});

test('a clean text puts the board down, builds the house and keeps the text on a NOTES page', async ({ page }) => {
  await open(page);
  await page.locator('[data-drivethru-text-build]').click();
  const win = page.locator('[data-text-build]');
  await win.locator('[data-text-build-text]').fill(HOUSE);
  await win.locator('[data-text-build-go]').click();
  await expect(page.locator('#strip-message')).toContainText('BUILD FROM TEXT: TEXT TO BUILD BUNGALOW built', { timeout: 10000 });
  await expect(win).toBeHidden();
  await expect(page.locator('#drivethru')).toHaveAttribute('data-shut', '');
  const d = await page.evaluate(() => ({
    type: drawing.buildType,
    main: drawing.walls.filter(w => Number(w.levelId) === 3).length,
    doors: drawing.fenestrations.filter(f => f.type === 'door').length,
    windows: drawing.fenestrations.filter(f => f.type === 'window').length,
    notes: notesPages.slice(),
  }));
  expect(d.type).toBe('bungalow');
  expect(d.main).toBeGreaterThanOrEqual(4);
  expect([d.doors, d.windows]).toEqual([1, 1]);
  expect(d.notes.some(t => typeof t === 'string' && t.startsWith('ROUGH-DRAFTER HOUSE\nNAME     TEXT TO BUILD BUNGALOW')),
    'the text is kept on a NOTES page').toBe(true);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, '4-text-to-build-built.png') });
});

test('the file button hands out the AI instructions file, the one in the repo', async ({ page }) => {
  await open(page);
  await page.locator('[data-drivethru-text-build]').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-text-build-file]').click(),
  ]);
  expect(download.suggestedFilename()).toBe('ROUGH-DRAFTER-HOUSE-TEXT-INSTRUCTIONS.txt');
  const got = fs.readFileSync(await download.path(), 'utf8');
  const want = fs.readFileSync(path.join(__dirname, '..', 'house-text-ai', 'ROUGH-DRAFTER-HOUSE-TEXT-INSTRUCTIONS.txt'), 'utf8');
  expect(got).toBe(want);
  expect(got).toContain('HOW TO USE THIS FILE');
});

// FOUNDATION WALLS builds the walls that tall (jb, 11 Dec 2026: a text with
// FOUNDATION WALLS 11'-8 1/2" still stood 8'-0" concrete, so the main floor
// sat 2'-6" low). The house with no HEIGHTS keeps PROJECT's 8'-0" pour.
test('FOUNDATION WALLS in the text sets the built foundation walls, no HEIGHTS keeps 8\'-0"', async ({ page }) => {
  const fdnTops = async text => {
    await open(page);
    await page.locator('[data-drivethru-text-build]').click();
    const win = page.locator('[data-text-build]');
    await win.locator('[data-text-build-text]').fill(text);
    await win.locator('[data-text-build-go]').click();
    await expect(page.locator('#strip-message')).toContainText('built', { timeout: 10000 });
    return page.evaluate(() => [...new Set(drawing.walls
      .filter(w => Number(w.levelId) === 1).map(w => Math.round(w.topHeight * 1000) / 1000))]);
  };
  expect(await fdnTops(HOUSE)).toEqual([8]);
  const tall = HOUSE.replace('\nDOORS', '\nHEIGHTS\nFOUNDATION WALLS   10\'-6"\n\nDOORS');
  expect(await fdnTops(tall)).toEqual([10.5]);
});

// THE GROUND FLOOR UNDER A HOUSE ON PIERS (jb, 11 Dec 2026, a raised house
// with its parking underneath): BASEMENT lines build on the FOUNDATION level
// -- inside walls on BASEMENT (WALLS), doors in the foundation walls -- a
// BASEMENT GARAGE bay is a GARAGE tag there, and GROUND DOWN TO SLAB puts
// grade at the top of the slab, so the house stands up out of the ground.
test('BASEMENT walls, doors, a garage bay and GROUND DOWN TO SLAB build on the foundation level', async ({ page }) => {
  await open(page);
  await page.locator('[data-drivethru-text-build]').click();
  const win = page.locator('[data-text-build]');
  const text = HOUSE.replace('GARAGE   NONE', 'GARAGE   BASEMENT')
    .replace('\nDOORS', `\nHEIGHTS\nFOUNDATION WALLS   10'-0"\n\nGROUND\nALL WALLS  DOWN TO SLAB\n\nBASEMENT GARAGE\nBG1  ON WALL 1  AT 0'-0"  WIDE 20'-0"  DEEP 24'-0"\n\nINSIDE WALLS\nBASEMENT A1  WALL 1  AT 20'-0"  N 24'-0"\n\nDOORS`)
    .replace('EXT 36" X 80"   WALL 1  AT 20\'-0"', 'EXT 36" X 80"   WALL 1  AT 20\'-0"\nBASEMENT OVERHEAD 192" X 96"  WALL 1  AT 10\'-0"\nBASEMENT EXT 36" X 80"  WALL 1  AT 30\'-0"\nBASEMENT INT 32" X 80"  WALL A1  AT 12\'-0"');
  await win.locator('[data-text-build-text]').fill(text);
  await win.locator('[data-text-build-go]').click();
  await expect(page.locator('#strip-message')).toContainText('built', { timeout: 10000 });
  const d = await page.evaluate(() => {
    const byId = new Map(drawing.walls.map(w => [String(w.id), w]));
    const fdn = window.DraftCutView.sectionLevelStack(cutEnv()).foundation;
    return {
      inside: drawing.walls.filter(w => Number(w.levelId) === 1 && w.view === 'plan').map(w => Math.round(w.topHeight * 100) / 100),
      doors: drawing.fenestrations.filter(f => Number(f.levelId) === 1)
        .map(f => `${f.doorStyle}:${byId.get(String(f.wallId))?.view}`).sort(),
      tags: drawing.roomTags.filter(t => Number(t.levelId) === 1).map(t => `${t.name} ${Math.round(t.areaSqFt)}`),
      gradeAtSlab: Math.abs(fdn.grade - fdn.slabTop) < 1e-6,
      mainOverGrade: Math.round(-fdn.grade * 100) / 100,
    };
  });
  expect(d.inside, 'the BASEMENT inside wall, as tall as the pour').toEqual([10]);
  expect(d.doors).toEqual(['overhead:foundation', 'single:foundation', 'single:plan']);
  expect(d.tags).toEqual(['GARAGE 480']);
  expect(d.gradeAtSlab, 'grade is the top of the slab').toBe(true);
  // 10'-0" pour + 1 1/2" plate + the main floor's own depth, less the 4" slab.
  expect(d.mainOverGrade).toBeGreaterThan(10.5);
});

// A PORCH ROOF AND A CANOPY (jb, 11 Dec 2026: "the lower roofs ... should go
// out and rest on the columns", and "the little low slope roof missing over
// that bottom middle door"). The porch roof covers the deck from the house
// wall out past the deck edge named, its own pitch and overhang, its ends
// open; the canopy hangs off the front wall over the door at its own HEIGHT.
test('a PORCH ROOF covers its deck out past the edge, a CANOPY hangs at its own height', async ({ page }) => {
  await open(page);
  await page.locator('[data-drivethru-text-build]').click();
  const win = page.locator('[data-text-build]');
  const text = HOUSE.replace('\nDOORS', `\nROOF\nPITCH 6/12\nOVERHANG 2'-0"\nHIP ALL\nPORCH ROOF ON D1.2  HIP  PITCH 2/12  OVERHANG 1'-0"\nCANOPY ON WALL 1  AT 20'-0"  WIDE 6'-0"  DEEP 4'-0"  HEIGHT 8'-6"  PITCH 1/12\n\nDECKS\nD1  ON WALL 3  AT 10'-0"  N 12'-0"  THEN E 16'-0"  THEN S 12'-0"\nD1  POST ON D1.2  AT 0'-6"\nD1  POST ON D1.2  AT 15'-6"\n\nDOORS`);
  await win.locator('[data-text-build-text]').fill(text);
  await win.locator('[data-text-build-go]').click();
  await expect(page.locator('#strip-message')).toContainText('built', { timeout: 10000 });
  const d = await page.evaluate(() => {
    const env = cutEnv();
    const stack = window.DraftCutView.sectionLevelStack(env);
    const main = stack.floors.find(f => Number(f.id) === 3);
    const r2 = v => Math.round(v * 100) / 100;
    const box = r => {
      const xs = r.points.map(p => p.x), zs = r.points.map(p => p.z);
      return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)].map(r2).join(' ');
    };
    const porch = drawing.roofs.find(r => r.porch);
    const canopy = drawing.roofs.find(r => r.canopy);
    return {
      porch: porch && `${porch.pitch} ${box(porch)} ${porch.edgeOpen ? porch.edgeOpen.filter(Boolean).length : 0}`,
      porchBears: porch && r2(window.DraftCutView.roofBaseElev(porch, stack, env) - main.wallTop),
      canopy: canopy && `${canopy.pitch} ${box(canopy)} ${canopy.bearAtFt}`,
      canopyBears: canopy && r2(window.DraftCutView.roofBaseElev(canopy, stack, env) - main.floorTop),
      mainRoofs: drawing.roofs.filter(r => !r.porch && !r.canopy).length,
    };
  });
  // The deck runs x -30..-14 off the back wall (z -28) out to z -40; its
  // roof hangs a foot past the far edge and both ends, flush on the house.
  expect(d.porch).toBe('2 -31 -13 -41 -28 3');
  expect(d.porchBears, 'a porch roof bears on the main floor walls').toBe(0);
  // Wall 1 is the front, z = 0, running W; AT 20'-0" centres it on x = -20.
  expect(d.canopy).toBe('1 -23 -17 0 4 8.5');
  expect(d.canopyBears, 'the canopy stands at its HEIGHT over the main floor').toBe(8.5);
  expect(d.mainRoofs).toBeGreaterThan(0);
});

// THE ROOF CHECK (jb, 11 Dec 2026: "describe the roof in multiple ways so we
// can get it closer ... or have 2nd check"): the build measures the house it
// raised against the heights the text read off the elevations and says each
// one more than 2" off. A RIDGE with no PITCH sets the pitch, a whole X/12.
test('ROOF CHECK says a ridge more than 2" off, and a RIDGE with no PITCH sets the pitch', async ({ page }) => {
  const build = async text => {
    await open(page);
    await page.locator('[data-drivethru-text-build]').click();
    const win = page.locator('[data-text-build]');
    await win.locator('[data-text-build-text]').fill(text);
    await win.locator('[data-text-build-go]').click();
    await expect(page.locator('#strip-message')).toContainText('built', { timeout: 10000 });
    return {
      strip: (await page.locator('#strip-message').textContent()).toUpperCase(),
      pitch: await page.evaluate(() => [...new Set(drawing.roofs.filter(r => Number(r.levelId) === 7).map(r => Number(r.pitch)))]),
    };
  };
  const roofed = (roof, check) => HOUSE.replace('\nDOORS', `\nROOF\n${roof}OVERHANG 2'-0"\nHIP ALL\n\nROOF CHECK\n${check}\n\nDOORS`);
  // A 40 x 28 hip at 6/12 with 2'-0" eaves: 8'-0" of rise (half of 28, plus
  // the 2'-0" eave, at 6/12) over its eave, which stands on the plate.
  const off = await build(roofed('PITCH 6/12\n', 'RIDGE  15\'-0"'));
  expect(off.strip).toContain('ROOF CHECK: RIDGE BUILDS 16\'-6 3/4", THE TEXT SAYS 15\'-0" (1\'-6 3/4" HIGH)');
  const fromRidge = await build(roofed('', 'RIDGE  16\'-6"'));
  expect(fromRidge.strip).toContain('PITCH 6/12 WORKED OUT FROM THE RIDGE');
  expect(fromRidge.strip).toContain('ROOF CHECK: EVERY HEIGHT WITHIN 2"');
  expect(fromRidge.pitch).toEqual([6]);
});
