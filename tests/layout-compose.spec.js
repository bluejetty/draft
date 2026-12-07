// The default sheet set (board #168): a successful BUILD HOUSE raises
// layout.auto, and LAYOUT answers the flag by dealing every plan with walls,
// every drawn section, and the four standard elevations onto sheets — each at
// the largest drafting scale that fits, E1+E2 on one page and E3+E4 on the
// next. Any hand on the sheets takes the flag off; a drawing arranged by hand
// loads exactly as saved.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const PW = 17;
const PH = 11;
const FIT_MARGIN = 60;
// The architect's rungs, and the engineer's the SITE PLAN walks instead
// (Movie, 16 Oct: "when the lots are larger i may have problems").
const SCALE_LADDER = [1 / 16, 3 / 32, 1 / 8, 3 / 16, 1 / 4, 3 / 8, 1 / 2, 3 / 4, 1,
  1 / 10, 1 / 20, 1 / 30, 1 / 40, 1 / 50, 1 / 60, 1 / 80, 1 / 100, 1 / 200, 1 / 300, 1 / 400, 1 / 500];

const point = (x, z) => ({ x, y: 0, z });

// A saved drawing the way the bone leaves one: a 36' x 26' main floor over a
// foundation, an all-covering gable roof, one drawn section, and the flag up.
function boneDrawing({ auto = true, layout = undefined } = {}) {
  const wall = (id, levelId, view, sx, sz, ex, ez, top) => ({
    id, start: point(sx, sz), end: point(ex, ez), levelId, view,
    wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6',
    baseHeight: 0, topHeight: top, refLine: 'left',
  });
  const ring = (idBase, levelId, view, top) => [
    wall(idBase + 1, levelId, view, 0, 0, 36, 0, top),
    wall(idBase + 2, levelId, view, 36, 0, 36, 26, top),
    wall(idBase + 3, levelId, view, 36, 26, 0, 26, top),
    wall(idBase + 4, levelId, view, 0, 26, 0, 0, top),
  ];
  return {
    version: 1,
    levels: [
      { id: 8, name: 'SITE', elev: 0 },
      { id: 7, name: 'ROOF', elev: 9 },
      { id: 3, name: 'MAIN FL', elev: 0 },
      { id: 1, name: 'FOUNDATION', elev: -9 },
    ],
    walls: [...ring(0, 3, 'plan', 8.09), ...ring(10, 1, 'foundation', 8)],
    roofs: [{
      id: 1, levelId: 7, pitch: 4, overhang: 1.5,
      points: [
        { x: -1.5, z: -1.5 }, { x: 37.5, z: -1.5 },
        { x: 37.5, z: 27.5 }, { x: -1.5, z: 27.5 },
      ],
      edges: ['eave', 'gable', 'eave', 'gable'],
    }],
    cuts: [{
      id: 1, name: 'S1', elev: 0, levelId: 3,
      startPt: { x: 18, z: -4 }, endPt: { x: 18, z: 30 },
      dirVec: { x: 1, z: 0 },
    }],
    fenestrations: [
      { id: 1, levelId: 3, wallId: 1, type: 'door', offset: 6, width: 3 },
    ],
    layout: layout !== undefined ? layout : { auto },
  };
}

async function openLayout(page, drawing) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('draft-test-storage-cleared')) return;
    sessionStorage.setItem('draft-test-storage-cleared', '1');
    indexedDB.deleteDatabase('pdf-img-mgr-shared');
    localStorage.clear();
  });
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.evaluate(async ({ bucket, saved }) => {
    const file = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(file, bucket);
  }, { bucket: BUCKET, saved: drawing });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
}

// The composer persists from inside the load callback; reads wait for its
// write to land instead of racing it.
async function waitForCompose(page) {
  await page.waitForFunction(() => Number(document.body.dataset.layoutSaveSeq || 0) > 0
    && document.body.dataset.layoutSaveDirty !== '1');
}

async function savedLayout(page) {
  return page.evaluate(async bucket => {
    const file = await window.SharedFileStore.loadSharedFile(bucket);
    return file ? JSON.parse(await file.text()).layout : null;
  }, BUCKET);
}

async function sheetMetrics(page) {
  const box = await page.locator('[data-layout-canvas]').boundingBox();
  const zoom = Math.min((box.width - FIT_MARGIN * 2) / PW, (box.height - FIT_MARGIN * 2) / PH);
  return { box, zoom, panX: (box.width - PW * zoom) / 2, panY: (box.height - PH * zoom) / 2 };
}

async function inkAround(page, xIn, yIn, radiusIn) {
  const m = await sheetMetrics(page);
  return page.evaluate(({ cx, cy, r }) => {
    const canvas = document.querySelector('[data-layout-canvas]');
    const data = canvas.getContext('2d').getImageData(
      Math.round(cx - r), Math.round(cy - r), Math.round(r * 2), Math.round(r * 2),
    ).data;
    let ink = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < 240 || data[i + 1] < 240 || data[i + 2] < 240) ink += 1;
    }
    return ink;
  }, { cx: m.panX + xIn * m.zoom, cy: m.panY + yIn * m.zoom, r: radiusIn * m.zoom });
}

