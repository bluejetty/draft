// THE LEVELS / LAYERS PANEL on MODEL.html — the rail's editor.
//
// Work order: SKIPPER-LEVELS-AND-RAIL-WORKORDER. Movie: "i will also need the
// LEVELS / LAYERS menu too", and "the level layers should be a tab on the
// right side like in the DC files".
//
// THE PANEL IS A THIRD CONTROL ON ONE PIECE OF STATE, and that is the whole
// risk in it. goToView's own comment already said it for the rail and the
// picker -- "two controls on ONE piece of state, and a seat that left the
// picker behind would put two answers on screen at once" -- and the panel was
// written one function below that warning and broke it anyway: clicking a
// layer row on another level moved the URL, the plan and the picker to STAIR
// while the panel went on lighting PLAN. It looked correct in a screenshot.
// That is what the agreement check below is for.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
// MOVIE'S OWN HOUSE, because the panel is a view of HIS level list: five
// levels, two of them (SITE, ROOF) carrying no layer views at all. A fixture
// where every level looked alike could not tell a derived panel from a
// hard-coded one. proto/README.md says what this file is and is not.
const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'perf-bungalow.draft'), 'utf8'));
// AS THE PAGE READS IT: a CEILING level (id 6) under ROOF on a file saved
// before the CEILING plan existed (jb, 29 Nov 2026; drawing-format.js
// withCeilingLevel). The cards show it; the save leaves it out while
// nothing is drawn on it, so the file is unchanged.
const READ_LEVELS = (() => {
  const list = HOUSE.levels.slice();
  if (!list.some(l => Number(l.id) === 6)) {
    const at = list.findIndex(l => Number(l.id) === 7);
    if (at >= 0) list.splice(at + 1, 0, { id: 6, name: 'CEILING', elev: list[at].elev, visible: true });
  }
  return list;
})();

