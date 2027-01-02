// THE PARITY TABLE, SETTLED BY DRIVING THE PAGE.
//
// Every `present` row in RD-DOCUMENTS/PARITY-model-html-vs-dc.md was read from
// source. Not one was driven. The document says so itself, and the row its
// author got wrong he got wrong by reading: he grepped MODEL.html for
// `activeLevelIdx` — the OLD page's name — found nothing, and reported level
// switching absent. It had been there the whole time.
//
// A grep answers "does this identifier appear". A drafter asks "can I do this".
//
// THE RULE THIS SPEC IS BUILT ON: a gesture counts as present only if its
// effect SURVIVES A RELOAD. Not that the canvas changed, not that a handler
// fired — placed, saved, reopened, still there. A page that paints what it
// cannot persist is the failure the Write Tier spent the week pulling out of
// this codebase, and a parity table that scored paint as presence would certify
// a page that loses a drafter's afternoon.
//
// Where a gesture has no persisted consequence — pan, zoom, Escape — the row
// says so and the visible state is asserted instead.
//
// NO PRODUCT FILE IS TOUCHED BY THIS WORK. Where the two pages disagree, this
// spec reports both and rules on neither.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const readout = page => page.locator('#readout');
const canvas = page => page.locator('#plan');

async function pxPerFt(page) {
  const text = await readout(page).textContent();
  const m = text.match(/scale ([\d.]+) px\/ft/);
  expect(m, 'the readout must print the scale this test measures from').not.toBeNull();
  return Number(m[1]);
}

// The bone house, then whatever this test needs done to the stored file, then
// MODEL.html opened on the result. Seeding through the store rather than
// through gestures is deliberate: the gesture is what is being measured, so it
// cannot also be the fixture.
async function seeded(page, mutate) {
  await h.openModel(page, { webgl: false, rails: false, entryCoach: true });
  await expect(page.locator('[data-entry-coach]')).toBeVisible({ timeout: 4000 });
  await page.locator('[data-first-bone-press]').click();
  await h.waitForSaved(page);

  if (mutate) {
    await page.evaluate(async ({ bucket, source }) => {
      const store = window.SharedFileStore;
      const at = await store.loadSharedFileAt(bucket);
      const drawing = JSON.parse(await at.file.text());
      // eslint-disable-next-line no-new-func
      new Function('drawing', source)(drawing);
      await store.saveSharedFile(
        new File([JSON.stringify(drawing)], 'd.json', { type: 'application/json' }),
        bucket, { ifRev: at.rev });
    }, { bucket: h.STORAGE_BUCKET, source: `(${mutate})(drawing)` });
  }

  await page.goto('/MODEL.html');
  await expect(readout(page)).toContainText('walls', { timeout: 6000 });
  return page;
}