test('the flag deals plans, the section, and E1-E4 onto sheets', async ({ page }) => {
  await openLayout(page, boneDrawing());
  await waitForCompose(page);
  const layout = await savedLayout(page);

  // The flag survives the compose: the sheets stay the composer's.
  expect(layout.auto).toBe(true);

  // Every plan with walls, the roof plan, the drawn section, and all four
  // elevations.
  const kinds = kind => layout.viewports.filter(viewport => viewport.kind === kind);
  expect(kinds('plan').map(viewport => viewport.levelId).sort()).toEqual([1, 3, 7]);
  expect(kinds('section').map(viewport => viewport.cutId)).toEqual([1]);
  expect(kinds('elevation').map(viewport => viewport.elevId).sort())
    .toEqual(['E1', 'E2', 'E3', 'E4']);

  // Every scale comes off the drafting ladder, and every centre is on paper.
  layout.viewports.forEach(viewport => {
    expect(SCALE_LADDER.some(pif => Math.abs(pif - viewport.pif) < 1e-9)).toBe(true);
    expect(viewport.sheet).toBeGreaterThanOrEqual(1);
    expect(viewport.xIn).toBeGreaterThan(0);
    expect(viewport.xIn).toBeLessThan(PW);
    expect(viewport.yIn).toBeGreaterThan(0);
    expect(viewport.yIn).toBeLessThan(PH);
  });

  // E1+E2 share a page, E3+E4 the next — never four-up by default.
  const elev = id => kinds('elevation').find(viewport => viewport.elevId === id);
  expect(elev('E1').sheet).toBe(elev('E2').sheet);
  expect(elev('E3').sheet).toBe(elev('E4').sheet);
  expect(elev('E3').sheet).toBe(elev('E1').sheet + 1);
  // A pair prints at one honest scale.
  expect(elev('E1').pif).toBe(elev('E2').pif);
  expect(elev('E3').pif).toBe(elev('E4').pif);

  // Movie's set order (1 Oct): SITE PLAN is sheet 1 and has no painter yet,
  // so the ELEVATIONS are the first ink, on sheet 2; the plans and sections
  // follow them.
  const elevSheets = kinds('elevation').map(viewport => viewport.sheet);
  [...kinds('plan'), ...kinds('section')].forEach(viewport => {
    expect(viewport.sheet).toBeGreaterThan(Math.max(...elevSheets));
  });
  expect(Math.min(...elevSheets)).toBe(2);
  expect(layout.sheets[0].title).toBe('SITE PLAN');
  expect(layout.viewports.some(viewport => viewport.sheet === 1)).toBe(false);
});

test('the dealt sheets carry real ink: plan, section, and elevation pages', async ({ page }) => {
  await openLayout(page, boneDrawing());
  await waitForCompose(page);
  const layout = await savedLayout(page);
  const byKind = kind => layout.viewports.find(viewport => viewport.kind === kind);
  for (const viewport of [byKind('plan'), byKind('section'), byKind('elevation')]) {
    await page.locator(`[data-layout-sheet="${viewport.sheet}"]`).click();
    await page.waitForTimeout(200);
    expect(await inkAround(page, viewport.xIn, viewport.yIn, 3.5)).toBeGreaterThan(50);
  }
});

// THE ROOF PLAN SHEET DRAWS (Movie, 6 Oct: "yes lets do the roof plan
// sheet"). It was dealt by name and left blank: layout-plan.js drew a level
// only through its walls, and the roof level has none. Its viewport is the
// roof level, and it carries ink -- the roofs and the wall tops under them.
test('the ROOF PLAN sheet carries the roof level, in ink', async ({ page }) => {
  await openLayout(page, boneDrawing());
  await waitForCompose(page);
  const layout = await savedLayout(page);
  const roof = layout.viewports.find(viewport => viewport.kind === 'plan' && viewport.levelId === 7);
  expect(roof, 'a roof-level viewport').toBeTruthy();
  expect(layout.sheets[roof.sheet - 1].title).toBe('ROOF PLAN');
  await page.locator(`[data-layout-sheet="${roof.sheet}"]`).click();
  await page.waitForTimeout(200);
  expect(await inkAround(page, roof.xIn, roof.yIn, 3.5)).toBeGreaterThan(50);
});

test('a manual touch takes the sheets over, and a reload leaves them alone', async ({ page }) => {
  await openLayout(page, boneDrawing());
  await waitForCompose(page);
  const dealt = await savedLayout(page);
  // The first sheet with ink on it -- SITE PLAN, sheet 1, has none yet.
  const target = dealt.viewports.find(viewport => viewport.sheet === 2);
  await page.locator('[data-layout-sheet="2"]').click();

  // Drag that sheet's viewport a little: the flag comes off.
  const m = await sheetMetrics(page);
  const from = {
    x: m.box.x + m.panX + target.xIn * m.zoom,
    y: m.box.y + m.panY + target.yIn * m.zoom,
  };
  const seq = await page.evaluate(() => Number(document.body.dataset.layoutSaveSeq || 0));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + m.zoom, from.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(
    prev => Number(document.body.dataset.layoutSaveSeq || 0) > prev, seq);
  const touched = await savedLayout(page);
  expect(touched.auto).toBe(false);

  // A fresh visit composes nothing: the moved sheet set loads exactly as saved.
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.waitForTimeout(400);
  expect(await savedLayout(page)).toEqual(touched);
});

test('a drawing arranged by hand loads exactly as saved', async ({ page }) => {
  const manual = {
    paperKey: '11x17',
    orientation: 'landscape',
    viewports: [{ id: 1, kind: 'plan', levelId: 3, pif: 0.25, xIn: 8, yIn: 5, sheet: 1 }],
    nextViewportId: 2,
  };
  await openLayout(page, boneDrawing({ layout: manual }));
  await page.waitForTimeout(400);
  const layout = await savedLayout(page);
  expect(layout.viewports).toHaveLength(1);
  expect(layout.viewports[0]).toMatchObject({ kind: 'plan', levelId: 3, xIn: 8, yIn: 5 });
  expect(layout.auto ?? false).toBe(false);
});

test('BUILD HOUSE raises the flag, and LAYOUT answers it with the full set', async ({ page }) => {
  await h.openModel(page);
  await h.selectTool(page, 'Outline');
  await h.clickWorld(page, -8, -6);
  await h.clickWorld(page, 8, -6);
  await h.clickWorld(page, 8, 6);
  await h.clickWorld(page, -8, 6);
  await page.keyboard.press('Enter');
  await h.waitForSaved(page);
  await page.getByRole('button', { name: 'BUILD HOUSE' }).click();
  await page.waitForTimeout(300);
  await h.waitForSaved(page);

  // The flag rides the same save as the build.
  expect((await h.savedDrawing(page)).layout.auto).toBe(true);

  // LAYOUT reads the flag and deals the set: plans for every built level,
  // the roof plan, and the four standard elevations.
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await waitForCompose(page);
  const layout = await savedLayout(page);
  const kinds = kind => layout.viewports.filter(viewport => viewport.kind === kind);
  // The walls plans, the ROOF plan, and the SITE plan (level 8), plus the
  // floor layouts of both storeys (Movie, 8 Oct).
  //
  // LEVEL 8 JOINED THE SET ON 14 OCT, when the SITE PLAN sheet learned to
  // carry a view. Movie: "i tried to do the site plan in the layout area - it
  // should pop up a viewport with the new site plan, (nothing happens)". The
  // sheet had always been dealt by name and always been empty; it draws the
  // lot, the building's footprint and the eave line now, so it is dealt a
  // viewport like every other sheet with something on it. Here there is no
  // lot yet -- it is the FOOTPRINT of the house just built that puts it on
  // the sheet.
  expect(kinds('plan').filter(viewport => viewport.view !== 'floor')
    .map(viewport => viewport.levelId).sort()).toEqual([1, 3, 5, 7, 8]);
  expect(kinds('plan').filter(viewport => viewport.view === 'floor')
    .map(viewport => viewport.levelId).sort()).toEqual([3, 5]);
  expect(kinds('elevation').map(viewport => viewport.elevId).sort())
    .toEqual(['E1', 'E2', 'E3', 'E4']);
});