async function openPanel(page, query = '') {
  await h.openEditor(page, { drawing: HOUSE, bucket: BUCKET, url: `/MODEL.html?mode=night&right=1${query}`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}

// THE TEXT LIST IS GONE (jb, 6 Dec 2026: "we can take out all these text menu
// items (but leave boneyard) but take out the first BONEYARD title leave the
// 2nd title"). The pane is the picture cards, a LEVELS line (+ ADD, DATUM and
// a delete for what is on screen), then the BONEYARD card and its shelves.
const seatLabels = page => page.locator('#view-rail .seat .seat-label').allTextContents();
const seatIds = page => page.locator('#view-rail .seat').evaluateAll(els => els.map(e => e.dataset.seat));

test('the text list is gone: no level, layer, elevation or section rows, one BONEYARD title',
  async ({ page }) => {
    await openPanel(page);
    for (const sel of ['[data-level-row]', '[data-layer]', '[data-view-row]', '[data-delete-level]',
      '[data-delete-cut]', '[data-add-cut]', '[data-no-sections]', '.lv-card[data-level]']) {
      await expect(page.locator(`#levels-panel ${sel}`), `${sel} is still in the pane`).toHaveCount(0);
    }
    // ONE BONEYARD TITLE: the card's own, with + SHELF beside it.
    const titles = await page.locator('#levels-panel .lv-head-title').allTextContents();
    expect(titles.filter(t => /boneyard/i.test(t)), 'the first BONEYARD title is still there')
      .toHaveLength(1);
    await expect(page.locator('#levels-panel [data-boneyard] [data-add-shelf]')).toHaveCount(1);
    // AND WHAT STAYED (jb: "should keep these hey"): + ADD and DATUM.
    await expect(page.locator('#levels-panel [data-add-level]')).toBeVisible();
    await expect(page.locator('#levels-panel .lv-datum')).toHaveText("DATUM 0'");
  });

test('the rail seats what the rows used to offer: ELECTRIC per level, a card per stair',
  async ({ page }) => {
    await openPanel(page);
    const ids = await seatIds(page);
    // EVERY LEVEL WITH AN ELECTRIC VIEW HAS ITS CARD, asked of the module.
    const wanted = await page.evaluate(() => (drawing.levels || [])
      .filter(l => window.DraftLayerViews.layerViewsForLevelId(l.id).some(v => v.id === 'e-power'))
      .filter(l => !window.DraftLayoutPlan.ridesOnFullFloor(drawing, l.id))
      .map(l => `${l.id}:e-power`));
    expect(wanted.length, 'the fixture has no level with an electric plan').toBeGreaterThan(1);
    for (const id of wanted) expect(ids, `${id} has no card`).toContain(id);
    // AFTER THE SECTIONS, where the rail's order always put row 6.
    const lastSection = Math.max(...ids.map((id, i) => (/^S\d+$/.test(id) ? i : -1)));
    expect(ids.indexOf(wanted[0])).toBeGreaterThan(lastSection);
    // ONE CARD PER PLAN STAIR.
    const stairs = await page.evaluate(() => (drawing.stairs || [])
      .filter(st => (st.view || 'plan') === 'plan').map(st => `stair:${st.id}`));
    expect(stairs.length, 'the fixture has no stair').toBeGreaterThan(0);
    expect(ids.filter(id => id.startsWith('stair:')).sort()).toEqual(stairs.slice().sort());

    // AN ELECTRIC CARD OPENS THE ELECTRIC PLAN.
    await page.locator(`#view-rail .seat[data-seat="${wanted[0]}"]`).click();
    await page.waitForTimeout(250);
    expect(await h.modelLevelId(page)).toBe(wanted[0].split(':')[0]);
    expect(await h.modelViewId(page)).toBe('e-power');
    await expect(page.locator(`#view-rail .seat[data-seat="${wanted[0]}"]`)).toHaveClass(/active/);

    // AND A STAIR CARD OPENS THAT STAIR'S SECTION AND PLAN.
    const stairId = stairs[0].split(':')[1];
    const stairLevel = await page.evaluate(id => String(drawing.stairs.find(st => String(st.id) === id).levelId), stairId);
    await page.locator(`#view-rail .seat[data-seat="${stairs[0]}"]`).click();
    await page.waitForTimeout(250);
    expect(await h.modelLevelId(page)).toBe(stairLevel);
    expect(await h.modelViewId(page)).toBe('stair');
    await expect(page.locator('#plan')).toHaveAttribute('data-stair-pane', 'split');
    await expect(page.locator(`#view-rail .seat[data-seat="${stairs[0]}"]`)).toHaveClass(/active/);
  });

test('THE AGREEMENT: a card on another level moves the level, the view, the readout and the rail together',
  async ({ page }) => {
    await openPanel(page);
    // A CARD ON A LEVEL THE DRAFTER IS NOT STANDING ON, and not its default
    // view: goToLevel rebuilt the panel before goToView set the view once, so
    // the lit mark went to the default while the page showed the view asked.
    const standing = await h.modelLevelId(page);
    const target = (await seatIds(page)).find(id => /^\d+:floor$/.test(id) && !id.startsWith(`${standing}:`));
    const [levelId, viewId] = target.split(':');
    await page.locator(`#view-rail .seat[data-seat="${target}"]`).click();
    await page.waitForTimeout(250);
    expect(new URL(page.url()).searchParams.get('level')).toBe(levelId);
    expect(new URL(page.url()).searchParams.get('view')).toBe(viewId);
    expect(await h.modelLevelId(page)).toBe(levelId);
    expect(await h.modelViewId(page)).toBe(viewId);
    expect(await page.locator('#view-rail .seat.active').evaluateAll(els => els.map(e => e.dataset.seat)),
      'the rail lit a different card than the page is showing').toEqual([target]);
  });

test('every chrome hook is still exactly one control', async ({ page }) => {
  await openPanel(page);

  // ONE SELECTOR, ONE CONTROL. The panel's level buttons were first given
  // `data-level-pick` -- the attribute the chrome bar's select carried, and
  // the one model-html-switcher.spec.js drove it by. `[data-level-pick]`
  // then resolved to six elements and four switcher tests failed on strict
  // mode, nineteen minutes into CI, because no spec here had ever run
  // alongside that one.
  //
  // The select is gone and the collision with it cannot recur, but the rule
  // it taught outlived it: a hook a spec drives by must name one thing. The
  // list is the hooks the shell left standing, DELETE among them -- §7a gave
  // the one button two attributes for a while, which is the same fault in
  // the other direction.
  for (const sel of ['[data-model-save]', '[data-file-new]', '[data-file-open]',
    '[data-file-save-as]', '[data-file-ext]', '[data-delete]',
    '[data-tool-key="wall"]', '[data-props-slot]', '[data-levels-panel]']) {
    expect(await page.locator(sel).count(), `${sel} is no longer unique`).toBe(1);
  }
});


test('the pane is in the right-edge group, and collapsing hides the whole rail',
  async ({ page }) => {
    await openPanel(page);
    await expect(page.locator('#levels-panel')).toBeVisible();
    await expect(page.locator('.lv-datum')).toBeVisible();
    await page.locator('#right-tab').click();
    await page.waitForTimeout(200);
    await expect(page.locator('#right-rail')).toHaveAttribute('data-collapsed', '');
    await expect(page.locator('.lv-datum')).not.toBeVisible();
    await expect(page.locator('#view-rail .seat').first()).not.toBeVisible();
    await page.locator('#right-tab').click();
    await page.waitForTimeout(200);
    await expect(page.locator('#right-rail')).not.toHaveAttribute('data-collapsed', '');
    await expect(page.locator('.lv-datum')).toBeVisible();
    const standing = await h.modelLevelId(page);
    const target = (await seatIds(page)).find(id => /^\d+:plan$/.test(id) && !id.startsWith(`${standing}:`));
    await h.pickModelLevel(page, target.split(':')[0]);
    await page.waitForTimeout(250);
    expect(await h.modelLevelId(page)).toBe(target.split(':')[0]);
  });

test('+ ADD appends a real level, and the rail grows by its three cards', async ({ page }) => {
  await openPanel(page);
  const before = await seatLabels(page);
  await page.locator('[data-add-level]').click();
  await page.locator('[data-add-floors-name]').fill('ATTIC');
  await page.locator('[data-add-floors-elev]').fill('20');
  await page.locator('[data-add-floors-empty]').click();
  await page.waitForTimeout(400);
  const after = await seatLabels(page);
  expect(after.length).toBe(before.length + 3);
  expect(after).toContain('ATTIC PLAN (WALLS)');
  expect(after).toContain('ATTIC ELECTRIC');
  // ABOVE THE TOP FLOOR AND BELOW ROOF -- the old page's stacking rule.
  const at = word => after.findIndex(n => n.endsWith(word));
  expect(after.indexOf('ATTIC PLAN (WALLS)')).toBeLessThan(at('2ND FL PLAN (WALLS)'));
  expect(after.indexOf('ATTIC PLAN (WALLS)')).toBeGreaterThan(at('ROOF PLAN'));
  // AND NO STOREY NUMBER: a level a drafter adds himself sits at no storey
  // anybody chose, while the storeys beside it keep theirs.
  expect(after).toContain('1 MAIN FL PLAN (WALLS)');
  await expect(page.locator('[data-model-save]')).toHaveText(/unsaved/i);
});

test('delete cascades: nothing is left pointing at the level that is gone',
  async ({ page }) => {
    await openPanel(page);

    // WHAT THIS ASSERTS AND WHY IT IS NOT THE READOUT. An earlier version
    // checked that the wall and dimension counts fell, and it PASSED with
    // fenestrations, fixtures, stairs, notes and roomTags deleted from the
    // collection list -- which is the exact bug the old page's own comment
    // records having shipped five times. The readout does not carry those
    // five, so the check could not see the thing it was written for.
    //
    // So: take the level's id, delete it, save, and require that NO item in
    // ANY level-owned collection still carries that id. Written over the whole
    // list, so it covers a collection the moment a fixture has one.
    // THE FIRST LEVEL WITH A PLAN CARD, as the rail seats them.
    const victim = await page.evaluate(() => [...document.querySelectorAll('#view-rail .seat[data-seat]')]
      .map(seat => seat.dataset.seat).find(id => /^\d+:plan$/.test(id)).split(':')[0]);
    const before = await h.savedDrawing(page);
    const owned = ['lines', 'walls', 'floors', 'shapes', 'roofs', 'outlines',
      'surfaceOpenings', 'dimensions', 'columns', 'beams', 'fenestrations',
      'fixtures', 'stairs', 'notes', 'roomTags', 'electricDevices', 'underlays'];
    const countOn = (doc, id) => Object.fromEntries(owned
      .map(k => [k, (doc[k] || []).filter(i => i && String(i.levelId) === String(id)).length])
      .filter(([, n]) => n > 0));
    const had = countOn(before, victim);
    // NOT A VACUOUS PASS: the level must actually have owned something, or
    // "nothing points at it afterwards" is true of an empty level.
    expect(Object.keys(had).length,
      `level ${victim} owns nothing — deleting it would prove nothing`)
      .toBeGreaterThan(2);

    await page.evaluate(() => { window.confirm = () => true; });
    await h.pickModelLevel(page, victim);
    await page.locator('[data-delete-here]').click();
    await page.waitForTimeout(300);
    await page.locator('[data-model-save]').click();
    await expect(page.locator('[data-model-save]')).toHaveText(/saved/i, { timeout: 6000 });

    const after = await h.savedDrawing(page);
    expect(countOn(after, victim),
      `these collections were left pointing at deleted level ${victim} `
      + `(it owned ${JSON.stringify(had)})`).toEqual({});
    expect((after.levels || []).map(l => String(l.id)))
      .not.toContain(String(victim));
  });


test('the delete names what is on screen, and is not offered where nothing may go',
  async ({ page }) => {
    await openPanel(page);
    const del = page.locator('[data-delete-here]');
    await h.pickModelLevel(page, 3);
    await expect(del).toHaveText('× 1 MAIN FL');
    // AN ELEVATION IS THE HOUSE'S OWN CUT.
    await h.pickModelCut(page, 'E1');
    await expect(del).toBeHidden();
    // THE CEILING PLAN COMES BACK WITH ITS ROOF.
    await h.pickModelLevel(page, 6);
    await expect(del).toBeHidden();
    // THE BONEYARD's shelves close with their own ×.
    await page.locator('[data-boneyard]').click();
    await expect(del).toBeHidden();
  });

test('deleting the level you are STANDING on moves you to a real one',
  async ({ page }) => {
    await openPanel(page);
    const standing = await h.modelLevelId(page);
    await page.goto(page.url().replace(/([?&])level=\d+/, '$1') + `&level=${standing}`);
    await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
    await page.evaluate(() => { window.confirm = () => true; });
    await page.locator('[data-delete-here]').click();
    await page.waitForTimeout(300);
    const ids = await page.evaluate(() => drawing.levels.map(l => String(l.id)));
    expect(ids, 'the deleted level is still in the drawing').not.toContain(standing);
    const now = new URL(page.url()).searchParams.get('level');
    if (now !== null) {
      expect(ids, 'the URL still names the level that was just deleted').toContain(now);
    }
    expect(ids).toContain(await h.modelLevelId(page));
  });

test('a cancelled confirm deletes nothing', async ({ page }) => {
  await openPanel(page);
  const before = await seatLabels(page);
  await page.evaluate(() => { window.confirm = () => false; });
  await page.locator('[data-delete-here]').click();
  await page.waitForTimeout(200);
  expect(await seatLabels(page)).toEqual(before);
  await expect(page.locator('[data-model-save]'),
    'a cancelled delete marked the drawing dirty').not.toHaveText(/unsaved/i);
});

test('the C key cuts nothing on its own', async ({ page }) => {
  await openPanel(page);
  // THIS PAGE BINDS NO [C]: + CUT is the empty section card.
  const before = await h.savedDrawing(page);
  await page.locator('body').press('c');
  await page.waitForTimeout(200);
  await expect(page.locator('[data-model-save]'),
    'pressing C changed the drawing').not.toHaveText(/unsaved/i);
  expect((await h.savedDrawing(page)).cuts || []).toEqual(before.cuts || []);
});

test('a stored section is deleted from the LEVELS line while standing in it', async ({ page }) => {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, saved }) => {
    saved.cuts = [{ id: 'S1', name: 'S1', elev: 0, levelId: null,
      startPt: { x: -20, z: 0 }, endPt: { x: 30, z: 0 }, dirVec: { x: 0, z: 1 } }];
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, saved: HOUSE });
  await page.goto('/MODEL.html?mode=night&right=1');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await expect(h.sectionSeats(page)).toHaveCount(1);

  // LOOK AT IT FIRST: deleting moves the drafter off a cut that is gone.
  await h.pickModelCut(page, 'S1');
  await page.waitForTimeout(250);
  expect(new URL(page.url()).searchParams.get('view')).toBe('cut:S1');
  await expect(page.locator('[data-delete-here]')).toHaveText('× S1');

  await page.evaluate(() => { window.confirm = () => true; });
  await page.locator('[data-delete-here]').click();
  await page.waitForTimeout(250);
  await expect(h.sectionSeats(page)).toHaveCount(0);
  await expect(page.locator('[data-model-save]')).toHaveText(/unsaved/i);
  expect(new URL(page.url()).searchParams.get('view'),
    'the page is still showing a section the drawing no longer has').not.toBe('cut:S1');
});

