// Wall type configuration (16 Sep ruling): the FOUNDATION WALL TYPE is a
// PROJECT-page choice — 8" concrete, ICF, or 2×8 PT wood — and each floor's
// exterior wall defaults to the house's shared type with a rare per-floor
// override, because the main and second floors "are usually the same but the
// odd time they might be different 1% of the time". The choices live on
// levelAssemblies so they ride the key both pages already share, and the
// bone frames its generated shell from them.
//
// Moved off the old page (MODEL.dc.html), 28 Nov 2026: the PROJECT checks
// open PROJECT.html straight on a seeded drawing, and BUILD HOUSE is
// MODEL.html's drive-thru build.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const empty = (extra = {}) => ({
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
  ...extra,
});

// PROJECT.html opened straight on a saved drawing. Arriving with no ?type=
// lands on the first card, so the bungalow card is clicked, the way a
// drafter would.
async function openProjectPage(page) {
  await h.openEditor(page, { drawing: empty(), url: '/PROJECT.html' });
  await page.locator('.type-card[data-type="bungalow"]').click();
  await expect(page.locator('[data-detail-input="pitch"]')).toBeVisible();
}

test('the FOUNDATION WALL TYPE picker offers the ruled set and its choice persists', async ({ page }) => {
  await openProjectPage(page);

  // The ruled set, in the registry's ids: 8" conc, the two ICFs, PT wood.
  // The insul wall LINES a foundation wall rather than being one, so it is
  // not offered.
  //
  // AND GRADE BEAM, LAST. Movie, 17 Sep: "it will be part of the foundation
  // dropdown because the grade beam will replace the foundation wall". It is
  // not a wall type and is not in wall-types.js -- it is the answer that says
  // none of these -- so it sits after the walls it replaces.
  const picker = page.locator('[data-detail-input="fdnWallType"]');
  await expect(picker).toBeVisible();
  const ids = await picker.locator('option').evaluateAll(
    options => options.map(option => option.value));
  expect(ids).toEqual(['concrete_8', 'icf', 'icf_13', 'pt_wood_fdn', 'gradebeam']);

  // A drawing that never chose reads the old default.
  await expect(picker).toHaveValue('concrete_8');
  const thickness = page.locator('[data-detail-chip="fdnThickness"]');
  await expect(thickness).toHaveText('8"');

  // The choice leads the derived thickness the moment it lands...
  await picker.selectOption('icf');
  await expect(page.locator('#status')).toContainText('saved');
  await expect(thickness).toHaveText('11 1/4"');

  // ...and it is stored on the FOUNDATION level's assembly, so it survives
  // a reload.
  await page.reload();
  await expect(page.locator('[data-detail-input="fdnWallType"]')).toHaveValue('icf');
  const saved = await h.savedDrawing(page);
  expect(saved.levelAssemblies['1'].wallType).toBe('icf');
});

test('GRADE BEAM replaces the foundation wall: 8" thick, 32" floor, no footing', async ({ page }) => {
  await openProjectPage(page);

  const picker = page.locator('[data-detail-input="fdnWallType"]');
  const thickness = page.locator('[data-detail-chip="fdnThickness"]');
  const height = page.locator('[data-detail-input="fdnHeight"]');

  // A GRADE BEAM IS 8", whatever wall type the drafter had picked. Choosing a
  // 13 1/4" ICF first is what makes this a real test: if the thickness still
  // came off wallType the beam would draw 13 1/4" wide.
  await picker.selectOption('icf_13');
  await expect(thickness).toHaveText('13 1/4"');
  await picker.selectOption('gradebeam');
  await expect(thickness).toHaveText('8"');

  // An 8 ft basement wall switched to a beam is not an 8 ft grade beam:
  // Movie, "make min. 32"", so the pour comes down on the way in.
  await expect(height).toHaveValue('2\'-8"');

  // No footing under it -- it hangs off piles -- so the two footing rows go
  // with the part, the same rule that hides any row the drawing has nothing
  // to point at.
  //
  // ASKED OF THE HOUSE'S OWN SCHEDULE, because a row key names a ROW OF THE
  // SECTION TABLE and not a place on the page: every band that asks the same
  // row carries the same key, which is the point of them -- a footing width
  // typed on either card lands in one cell. The split band grew a FOUNDATION
  // block on 28 Sep and this locator, page-wide, went from one match to two.
  const house = page.locator('#sched-house');
  await expect(house.locator('[data-sched-row="footingWidth"]')).toBeHidden();
  await expect(house.locator('[data-sched-row="footingDepth"]')).toBeHidden();

  // THE CRAWL-SPACE WORDING HAS NO SURFACE ANY MORE. Movie, 17 Sep: on a
  // grade beam "it will become a 'crawl space' rather than a 'basement'" --
  // and the ONLY place that word ever appeared was the section table's
  // column header, which he cut on 23 Sep. The rule is not wrong, it has
  // nowhere left to be shown, so the assertion goes with the table rather
  // than being pointed at something that does not say it. Recorded in
  // SPEC-project-shell.md: it wants a home when GARAGE/HOUSE INFO lands.

  // The floor is a refusal, not a clamp: a typed 2'-0" leaves the cell where
  // it was and says why.
  await height.fill('2\'-0"');
  await height.blur();
  await expect(page.locator('#status')).toContainText('at least 32"');
  await expect(height).toHaveValue('2\'-8"');

  // Stored on the FOUNDATION level beside wallType -- two keys, because a
  // beam is a kind of foundation and not a material -- so the wall type the
  // drafter had is still there to come back to.
  await page.reload();
  await expect(page.locator('[data-detail-input="fdnWallType"]')).toHaveValue('gradebeam');
  const saved = await h.savedDrawing(page);
  expect(saved.levelAssemblies['1'].foundationKind).toBe('gradebeam');
  expect(saved.levelAssemblies['1'].wallType).toBe('icf_13');
});

