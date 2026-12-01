// REGENERATE AUTO DIMS (jb, 30 Nov 2026): "i deleted some of the autodims, is
// there button we could add so a user can 'REGENERATE' the autodims, delete
// them all off a LEVEL/LAYER and then redraw the autodims" -- "ok put it near
// the other autodim buttons". The chip by AUTO DIMS / HAND DIMS takes every
// auto string off the level and layer being viewed, forgets what was taken
// off, and lays the full set again. HAND DIMS stay; ONE UNDO puts it back.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const V = (x, z) => ({ x, y: 0, z });
const W = (id, a, b, extra = {}) => ({ id, levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: V(...a), end: V(...b), ...extra });
const HOUSE = {
  version: 1, board: 'drafting',
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  walls: [W('n', [0, 0], [30, 0]), W('e', [30, 0], [30, 20]), W('s', [30, 20], [0, 20]), W('w', [0, 20], [0, 0]),
    W('p', [0, 8], [12, 8], { wallType: 'stud_2x4' }), W('q', [12, 0], [12, 20], { wallType: 'stud_2x4' })],
  fenestrations: [{ id: 'f1', wallId: 'w', levelId: 3, view: 'plan', type: 'window', offset: 14, width: 4, sillHeight: 3, headHeight: 6.67 }],
  dimensions: [{ id: 901, start: V(0, 30), end: V(30, 30), levelId: 3, view: 'plan' }],
  lines: [], floors: [], roofs: [], outlines: [], shapes: [], surfaceOpenings: [], stairs: [],
  notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
};

const autoSig = page => page.evaluate(() => (drawing.dimensions || [])
  .filter(d => d.auto && Number(d.levelId) === 3 && (d.view || 'plan') === 'plan')
  .map(d => `${d.layer}|${d.start.x.toFixed(3)},${d.start.z.toFixed(3)}|${d.end.x.toFixed(3)},${d.end.z.toFixed(3)}`).sort());

test('REGENERATE puts back deleted rows and pieces, resets moved text, keeps HAND DIMS, and ONE UNDO undoes it', async ({ page }) => {
  await h.openEditor(page, { drawing: HOUSE, url: '/MODEL.html?level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const regen = page.locator('[data-auto-dims-regen]');
  await expect(regen).toBeHidden();
  await page.evaluate(() => { pressAutoDims(); paint(); });
  await expect(regen).toBeVisible();
  const fresh = await autoSig(page);
  expect(fresh.length).toBeGreaterThan(6);

  // Take a row off, one piece off, and drag a figure: the strings differ.
  await page.evaluate(() => {
    const row = dimensions().filter(d => d.auto && d.layer === 'A-DIMS-INT' && autoDimSide(d) === 'W');
    setSelection(row.map(item => ({ type: 'dimension', item })));
  });
  await page.keyboard.press('Delete');
  await page.evaluate(() => {
    const one = dimensions().find(d => d.auto && d.layer === 'A-DIMS-EXT' && autoDimSide(d) === 'N');
    deleteAutoDimPieces(3, 'plan', [one]);
    const ovr = dimensions().find(d => d.auto && d.layer === 'A-DIMS-OVR');
    ovr.textAt = { along: 2, off: 1 };
    ovr.textSize = 2;
    ovr.divide = 4;
    paint();
  });
  const edited = await autoSig(page);
  expect(edited).not.toEqual(fresh);
  const editedRecords = await page.evaluate(() => JSON.stringify([drawing.autoDimRowsOff, drawing.autoDimPiecesOff]));

  await regen.click();
  expect(await autoSig(page)).toEqual(fresh);
  const state = await page.evaluate(() => ({
    rowsOff: drawing.autoDimRowsOff || null,
    piecesOff: drawing.autoDimPiecesOff || null,
    pointsOff: drawing.autoDimPointsOff || null,
    marked: drawing.dimensions.filter(d => d.auto && (d.textAt || d.textSize || d.divide || d.moved)).length,
    hand: drawing.dimensions.filter(d => !d.auto).map(d => d.id),
    notice: stripNotice,
  }));
  expect(state.rowsOff).toBeNull();
  expect(state.piecesOff).toBeNull();
  expect(state.pointsOff).toBeNull();
  expect(state.marked).toBe(0);
  expect(state.hand).toEqual([901]);
  expect(state.notice).toContain('REGENERATED');

  // ONE UNDO: the edited strings and the records come back.
  await page.keyboard.press('Control+z');
  expect(await autoSig(page)).toEqual(edited);
  expect(await page.evaluate(() => JSON.stringify([drawing.autoDimRowsOff, drawing.autoDimPiecesOff]))).toBe(editedRecords);
  expect(await page.evaluate(() => drawing.dimensions.some(d => d.auto && d.textSize === 2))).toBe(true);
});

test('REGENERATE leaves other levels\' auto dims alone', async ({ page }) => {
  const other = { ...HOUSE, walls: [...HOUSE.walls, ...HOUSE.walls.map(w => ({ ...w, id: `b${w.id}`, levelId: 1 }))],
    dimensions: [...HOUSE.dimensions, { id: 902, auto: true, layer: 'A-DIMS-OVR', start: V(0, -9), end: V(30, -9), levelId: 1, view: 'plan' }] };
  await h.openEditor(page, { drawing: other, url: '/MODEL.html?level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.evaluate(() => { pressAutoDims(); paint(); });
  await page.locator('[data-auto-dims-regen]').click();
  expect(await page.evaluate(() => drawing.dimensions.some(d => d.id === 902))).toBe(true);
});