// Centre of the canvas, in client pixels.
async function centre(page) {
  const box = await canvas(page).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// Draw one wall by arming DRAW and clicking two points. Returns the ids that
// were in the drawing before, so the caller can name which wall is new.
async function drawWall(page, from, to) {
  const c = await centre(page);
  await h.armWall(page);
  await page.mouse.click(c.x + from[0], c.y + from[1]);
  await page.mouse.click(c.x + to[0], c.y + to[1]);
  await h.disarmWall(page);   // so the next click selects
}

async function savedWalls(page) {
  return (await h.savedDrawing(page)).walls || [];
}

test.describe('MODEL.html gestures — parity by driving, not by reading', () => {

  // ── GROUP 2: rows already marked `present` ───────────────────────────────
  // Driven first. A false `present` does the most damage, because nobody
  // re-checks a row that already says yes.

  test('DRAW A WALL — the wall is in the file after a reload', async ({ page }) => {
    await seeded(page);
    const before = (await savedWalls(page)).length;

    await drawWall(page, [-60, -60], [60, -60]);
    await page.locator('#save').click();
    await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });

    // THE RULE. Not "the canvas changed" — reopened, still there.
    await page.reload();
    await expect(readout(page)).toContainText('walls', { timeout: 6000 });
    expect((await savedWalls(page)).length,
      'a wall drawn, saved and reopened must still be in the file')
      .toBe(before + 1);
  });

  test('UNDO — three gestures need three presses, counted not read',
    async ({ page }) => {
      await seeded(page);
      const before = (await savedWalls(page)).length;

      await drawWall(page, [-80, -80], [0, -80]);
      await drawWall(page, [0, -80], [80, -80]);
      await drawWall(page, [80, -80], [80, 0]);
      await page.locator('#save').click();
      await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
      expect((await savedWalls(page)).length,
        'three walls must really have been drawn before undo is measured')
        .toBe(before + 3);

      // THE TABLE SAYS "one press per gesture". That was read. This counts.
      await page.keyboard.press('Control+z');
      await page.locator('#save').click();
      await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
      const afterOne = (await savedWalls(page)).length;

      await page.keyboard.press('Control+z');
      await page.keyboard.press('Control+z');
      await page.locator('#save').click();
      await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
      const afterThree = (await savedWalls(page)).length;

      expect([afterOne - before, afterThree - before],
        'one press must take back exactly one wall, and three presses all three')
        .toEqual([2, 0]);
    });

  test('SELECT — what actually answers a click, wall against floor and dimension',
    async ({ page }) => {
      test.setTimeout(180_000);
      // ONE ITEM IN THE DRAWING, so the page fits to it and the canvas centre is
      // ON it. That removes the world-to-screen transform from the measurement
      // entirely: no arithmetic to get wrong, the click simply lands on the
      // thing.
      // ON THE LEVEL THE HOUSE IS ON, not levels[0]. The page shows one level
      // at a time and defaults to the main floor; a fixture parked on some
      // other level is painted nowhere, so the click lands on empty canvas and
      // the measurement reads "nothing selects" for every entity including the
      // one that works. That is the first answer this test gave.
      const only = kind => `drawing => {
        const levelId = (drawing.walls.find(w => w.view === 'plan') || drawing.walls[0]).levelId;
        drawing.walls = []; drawing.lines = []; drawing.floors = [];
        drawing.roofs = []; drawing.dimensions = []; drawing.outlines = [];
        drawing.beams = []; drawing.columns = []; drawing.groups = [];
        drawing.boneyardOutlines = []; drawing.levelLocks = [];
        if ('${kind}' === 'wall') drawing.walls = [{ id: 'only', levelId, view: 'plan',
          wallType: 'stud_2x6', start: { x: -10, z: 0, y: 0 }, end: { x: 10, z: 0, y: 0 },
          baseHeight: 0, topHeight: 8, refLine: 'left' }];
        if ('${kind}' === 'floor') drawing.floors = [{ id: 'only', levelId, view: 'floor',
          structure: 'floor', garage: false, slopeInPerFt: 0, thickness: 0.75,
          thickenedEdge: false, assembly: {},
          points: [{ x: -10, z: -10, y: 0 }, { x: 10, z: -10, y: 0 }, { x: 10, z: 10, y: 0 }, { x: -10, z: 10, y: 0 }] }];
        if ('${kind}' === 'dimension') drawing.dimensions = [{ id: 90001, levelId,
          view: 'plan', auto: false,
          start: { x: -10, z: 0, y: 0 }, end: { x: 10, z: 0, y: 0 } }];
      }`;

      const answers = {};
      for (const kind of ['wall', 'floor', 'dimension']) {
        // A FRESH CONTEXT PER FIXTURE. The bone press needs a first-ever open,
        // and openModel's storage clear is once per session — so a second
        // seeding in the same context finds no entry coach and no bone.
        const context = await page.context().browser().newContext();
        const arm = await context.newPage();
        await seeded(arm, only(kind));
        const plural = kind === 'dimension' ? 'dimensions' : `${kind}s`;
        const before = ((await h.savedDrawing(arm))[plural] || []).length;
        expect(before, `the ${kind} fixture must really hold one ${kind}`).toBe(1);

        // AND IT MUST BE ON SCREEN. The readout counts shown/total for the
        // active level AND layer view, so `1/1` is the fixture being painted
        // where the click is about to land. Without this the measurement is
        // satisfied by a blank canvas — which is how the first run of this test
        // reported that nothing selects, walls included.
        //
        // The layer view has to be driven, not assumed: a floor carries
        // view 'floor' and does not paint on the plan set at all, so the
        // picker is walked until the fixture appears. If no view shows it, that
        // is recorded rather than worked around.
        const label = kind === 'dimension' ? 'dims' : plural;
        const shown = async () => (await readout(arm).textContent()).includes(`${label} 1/1`);
        if (!(await shown())) {
          const levelId = await h.modelLevelId(arm);
          for (const view of await h.modelLayerIds(arm, levelId)) {
            await h.pickModelLayer(arm, levelId, view);
            if (await shown()) break;
          }
        }
        expect(await shown(),
          `the ${kind} must be painted somewhere on this page before a click on `
          + 'it can mean anything').toBe(true);

        const c = await centre(arm);
        await arm.mouse.click(c.x, c.y);
        await arm.keyboard.press('Delete');
        await arm.locator('#save').click();
        await expect(arm.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
        answers[kind] = ((await h.savedDrawing(arm))[plural] || []).length < before;
        await context.close();
      }

      // MEASURED, AND THE ROW FOLLOWS FROM IT. Delete is the observable: an
      // item that was selected goes, an item that was not stays. Reported as a
      // shape rather than three separate assertions so a failure prints the
      // whole answer at once.
      //
      // THE FLOOR ANSWERS NOW, and the row moved for a real reason rather
      // than a drifting fixture: DELETE used to be `delete-wall` and could
      // only take a wall, so a floor that WAS selected read as unselectable
      // through this measurement. The shell's one generic DELETE removes
      // whatever is selected, so the click a floor always answered finally
      // shows.
      //
      // THE DIMENSION ANSWERS NOW TOO (jb, 14 Dec 2026: dims fixed to the
      // print position). Its line used to be drawn 19 screen px off its
      // record, so a click on the record (the canvas centre here) found
      // nothing; MODEL now draws the line on the record like the sheet does,
      // so the click lands on the drawn line and picks it.
      expect(answers,
        'the parity row must say which entities answer a click, not "select"')
        .toEqual({ wall: true, floor: true, dimension: true });
    });

  test('SWITCH LEVEL and SWITCH LAYER VIEW — driven through the levels panel',
    async ({ page }) => {
      await seeded(page);
      const before = await readout(page).textContent();

      // THE TWO SELECTS ARE GONE with the chrome bar the shell replaced; the
      // panel's own rows are the way to change level and layer now, which is
      // what these helpers drive. The claim is unchanged -- the page must
      // follow the choice, and the choice must survive a reload.
      await h.openModelRail(page);
      const ids = await h.modelLevelList(page);
      expect(ids.length, 'the panel must offer more than one level')
        .toBeGreaterThan(1);

      const other = ids.find(level => !before.includes(level.name));
      await h.pickModelLevel(page, other.id);
      await expect(readout(page),
        'picking another level must change what the page says it is showing')
        .toContainText(other.name);

      // AND IT IS KEYED BY THE LEVEL, NOT BY AN INDEX — the row says `?level=`,
      // so a reload of the resulting URL must land on the same level.
      await page.reload();
      await expect(readout(page), 'the chosen level must survive a reload')
        .toContainText(other.name, { timeout: 6000 });

      // AND THE LAYER ROWS BELONG TO THE LEVEL. A level with no layer views
      // shows no rows rather than an empty list -- the same claim the hidden
      // picker carried, now made of the rows themselves.
      await h.openModelRail(page);
      const rows = await h.modelLayerIds(page, other.id);
      const lit = page.locator(`[data-layer^="${other.id}:"][data-active]`);
      expect(rows.length ? await lit.count() : 0,
        'a level that offers layer rows must show which one is live')
        .toBe(rows.length ? 1 : 0);
    });

  test('ESCAPE and FIT — no persisted consequence, so the visible state is the assertion',
    async ({ page }) => {
      await seeded(page);
      const walls = (await savedWalls(page)).length;

      // Arm DRAW, place one end, then Escape. The old page's Escape cancels the
      // gesture AND clears the selection while KEEPING the tool.
      const c = await centre(page);
      await h.armWall(page);
      await page.mouse.click(c.x - 40, c.y + 40);
      await page.keyboard.press('Escape');
      await page.mouse.click(c.x + 40, c.y + 40);   // would have closed the wall

      expect((await savedWalls(page)).length,
        'Escape must have cancelled the half-drawn wall, so the second click '
        + 'starts a new one rather than finishing the old').toBe(walls);

      await page.keyboard.press('0');
      await expect(readout(page), 'fit must leave the page painting the drawing')
        .toContainText('walls');
    });

  test('LAYER VIEW — the picker matches the level, and a visible one is never empty',
    async ({ page }) => {
      await seeded(page);

      // THIS TEST USED TO ASSERT THE PICKER HIDES ON ROOF AND SITE, and it
      // passed, and then #386 landed and it stopped being true — not because
      // the picker changed, but because those levels stopped being empty. The
      // cut-view seats put the four elevations (E1–E4) on EVERY level, so
      // ROOF and SITE now hold four views each and the picker legitimately
      // shows. Measured 12 Sep, after the rail:
      //
      //     SITE / ROOF        E1 · FRONT  E2 · LEFT  E3 · BACK  E4 · RIGHT
      //     MAIN FL / 2ND FL   + ELECTRIC, FLOOR PLAN (WALLS),
      //                          FLOOR LAYOUT (FLOOR), STAIR
      //     FOUNDATION         + ELECTRIC, BASEMENT (WALLS), FOUNDATION
      //
      // So the parity row's "hides itself on ROOF and SITE" is now a statement
      // about a page that no longer exists. Rather than delete the check or
      // freeze the old answer, it is rewritten to guard the two properties that
      // are still worth guarding and that no longer depend on which levels
      // happen to be bare:
      //
      //   1. A VISIBLE PICKER IS NEVER EMPTY. An empty visible picker and a
      //      hidden one read identically in prose and completely differently to
      //      a drafter.
      //   2. THE PICKER BELONGS TO THE LEVEL. A picker still holding the
      //      previous level's views would offer a layer set that does not
      //      exist on the level the drafter is on.
      //
      // AND THE PICKER ITSELF IS GONE — the shell took the chrome bar with it
      // and the panel's layer rows are what a drafter presses now. Both
      // properties survive the move word for word: a level either shows rows
      // or shows none, and the lit row belongs to the level being stood on.
      await h.openModelRail(page);
      const levels = (await h.modelLevelList(page))
        .map(level => ({ value: level.id, label: level.name }));
      expect(levels.length, 'the panel must offer levels to walk')
        .toBeGreaterThan(1);

      const seen = {};
      for (const level of levels) {
        await h.pickModelLevel(page, level.value);
        await expect(readout(page)).toContainText(level.label, { timeout: 6000 });
        await h.openModelRail(page);
        const options = await h.modelLayerIds(page, level.value);
        if (options.length) {
          const lit = await page.locator(`#view-rail .seat.active[data-seat^="${level.value}:"]`)
            .evaluateAll(nodes => nodes.map(n => n.dataset.seat.split(':')[1]));
          expect(lit.length,
            `${level.label}: a level with layer rows must show exactly one lit`)
            .toBe(1);
          expect(options.includes(lit[0]),
            `${level.label}: the lit row must be one of this level's own, `
            + 'not a view carried over from the level before it').toBe(true);
        }
        seen[level.label] = options.length;
      }

      // AND THE LEVELS ARE NOT ALL THE SAME. If every level answered with an
      // identical list, both assertions above would pass on a picker that never
      // reads the level at all.
      expect(new Set(Object.values(seen)).size,
        'the levels must not all offer the same number of views, or this test '
        + 'cannot tell a level-aware picker from a fixed one').toBeGreaterThan(1);
    });

  // ── GROUP 1: the seven `?` rows ──────────────────────────────────────────
  // Absence is the harder thing to measure honestly. "I could not find a way to
  // do it" and "there is no way to do it" are the same sentence from a reader
  // and different facts to a drafter, so each row below attempts the gesture
  // through whatever surface the page actually offers, and where the answer is
  // "no verb", the persisted key is checked for the second question that then
  // matters: is it re-emitted untouched, or quietly re-derived?

  test('the page offers exactly six controls, and that is the shape of every absence',
    async ({ page }) => {
      await seeded(page);
      // THE WHOLE INTERACTIVE SURFACE, enumerated from the live DOM rather than
      // grepped. Every `absent` row below rests on this: there is no hidden
      // palette, no context menu host, no file input.
      // SORTED, because this asks WHICH controls exist, not what order the DOM
      // happens to put them in. Order is a layout fact and would make the check
      // go red for a rearrangement that changes nothing a drafter can do.
      // THE PANEL'S OWN ROWS ARE EXCLUDED HERE AND CHECKED SEPARATELY BELOW,
      // and that is a change in shape rather than a loosening. The LEVELS /
      // LAYERS panel puts one row per level, one per layer view and one per
      // elevation on the page -- all DERIVED from drawing.levels and
      // layerViewsForLevelId, so the list would change with the fixture and
      // say nothing about a hidden control. What this list is for is the part
      // that must not grow without anyone noticing; the panel's contents are
      // asserted against the module in model-html-levels.spec.js, which is a
      // stronger claim than naming them here.
      const controls = await page.evaluate(() => {
        // THREE SURFACES ARE PARTITIONED OUT, all for one reason: each is
        // DERIVED, so naming its contents here would guard the fixture instead
        // of the control surface, and each is asserted exhaustively somewhere
        // stronger.
        //
        //   the LEVELS / LAYERS panel  -- rows from drawing.levels and
        //     layerViewsForLevelId; asserted in model-html-levels.spec.js
        //   the VIEW RAIL             -- the seating chart is derived now
        //     (four elevations, ROOF | SITE, a pair per level with layer
        //     views, then the sections); asserted against the old page's own
        //     chart in model-html-seats.spec.js
        //   the TOOL COLUMN           -- seventeen keys from tool-roster.js
        //     with the letters resolved through SETTINGS; asserted against
        //     the roster itself in model-tool-column.spec.js
        //
        // KEPT AS THREE PREDICATES rather than one widened `inPanel`, because
        // panelKinds below counts what the PANEL may hold and folding the rail
        // into that word would quietly change what it asserts.
        //
        // What this list is for is the part that must not grow without anyone
        // noticing, so the column is counted BY KIND: a context menu host or a
        // file input smuggled into the slot arrives as 'BUTTON' or 'INPUT' and
        // fails.
        const inPanel = el => el.closest('#levels-panel') !== null;
        const inRail = el => el.closest('#view-rail') !== null;
        const inTools = el => el.closest('#tool-slot') !== null;
        // THE FOUR KEYS OVER THE TABS (19 Oct) are copies of four column keys,
        // counted by kind below like the column, and asserted against the
        // roster in select-picking.spec.js.
        const inBar = el => el.closest('#select-bar') !== null;
        const outside = el => !inPanel(el) && !inRail(el) && !inTools(el) && !inBar(el);
        const toolKind = el => (el.dataset.toolKey !== undefined ? 'tool-key'
          // SITE PLAN, last of the BUILD keys (jb, 9 Nov): a key that opens
          // the lot card and arms nothing, so it is not a tool-key and is
          // named rather than let through as a bare button.
          : el.dataset.sitePlanKey !== undefined ? 'site-plan-key'
          // CEILING, after FLOOR (jb, 29 Nov 2026): goes to the CEILING plan
          // and arms SHAPE drawing a tray, so it is named like SITE PLAN.
          : el.dataset.ceilingKey !== undefined ? 'ceiling-key'
          // RIGID, after WINDOW WELL (jb, 22 Dec 2026): opens its pop-up of
          // UNDER SLAB / FOOTING / FOUNDATION WALL on a section and arms
          // nothing, so it is named like CEILING (model/40).
          : el.dataset.rigidKey !== undefined ? 'rigid-key'
          : el.dataset.selMode !== undefined ? 'sel-mode'
            : el.dataset.selFilter !== undefined ? 'sel-filter'
              : el.dataset.assemblyStart !== undefined ? 'assembly-start'
                : el.dataset.assemblyUngroup !== undefined ? 'assembly-ungroup'
                // ANCHOR (Movie, 22 Oct), the third verb on a held assembly.
                : el.dataset.assemblyAnchor !== undefined ? 'assembly-anchor'
                  : el.dataset.assemblyFixed !== undefined ? 'assembly-fixed'
                    : el.dataset.assemblyLoose !== undefined ? 'assembly-loose'
                      : el.dataset.assemblyName !== undefined ? 'assembly-name'
                        : el.dataset.levelLock !== undefined ? 'level-lock'
                          : el.dataset.levelLockBreak !== undefined ? 'level-lock-break'
                            : el.dataset.fixtureKind !== undefined ? 'fixture-kind'
                            // THE SINK CHIP (jb, 27 Nov 2026: "one SINK
                            // button"): a press arms the SINK CABINET, a
                            // hover offers the four sinks -- fixture kinds
                            // all, named rather than let through as 'button'.
                            : el.dataset.fixturePop !== undefined ? 'fixture-pop'
                            // THE DEFAULT WASHROOMS (Movie, 9 Oct): BATH A
                            // and BATH B under the FIXTURE tool. A pick is a
                            // room, not a fixture kind -- it drops walls, a
                            // door and three fixtures through the FIXTURE
                            // tool's own press -- so it is named, not let
                            // through as 'button'.
                            : el.dataset.washroom !== undefined ? 'washroom'
                            // AND THE DEFAULT KITCHEN (Movie, 17 Oct): KITCHEN
                            // L1 beside the KITCHEN title, the same kind of
                            // pick -- six fixtures through the FIXTURE tool's
                            // own press into a corner -- and named for the
                            // same reason.
                            : el.dataset.kitchen !== undefined ? 'kitchen'
                              // THE PROPERTIES FOLD, named rather than let
                              // through. It moved INSIDE #tool-slot on 29 Sep
                              // when the rail became tabbed -- the box sits in
                              // the PROPERTIES pane now -- so it arrives in
                              // this census for the first time. Adding
                              // 'button' to the expected list was the easy
                              // answer and the wrong one: this fallback IS the
                              // safety, and a context menu host or a file
                              // input smuggled into the slot has to keep
                              // arriving as a bare tag and failing. Naming
                              // what can be named shrinks what the fallback
                              // can swallow.
                              : el.dataset.propsFold !== undefined ? 'props-fold'
                                : el.tagName.toLowerCase());
        return {
          buttons: [...document.querySelectorAll('button')].filter(outside)
            .map(b => b.id || b.textContent.trim()).sort(),
          anchors: [...document.querySelectorAll('a')].filter(outside)
            // A PICTURE LINK names itself by its aria-label (the ROUGH
            // DRAFTER logo, 12 Oct), as a screen reader would read it.
            .map(a => a.textContent.trim() || a.getAttribute('aria-label') || '').sort(),
          selects: [...document.querySelectorAll('select')].filter(outside)
            .map(s => s.id).sort(),
          // NAMED, NOT COUNTED BY TYPE. This read `i.type`, so every text
          // box in the page arrived as the word 'text' and the list was
          // three indistinguishable entries: a control swapped for another
          // of the same type moved nothing, and only a change in the COUNT
          // was ever visible. `buttons` above already reads `id || text`,
          // so this is the file's own convention rather than a new idea --
          // and every input on the page has an id.
          inputs: [...document.querySelectorAll('input')].filter(outside)
            .map(i => i.id || i.type).sort(),
          toolKinds: [...new Set([...document.querySelectorAll('#tool-slot *')]
            .filter(el => ['BUTTON', 'INPUT', 'SELECT'].includes(el.tagName))
            .map(toolKind))].sort(),
          // THE BAR OVER THE TABS holds bar keys and nothing else.
          barKinds: [...new Set([...document.querySelectorAll('#select-bar *')]
            .filter(el => ['BUTTON', 'INPUT', 'SELECT'].includes(el.tagName))
            .map(el => (el.dataset.barKey !== undefined ? 'bar-key' : el.tagName.toLowerCase())))].sort(),
          // AND THE PANEL, counted rather than named: every control inside it
          // must be one of the four kinds it is allowed to hold. A context
          // menu host or a file input smuggled in there would fail this.
          // Every control in the rail is a seat, or this fails naming the tag.
          railKinds: [...new Set([...document.querySelectorAll('#view-rail *')]
            .filter(el => el.tagName === 'BUTTON' || el.tagName === 'INPUT'
              || el.tagName === 'SELECT')
            .map(el => (el.classList.contains('seat') ? 'seat' : el.tagName)))].sort(),
          panelKinds: [...new Set([...document.querySelectorAll('#levels-panel *')]
            .filter(el => el.tagName === 'BUTTON' || el.tagName === 'INPUT'
              || el.tagName === 'SELECT')
            .map(el => el.dataset.addLevel !== undefined ? 'add-level'
              : el.dataset.deleteHere !== undefined ? 'delete-here'
              : el.dataset.deleteLevel !== undefined ? 'delete-level'
                : el.dataset.deleteCut !== undefined ? 'delete-cut'
                  : el.dataset.layer !== undefined ? 'layer-row'
                    : el.dataset.levelRow !== undefined ? 'level-row'
                      // THE BONEYARD'S TWO, named rather than absorbed. They
                      // arrived with the shelf UI and this check stayed GREEN
                      // through it: the fallback below turns any unnamed
                      // button into 'cut-row', so three new kinds of control
                      // entered the panel and the list that exists to notice
                      // exactly that did not move.
                      //
                      // THE COMMENT ON THE EXPECTED LIST SAYS THE OPPOSITE --
                      // "no unlabelled button: an entry this cannot name
                      // would arrive as 'BUTTON' or 'INPUT' and fail" -- and
                      // for the TOOL COLUMN's classifier below that is true
                      // and is how its chips were caught. For the panel it is
                      // not: `? 'cut-row'` is the same idea with the safety
                      // off. Naming what can be named shrinks what the
                      // fallback can swallow; giving a cut row its own marker
                      // so the fallback could fail loudly is a change of its
                      // own and is not smuggled in here.
                      : el.dataset.addShelf !== undefined ? 'add-shelf'
                        : el.dataset.shelf !== undefined ? 'shelf-row'
                          : el.tagName === 'BUTTON' ? 'cut-row' : el.tagName))].sort(),
        };
      });
      // THE SIX SEATS ARRIVED WHILE THIS PR WAS OPEN, and this assertion is how
      // that was noticed rather than merged past: it went red on the merge with
      // #386, naming the six buttons it had never seen. That is the check doing
      // exactly the job it was written for — a control that no parity row
      // mentions means a row is wrong.
      //
      // They are cut-view SEATS, not drawing verbs: each shows a section or an
      // elevation. No absence row below is affected, and the parity table now
      // carries a row for them.
      //
      // AND IT HAPPENED AGAIN, with the chrome shell: two sidebar tabs, three
      // house-type families and BONE. Same verdict for the tabs — a tab opens
      // a panel and draws nothing — but the four build controls needed
      // checking rather than waving through, because BUNGALOW looks exactly
      // like the BUILD HOUSE verb the table records as absent.
      //
      // AND A THIRD TIME, with the tool column -- seventeen keys, which is what
      // took this red on CI while every suite I had thought to run locally was
      // green. THE CHECK DID ITS JOB AND I DID NOT DO MINE: a change that adds
      // a control column is precisely the change this assertion exists to
      // notice, and it was not in the set I ran. Running the suites related to
      // the work is not the same as running the suites the work disturbs.
      //
      // The verdict for the keys themselves: none of them is a drawing verb
      // YET. A key sets `activeTool` and nothing else -- WALL is the only one
      // with a gesture behind it, and that gesture is the same `draw-wall`
      // this list already names, now driven through the register instead of a
      // boolean. So no absence row below changes; the parity table carries a
      // row for the column.
      //
      // IT IS NOT THAT VERB. The bar sits on a seam: it records which type was
      // chosen and something else, not yet built, decides what geometry that
      // produces. `model-html-topbar.spec.js` holds the wall count across a
      // family press, an entry press and BONE, so "Draw an outline — absent"
      // and every tool row below still stand. Four parity rows were wrong all
      // the same, and this check is why they were found: two of them describe
      // the control surface by listing it, and that list is no longer four
      // buttons and two selects.
      // AND A THIRD TIME, with the bottom instrument strip. Two instruments
      // (`strip-ruler`, `strip-tsquare`), one text input (the LENGTH box) and
      // six switch buttons in three pairs. They needed the same reading as
      // BUNGALOW did, because a RULER looks exactly like a drawing verb:
      //
      //   - THE RULER DRAWS NOTHING. It measures between two presses and
      //     writes no entity; model-html-strip.spec.js holds the wall count
      //     across a full measurement, which is what makes that a fact.
      //   - THE T-SQUARE IS A CONSTRAINT ON THE EXISTING draw-wall GESTURE,
      //     not a second way to make a wall. With it down the page draws the
      //     same off-square walls it always did.
      //   - AND SO IS THE FOOT LIGHT (`strip-scale`), for the same reason and
      //     with the same reading. It arrived as a third instrument and this
      //     check is how that was noticed rather than merged past: it went red
      //     naming a button no parity row mentioned, which is exactly the job
      //     it says it is for.
      //
      //     It constrains two EXISTING gestures -- the draw and the wall drag
      //     -- to land on the whole foot in DRAFTING, and adds neither a verb
      //     nor an entity. Unlit, which is how every page that has never been
      //     touched opens, both gestures behave precisely as they did before
      //     it existed. So no absence row changes: the old page has no such
      //     instrument and this one draws nothing the old page could not.
      //   - THE LENGTH BOX COMMITS THROUGH draw-wall's own gesture: it is
      //     dead until a run is in hand, so it cannot start one.
      //   - RUFF/ROUGH and NIGHT/DAY set skin state. They change what the
      //     page LOOKS like and what it remembers, and no absence row is
      //     about either. TOY/DRAFTING sat here too until 15 Oct, when the
      //     board became a lamp; the lamp, the promotion confirm (CONTINUE /
      //     STAY IN TOY) and the bone card (BREAK HERE / MOVE THIS WALL)
      //     all left with TOY MODE on 9 Nov 2026. None of them ever made
      //     anything, so no absence row is about any of them.
      //
      // So every `absent` row below still stands. The list grows; the table
      // does not change.
      expect(controls,
        'the parity table\'s absences are only as good as this list — if a '
        + 'control appears here that no row mentions, a row is wrong')
        .toEqual({
          //
          // AND A FOURTH TIME, with the chrome shell proper. The file row
          // (NEW / OPEN / SAVE AS and the extension select), the page row's
          // two dark destinations, the unsaved guard's three answers and the
          // SAVE AS card's two. Read the same way as the rest: NEW and OPEN
          // REPLACE the drawing and SAVE AS writes the one in hand -- none of
          // them MAKES an entity, so no absence row moves. `draw-wall` and
          // `delete-wall` are gone from this list because the shell took the
          // bar they sat in: WALL is a key in the column now, and DELETE is
          // one generic verb (`delete`) rather than a wall-only one.
          //
          // AND A FIFTH TIME, with the dashboard (Movie, 15 Sep). UNITS is a
          // reading, not a making -- it changes the numbers the drafter is
          // shown and the unit the file records, and moves no point -- so no
          // absence row moves. The drive-thru presses are the house menu's
          // door: the foot's `bone` raises Gruff's sign, `dt-close` drops
          // it, and `dt-bone` is the SECOND bone, on the post. It fires the
          // same seam the foot's bone does, and the seam's own suite asserts
          // both draw nothing -- so BUILD HOUSE stays absent, twice over.
          //
          // `dt-open` AND `outline` LEFT WITH MOVIE'S 16 Sep ruling ("remove
          // the two house buttons and keep the BONE button just go to the
          // drivethru"): both were doors to the same board the bone opens,
          // so their departure retires two entries and adds none.
          //
          // COPY and PASTE joined this page with the boneyard's cross-workspace
          // clipboard and were NOT declared here at the time -- my own commit,
          // and the same omission #401 caught in the drive-thru series for
          // OUTLINE. It sat undetected because that work ran the boneyard spec
          // and not this one; the census found it the moment anything else
          // touched the list. Declared now rather than after a third one.
          // AND AN EIGHTH TIME, with the left rail's tabs (Movie, 29 Sep:
          // "i'd like to spit it into multiple tabs"). `build-tab` joins
          // `left-tab`, which is the DRAFTING tab now. (`props-tab` went on 25
          // Oct: PROPERTIES stands always on under either pane.)
          //
          // NO ABSENCE ROW MOVES, and the verdict is the one this list
          // already reached for the two sidebar tabs: a tab opens a pane and
          // draws nothing. All three change which of the rail's existing
          // controls is on screen; not one of them authors an entity, and the
          // keys behind them are the same seventeen the column always held --
          // they are split across two tabs rather than stacked in one.
          //
          // AND THIS CHECK CAUGHT ME THE SAME WAY IT CAUGHT THE TOOL COLUMN,
          // four entries up: red on CI while the suites I had thought to run
          // locally were green. The note there says it exactly -- "running the
          // suites related to the work is not the same as running the suites
          // the work disturbs" -- and I read that sentence only after CI had
          // told me twice. What I did differently the second time was
          // enumerate every spec that references a tool key and check each
          // one, rather than predict which would break.
          // PROGRAMS (jb, 18 Dec 2026), the third left tab: links to the
          // other programs, opened in new tabs. It draws nothing either.
          buttons: ['left-tab', 'build-tab', 'programs-tab', 'right-tab',
            'BUNGALOW', 'BILEVEL', 'DETACHED GARAGE', 'bone',
            // THE SUITE'S TWO TILES (Movie, 20 Oct), standing in the family
            // row close together: each starts a suite on the BONEYARD, a door
            // the table's boneyard row already carries.
            'RESIDENTIAL SUITE', 'COMMERCIAL SUITE',
            // THE STANDALONE PAIR (Movie, 6 Nov), the half-size stack first
            // on the shelf: DRAW STANDALONE SITE PLAN drops the board and
            // goes to SITE with a mark on the file; CLASSIC DRAFTING drops
            // it and goes to MAIN FL with a mark that locks the house tiles.
            // Each is a goToLevel plus a flag; neither authors an entity, so
            // no absence row moves.
            'DRAW STANDALONE SITE PLAN', 'CLASSIC DRAFTING',
            // AND THE THIRD OF THAT STACK (jb, 19 Nov 2026): DRAW DETAILS
            // LIBRARY drops the board and stands the drafter in a shelf with
            // a mark on the file. A goToBoneyard plus a flag and a card;
            // it authors no entity, so no absence row moves.
            'DRAW DETAILS LIBRARY',
            'copy', 'paste',
            // PASTE THIS LEVEL (jb, 25 Nov 2026): the other half of PASTE
            // while a column stack is held; it pastes, it authors nothing new.
            'paste-level',
            // THE STOREY ARROWS (Movie, 12 Oct: "id like UP and DOWN arrows
            // and when they are pressed the LEVEL goes either to the next one
            // up or the next one down"). They MOVE WHERE THE DRAFTER IS
            // STANDING and make nothing at all -- the same reading as
            // TOY/DRAFTING and NIGHT/DAY two lists up, which change what the
            // page shows and touch no absence row. Each press is a goToLevel
            // like any other, and the level list has offered that since
            // before this table was written.
            //
            // THEY WENT IN ON 12 OCT AND THIS LIST DID NOT LEARN THEM, which
            // is how main came to be red: the table is only as good as the
            // roster beside it, and the roster is what grows when the page
            // does.
            'trio-up', 'trio-down',
            // THE SHELF PREVIEWS ABOVE THE BONE (Movie, 23 Oct): one square
            // per shelf -- the seeded drawing's one, named for it -- and the
            // SHELVES tab that puts the row away. Entering a shelf is what
            // the LEVELS panel's shelf row already did; no absence row moves.
            'shelf-tab', 'SHELF 1',
            // SUITES and BG either side of the tab (jb, 26 Dec 2026): what
            // the plan shows of what it already holds; nothing is made.
            'seen-suites', 'seen-bg',
            // OPEN SUITE and SAVE AS SUITE beside the tab (23 Oct): a file
            // picker and the kind question, nothing on the house.
            'shelf-open-suite', 'shelf-save-suite',
            // + ADD SHELF between OPEN SHELF and the tab (jb, 10 Nov): the
            // LEVELS pane's + SHELF press again, so no absence row moves.
            'shelf-add',
            // + ADD SHELF after the last shelf square (jb, 26 Dec 2026): the
            // HOLOGRAM card's own file picker, pressed from the shelves.
            'shelf-load',
            // UNDO ON SCREEN (audit C4) is the Ctrl+Z row's own verb with a
            // button on it: the parity table already has Undo **present**,
            // and a second way to press it makes nothing new.
            'model-undo',
            'delete', 'save', 'take-over',
            'file-new', 'file-open', 'file-save-as',
            // SAVE ONLINE / OPEN ONLINE (jb, 28 Nov 2026), shown only while
            // 3DBONES is on the pad: the ONLINE key and its card's presses.
            // It sends or fetches the whole drawing as SAVE AS and OPEN do
            // and authors nothing, so no absence row moves.
            'file-online', 'online-mode-save', 'online-mode-open', 'online-unlock',
            'online-save-go', 'online-forget', 'online-cancel-lock', 'online-cancel-save',
            'online-cancel-open',
            // TAKE OVER AND SAVE ONLINE (jb, 1 Dec 2026): the banner's TAKE
            // OVER, repeated in the card when another tab has the drawing.
            'online-take-over',
            // ROUGH-BINDER (jb, 18 Dec 2026, model/38): SAVE AS's SAVE TO
            // BINDER, ONLINE's BINDER tab and the binder card's presses. They
            // send or open the drawing as SAVE AS, ONLINE and OPEN do and
            // author nothing, so no absence row moves.
            'save-as-binder', 'online-mode-binder', 'binder-save', 'binder-save-anyway',
            // SAVE AS's FOLDER name, copied (18 Dec 2026).
            'save-as-folder-copy',
            'binder-cancel', 'binder-refresh',
            // The SAVED popup's OK after SAVE TO BINDER (21 Dec 2026): closes the card.
            'binder-ok',
            // SAVE AS ON A SHELF ASKS WHICH (jb, 18 Dec 2026: "make a prompt so
            // the user doesn't get confused as to what he's saving"): this
            // shelf, the whole drawing, or neither. Both write a file and
            // author nothing, so no absence row moves.
            'save-which-shelf', 'save-which-whole', 'save-which-cancel',
            // REAL ESTATE LAYOUT LEFT THIS ROW FOR `anchors` ON 27 SEP, when
            // the page arrived: an unbuilt chip is a disabled BUTTON and a
            // built one is a LINK, which is the row's own rule working rather
            // than a control appearing from nowhere. ESTIMATES followed it on
            // 23 Oct, built. And no absence row moves -- a door to another
            // page makes no entity here, which is why PROJECT and the other
            // four have always sat in `anchors` without touching the table.
            // UNITS IS TWO BUTTONS NOW, not one naming the unit in force
            // (Movie, 15 Sep). They carry no id, so the census sees them by
            // their faces. Neither authors an entity: they change how a
            // length is READ, which is why no absence row moves.
            'IMPERIAL', 'METRIC',
            'dt-close', 'dt-bone',
            // SPECIFY FRAMING DETAILS, HEIGHTS in PROJECT AREA (Movie, 20 Oct),
            // on the screen and, for ROUGH, under the banners, where the two
            // text lines of 3 Oct stood. A door to PROJECT.html carrying the
            // order; it authors nothing here, so no absence row moves.
            'dt-project-go', 'dt-project-go-shelf',
            // THE TWO BANNERS UNDER THE TILES AND THEIR ARROWS (Movie, 16
            // Oct: "that arrow should point at the right box and that arrow
            // and the RIGHT box go to DRAW the outline, the BONE and the left
            // box and arrow DRAW AUTOBUILD"). Four more doors to the same two
            // presses the bone and the OUTLINE link already open, so no
            // absence row moves.
            'dt-banner-build', 'dt-arrow-build', 'dt-arrow-outline', 'dt-banner-outline',
            // PRINTSCREEN PRINTS THE SCREEN, and that is the whole of it: a
            // three-page presentation made from pictures the page has
            // already painted -- this view, the whole plan, the rail's
            // tiles -- each marked NOT TO SCALE. It authors no entity and
            // moves no point, so no absence row changes; in particular this
            // is NOT the print path the boneyard's non-printing rule needs,
            // which still belongs to the layout sheet.
            'printscreen',
            // AND A SIXTH TIME, with the PROPERTIES box (Movie, 19 Sep: "i'm
            // thinking add a collapsable box on the left side under the
            // DRAFTING TOOLS"). This is its FOLD -- one button that shows and
            // hides what is already in the box. It authors nothing and reads
            // nothing; it is the same kind of control as `readout-tab`.
            //
            // WHAT THE BOX HOLDS DOES MOVE A ROW, and the row moved: "Change
            // a wall's type" was `absent` and is not any more. The chips and
            // fields inside are not in this list because the census runs on
            // an untouched page, where nothing is selected and the box is
            // empty -- which is worth knowing about this check's reach
            // rather than worth fixing, since a control that only exists
            // once something is selected is not part of "what the page
            // offers" in the sense the absences are read against.
            // AND A SEVENTH TIME, with the DRAFTING BRUSH (Movie, 20 Sep).
            //
            // NO ABSENCE ROW MOVES, and this one is worth saying carefully
            // because the brush plainly DOES something to the drawing. It
            // makes nothing the page could not already make: changing an
            // existing object's properties is the PROPERTIES box, which moved
            // its own row on 19 Sep, and placing an opening on a bare wall is
            // the fenestration tool, present since tier 2. The brush is a
            // faster way to reach both, and speed is not an absence.
            //
            // IT IS ALSO THE FIRST CONTROL HERE THE OLD PAGE DOES NOT HAVE.
            // Every other entry on this list is parity or is argued as one;
            // MODEL.dc.html's brush chip is a dimmed span with no handler to
            // this day (:2009), which is where this one started too. So the
            // table gains a row rather than losing an absence -- see "Copy
            // one object's properties onto another" -- and the direction is
            // the opposite of everything above it.
            'strip-ruler', 'strip-tsquare', 'strip-scale', 'strip-brush',
            // AND THE PROTRACTOR, a press since 5 Oct: lit, it holds the run
            // in hand to the typed ANGLE (Movie: "can we press the protractor
            // and enter a number into the ANGLE textbox and force the line to
            // travel in that angle"). It was a read-only gauge before.
            'strip-protractor',
            // AND ITS STEP AND THE ANGLE WORD, 17 Oct: the step flips 45 / 30
            // and the word lights the typed-angle lock (Movie: "it should be
            // clickable and can change it to 30 degree increments" -- "if they
            // click ANGLE it uses the ANGLE textbox"). Both hold a run; neither
            // makes anything.
            'strip-protractor-step', 'strip-angle-word',
            // AND SNAP AND TRACK, 17 Oct: presses that light or put out the
            // node snap and the tracking rays (Movie: "make those 2 features
            // that we can turn on and off in the Instrument pannel"). They
            // change where a press lands and make nothing themselves.
            'strip-snap', 'strip-track',
            // AND THE SECOND CONTROL THE OLD PAGE DOES NOT HAVE, for the same
            // reason the brush is the first: MODEL.dc.html cannot turn a
            // house at all. Movie, 27 Sep: "can we add a HOUSE ROTATE
            // function ... this will allow them to rotate a house 90 degress
            // depending on length of house so it fits on the layout pages
            // nicer". The table gains a row rather than losing an absence.
            'strip-rotate',
            // AND THE NORTH ARROW itself, pressed (12 Oct; the bottom-bar
            // NORTH button of 1 Oct before it): it opens the two norths'
            // popup and draws nothing on the house.
            'north-hit',
            // AND ZOOM TO FILL (Movie, 23 Oct): it moves the camera to frame
            // what is drawn, and draws nothing.
            'strip-fill',
            // AND OPEN IN 3D (jb, 26 Nov 2026): it opens the 3D viewer in a
            // new tab and draws nothing here.
            'strip-3d',
            // AND OPEN LANDSCAPE (jb, 27 Nov 2026): it opens the grading
            // program in a new tab and draws nothing here.
            'strip-landscape',
            // THE NOTES PAD (Movie, 16 Oct): `notes-tab` opens it under
            // LEVELS / LAYERS and its CLEAR wipes the drafter's own notes. A
            // notepad is words for the drafter, never geometry, so no absence
            // row moves.
            'notes-tab',
            // UNDO / REDO (Movie, 20 Oct): `history-tab` opens the session's
            // versions under NOTES / CALC. Its rows are options, not buttons,
            // and a version put back on the sheet is a drawing the drafter
            // already made -- nothing new, so no absence row moves.
            'history-tab',
            // OBJ / PROP (Movie, 24 Oct): `objprop-tab` opens a window on the
            // picked fixture -- its views and the same PROPERTIES the left
            // pane edits. It changes a piece already placed and makes nothing,
            // so no absence row moves.
            'objprop-tab',
            // ROTATE (Movie, 18 Oct: "i also need a ROTATE command"): it turns
            // what is already drawn about its own middle and makes nothing,
            // so no absence row moves -- the same verdict COPY and DELETE got.
            'model-rotate',
            // FLIP (Movie, 20 Oct: "another option down there for FLIP
            // beside rotate and move"): a mirror of what is already drawn,
            // about its own middle; it makes nothing, as ROTATE makes nothing.
            'model-flip',
            // RESCALE (Movie, 23 Oct): a picked photo's handles size what is
            // already on the sheet; it makes nothing, as FLIP makes nothing.
            'model-rescale',
            // ORDER (Movie, 6 Nov: "bring a item, or group 'to the top'"):
            // what is already drawn is painted over or under the rest of its
            // kind; it makes nothing, as FLIP makes nothing.
            'model-order',
            // BREAK (Movie, 18 Oct) cuts a roof in two along a flush gable, or
            // breaks an assembly into its pieces. It divides what is drawn and
            // starts nothing new, so no absence row moves.
            'model-break',
            // MOVE (Movie, 18 Oct) slides a roof's edge or node, or the whole
            // roof: it reshapes what is drawn and makes nothing new.
            'model-move',
            // WALL OFF (Movie, 18 Oct) takes a WC or kitchen wall away against
            // a house wall, its fixtures onto the house wall: it takes away and
            // re-hangs what is drawn, and makes nothing new.
            'model-wall-off',
            // THE READOUT IS A WORD UNTIL IT IS ASKED FOR (Movie, 15 Sep), so
            // the counts that used to sit open at the foot are behind two
            // presses now: `readout-tab` shows them and `readout-close` puts
            // them away. Both only SHOW what the page already counted, so no
            // absence row moves.
            'readout-tab', 'readout-close',
            // TOY AND DRAFTING ARE GONE (9 Nov 2026): no lamp, no board,
            // no bone card. The mode corner keeps the two skin pairs.
            'RUFF', 'ROUGH', 'NIGHT', 'DAY',
            'CLEAR',   // the NOTES pad's, beside 'notes-tab' above
            'SAVE AS TXT',   // and its backup to a .txt (Movie, 18 Oct)
            'SAVE AS ZIP',   // the drawing and everything with it in one zip (jb, 19 Nov 2026)
            'MAKE VIDEO',    // the build recording replayed as a video, 1 bone (jb, 5 Dec 2026)
            'OPEN TXT',      // and the backup read back (Movie, 10 Nov)
            // HOUSE TEXT (jb, 4 Dec 2026): the house written onto a NOTES
            // page, and a page built into a NEW drawing's autohouse -- the
            // TURTLE HOUSE walk and the bone's build, so no absence row moves.
            'HOUSE TO TEXT', 'BUILD FROM TEXT', 'WALL NUMBERS',
            // TEXT TO BUILD (jb, 10 Dec 2026): the drive-thru's press beside
            // CLASSIC DRAFTING and its paste window -- CLOSE, the AI
            // instructions file, CLEAR and BUILD. BUILD is BUILD FROM TEXT
            // off a paste box, so no absence row moves.
            'TEXT TO BUILD', 'CLOSE', 'GET THE AI INSTRUCTIONS FILE', 'CLEAR', 'BUILD',
            // THE DRIVE-THRU'S OPEN ROW (jb, 24 Nov 2026): the top bar's OPEN,
            // and the details libraries this browser keeps. Opens; draws nothing.
            'OPEN EXISTING PLAN', 'OPEN DETAIL LIBRARY',
            // THE FIVE PAGES (Movie, 10 Nov): one pad, one calculator and one
            // turtle table per page. A page key flips; it draws nothing.
            '1', '2', '3', '4', '5',
            // THE TURTLE TAB (Movie, 10 Nov): a table of moves, DRAW AS
            // LINES / LOT / HOUSE / AREA, drawn from the target or a pressed
            // point, REGENERATE, NEW PATH, FROM NOTES, CLEAR, and + / x on
            // each row. DRAW AT TARGET / POINT and REGENERATE put lines, a
            // lot, an outline or a shape on the sheet -- the same records the
            // LINE, OUTLINE and SHAPE tools make, so no absence row moves;
            // tests/model-html-turtle.spec.js drives them.
            'TURTLE', 'LINE', 'WALL', 'HOUSE', 'LOT', 'AREA',
            'DRAW AT TARGET', 'DRAW AT POINT', 'REGENERATE', 'NEW PATH', 'FROM NOTES', 'CLEAR',
            '+', '\u00D7',
            // TRACE (jb, 19 Nov 2026): the LINE tool's presses written into
            // the table as rows; nothing is drawn, so no absence row moves.
            // On a table with moves its card asks REPLACE / ADD TO THE END.
            'TRACE', 'REPLACE', 'ADD TO THE END', 'CANCEL',
            // AND ITS CALC TAB (Movie, 18 Oct: "can we add a construction
            // calculator tab under the notebook tab"): NOTES and CALC swap the
            // pad's page; the keys type on the calculator's line, = works it,
            // -> NOTES writes the answer on the pad. Arithmetic for the
            // drafter, never geometry, so no absence row moves.
            'NOTES', 'CALC', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.',
            '(', ')', '+', '\u2212', '\u00D7', '\u00F7', '=', 'C', '\u232B', '\u2423',
            'FT', 'IN', 'M', 'MM', 'a/b', 'FT-IN', '\u2192 NOTES',
            // THE ROOT AND THE SQUARE (Movie, 20 Oct), for Pythagoras.
            '\u221A', 'x\u00B2',
            // ROTATE's own row: two quarter turns, a half, and DONE.
            '\u27F2 90', '\u27F3 90', '180', 'DONE',
            // FLIP's own row: left for right, top for bottom, across a
            // drawn line (jb, 24 Dec 2026), and DONE.
            '\u21C6 L/R', '\u21C5 U/D', '\u2921 LINE / 45\u00B0', 'DONE',
            // RESCALE's own row (Movie, 23 Oct): its hint is words, its one
            // press DONE.
            'DONE',
            // ORDER's own row (Movie, 6 Nov): to the front, to the back, DONE.
            'TO FRONT', 'TO BACK', 'NORMAL', 'DONE',
            // THE CLASSIC EDITS' ROWS (9 Nov): MIRROR's KEEP ORIGINAL toggle
            // and ARRAY's MAKE. OFFSET, ROTATE and FILLET's rows are a box
            // and words only.
            'KEEP ORIGINAL', 'MAKE',
            // THE LINE RUN'S ROW (jb, 11 Nov, arcs in the LINE command):
            // STRAIGHT / ARC / 3-POINT ARC / CIRCLE and CLOSE. The right-click
            // menu offers the same and is built when it opens, so it is not
            // in the page's static controls.
            'STRAIGHT', 'ARC', '3-POINT ARC', 'CIRCLE', 'CLOSE',
            // THE STAIR'S POPUP (Movie, 25 Oct: "give them a popup choice"):
            // the shape, the hand it turns, which way from this floor, and
            // DONE. The choices set what the STAIR tool's two presses make;
            // the presses make the stair, and AUTO STAIR made stairs already,
            // so no absence row moves.
            'STRAIGHT', 'L', 'U', 'TURN LEFT', 'TURN RIGHT', 'DOWN FROM HERE', 'UP FROM HERE',
            // ...on every floor or this one (jb, 22 Nov 2026).
            'ALL LEVELS', 'THIS LEVEL ONLY', 'DONE',
            // PRIVATE AND PUBLIC (jb, 26 Dec 2026: "user can just pick PRIVATE or
            // PUBLIC"): the same pop-up's pick of which STANDARDS numbers the
            // stair is laid out by.
            'PRIVATE', 'PUBLIC',
            // A LOCKED STAIR FOLLOWED ITS WALL (Movie, 18 Oct): the pop-up's
            // one answer.
            'OK',
            // SAVE AS SUITE's question (Movie, 20 Oct: "SAVE whatever is in
            // there as a SUITE. (but a draft file)"): which kind, or not now.
            // A file written out, nothing in the drawing changed: no absence
            // row moves. HOLOGRAM (jb, 10 Nov 2026) is the generic third
            // kind, the same file written out with a different word on it.
            'RESIDENTIAL SUITE', 'COMMERCIAL SUITE', 'HOLOGRAM', 'CANCEL',
            // CLOSING A SHELF (Movie, 23 Oct): the X asks "save first or
            // close without save". Three answers about a shelf already
            // there; none makes anything, so no absence row moves.
            'SAVE SHELF FIRST', 'CLOSE WITHOUT SAVING', 'CANCEL',
            // + ADD FLOORS (jb, 2 Jan 2027): how many, copied up or empty.
            'COPY FLOOR BELOW', 'LEAVE EMPTY', 'CANCEL',
            // And a suite's copies with its shelf (jb, 24 Dec 2026), shown
            // only for a suite standing on the plan.
            'DELETE IT AND ITS COPIES ON THE PLAN',
            // TOO BIG (Movie, 20 Oct: "a popup warning good idea"): the
            // brush's refusal said where he is looking, and its one answer.
            // It changes nothing in the drawing, so no absence row moves.
            'OK',
            // ROOF ON A STOREY ASKS WHICH ROOF (Movie, 21 Oct: "lets make a
            // POPUP ... option 1 - simple 1 slope roof"), or not now. The
            // roof it starts is the ROOF tool's own verb, already counted.
            '1 \u00B7 SHED ROOF', 'CANCEL',
            // OPTION 2, THE GABLE ROOF (Movie, 22 Oct), and its questions --
            // "for this one ASK overhang (and pitch)": the ROOF tool's own
            // verb again, so no absence row moves.
            '2 \u00B7 GABLE ROOF', 'MAKE ROOF', 'CANCEL',
            // OPTION 3, THE ROOF PIECE (jb, 13 Nov 2026): the HAND ROOF's
            // own plane, outline then its EAVE edge -- the ROOF tool's verb.
            '3 \u00B7 ROOF PIECE',
            // OPTION 4, THE HIP ROOF (jb, 13 Nov 2026): the outline on the
            // wall line, the overhang added, gable ends by a press -- the
            // ROOF tool's verb once more, so no absence row moves.
            '4 \u00B7 HIP ROOF',
            // AUTO DIMS / HAND DIMS beside the north arrow (Movie, 18 Oct):
            // each kind of string shown or hidden on the sheet.
            'AUTO DIMS', 'HAND DIMS',
            // AUTO ROOF / HAND ROOF on the ROOF level's foot lane (jb, 13
            // Nov: "TURN OFF THE AUTOROOF and do a HANDROOF"): the file's
            // switch on whether the bone and PROJECT touch the roofs. It
            // writes one key and makes nothing, so no absence row moves.
            'AUTO ROOF', 'HAND ROOF',
            // AND HOUSE FOOTPRINT (Movie, 6 Nov: "the AUTOHOUSE should be
            // optional"): the building shown or hidden on the SITE plan. It
            // writes a switch in the file and makes nothing, so no absence
            // row moves.
            'HOUSE FOOTPRINT',
            // AND GROUND and PROPERTY LINE (jb, 29 Nov 2026): GROUND shows or
            // hides the grass on SITE (one switch in the file); PROPERTY LINE
            // arms the SHAPE tool to draw the lot. Neither is a new verb, so
            // no absence row moves.
            'GROUND', 'PROPERTY LINE',
            // AND ROWS (Movie, 26 Oct): the auto rows a side, ticked on or off
            // -- strings that measure what is drawn, so no absence row moves.
            'ROWS',
            // AND REGENERATE (jb, 30 Nov 2026): the auto strings laid fresh,
            // the ones taken off back -- strings that measure what is drawn,
            // so no absence row moves.
            'REGENERATE',
            // AUTO ELECTRIC / HAND ELECTRIC and their REGENERATE on a floor's
            // ELECTRIC card (jb, 6 Dec 2026: "yes go for auto electric"):
            // devices laid from the rooms, shown or hidden by kind, like the
            // dims chips -- no absence row moves.
            'AUTO ELECTRIC', 'HAND ELECTRIC', 'REGENERATE',
            // AND WIRE (step 3): a switch, then the lights it works -- a
            // key on what is drawn, so no absence row moves.
            'WIRE',
            // §6'S THREE ANSWERS (Movie, 15 Oct), raised by DRAGGING A WALL
            // OFF ITS FOOTPRINT: "can we ask them if they would like a
            // cantilever or overhang supported by a beam ... or ... move the
            // foundation other floors and roof at the same time --- 3
            // options". Every one of them is about a drag that has ALREADY
            // HAPPENED -- they decide what the footprint under it does, and
            // none of them is a way to start a wall, a line or anything else.
            // So no absence row moves, for the same reason BREAK HERE and the
            // bone's two answers move none. (The two labels carrying a length
            // read the number the answer will actually give; the card's own
            // note says why they must.)
            `CANTILEVER (2'-0")`, `ON PILES (4'-6")`,
            // AND THE INWARD ONE: "move ext wall inward for roof deck / floor
            // req membrane". Same reading as the other three -- it decides
            // what the storey the drag already moved leaves behind, and
            // writes the note that says the deck wants a membrane. A note is
            // not an entity any absence row is about.
            'STEP IN FOR A ROOF DECK',
            'MOVE FOUNDATION, FLOORS & ROOF',
            // A ROOM SHAPE'S LINKED CORNER PRESSED (Movie, 23 Oct): "a popup
            // asks, 1. move wall and floor / 2. de-link and move only
            // floor". Two answers about a corner already there; neither
            // makes anything, so no absence row moves.
            'MOVE WALL AND FLOOR', 'DE-LINK, MOVE ONLY THE FLOOR',
            // THE FLOOR KEY'S POP-UP (jb, 27 Nov 2026): "when a user scrolls
            // over it it shows 3 choices - FLOOR - FLOORING - and DECK".
            // Each arms a tool already in the column (FLOOR, or SHAPE's
            // corners closing into a ROOM TAG), so no absence row moves.
            'FLOOR', 'FLOORING', 'DECK',
            // THE CEILING KEY'S POP-UP (jb, 29 Nov 2026: "FLAT, TRAYS,
            // VAULTS"): TRAYS and VAULTS arm SHAPE's corners on the CEILING
            // plan, FLAT puts a picked one back, so no absence row moves.
            'FLAT', 'TRAYS', 'VAULTS', 'BULKHEAD',
            // THE WALL KEY'S POP-UP (jb, 2 Dec 2026: "a 2nd button when you
            // scroll over WALL"): WALL, PONY WALL, GUARDRAIL, or HANDRAIL,
            // whose top the stair beside it sets. All arm the WALL tool, so no
            // absence row moves.
            'WALL', 'PONY WALL', 'GUARDRAIL', 'HANDRAIL',
            // THE ROOM TAG KEY'S POP-UP (jb, 3 Dec 2026: "when you scrool
            // over ROOM TAG - it can be BUILDING AREA TAG"): ROOM TAG, or one
            // tag holding the building's floor areas. Both place a room tag
            // (model/08), so no absence row moves.
            'ROOM TAG', 'BUILDING AREA TAG',
            // THE SELECT KEY'S POP-UP (jb, 5 Dec 2026: "a rectagle select i
            // will need. too and the default arrow one as the 1st choice"):
            // ARROW is SELECT as it was, RECTANGLE the existing WINDOW mode
            // (renamed), so no absence row moves.
            'ARROW', 'RECTANGLE',
            // THE LINE AND SHAPE KEYS' POP-UP (jb, 8 Dec 2026: "scoll over
            // buttons with circle in it also"): the right-click menu's four
            // modes beside the key (model/19), so no absence row moves.
            'STRAIGHT', 'ARC', '3-POINT ARC', 'CIRCLE',
            // ...and the LINE key's CONSTRUCTION row under them (jb, 21 Dec
            // 2026): the same four drawing CONSTRUCTION LINES, a field on
            // the line the OBJ / PROP chips already wrote, so no absence row
            // moves.
            'STRAIGHT', 'ARC', '3-POINT ARC', 'CIRCLE',
            // THE DECK STAIR KEY'S POP-UP (jb, 8 Dec 2026: "can we have a
            // scroll over for STAIR"): the key's own tool and DECK WITH STAIR,
            // a deck + stair + rails + beam + posts in one click (model/26),
            // so no absence row moves.
            'DECK STAIR', 'DECK WITH STAIR',
            // ...and BALCONY and CANTILEVER BALCONY under them (jb, 25 Dec
            // 2026): the same deck, by a house wall with no stair, so no
            // absence row moves.
            'BALCONY', 'CANTILEVER BALCONY',
            // THE ROOF KEY'S POP-UP (jb, 13 Dec 2026: "put the roof vent
            // button as a subbutton of the roof button"): ROOF, and ROOF VENT,
            // which lost its own key (model/34), so no absence row moves.
            // ...and ROOF DRAIN and SCUPPER under them (jb, 2 Jan 2027).
            'ROOF', 'ROOF VENT', 'ROOF DRAIN', 'SCUPPER',
            // THE RIGID KEY'S POP-UP (jb, 22 Dec 2026: "when it is scrolled
            // over they can choose which type of insulation they would like -
            // underslab / footing / foundation wall"): each adds that rigid
            // insulation to the drawing on a section (model/40), a new verb
            // rather than a way round an absence, so no absence row moves.
            'UNDER SLAB', 'FOOTING', 'FOUNDATION WALL',
            // THE STAIR KEY'S POP-UP (jb, 14 Dec 2026: "in the STAIR button
            // for SUBBUTTONS can you add a STAIR ANNOTATION"): STAIR, and
            // STAIR ANNOTATION, which arms ANNOTATION with the stairs' words
            // (model/35), so no absence row moves.
            'STAIR', 'STAIR ANNOTATION',
            // THE SINK CHIP'S POP-UP (jb, 27 Nov 2026): "one SINK button but
            // when user scolls over offers the 4 buttons". Each arms the
            // FIXTURE tool with that sink, as the chips they replaced did, so
            // no absence row moves.
            'SINK CABINET', 'SINK APRON', 'SINK LAUNDRY', 'SINK MOP',
            // THE BUILT-INS CHIP'S POP-UP (jb, 29 Nov 2026), the sinks' way:
            // each arms the FIXTURE tool with that piece, so no absence row
            // moves.
            'CLOSET SHELF', 'PANTRY SHELF', 'SIDE PANEL', 'ROD',
            // THE VANITY CHIP'S POP-UP (jb, 1 Dec 2026: "when scroll over
            // vanity ask for SINK / DRAWERS"): each arms the FIXTURE tool
            // with that vanity, so no absence row moves.
            'SINK', 'DRAWERS',
            // THE BONE'S SECOND PRESS (Movie, 19 Sep): "on 2nd always offer
            // choice between drivetrhu or house build". Two answers to one
            // question, like every other card on this page -- and neither
            // is a new way to make anything. CHANGE IT opens the board the
            // bone already opens; BUILD IT fires the seam the bone already
            // fires. So no absence row moves.
            'Change it', 'Build it',
            // THE TWO D'S on the LINE key's pop-up (jb, 24 Dec 2026): which of
            // LINE and CONSTRUCTION LINE a plain L draws. A setting on a tool
            // already there, so no absence row moves.
            'D', 'D',
            // PROFESSOR GRUFF'S GARAGE LESSON (Movie, 6 Oct), the old page's
            // card: it teaches how the garage run connects and authors
            // nothing, so no absence row moves.
            'GOT IT — DRAW THE GARAGE (ENTER)',
            // CONNECT AT CORNER (Movie, 6 Oct): how far a garage wall that
            // carries on past a house corner is moved over. A choice inside
            // the trace, not a new way to make anything.
            '1\'-0"', 'FOUNDATION THICKNESS (8")',
            // GARAGE HIGHER THAN THE HOUSE (Movie, 7 Oct): the BONE asks
            // whether to line a garage above the house ceiling up with it.
            // An answer to the build's own question; nothing new is made.
            'YES - LINE UP (ONE ROOF)', 'NO - KEEP 10\'-1 3/4"',
            // TRACE (Movie, 7 Oct): the instrument chip that shows the photos
            // and PDFs under a level, the ask that follows switching it on,
            // and the insert card. It places a tracing image -- the old
            // page's INSERT UNDERLAY, which the table now records as present.
            // ONE UNDERLAY CHIP (jb, 13 Nov) where PHOTO and HOLOGRAM stood:
            // its card's head (OPEN ANY FILE, CLOSE), the TRACE section for
            // a DXF / DWG, HIDE PHOTOS on the PHOTO section, the DWG
            // verdict's door to the converter, and the menu's TRACE line.
            // Every one opens a file or a page; none draws.
            // The chip's pop-up (jb, 25 Nov): UNDERLAY and HOLOGRAM, each
            // only opening its part of the same card.
            'strip-underlay', 'underlay-open-any', 'underlay-close', 'strip-dxf',
            'underlay-pop-underlay', 'underlay-pop-hologram',
            // The 1' tile's pop-up (jb, 24 Dec): what the light rounds to.
            'foot-pop-1', 'foot-pop-6', 'foot-pop-12',
            'trace-dxf-upload', 'trace-dxf-convert', 'trace-dxf-later', 'trace-off', 'trace-dxf-page',
            'strip-trace', 'trace-upload', 'trace-later', 'trace-prev', 'trace-next',
            'trace-calibrate', 'trace-cal-apply', 'trace-go', 'trace-other', 'trace-cancel',
            // And a DXF's second button (Movie, 9 Oct): EDITABLE brings the
            // file in as the drafter's own LINEs. Lines the LINE tool makes
            // already; this makes them from a file.
            'trace-editable',
            // HOLOGRAM (Movie, 8 Oct): another .draft shown under this one
            // in blue, from its own chip and card (Movie, 18 Oct) -- and
            // only there since 26 Oct ("can the IMAGE Loading area ONLY show
            // images"): the list, BRING IN, CLOSE.
            'strip-hologram', 'hologram-ask-upload', 'hologram-ask-close',
            // THE TURTLE LAMP (Movie, 10 Nov): the chip that stood where the
            // never-built ERASING SHIELD's did. Green when the TURTLE table
            // comes home; pressed, it opens the pad. It draws nothing.
            'strip-turtle',
            // HOW FAR FORWARD THE ROOM OVER THE GARAGE COMES (Movie, 10 Oct):
            // the card beside the room's end line. It moves the line the
            // drafter already drags, in whole feet, and BUILD is the bone's
            // own build; nothing new is made.
            'LINE UP WITH BALCONY', 'FULL GARAGE', '− 1 FT', '+ 1 FT', 'BUILD',
            'Save first', 'Discard', 'Cancel',   // the unsaved guard
            // AND THE GUARD'S FOURTH PRESS. Movie, 13 Oct: "i'm tryint to
            // choose SAVE FIRST but nothing is happening" -- another tab held
            // the drawing, so the save was refused, and the only thing that
            // said so was the chip in the top corner behind the dialog he was
            // reading. The guard carries that sentence now, and the press
            // that resolves it with it.
            //
            // NO ABSENCE ROW MOVES, and it is the SAME press as `take-over`
            // three lists up rather than a second kind of one: both call
            // askForLease({ takeover: true }) and neither writes anything.
            // Taking the drawing back is not making anything -- it is being
            // allowed to save what is already in hand, and SAVE FIRST beside
            // it is still the only thing here that writes.
            'TAKE OVER',
            // HOW BIG IS THE LOT? (Movie, 13 Oct), the SITE level's own card
            // and its four answers. They carry no ids, so the census sees
            // them by their faces -- and `NOT NOW` reads as its words here
            // while TRACE's own NOT NOW three lists up reads as
            // `trace-later`, because that one has an id and this one does
            // not. Same sentence, two different controls.
            //
            // ONE ABSENCE ROW IS TOUCHED AND NONE MOVES, which took reading
            // rather than waving through, because DRAW AUTOSITE plainly puts
            // an outline on the page:
            //
            //   - DRAW AUTOSITE writes a closed OUTLINE on SITE at the lot's
            //     own size. The outline row has been **present** since tier
            //     2 -- the OUTLINE tool closes a loop and breaks points into
            //     it -- so this is a second door to a trace the table
            //     already records, the way `dt-outline` is.
            //   - DRAW IT MYSELF arms that very tool and steps out of the
            //     way, which is the same door said out loud.
            //   - UPLOAD A SITE PLAN opens TRACE, whose own entries sit
            //     eleven lists up and whose row the table already carries as
            //     INSERT UNDERLAY, present.
            //   - NOT NOW puts the card away and authors nothing.
            //
            // So the list grows by four and the table does not change.
            'DRAW AUTOSITE', 'NOT NOW', 'DRAW IT MYSELF', 'UPLOAD A SITE PLAN',
            // AND THE SITE PLAN DRAWN IN ANOTHER .DRAFT (jb, 6 Nov: "i will
            // draw the site plan on a seperate draft file that i will bring
            // in and place"). It presses the HOLOGRAM chip's BRING IN, whose
            // row the table already carries, so no absence row moves.
            'IMPORT SITE PLAN FROM .DRAFT',
            // AND A FIFTH, FOR THE DRAFTER WHO WOULD RATHER NOT READ THE CARD
            // (Movie, 16 Oct: "put a big button on the bottom that says OK and
            // make it red ... if they click that just put in the best fit based
            // on the sizes / setbacks", and "make it easier for when the user
            // wants to think less and read less").
            //
            // NO ABSENCE ROW MOVES. OK takes the best-fitting tier and then
            // does what DRAW AUTOSITE does -- the same press, reached without
            // choosing a size first -- so it is a second door to the outline
            // row that is already **present**, exactly as DRAW IT MYSELF is.
            'OK',
            // AND THE BEAM QUESTION AFTER AUTO HOUSE (Movie, 19 Oct: "make a
            // popup that says PLACE BEAMS and COLUMS (if they are needed due
            // to span)"). NO ABSENCE ROW MOVES: YES keeps what AUTO BEAM
            // already placed and NOT NOW takes it back out -- both doors to
            // the AUTO BEAM row the table already carries.
            'PLACE BEAMS AND COLUMNS', 'NOT NOW',
            // AND REGISTRATION's ALIGN (Movie, 28 Oct): slides holograms so
            // their green site marks sit on one. It moves holograms, which
            // the MOVE row already carries, so no absence row moves.
            'reg-align',
            // AND THE FOOT LANE'S REPORT A PROBLEM (Movie, 6 Nov: "whenever
            // it bugged out it would give me message about sending the
            // report"). It opens a card that mails a report; it draws
            // nothing and changes nothing on the plan, so no absence row
            // moves.
            'REPORT A PROBLEM',
            // AND ATTACH TO (jb, 27 Nov 2026): which side of a cabinet stands
            // on the wall it just went onto. It turns a piece already made,
            // so no absence row moves.
            'BACK (B)', 'LEFT (L)', 'RIGHT (R)',
            'Save', 'Cancel'].sort(),           // the SAVE AS card
          // THE PAGE ROW'S LIVE DESTINATIONS. Links, not buttons, so they
          // would have slipped past the button census entirely -- and a
          // navigation control that draws nothing is still a control this
          // list has to account for.
          // SETTINGS and STANDARDS join them: destinations in the top bar,
          // and links for the same reason PROJECT is one.
          // AND THE DRIVE-THRU'S QUIET WAY OUT (Movie, 19 Sep). It is a
          // DESTINATION, which is why it is an anchor and not a button --
          // the page row already teaches that a place you go is a link. It
          // draws nothing and builds nothing, so no absence row moves; the
          // board's own check measures the thing Movie actually asked for,
          // which is that it stays quieter than the line above it.
          //
          // CONSTRUCTION DETAILS, NOT PROPERTIES, and that distinction is
          // now a ruling rather than a wording choice -- Movie, same day:
          // "properties is associated with the OBJECTS, the house
          // Construction Details is more appropriate name for the PROJECT
          // information". RD-DOCUMENTS/DEFINITIONS.md carries it.
          anchors: ['PROJECT', 'BONEYARD', 'EXT. FINISH', 'REAL ESTATE PLAN',
            'CONSTRUCTION LAYOUT', 'SPECIFICATIONS',
            // ESTIMATES (Movie, 23 Oct): the last sheet built, a link like the rest.
            'ESTIMATES',
            'SETTINGS', 'STANDARDS',
            // THE ROUGH DRAFTER LOGO (Movie, 12 Oct): back to the entry page.
            // A way out, like the page row; it authors nothing.
            'Rough Drafter — entry page',
            'CLICK HERE TO GO OVER THE CONSTRUCTION DETAILS / SECTIONS FOR YOUR PROJECT',
            // The binder card's way to the binder page, in a new tab (model/38).
            'OPEN BINDER',
            // The foot lane's way to the sign-in page, in a new tab (account.js).
            'SIGN IN',
          ].sort(),
          // DIM SCALE beside AUTO DIMS / HAND DIMS (Movie, 25 Oct): how big
          // the dimension figures are -- the LAYOUT sheet's scale or one he
          // picks. It sizes lettering and builds nothing, so no absence row
          // moves.
          // + ELECTRIC (jb, 6 Dec 2026): the symbol to place by hand on a
          // floor's ELECTRIC card (model/33).
          // + DIMS: ROUGH / ARCHICAD beside DIM SCALE (jb, 19 Dec 2026): how
          // every dimension is drawn; it builds nothing, so no absence row moves.
          // + TEXT: ROUGH / BARLOW beside DIMS (jb, 20 Dec 2026): the lettering
          // on the whole drawing; it builds nothing either.
          selects: ['dim-scale', 'dim-style', 'electric-place', 'file-ext', 'text-style'],
          // THE LENGTH BOX and the SAVE AS name, plus ONE file input -- the
          // drawing picker OPEN hangs on. It is named here rather than
          // counted because this row is what the INSERT UNDERLAY absence
          // rests on; that row's own check asserts the picker takes drawings
          // and not images.
          // AND THE GARAGE'S TWO FIGURES (Movie, 15 Sep: "allow them to
          // enter the size... or 4th option allow them to enter ___FT X
          // ___FT"). They sit on the drive-thru board beside three stock
          // sizes, and they are a SIZE, not a verb: the order carries the
          // pair to the same onOrder seam nothing listens on yet, and the
          // board still authors no entity. So no absence row moves -- but
          // they are named here because this census counts every input in
          // the page whether its board is up or not.
          //
          // The three stock chips are absent from `buttons` above for a
          // real reason rather than an oversight: they exist only while a
          // detached garage entry is chosen, and nothing is chosen at rest.
          // THE ANGLE BOX IS THE SIXTH (Movie, 15 Sep: "we should have a
          // angle textbox actually"). It is TEXT and not number for the
          // reason the length box is: a bearing is typed the way a drafter
          // says it, not spun. It turns the run in hand and authors nothing
          // the length box does not already author.
          //
          // It arrived undeclared -- this
          // check went red naming one more 'text' than the list held, which
          // is the job it advertises. It is the LENGTH box's twin: dead
          // until a run is in hand, so it cannot START one, and it commits
          // through draw-wall's own gesture exactly as the length box does.
          // It authors no entity and moves no point, so no absence row
          // changes.
          // AND THE LESSON'S "Don't show this again" tick, a setting.
          inputs: [
            // + ADD FLOORS (jb, 2 Jan 2027).
            'add-floors-count', 'add-floors-elev', 'add-floors-name','size-w', 'size-d', 'frozen-length', 'frozen-angle',
            'file-input', 'save-as-name', 'garage-lesson-off',
            // SAVE AS's OWNER and ADDRESS boxes, in the file name (18 Dec 2026).
            'save-as-owner', 'save-as-address', 'save-as-start',
            // The ONLINE card's name, password and "remember" tick (28 Nov 2026).
            'online-name', 'online-password', 'online-remember',
            // The binder card's job, file name, password and tick, and SAVE
            // SHELF's "to the binder" tick and job (model/38, 18 Dec 2026).
            'binder-job', 'binder-file', 'binder-password', 'binder-remember',
            'shelf-to-binder', 'shelf-binder-job',
            // THE LENGTH HINT'S "DON'T SHOW THIS AGAIN" (12 Oct), the same
            // kind of switch as the garage lesson's: it puts a note away and
            // authors nothing.
            'length-hint-hide',
            // THE ROOM CORNER CARD'S "DON'T SHOW THIS AGAIN" (jb, 7 Dec 2026),
            // the same kind of switch: a plain drag then moves wall and floor.
            'room-corner-skip',
            // THE CALC TAB'S LINE (18 Oct): a sum typed, never a length drawn.
            'calc-line',
            // TRACE's picker and its card's three boxes: scale, width, and
            // CALIBRATE's real length.
            'trace-file', 'trace-scale', 'trace-width', 'trace-cal-length',
            // The UNDERLAY card's any-kind picker and the TRACE section's DXF / DWG one (13 Nov).
            'underlay-file', 'trace-dxf-file',
            // ROTATE's typed angle, which turns what is held and authors nothing.
            'rotate-angle',
            // THE CLASSIC EDITS' BOXES (9 Nov): OFFSET's distance, FILLET's
            // radius, the base-point ROTATE's degrees and ARRAY's counts and
            // spacings. Each is a number for a gesture that acts on what is
            // drawn or picked; none authors a kind of thing the tool rows
            // do not already name.
            'offset-dist', 'fillet-radius', 'turn-angle',
            'array-cols', 'array-dx', 'array-rows', 'array-dz',
            // and the hologram's .draft picker.
            'hologram-file',
            // THE LOT'S OWN TWO FIGURES (Movie, 13 Oct), behind CUSTOM on
            // the HOW BIG IS THE LOT? card. They are the garage pair's twins
            // nine lines up and read the same way: a SIZE, not a verb. They
            // feed the width and depth DRAW AUTOSITE hands to the outline it
            // writes, and the outline row is already present -- so they
            // author nothing the OUTLINE tool does not, and no absence row
            // moves. Named here, like every other input, because the row
            // INSERT UNDERLAY rests on is "one file input in the whole
            // page" and that only means something if every input is
            // accounted for.
            'lot-w', 'lot-d',
            // THE TURTLE'S FIRST ROW (10 Nov), a direction and a distance, and
            // the OPEN TXT picker that reads a saved notepad back.
            'turtle-dir-0', 'turtle-dist-0', 'notes-open-file',
            // THE GABLE ROOF'S TWO QUESTIONS (Movie, 22 Oct: "ASK overhang
            // (and pitch)"): sizes for the roof the ROOF tool makes.
            'gable-eave', 'gable-pitch',
            // AND THE STAIR'S WIDTH (25 Oct): a size for the stair it places.
            'stair-width',
            // REGISTRATION's two figures on SITE (Movie, 28 Oct): the gap
            // from the lot's green target to the house's gold one. They slide
            // the lot the OUTLINE row already authors, so no absence moves.
            'reg-setback', 'reg-sideyard'].sort(),
          railKinds: ['seat'],
          // EVERY KIND THE PANEL MAY HOLD, and nothing else. No file input,
          // no unlabelled button: an entry this cannot name would arrive as
          // 'BUTTON' or 'INPUT' and fail.
          // THE TEXT LIST WENT (jb, 6 Dec 2026): no level, layer or level
          // delete rows; one delete for what is on screen on the LEVELS line.
          // 'cut-row' is the fallback, which the BONEYARD's SAVE SHELF and
          // OPEN SHELF still land in.
          panelKinds: ['add-level', 'cut-row', 'delete-here',
            'add-shelf', 'shelf-row'].sort(),
          // The column's kinds. SELECTION's three modes and OBJECT TYPE's five
          // filters are named rather than counted for the same reason the keys
          // are not: a control the classifier cannot name arrives as 'button'
          // and fails, which is how the chips were noticed here in the first
          // place.
          //
          // AND THE ASSEMBLY NAME FIELD IS THE PAGE'S FIRST INPUT. That is why
          // it is named here rather than counted: `inputs` above is what the
          // INSERT UNDERLAY row rests on, and an input appearing anywhere on
          // this page has to be accounted for by someone. It is a text field
          // in the tool column, not a file picker -- the underlay row's own
          // check asserts `input[type=file]` is still zero, which is the
          // guarantee that row actually needs.
          // LEVEL LOCK AND BREAK LOCK are the two verbs the level-lock port
          // added, and they are DECLARED here rather than found here later.
          // This list is the reason #401 caught OUTLINE arriving undeclared,
          // and the order for this port says the control goes in it in the
          // same commit for exactly that reason.
          //
          // They live beside ASSEMBLY rather than in the LEVELS panel: a lock
          // is made FROM assemblies, and the assemblies are what the drafter
          // has in his hand when he wants one.
          //
          // AND AN EIGHTH TIME, with the FIXTURE panel -- sixteen chips under
          // four headings, one per catalogue entry. THIS ONE MOVES A ROW, and
          // in the direction only the drafting brush has moved one before:
          // "Place a fixture" was absent from MODEL.html because there was no
          // gesture to place one. There is now, so the absence goes.
          //
          // The census caught it as `button`, which is precisely what that
          // fallback is for -- "a context menu host or a file input smuggled
          // into the slot arrives as 'BUTTON' or 'INPUT' and fails". A new
          // control in the slot that nothing here names is exactly a control
          // that grew without anyone noticing, so it is NAMED rather than the
          // fallback being widened.
          //
          // THE HELP LINE UNDER THEM IS A DIV and so is not counted, which is
          // the same reach this list has always had: it counts what can be
          // pressed or typed into, not what can be read.
          toolKinds: ['assembly-anchor', 'assembly-fixed', 'assembly-loose', 'assembly-name',
            'assembly-start', 'assembly-ungroup',
            // THE CEILING KEY (jb, 29 Nov 2026), see toolKind.
            'ceiling-key',
            'fixture-kind', 'fixture-pop',
            // KITCHEN L1, one control kind (see toolKind).
            'kitchen',
            'level-lock', 'level-lock-break',
            // THE RIGID KEY (jb, 22 Dec 2026), see toolKind.
            'rigid-key',
            // THE FOLD CROSSED OVER on 29 Sep: the PROPERTIES box moved into
            // the slot with the tabs, so it leaves `buttons` above and
            // arrives here. One control, one list, still counted once.
            'props-fold',
            'sel-filter', 'sel-mode',
            // THE SITE PLAN KEY (jb, 9 Nov), see toolKind: the lot card's
            // one door on a drawing with no lot.
            'site-plan-key',
            'tool-key',
            // BATH A and BATH B, one control kind (see toolKind).
            'washroom'].sort(),
          barKinds: ['bar-key'],
        });
    });

  test('INSERT UNDERLAY — the TRACE chip has its own pickers; the drawing picker takes none',
    async ({ page }) => {
      await seeded(page);
      // TWO PICKERS NOW, each taking only its own kind of file: OPEN reads
      // drawings, and TRACE (Movie, 7 Oct) takes the photos and PDFs a
      // drafter traces over. Neither may take the other's.
      const open = page.locator('#file-input');
      const accept = await open.getAttribute('accept');
      expect(accept, 'OPEN names the drawing extensions it reads').toBeTruthy();
      expect(accept.includes('image') || accept.includes('.png') || accept.includes('.pdf'),
        'an underlay is an image or a PDF, and the drawing picker must not take one')
        .toBe(false);
      const trace = await page.locator('#trace-file').getAttribute('accept');
      expect(trace.includes('.pdf') && trace.includes('.jpg') && trace.includes('.png'),
        'TRACE takes photos and PDFs').toBe(true);
      expect(trace.includes('.draft') || trace.includes('json'),
        'and never a drawing').toBe(false);
      // AND A THIRD (Movie, 8 Oct): the HOLOGRAM's, which takes a drawing --
      // another .draft shown under this one -- and never a picture.
      const hologram = await page.locator('#hologram-file').getAttribute('accept');
      expect(hologram.includes('.draft'), 'HOLOGRAM takes a drawing').toBe(true);
      expect(hologram.includes('.pdf') || hologram.includes('.png') || hologram.includes('image'),
        'and never a picture').toBe(false);
      // AND A FOURTH (Movie, 10 Nov): OPEN TXT on the NOTES pad, which takes
      // the .txt SAVE AS TXT wrote -- every page of every tab -- and never a
      // drawing or a picture.
      const notepad = await page.locator('#notes-open-file').getAttribute('accept');
      expect(notepad.includes('.txt'), 'OPEN TXT takes a notepad').toBe(true);
      expect(notepad.includes('.draft') || notepad.includes('.pdf') || notepad.includes('image'),
        'and nothing else').toBe(false);
      // AND TWO MORE (jb, 13 Nov), both on the UNDERLAY card: OPEN ANY FILE
      // takes every kind the three above take and routes by the name, and
      // the TRACE section's takes a DXF or DWG and nothing else.
      const any = await page.locator('#underlay-file').getAttribute('accept');
      expect(any.includes('.draft') && any.includes('.pdf') && any.includes('.png') && any.includes('.dxf'),
        'OPEN ANY FILE takes a drawing, a picture, a PDF and a DXF').toBe(true);
      const cad = await page.locator('#trace-dxf-file').getAttribute('accept');
      expect(cad, 'the TRACE section takes CAD files only').toBe('.dxf,.dwg');
      expect(await page.locator('input[type=file]').count()).toBe(6);
    });

  // T LATCHES THE T-SQUARE since 27 Oct (Movie: "get it working fairly
  // similar to ARCHICAD ... a little better"). Until then `t` was bound in
  // SETTINGS and read by nothing, and this test held it to doing nothing.
  // Now it is the chip's own press: down, then up again -- and still nothing
  // the drawing or the file can show.
  test('T-SQUARE — `t` latches it down and lifts it again, and touches nothing in the drawing or the file',
    async ({ page }) => {
      await seeded(page);
      // LET THE RAIL SETTLE FIRST. The readout carries `rail N ms`, which the
      // seat repaint writes when its pass finishes -- and since the seats now
      // paint ONE PER FRAME to keep the task short, that pass spans several
      // frames after load. Snapshotting mid-pass and comparing afterwards
      // compares two different moments of an instrument, not the effect of a
      // keypress.
      await expect
        .poll(async () => (/rail ([\d.]+) ms/.exec(await readout(page).textContent()) || [])[1],
          { timeout: 5000 })
        .not.toBe('0.00');
      await page.waitForTimeout(200);
      // The paint time is an instrument too: a latched T-square repaints.
      const steady = text => text.replace(/paint [\d.]+ ms/, 'paint ms');
      const before = steady(await readout(page).textContent());
      const beforeFile = JSON.stringify(await h.savedDrawing(page));
      const chip = page.locator('#strip-tsquare');

      await page.keyboard.press('t');
      await expect(chip, 't latches the T-square down').toHaveClass(/\blit\b/);
      await page.keyboard.press('t');
      await expect(chip, 't again lifts it').not.toHaveClass(/\blit\b/);

      expect(steady(await readout(page).textContent()),
        'a T-square that had stowed or dropped anything would change what the page says')
        .toBe(before);
      expect(JSON.stringify(await h.savedDrawing(page)),
        'and it must not have touched the file either').toBe(beforeFile);
    });

  test('BONEYARD — the levels panel offers no way to reach one', async ({ page }) => {
    await seeded(page);
    // The old page reaches the boneyard through a pseudo-level with a NEGATIVE
    // id. If this page could reach it, that is where it would show.
    await h.openModelRail(page);
    const values = (await h.modelLevelList(page)).map(level => String(level.id));
    expect(values.length, 'the panel must list the levels it is read for')
      .toBeGreaterThan(0);
    expect(values.filter(v => Number(v) < 0),
      'a boneyard would appear as a negative pseudo-level id').toEqual([]);
    expect(values.every(v => Number.isFinite(Number(v))),
      'and every option must be a real level id').toBe(true);
  });

  test('SOURCE LINKS have no verb; LEVEL LOCKS now do — and the keys are re-emitted untouched',
    async ({ page }) => {
      // GROUPS LEFT THIS ROW, AND NOW LOCKS HAVE TOO. It first read "LEVEL
      // LOCKS, GROUPS and SOURCE LINKS — no verb"; that stopped being true for
      // GROUPS when ASSEMBLY and UNGROUP landed in the tool column, and it has
      // now stopped being true for LOCKS as well: the level-lock port added
      // LEVEL LOCK and BREAK LOCK beside them. Both times the row moved from
      // absent to present and the TITLE moved with it.
      //
      // That is the whole discipline here. Teaching the control census to
      // accept two new buttons while leaving a title that says they do not
      // exist would be the exact failure the census exists to prevent -- a
      // control on the page that no row mentions, silenced instead of
      // answered. SOURCE LINKS are the only half of the original claim left.
      //
      // The carry-through assertion below still covers groups, and still
      // should: a page that HAS a verb must also hand back untouched the
      // groups nobody touched. What changed is the claim in the title, and
      // leaving that stale while quietly teaching the control census to accept
      // the new buttons would have been the exact failure the census exists to
      // prevent — a control on the page that no row mentions, silenced instead
      // of answered.
      //
      // THE SECOND QUESTION. Once "there is no verb" is established, the thing
      // that matters to a drafter is whether the page HONOURS the key or merely
      // carries it. A page that silently drops a lock is worse than one that
      // cannot set it.
      await seeded(page, `drawing => {
        const levelId = (drawing.walls[0] || {}).levelId;
        drawing.groups = [{ id: 'grp-1', name: 'ASSEMBLY ONE',
          members: (drawing.walls.slice(0, 2)).map(w => w.id) }];
        drawing.levelLocks = [{ id: 'lock-1', name: 'LEVEL LOCK',
          members: ['grp-1', 'grp-2'] }];
        drawing.nextLevelLockId = 2;
        drawing.walls[0].srcId = undefined;
        drawing.washroomLevelId = levelId;
      }`);

      const before = await h.savedDrawing(page);
      expect([before.groups.length, before.levelLocks.length],
        'the fixture must really carry a group and a lock').toEqual([1, 1]);

      await page.locator('#save').click();
      await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
      const after = await h.savedDrawing(page);

      expect({ groups: after.groups, levelLocks: after.levelLocks,
        nextLevelLockId: after.nextLevelLockId },
      'locks have no verb and must come back exactly as they went in; groups '
      + 'now HAVE one, and must still come back untouched when it is not used')
        .toEqual({ groups: before.groups, levelLocks: before.levelLocks,
          nextLevelLockId: before.nextLevelLockId });
    });

  // ── THE MUTATION ─────────────────────────────────────────────────────────
  // A gesture spec that cannot tell a working gesture from a missing one is the
  // `ink > 0` mistake in a new costume. The row mutated is DRAW A WALL and the
  // mutation is recorded in the PR: with `drawPress` made a no-op, the draw
  // test fails on the reload assertion — the wall is not in the file — while
  // every absence test above still passes, which is the other half of the
  // proof: the absences are not passing because the page is broken.
});