test('a floor shows the type in force, and only a deliberate pick stores one', async ({ page }) => {
  // Movie, 27 Sep: "the SAME AS HOUSE - doesn't apply, make the DEFAULT 2x6
  // SPF take off the SAME AS HOUSE options". These rows ARE the house, so the
  // blank asked a floor to be the same as itself -- and it was the default
  // answer on both storeys.
  //
  // WHAT IT WAS PROTECTING IS STILL PROTECTED, and that is the half worth
  // checking. The blank stored null so an untouched floor followed the
  // drawing's own type; if removing it had made the page WRITE the displayed
  // value, every drawing would gain two fake overrides just by being opened,
  // and the next shared-type change would silently miss both. So this asks
  // for the display AND for the file, and the file must still be empty.
  await openProjectPage(page);

  const main = page.locator('[data-detail-input="wallType-3"]');
  const second = page.locator('[data-detail-input="wallType-5"]');

  // THE BLANK IS GONE FROM THE LIST, not merely unselected -- a blank still
  // offered is a blank a drafter can pick, and this row would be back.
  expect(await main.locator('option').evaluateAll(o => o.map(x => x.value)))
    .toEqual(['stud_2x4', 'stud_2x6', 'icf', 'icf_13']);

  // Both floors read the type actually in force, which on a drawing nobody
  // has changed is the 2x6 default.
  await expect(main).toHaveValue('stud_2x6');
  await expect(second).toHaveValue('stud_2x6');

  // The 1% case: the second floor splits off to 2×4 while MAIN FL keeps
  // riding the house's shared answer -- still unstored, still displayed.
  await second.selectOption('stud_2x4');
  await expect(page.locator('#status')).toContainText('saved');
  await page.reload();
  await expect(page.locator('[data-detail-input="wallType-3"]')).toHaveValue('stud_2x6');
  await expect(page.locator('[data-detail-input="wallType-5"]')).toHaveValue('stud_2x4');

  // AND THE FILE IS THE HALF THAT MATTERS. Level 5 carries the pick, so the
  // drawing has certainly been written by now -- which is what makes level 3's
  // absence a FACT rather than an artifact of nothing having been saved yet.
  // Asking the same thing before any save would have passed against a page
  // that writes both, because there would have been no file to look in.
  const saved = await h.savedDrawing(page);
  expect(saved.levelAssemblies['5'].wallType).toBe('stud_2x4');
  expect(saved.levelAssemblies['3']?.wallType ?? null,
    'MAIN FL was only ever displayed, never picked').toBe(null);
});

test('BUILD HOUSE frames each level from the chosen wall types', async ({ page }) => {
  // The PROJECT page's choices, written the way that page stores them: the
  // foundation type and the second floor's rare split on levelAssemblies,
  // the shared exterior type on activeWallType.
  await h.openEditor(page, {
    drawing: empty({
      activeWallType: 'stud_2x6',
      levelAssemblies: { 1: { wallType: 'pt_wood_fdn' }, 5: { wallType: 'stud_2x4' } },
    }),
    url: '/MODEL.html', webgl: false,
  });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await h.openDriveThru(page);
  await page.locator('#dt-tiles [data-build-family="bungalow"]').click();
  await page.locator('#dt-tiles [data-build-entry="twoStorey"]').click();
  await page.locator('#dt-bone').click();
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await page.locator('#save').click();
  await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
  const saved = await h.savedDrawing(page);

  // FOUNDATION pours the chosen PT wood wall, not the concrete fallback.
  const fdnWalls = saved.walls.filter(wall => wall.levelId === 1 && wall.view === 'foundation');
  expect(fdnWalls.length).toBeGreaterThan(0);
  fdnWalls.forEach(wall => expect(wall.wallType).toBe('pt_wood_fdn'));

  // MAIN FL frames the shared 2x6; 2ND FL frames its own split.
  const shell = levelId => saved.walls.filter(wall =>
    wall.levelId === levelId && (wall.view || 'plan') === 'plan' && !/^(insul|concrete|icf|pt_)/.test(wall.wallType));
  expect(shell(3).length).toBeGreaterThan(0);
  expect(new Set(shell(3).map(w => w.wallType))).toEqual(new Set(['stud_2x6']));
  expect(shell(5).length).toBeGreaterThan(0);
  expect(new Set(shell(5).map(w => w.wallType))).toEqual(new Set(['stud_2x4']));
});