// ── Movie's set order (board NEW-2 part 2) ──────────────────────────────
// A level is not one drawing. A plan viewport now carries WHICH drawing of
// the level it is, so FOUNDATION and the basement plan are two sheets off
// one level, and the set comes out in the order a permit set reads.

function twoStorey() {
  const d = boneDrawing();
  d.levels = [
    { id: 8, name: 'SITE', elev: 0 },
    { id: 7, name: 'ROOF', elev: 18 },
    { id: 5, name: '2ND FL', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -9 },
  ];
  const wall = (id, levelId, view, sx, sz, ex, ez, top) => ({
    id, start: point(sx, sz), end: point(ex, ez), levelId, view,
    wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6',
    baseHeight: 0, topHeight: top, refLine: 'left',
  });
  const ring = (b, lvl, view, top) => [
    wall(b + 1, lvl, view, 0, 0, 36, 0, top), wall(b + 2, lvl, view, 36, 0, 36, 26, top),
    wall(b + 3, lvl, view, 36, 26, 0, 26, top), wall(b + 4, lvl, view, 0, 26, 0, 0, top),
  ];
  // Level 1 carries BOTH: basement walls and the concrete under them.
  d.walls = [
    ...ring(0, 3, 'plan', 8.09), ...ring(20, 5, 'plan', 8.09),
    ...ring(10, 1, 'foundation', 8), ...ring(30, 1, 'plan', 8),
  ];
  return d;
}

const sheetOf = (layout, match) => {
  const vp = layout.viewports.find(match);
  return vp ? vp.sheet : null;
};

test("the set deals in Movie's order, under his names", async ({ page }) => {
  await openLayout(page, twoStorey());
  await waitForCompose(page);
  const layout = await savedLayout(page);

  const e1 = sheetOf(layout, v => v.elevId === 'E1');
  const e3 = sheetOf(layout, v => v.elevId === 'E3');
  const second = sheetOf(layout, v => v.kind === 'plan' && v.levelId === 5 && v.view === 'plan');
  const main = sheetOf(layout, v => v.kind === 'plan' && v.levelId === 3 && v.view === 'plan');
  const fdn = sheetOf(layout, v => v.kind === 'plan' && v.levelId === 1 && v.view === 'foundation');
  const sect = sheetOf(layout, v => v.kind === 'section');
  const bsmt = sheetOf(layout, v => v.kind === 'plan' && v.levelId === 1 && v.view === 'plan');

  // Movie, 1 Oct: SITE PLAN, ELEVATIONS (as many as needed), ROOF PLAN,
  // 2ND FL PLAN, 2ND FLOOR, MAIN FL PLAN, MAIN FLOOR, FOUNDATION, SECTIONS,
  // ELECTRIC PLAN. The sheets with no painter yet are dealt by name with
  // nothing on them; the basement plan goes after the sections, just before
  // ELECTRIC.
  //
  // AND SINCE 9 NOV (jb: "window and door schedules ... in the base set")
  // the SCHEDULES follow the basement -- tests/schedules-wall-section.spec.js
  // holds what is on them. The WALL SECTION sheet PROJECT's numbers drew
  // after the sections is gone (jb, 28 Nov 2026).
  expect(layout.sheets.map(sheet => sheet.title)).toEqual([
    'SITE PLAN', 'ELEVATIONS', 'ELEVATIONS', 'ROOF PLAN',
    '2ND FL PLAN', '2ND FLOOR', 'MAIN FL PLAN', 'MAIN FLOOR',
    'FOUNDATION', 'SECTIONS', 'BASEMENT PLAN', 'SCHEDULES',
  ]);
  expect(e1).toBe(2);
  expect(e3).toBe(3);
  expect(second).toBe(5);
  expect(main).toBe(7);
  expect(fdn).toBe(9);
  expect(sect).toBe(10);
  expect(bsmt).toBe(11);
  // THE ROOF PLAN carries the roof level (Movie, 6 Oct: "yes lets do the
  // roof plan sheet").
  expect(sheetOf(layout, v => v.kind === 'plan' && v.levelId === 7)).toBe(4);
  // The named sheets with no painter carry nothing.
  [1, 6, 8].forEach(sheet =>
    expect(layout.viewports.some(v => v.sheet === sheet), `sheet ${sheet}`).toBe(false));
});

// THE FLOOR LAYOUT SHEETS (Movie, 8 Oct): MAIN FLOOR and 2ND FLOOR carry
// their storey's FLOOR view once it has a deck to draw.
test('MAIN FLOOR and 2ND FLOOR carry each storey\'s floor layout', async ({ page }) => {
  const d = twoStorey();
  const deck = (id, levelId) => ({ id, levelId, view: 'floor', structure: 'framed', layer: 'A-FL',
    points: [point(-10, -8), point(10, -8), point(10, 8), point(-10, 8)].map(p => ({ x: p.x, z: p.z })) });
  d.floors = [...(d.floors || []).filter(f => f.view !== 'floor'), deck('deck-3', 3), deck('deck-5', 5)];
  await openLayout(page, d);
  await waitForCompose(page);
  const layout = await savedLayout(page);
  const titled = title => layout.sheets.findIndex(sheet => sheet.title === title) + 1;
  const on = sheet => layout.viewports.filter(v => v.sheet === sheet);
  expect(on(titled('MAIN FLOOR')).map(v => [v.levelId, v.view])).toEqual([[3, 'floor']]);
  expect(on(titled('2ND FLOOR')).map(v => [v.levelId, v.view])).toEqual([[5, 'floor']]);
});