test('the BONEYARD is a workspace, and the pane holds no 3D chair', async ({ page }) => {
  await openPanel(page);
  expect(await page.locator('[data-shelf]').count(),
    'the fixture has one shelf and the pane must show it').toBe(1);
  expect(await page.locator('[data-add-shelf]').count(),
    'and + SHELF is a real control').toBe(1);
  await expect(page.locator('[data-boneyard]')).toHaveCount(1);
  await expect(page.locator('[data-view3d]')).toHaveCount(0);
});

test('the cards read as storeys: 1 MAIN FL, 2 2ND FL, and no number on the rest',
  async ({ page }) => {
    // Movie, 19 Sep: "lets name them 0.5 MAIN FL / 1 MAIN FL / 1.5 2ND FL /
    // 2 2ND FL"; and none on "foundation boneyard etc roof site".
    await openPanel(page);
    const labels = await seatLabels(page);
    expect(labels).toContain('1 MAIN FL PLAN (WALLS)');
    expect(labels).toContain('2 2ND FL PLAN (WALLS)');
    expect(labels).toContain('FOUNDATION ELECTRIC');
    expect(labels).toContain('ROOF PLAN');
    expect(labels).toContain('SITE PLAN');
  });

test('the record keeps the name it was saved with, whatever the card reads',
  async ({ page }) => {
    // THE WHOLE REASON THE LABEL IS DERIVED. Written into the record, every
    // file made before today would read MAIN FL while a new one read 1 MAIN
    // FL -- one level under two names depending on when it was saved -- and
    // every lookup that finds a level BY name would break.
    //
    // MEASURED THROUGH A SAVE, not by reading page state: this page has no
    // serializer between the push and the file, so the file is the only place
    // the question can honestly be asked.
    await openPanel(page);
    await expect(page.locator('#save')).toBeEnabled({ timeout: 4000 });
    await page.locator('#save').click();
    await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });

    const stored = await page.evaluate(async bucket => {
      const file = await window.SharedFileStore.loadSharedFile(bucket);
      const raw = JSON.parse(await file.text());
      return (raw.levels || []).map(l => `${l.id}:${l.name}`);
    }, BUCKET);
    expect(stored, 'a label was written into the drawing')
      .toEqual(HOUSE.levels.map(l => `${l.id}:${l.name}`));

    // AND THE LOOKUP BY STORED NAME STILL FINDS IT, which is the thing that
    // would have broken: audit-repros and specs alike do
    // `levels.find(l => l.name === 'MAIN FL')`.
    const found = await page.evaluate(async bucket => {
      const file = await window.SharedFileStore.loadSharedFile(bucket);
      const raw = JSON.parse(await file.text());
      return (raw.levels.find(l => l.name === 'MAIN FL') || {}).id ?? null;
    }, BUCKET);
    expect(found, 'a level can still be found by the name it stores').toBe(3);
  });