test('FOUNDATION and the basement plan are two sheets off one level', async ({ page }) => {
  await openLayout(page, twoStorey());
  await waitForCompose(page);
  const layout = await savedLayout(page);
  const onLevel1 = layout.viewports.filter(v => v.kind === 'plan' && v.levelId === 1);
  // Two viewports, same level, different drawings of it -- and each names
  // which. Before this board a plan viewport was only a level, so level 1
  // dealt once and drew basement walls and concrete on top of each other.
  expect(onLevel1.length).toBe(2);
  expect(onLevel1.map(v => v.view).sort()).toEqual(['foundation', 'plan']);
  expect(new Set(onLevel1.map(v => v.sheet)).size).toBe(2);
});

// AND THEY ARE TWO DIFFERENT DRAWINGS, which is a separate claim from two
// different seats and the one that was false. The test above passed
// throughout: the composer dealt the sheets correctly the whole time, and the
// PAINTER drew every view on the level onto both of them -- the concrete and
// the basement walls stacked on each other, twice, both titled FOUNDATION
// PLAN. That is the stacking this board was opened to end.
//
// THREE THINGS WERE MISSING and every one of them was invisible from here:
// LAYOUT never passed the viewport's view to drawPlan, layout-plan.js's
// planWalls filtered on the view and then dropped the field plan-composition
// filters on a second time, and format.layout threw the view away on load so
// it would not have survived a reload anyway. Found by opening a saved sheet
// set for the first time (proto/layout-record-harness.js) and then LOOKING at
// the two sheets.
//
// ── IT ASKS WHERE THE WALLS ARE, and two earlier versions did not ──────
// The first weighed each sheet's whole ink and asked for two different
// numbers, and proto/layout-record-spec-mutants.js walked its own mutation
// through it: with the view unpassed both sheets draw both rings, which IS
// the defect -- but the CAPTION under each drawing still reads FOUNDATION
// PLAN on one and BASEMENT PLAN on the other, because the title comes off the
// record and the record was right all along. Two identical pictures with
// different words under them weigh different amounts. Same trap as the sheet
// numeral one file over, one layer down.
//
// The second probed the concrete wall itself and read the VIEWPORT FRAME:
// VIEW_ALLOWANCE_FT is zero, so the frame is drawn flush with the outermost
// geometry and sits exactly where the outer wall is, on every sheet. A probe
// there answers the same on both whatever is drawn.
//
// SO IT MEASURES INSIDE THE VIEWPORT RECTANGLE, which excludes the caption
// and the titleblock and leaves only the drawing, and it probes the basement
// wall line -- set 4 ft in from the concrete, a clear inch apart on paper at
// 1/4" -- where no frame can reach.
function insetBasement() {
  const d = twoStorey();
  const wall = (id, sx, sz, ex, ez) => ({
    id, start: point(sx, sz), end: point(ex, ez), levelId: 1, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left',
  });
  // Level 1 keeps its 36 x 26 concrete; the basement walls stand 4 ft inside.
  d.walls = d.walls.filter(w => !(w.levelId === 1 && w.view === 'plan'));
  d.walls.push(wall(30, 4, 4, 32, 4), wall(31, 32, 4, 32, 22),
    wall(32, 32, 22, 4, 22), wall(33, 4, 22, 4, 4));
  return d;
}

// Both level-1 viewports frame the WHOLE level -- the plan bounds are the
// concrete's 0..36 x 0..26 whichever view is shown -- so one paper mapping
// serves both sheets and the rectangle is the bounds at the viewport's scale.
const HOUSE = { wFt: 36, hFt: 26, cx: 18, cz: 13 };

test('and the two sheets are two different drawings, not one drawn twice',
  async ({ page }) => {
    await openLayout(page, insetBasement());
    await waitForCompose(page);
    const layout = await savedLayout(page);
    const on = view => layout.viewports.find(
      v => v.kind === 'plan' && v.levelId === 1 && v.view === view);
    const fdn = on('foundation');
    const bsmt = on('plan');
    expect(fdn && bsmt, 'the set no longer deals two sheets off level 1').toBeTruthy();

    const show = async viewport =>
      page.locator(`[data-layout-sheet="${viewport.sheet}"]`).click();
    const drawingInk = async viewport => {
      await show(viewport);
      const m = await sheetMetrics(page);
      const wIn = HOUSE.wFt * viewport.pif;
      const hIn = HOUSE.hFt * viewport.pif;
      return page.evaluate(({ x, y, w, h }) => {
        const canvas = document.querySelector('[data-layout-canvas]');
        const data = canvas.getContext('2d').getImageData(
          Math.round(x), Math.round(y), Math.round(w), Math.round(h)).data;
        let ink = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] < 240 || data[i + 1] < 240 || data[i + 2] < 240) ink += 1;
        }
        return ink;
      }, {
        x: m.panX + (viewport.xIn - wIn / 2) * m.zoom,
        y: m.panY + (viewport.yIn - hIn / 2) * m.zoom,
        w: wIn * m.zoom, h: hIn * m.zoom,
      });
    };
    // A wall at model x sits at xIn + (x - cx) * pif on either sheet.
    const atBasementWall = async viewport => {
      await show(viewport);
      return inkAround(page,
        viewport.xIn + (4 - HOUSE.cx) * viewport.pif, viewport.yIn, 0.2);
    };

    const concrete = await drawingInk(fdn);
    const basement = await drawingInk(bsmt);
    // Both drew something. A fix that empties one sheet is not a fix, and that
    // is the shape the first attempt took: passing the view through a filter
    // that had already run left the FOUNDATION sheet blank.
    expect(concrete, 'the FOUNDATION sheet drew nothing').toBeGreaterThan(200);
    expect(basement, 'the basement sheet drew nothing').toBeGreaterThan(200);
    // And they are not the same picture. Before the fix both sheets drew both
    // rings and these two numbers were equal.
    expect(concrete, 'both level-1 sheets drew the same thing').not.toBe(basement);
    // Said plainly, where no frame and no caption can answer for the drawing:
    // the basement's walls are on the basement sheet and nowhere else.
    expect(await atBasementWall(bsmt), 'the basement sheet drew no walls')
      .toBeGreaterThan(20);
    expect(await atBasementWall(fdn),
      'the FOUNDATION sheet is drawing the basement walls on top of the concrete')
      .toBeLessThan(5);
  });

test('a bungalow deals the same order minus the 2ND FL sheet', async ({ page }) => {
  const d = twoStorey();
  d.levels = d.levels.filter(l => l.id !== 5);
  d.walls = d.walls.filter(w => w.levelId !== 5);
  await openLayout(page, d);
  await waitForCompose(page);
  const layout = await savedLayout(page);
  // No 2ND FL walls, so neither 2ND FL sheet: that pair is not waiting on a
  // painter, it is not part of this house.
  expect(layout.viewports.some(v => v.levelId === 5)).toBe(false);
  expect(layout.sheets.map(sheet => sheet.title)).not.toContain('2ND FL PLAN');
  expect(layout.sheets.map(sheet => sheet.title)).not.toContain('2ND FLOOR');
  expect(sheetOf(layout, v => v.elevId === 'E1')).toBe(2);
  expect(sheetOf(layout, v => v.kind === 'plan' && v.levelId === 3)).toBe(5);
});

test('a level with nothing on a view deals no sheet for it', async ({ page }) => {
  // boneDrawing's level 1 carries concrete only -- no basement walls -- so
  // FOUNDATION deals and the basement plan does not.
  await openLayout(page, boneDrawing());
  await waitForCompose(page);
  const layout = await savedLayout(page);
  const onLevel1 = layout.viewports.filter(v => v.kind === 'plan' && v.levelId === 1);
  expect(onLevel1.length).toBe(1);
  expect(onLevel1[0].view).toBe('foundation');
});

// ── AND A VERB TO ASK FOR IT ────────────────────────────────────────────────
//
// Every test above drives the composer through `layout.auto`, and that flag
// has exactly one writer: a successful BUILD HOUSE. So the set could be dealt
// in one circumstance -- a fresh bone press -- and in no other. A drawing that
// arrived any other way, or one whose flag a manual touch took off (the test
// above pins that it does), could never get a dealt set again.
//
// Movie, 21 Sep, on an empty sheet with a drawing loaded: *"the layouts aren't
// autogenerating views, i thought you already did that"*. His own file carries
// NO `layout` key at all, so `auto` read false and the composer never ran --
// and nothing on the page would run it.
//
// THESE SPECS ARE ABOUT THE VERB, not the composition. What gets dealt, in
// what order, at what scale, onto which sheets, is already covered above and
// none of that changed; what is new is that a drafter can ask.
//
// AND SINCE 17 OCT A BLANK SHEET OVER A HOUSE NEEDS NO ASKING: it is dealt on
// entry (Movie: "if its blank and there is a house in the model space, make a
// DEAL" -- layout-deal-on-entry.spec.js). So the verb's own ground is a sheet
// with something already on it: here, one viewport placed by hand.
async function openBare(page, drawing) {
  await openLayout(page, drawing);
  // A hand on the sheet is left as saved on load, so nothing to wait for --
  // and asserting that is the precondition these specs stand on.
  await expect(page.locator('[data-layout-sheet]')).toHaveCount(1);
}

// A drawing with no layout key at all, which is the shape Movie's was in.
function handDrawing() {
  const d = boneDrawing({ auto: false });
  delete d.layout;
  return d;
}

// The same drawing with one viewport a drafter placed, and the flag off.
function handArranged() {
  const d = handDrawing();
  d.layout = {
    auto: false, nextViewportId: 2, sheets: [{ title: '' }],
    viewports: [{ id: 1, kind: 'elevation', elevId: 'E1', pif: 0.25, xIn: 8.5, yIn: 5.5, sheet: 1 }],
  };
  return d;
}

// DEAL SHEETS IS GONE ONCE ANYTHING IS ON THE SHEETS (Movie, 26 Oct: "if
// they accidentally or misunderstand what RE-DEAL means it will delete all
// their work placing the viewports" -- "Hide the button: it goes away after
// the first deal, and you add new views by hand with + ADD VIEWPORT"). The
// viewports already redraw from the MODEL's latest save, so nothing needs
// dealing again; take every viewport off and the button is back.
test('a sheet with a viewport on it offers no DEAL; with the last one deleted it is back and deals the set without asking',
  async ({ page }) => {
    await openBare(page, handArranged());
    expect((await savedLayout(page)).auto).toBe(false);
    const btn = page.locator('[data-layout-deal-sheets]');
    await expect(btn).toBeHidden();

    // The verb itself refuses over a sheet with a viewport on it.
    const seq0 = await page.evaluate(() => Number(document.body.dataset.layoutSaveSeq || 0));
    await page.evaluate(() => page._dealSheets());
    await page.waitForTimeout(300);
    expect((await savedLayout(page)).viewports.map(v => v.id), 'nothing dealt over it').toEqual([1]);
    expect(await page.evaluate(() => Number(document.body.dataset.layoutSaveSeq || 0))).toBe(seq0);

    // The one viewport deleted: the sheets are empty and DEAL SHEETS is back.
    await page.evaluate(() => new Promise(done => page.setState({ selectedViewportId: 1 }, done)));
    await page.keyboard.press('Delete');
    await expect(btn).toBeVisible();
    await expect(btn).toBeEnabled();
    await expect(btn).toHaveText(/^Deal Sheets$/i);

    // No dialog handler: an unhandled dialog would hang, so a pass means none.
    await btn.click();
    await waitForCompose(page);
    const layout = await savedLayout(page);
    expect(layout.auto).toBe(true);
    // The SAME set the entry deal deals -- elevations paired, then a plan per
    // floor. Named by kind rather than counted.
    const bySheet = {};
    layout.viewports.forEach(v => {
      (bySheet[v.sheet || 1] = bySheet[v.sheet || 1] || []).push(v.kind);
    });
    expect(bySheet[2]).toEqual(['elevation', 'elevation']);
    expect(bySheet[3]).toEqual(['elevation', 'elevation']);
    expect(Object.keys(bySheet).length).toBeGreaterThan(2);
    await expect(btn, 'and gone again').toBeHidden();
  });

test('with no drawing there is nothing to deal, and the button says so by being dead',
  async ({ page }) => {
    await page.addInitScript(() => {
      indexedDB.deleteDatabase('pdf-img-mgr-shared');
      localStorage.clear();
    });
    await page.goto('/LAYOUT.html');
    await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
    // The note beside it already explains why; the button does not repeat it.
    await expect(page.locator('[data-layout-deal-sheets]')).toBeDisabled();
  });

// AND NO CONFIRM WHEN THERE IS NOTHING TO LOSE. A dialog over an empty sheet
// has one sensible answer, so asking is friction rather than safety -- and
// since 17 Oct the empty sheet over a house is dealt on entry, with no press
// at all. Proven with no dialog handler: an unhandled dialog would hang the
// wait, so a pass here means none was raised.
test('an empty sheet is dealt on entry without asking', async ({ page }) => {
  await openLayout(page, handDrawing());
  await waitForCompose(page);
  expect((await savedLayout(page)).auto).toBe(true);
});

// ── THE NAMED SET, KEPT ─────────────────────────────────────────────────────
//
// The set's names live in `layout.sheets`, and that key passes through
// MODEL's reader too -- a name this page wrote and the next MODEL save threw
// away would come back as a worked-out title, and a named EMPTY sheet would
// come back as no sheet at all.
test('the named sheets survive a reload, an undo and a hand on the set', async ({ page }) => {
  await openLayout(page, twoStorey());
  await waitForCompose(page);
  const dealt = await savedLayout(page);
  expect(dealt.sheets).toHaveLength(12);

  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await expect(page.locator('[data-layout-sheet]')).toHaveCount(12);
  expect((await savedLayout(page)).sheets).toEqual(dealt.sheets);

  // + SHEET makes a thirteenth that stays, and takes the set off the composer.
  const seq = await page.evaluate(() => Number(document.body.dataset.layoutSaveSeq || 0));
  await page.locator('[data-rail-add-page]').click();
  await page.waitForFunction(p => Number(document.body.dataset.layoutSaveSeq || 0) > p, seq);
  const added = await savedLayout(page);
  expect(added.sheets).toHaveLength(13);
  expect(added.auto).toBe(false);
  await expect(page.locator('[data-layout-sheet]')).toHaveCount(13);

  // Undo takes it back, and the page is not left on a sheet that is gone.
  await page.locator('[data-undo]').click();
  await expect(page.locator('[data-layout-sheet]')).toHaveCount(12);
  await expect(page.locator('[data-layout-sheet="12"]')).toHaveClass(/\bon\b/);
});

// ── THE PRESS A DRAFTER ACTUALLY REACHES FOR ───────────────────────────────
//
// Movie, 13 Oct, having nudged a viewport off where he wanted it: "i
// accidentally moved the viewport and then tried CNTL-Z to undo the move i
// just made, but didn't work, can we put the UNDO CNTL-Z function for this
// in LAYOUT view."
//
// THE UNDO WAS NOT MISSING — sixty steps of it, and two buttons on the strip.
// What was missing was the keyboard: _onKeyDown took Escape and Delete and
// never looked at a modifier, so the one press every drawing program answers
// did nothing at all on this page.
//
// DRIVEN BY KEY, NOT BY BUTTON, which is the whole point: the button was
// already green in the test above, and would have stayed green through this
// defect for as long as nobody tried the keyboard.
test('Ctrl+Z undoes on the sheet, and Ctrl+Shift+Z puts it back', async ({ page }) => {
  await openLayout(page, twoStorey());
  await waitForCompose(page);
  const before = (await savedLayout(page)).sheets.length;

  const seq = await page.evaluate(() => Number(document.body.dataset.layoutSaveSeq || 0));
  await page.locator('[data-rail-add-page]').click();
  await page.waitForFunction(p => Number(document.body.dataset.layoutSaveSeq || 0) > p, seq);
  await expect(page.locator('[data-layout-sheet]')).toHaveCount(before + 1);

  await page.keyboard.press('Control+z');
  await expect(page.locator('[data-layout-sheet]'),
    'Ctrl+Z did nothing: the history is there, the keyboard cannot reach it')
    .toHaveCount(before);

  await page.keyboard.press('Control+Shift+z');
  await expect(page.locator('[data-layout-sheet]'), 'and redo puts it back')
    .toHaveCount(before + 1);
  // THE WINDOWS SPELLING TOO, since that is the keyboard this is drawn on.
  await page.keyboard.press('Control+z');
  await expect(page.locator('[data-layout-sheet]')).toHaveCount(before);
  await page.keyboard.press('Control+y');
  await expect(page.locator('[data-layout-sheet]')).toHaveCount(before + 1);
});

// AND IT DOES NOT REACH INTO A FIELD BEING TYPED IN. This page has text
// boxes -- the file name, the sheet title -- and a Ctrl+Z inside one has to
// stay the browser's, undoing the typing. The handler has guarded that since
// it was written; what this pins is that the new block sits AFTER the guard
// and not before it, which is the one way this change could have broken
// something that worked.
//
// THE FIELD IS PUT THERE BY THE TEST, and deliberately: the real ones live
// inside dialogs that have to be opened first, and opening one would make
// this a test about that dialog. The guard reads `e.target instanceof
// HTMLInputElement`, so any input answers the same question, and the
// listener under test is the page's own.
test('Ctrl+Z typed in a text field is the field\'s, not the sheet\'s',
  async ({ page }) => {
    await openLayout(page, twoStorey());
    await waitForCompose(page);
    const seq = await page.evaluate(() => Number(document.body.dataset.layoutSaveSeq || 0));
    await page.locator('[data-rail-add-page]').click();
    await page.waitForFunction(p => Number(document.body.dataset.layoutSaveSeq || 0) > p, seq);
    const sheets = await page.locator('[data-layout-sheet]').count();

    await page.evaluate(() => {
      const field = document.createElement('input');
      field.id = 'probe-field';
      document.body.appendChild(field);
      field.focus();
    });
    await page.keyboard.press('Control+z');
    await expect(page.locator('[data-layout-sheet]'),
      'a Ctrl+Z meant for a text box undid the sheet behind it')
      .toHaveCount(sheets);

    // AND THE CONTROL: out of the field, the very same press undoes. Without
    // this the check above passes on a page where Ctrl+Z never works at all.
    await page.evaluate(() => {
      document.getElementById('probe-field').remove();
      document.body.focus();
    });
    await page.keyboard.press('Control+z');
    await expect(page.locator('[data-layout-sheet]')).toHaveCount(sheets - 1);
  });

// ── THE SHEET RAIL ──────────────────────────────────────────────────────────
//
// Movie, 1 Oct: the set down the right side as "a mini view layout of each",
// two columns, "small so we don't need to scroll".
for (const viewport of [{ width: 1366, height: 768 }, { width: 1024, height: 768 }]) {
  test(`the rail shows every sheet without a scroll at ${viewport.width}x${viewport.height}`,
    async ({ page }) => {
      await page.setViewportSize(viewport);
      await openLayout(page, twoStorey());
      await waitForCompose(page);
      const rail = page.locator('[data-sheet-rail]');
      const thumbs = rail.locator('[data-sheet-thumb]');
      await expect(thumbs).toHaveCount(12);
      await expect(thumbs.nth(0)).toHaveAttribute('title', '1 SITE PLAN');
      await expect(thumbs.nth(11)).toHaveAttribute('title', '12 SCHEDULES');

      const railBox = await rail.boundingBox();
      const canvasBox = await page.locator('[data-layout-canvas]').boundingBox();
      expect(railBox.x, 'the rail stands beside the sheet, not on it')
        .toBeGreaterThanOrEqual(canvasBox.x + canvasBox.width - 1);
      expect(await rail.evaluate(el => el.scrollHeight <= el.clientHeight),
        'the whole set fits without a scroll').toBe(true);
      // Two columns: the first two thumbnails share a row.
      const [a, b] = [await thumbs.nth(0).boundingBox(), await thumbs.nth(1).boundingBox()];
      expect(Math.abs(a.y - b.y)).toBeLessThan(2);
      expect(b.x).toBeGreaterThan(a.x);
    });
}

test('a thumbnail takes the desk to its sheet, and only a changed sheet repaints', async ({ page }) => {
  await openLayout(page, twoStorey());
  await waitForCompose(page);
  const thumbs = page.locator('[data-sheet-thumb]');
  await page.waitForFunction(() => Number(document.body.dataset.thumbPaints || 0) >= 11);

  await thumbs.nth(6).click();
  await expect(thumbs.nth(6)).toHaveClass(/\bon\b/);
  await expect(thumbs.nth(6)).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-layout-sheet="7"]')).toHaveClass(/\bon\b/);

  // Going to a sheet changes no sheet, so nothing repaints.
  await page.waitForTimeout(300);
  const before = await page.evaluate(() => Number(document.body.dataset.thumbPaints));
  await thumbs.nth(1).click();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => Number(document.body.dataset.thumbPaints))).toBe(before);
});

// ── THE SCALE OF A PLACED VIEWPORT (audit M3) ──────────────────────────────
//
// Ruled 1 Oct: "the user needs to be able to change the scale in case it
// isn't placed how they like it". A pick used to set the NEXT placement's
// scale and nothing else, while the readout reported it as if it had moved
// the viewport on the sheet.
test('picking a scale rescales the selected viewport, and undo puts it back', async ({ page }) => {
  await openLayout(page, twoStorey());
  await waitForCompose(page);
  const dealt = await savedLayout(page);
  const target = dealt.viewports.find(v => v.kind === 'plan' && v.levelId === 3);
  await page.locator(`[data-layout-sheet="${target.sheet}"]`).click();

  const m = await sheetMetrics(page);
  await page.mouse.click(m.box.x + m.panX + target.xIn * m.zoom, m.box.y + m.panY + target.yIn * m.zoom);
  await expect(page.locator('[data-delete-viewport]')).toBeVisible();

  const pick = SCALE_LADDER.find(pif => pif < target.pif);
  const label = await page.evaluate(pif => SCALES.find(s => s.pif === pif).label, pick);
  const seq = await page.evaluate(() => Number(document.body.dataset.layoutSaveSeq || 0));
  await page.locator('[data-scale-list] button', { hasText: label }).first().click();
  await page.waitForFunction(p => Number(document.body.dataset.layoutSaveSeq || 0) > p, seq);

  const after = await savedLayout(page);
  const moved = after.viewports.find(v => v.id === target.id);
  expect(moved.pif).toBe(pick);
  expect(moved.xIn).toBeCloseTo(target.xIn, 6);
  expect(moved.yIn).toBeCloseTo(target.yIn, 6);
  expect(after.auto).toBe(false);
  // Every other viewport is exactly as it was.
  expect(after.viewports.filter(v => v.id !== target.id))
    .toEqual(dealt.viewports.filter(v => v.id !== target.id));
  await expect(page.locator('[data-sheet-readout]')).toContainText(label);

  await page.locator('[data-undo]').click();
  await page.waitForTimeout(300);
  expect((await savedLayout(page)).viewports.find(v => v.id === target.id).pif).toBe(target.pif);
});

// ELECTRIC ONLY WHEN THERE IS ELECTRIC, and the drafter can take any sheet
// out (Movie, 1 Oct: "BASEMENT PLAN and ELECTRIC PLAN sometimes i don't
// include them").
test('ELECTRIC PLAN is dealt last when devices are placed, and REMOVE SHEET takes a sheet out',
  async ({ page }) => {
    const d = twoStorey();
    d.electricDevices = [{ id: 'e1', levelId: 3, kind: 'pot', at: { x: 2, y: 0, z: 2 } }];
    await openLayout(page, d);
    await waitForCompose(page);
    const dealt = await savedLayout(page);
    expect(dealt.sheets.map(sheet => sheet.title).slice(-3)).toEqual(['BASEMENT PLAN', 'SCHEDULES', 'ELECTRIC PLAN']);
    // ONE ELECTRIC PLAN A WIRED FLOOR (jb, 6 Dec 2026): the sheet carries the
    // main floor's ELECTRIC view -- walls, openings, fixtures and the marks.
    const electric = dealt.viewports.filter(v => v.sheet === dealt.sheets.length);
    expect(electric.map(v => [v.kind, v.levelId, v.view])).toEqual([['plan', 3, 'e-power']]);

    // Take out sheet 10, the section: its viewport goes, the basement moves up
    // to 10, and the numbers stay unbroken.
    const sectionSheet = dealt.viewports.find(v => v.kind === 'section').sheet;
    expect(sectionSheet).toBe(10);
    await page.locator('[data-layout-sheet="10"]').click();
    const seq = await page.evaluate(() => Number(document.body.dataset.layoutSaveSeq || 0));
    // From its X on the rail (the panel's REMOVE SHEET went with the SHEET
    // list, Movie 26 Oct); a sheet with a drawing on it asks first.
    page.once('dialog', d => d.accept());
    await page.locator('[data-sheet-thumb="10"] [data-remove-sheet-at]').click();
    await page.waitForFunction(p => Number(document.body.dataset.layoutSaveSeq || 0) > p, seq);
    const after = await savedLayout(page);
    expect(after.sheets.map(sheet => sheet.title).slice(-4)).toEqual(['FOUNDATION', 'BASEMENT PLAN', 'SCHEDULES', 'ELECTRIC PLAN']);
    expect(after.viewports.some(v => v.kind === 'section')).toBe(false);
    expect(after.viewports.find(v => v.kind === 'plan' && v.levelId === 1 && v.view === 'plan').sheet).toBe(10);
    expect(after.auto).toBe(false);
    await expect(page.locator('[data-sheet-thumb]')).toHaveCount(12);
    expect(after.viewports.filter(v => v.sheet === 12).map(v => v.levelId)).toEqual([3]);

    // Undo puts it back where it was.
    await page.locator('[data-undo]').click();
    await page.waitForTimeout(300);
    expect((await savedLayout(page)).sheets).toEqual(dealt.sheets);
  });

// ── ELEVATIONS AND SECTIONS IN BIG WINDOWS (Movie, 12 Oct) ─────────────────
// "showing the title centered below and extra space on the sides and top and
// bottom if the scale allows it", and "allow up to 3/4 of foundation dotted
// lines to be removed if necessary for scale" -- an elevation only: "on
// section the underground lines will be needed".
test('elevations and sections are dealt in windows that fill the sheet, drawing centred', async ({ page }) => {
  await openLayout(page, boneDrawing());
  await waitForCompose(page);
  const layout = await savedLayout(page);
  const cuts = layout.viewports.filter(v => v.kind === 'elevation' || v.kind === 'section');
  expect(cuts.length).toBe(5);
  cuts.forEach(viewport => {
    const c = viewport.crop;
    expect(c, `${viewport.kind} ${viewport.elevId || viewport.cutId} has a window`).toBeTruthy();
    // Grown out on every side, the same on the left as the right and the
    // same above as below: the drawing sits in the middle of its window.
    expect(c.l).toBeLessThan(0);
    expect(Math.abs(c.l - c.r)).toBeLessThan(1e-6);
    if (viewport.kind === 'section') {
      // A section is never cut, so it always sits in the middle.
      expect(c.t).toBeLessThanOrEqual(0);
      expect(Math.abs(c.t - c.b)).toBeLessThan(1e-6);
    } else {
      // An elevation is centred with air above and below, or won its scale
      // by cutting its buried foundation and keeps its top.
      const centred = c.t < 0 && Math.abs(c.t - c.b) < 1e-6;
      const cut = Math.abs(c.t) < 1e-6 && c.b > 0;
      expect(centred || cut, JSON.stringify(c)).toBe(true);
    }
  });
  // The pair on one sheet shares a scale and fills the paper top to bottom.
  const e1 = cuts.find(v => v.elevId === 'E1');
  const e2 = cuts.find(v => v.elevId === 'E2');
  expect(e1.pif).toBe(e2.pif);
  // Plans take the whole sheet as their window (Movie, 16 Oct: "the
  // viewport frame takes the largest area inside the border lines"): the
  // crop only ever GROWS the natural frame, never cuts into the drawing.
  layout.viewports.filter(v => v.kind === 'plan').forEach(v => {
    expect(v.crop).toBeTruthy();
    ['l', 'r', 't', 'b'].forEach(side => expect(v.crop[side]).toBeLessThanOrEqual(1e-9));
  });
});

test('a window gives up at most 3/4 of an elevation\'s buried foundation, and none of a section\'s', async ({ page }) => {
  await openLayout(page, boneDrawing());
  const got = await page.evaluate(() => {
    const region = { x: 0.5, y: 0.5, w: 14, h: 6 };
    const pif = 1 / 8;
    // Two 30 ft drawings at 1/8" are 3.75" each, 7.5" against 6" less two
    // captions and a gap: 2.15" short. Each may give up 3/4 of 12 ft buried.
    const elev = { kind: 'elevation', wFt: 60, hFt: 30, cropFt: 9 };
    const pair = windowsFor([elev, { ...elev }], pif, region);
    const roomy = windowsFor([{ ...elev, hFt: 10 }], pif, region);
    const section = windowsFor([{ kind: 'section', wFt: 60, hFt: 60, cropFt: 0 }], pif, region);
    return { pair: pair.map(w => w.crop), roomy: roomy[0].crop, section: section[0].crop };
  });
  got.pair.forEach(c => {
    expect(c.t).toBeCloseTo(0, 6);                 // the top of the drawing is kept
    expect(c.b).toBeGreaterThan(0);                 // the bottom is cut...
    expect(c.b).toBeLessThanOrEqual(9 / 8 + 1e-9);  // ...by no more than 3/4 of the buried part
  });
  expect(got.pair[0].b).toBeCloseTo(got.pair[1].b, 6);
  expect(got.roomy.b).toBeLessThan(0);              // room to spare: nothing cut, air below
  expect(got.section.b).toBeLessThanOrEqual(0);     // a section is never cut
});

