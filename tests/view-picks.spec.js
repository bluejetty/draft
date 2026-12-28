// SEVERAL LINES ON A SECTION, AND THE LINE KEY'S PANEL (jb, 28 Dec 2026):
// "in the SECTION i can't pick multiple lines to Y ASSEBLY them as one" --
// "copy paste for lines also doesn't work in sections" -- "when i pick LINE
// on the drafting menu in section, can the OJ/PROP come up so i can adjust
// it prior to drawing the line". model/43-view-picks.js, showLineToolProps.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const wall = (id, levelId, view, sx, sz, ex, ez) => ({ id, start: P(sx, sz), end: P(ex, ez), levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', refLine: 'left', baseHeight: 0, topHeight: 8 });
const ring = (base, levelId, view) => [wall(base + 1, levelId, view, 0, 0, 30, 0), wall(base + 2, levelId, view, 30, 0, 30, 20),
  wall(base + 3, levelId, view, 30, 20, 0, 20), wall(base + 4, levelId, view, 0, 20, 0, 0)];
const cut = (id, z) => ({ id, name: `S${id}`, levelId: 3, startPt: { x: -5, z }, endPt: { x: 35, z }, dirVec: { x: 0, z: -1 } });
const HOUSE = marks => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'BASEMENT', elev: -9 }],
  activeLevelIdx: 0, nextDrawingItemId: 500, walls: [...ring(100, 3, 'plan'), ...ring(200, 1, 'foundation')],
  floors: [], lines: [{ id: 900, levelId: 3, view: 'plan', start: P(2, 2), end: P(28, 2) }],
  roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [], surfaceOpenings: [],
  stairs: [], notes: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
  cuts: [cut(1, 10), cut(2, 12)], elevationMarks: marks,
});
const line = (id, a, b, extra = {}) => ({ id, cut: 'S1', kind: 'line', a: { u: a[0], e: a[1] }, b: { u: b[0], e: b[1] }, ...extra });
// Three sides of a little box, and one line well away from it.
const BOX = () => [line('l', [-20, 2], [-20, 6]), line('t', [-20, 6], [-12, 6]), line('r', [-12, 6], [-12, 2]),
  line('far', [-6, 3], [-4, 3])];

const open = async (page, marks, view = 'cut:1') => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing: HOUSE(marks), url: `/MODEL.html?left=1&level=3${view ? `&view=${view}` : ''}`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
};
const at = async (page, u, e) => {
  const box = await page.locator('#plan').boundingBox();
  const p = await page.evaluate(({ u, e }) => elevPx({ u, e }), { u, e });
  return { x: box.x + p.x, y: box.y + p.y };
};
const press = async (page, u, e, shift = false) => {
  const p = await at(page, u, e);
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.click(p.x, p.y);
  if (shift) await page.keyboard.up('Shift');
};
const drag = async (page, from, to) => {
  const a = await at(page, ...from), b = await at(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 });
  await page.mouse.move(b.x, b.y, { steps: 3 });
  await page.mouse.up();
};
const picks = page => page.evaluate(() => elevPicks().map(m => m.id).sort());
const marks = page => page.evaluate(() => JSON.parse(JSON.stringify(drawing.elevationMarks)));
const byId = async (page, id) => (await marks(page)).find(m => m.id === id);

test('Shift+click picks several lines, Y joins them, a press on one drags the lot, Y breaks them apart', async ({ page }) => {
  await open(page, BOX());
  await press(page, -20, 4);
  await press(page, -16, 6, true);
  await press(page, -12, 4, true);
  await press(page, -5, 3, true);
  expect(await picks(page)).toEqual(['far', 'l', 'r', 't']);
  await press(page, -5, 3, true);
  expect(await picks(page), 'Shift on a picked one takes it out').toEqual(['l', 'r', 't']);
  await page.keyboard.press('y');
  await expect(page.locator('#strip-message')).toContainText(/ASSEMBLY made: 3/i);
  const joined = await marks(page);
  expect(new Set(joined.filter(m => m.id !== 'far').map(m => m.group)).size).toBe(1);
  expect(joined.find(m => m.id === 'far').group).toBeUndefined();
  // Let go, then one press on one side has them all.
  await press(page, -5, 3);
  expect(await picks(page)).toEqual(['far']);
  await press(page, -20, 4);
  expect(await picks(page)).toEqual(['l', 'r', 't']);
  await drag(page, [-20, 4], [-22, 5]);
  for (const was of BOX().slice(0, 3)) {
    const m = await byId(page, was.id);
    expect(m.a.u - was.a.u).toBeCloseTo(-2, 1);
    expect(m.b.e - was.b.e).toBeCloseTo(1, 1);
  }
  expect((await byId(page, 'far')).a).toEqual({ u: -6, e: 3 });
  await page.keyboard.press('Control+z');
  expect((await byId(page, 't')).a, 'one UNDO for the lot').toEqual({ u: -20, e: 6 });
  await page.keyboard.press('y');
  await expect(page.locator('#strip-message')).toContainText(/broken apart/i);
  expect((await marks(page)).some(m => m.group)).toBe(false);
  await press(page, -20, 4);
  expect(await picks(page)).toEqual(['l']);
});

test('a drag from empty view boxes them: left to right what is inside, right to left what it touches', async ({ page }) => {
  await open(page, BOX());
  const pin = await page.evaluate(() => ({ ...elevFrame }));
  await drag(page, [-21, 7], [-15, 1]);
  expect(await picks(page)).toEqual(['l']);
  await drag(page, [-15, 1], [-21, 7]);
  expect(await picks(page)).toEqual(['l', 't']);
  expect(await page.evaluate(() => ({ ...elevFrame })), 'the view stood still').toEqual(pin);
  // An empty click lets them go.
  await press(page, -9, 8);
  expect(await picks(page)).toEqual([]);
});

test('Y first, then click the lines, then Y joins them', async ({ page }) => {
  await open(page, BOX());
  await page.keyboard.press('y');
  await press(page, -20, 4);
  await press(page, -16, 6);
  await page.keyboard.press('y');
  await expect(page.locator('#strip-message')).toContainText(/ASSEMBLY made: 2/i);
  expect((await marks(page)).filter(m => m.group).map(m => m.id)).toEqual(['l', 't']);
  expect(await page.evaluate(() => activeTool)).toBe('select');
});

test('Ctrl+C and Ctrl+V copy the picked lines beside themselves, and onto another section where they stood', async ({ page }) => {
  await open(page, BOX().map(m => (m.id === 'far' ? m : { ...m, group: 'g1', style: 'dashed' })));
  await press(page, -20, 4);
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  let now = await marks(page);
  expect(now).toHaveLength(7);
  const fresh = now.slice(4);
  expect(await picks(page), 'the copies are the ones in hand').toEqual(fresh.map(m => m.id).sort());
  expect(new Set(now.map(m => m.id)).size).toBe(7);
  expect(new Set(fresh.map(m => m.group)).size, 'joined, as a lot of their own').toBe(1);
  expect(fresh[0].group).not.toBe('g1');
  expect(fresh.every(m => m.style === 'dashed')).toBe(true);
  expect(fresh[0].a.u).toBeGreaterThan(-20);
  await page.keyboard.press('Control+z');
  expect(await marks(page), 'one UNDO takes the copy off').toHaveLength(4);
  // S2, by the foot's PASTE button.
  await page.evaluate(() => { const c = drawing.cuts.find(x => x.name === 'S2'); goToView(`cut:${c.id}`); });
  await expect.poll(() => page.evaluate(() => activeCut()?.name)).toBe('S2');
  await expect(page.locator('#paste')).toBeVisible();
  await page.locator('#paste').click();
  now = (await marks(page)).filter(m => m.cut === 'S2');
  expect(now).toHaveLength(3);
  expect(now[0].a).toEqual({ u: -20, e: 2 });
});

test('several lines share the LINE panel, and DELETE takes them all in one UNDO', async ({ page }) => {
  await open(page, BOX());
  await page.keyboard.press('Control+a');
  expect(await picks(page)).toHaveLength(4);
  const objprop = page.locator('#objprop');
  if (!await objprop.isVisible()) await page.evaluate(() => setObjOpen(true));
  await expect(objprop.locator('[data-objprop-title]')).toContainText('LINE ×4');
  await objprop.locator('[data-line-style="dashed"]').click();
  expect((await marks(page)).every(m => m.style === 'dashed')).toBe(true);
  await page.locator('#plan').focus().catch(() => {});
  await page.keyboard.press('Delete');
  expect(await marks(page)).toHaveLength(0);
  await page.keyboard.press('Control+z');
  expect((await marks(page)).map(m => m.id)).toEqual(['l', 't', 'r', 'far']);
});

test('a joined lot is still joined in the saved file', async ({ page }) => {
  await open(page, BOX());
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+g');
  const read = await page.evaluate(() => window.DraftDrawingFormat.elevationMarks(JSON.parse(JSON.stringify(drawing.elevationMarks))));
  expect(read.map(m => m.group)).toEqual(['g1', 'g1', 'g1', 'g1']);
});

for (const view of ['cut:1', '']) {
  test(`LINE up shows the next line's settings in OBJ / PROP ${view ? 'on a section' : 'on the plan'}`, async ({ page }) => {
    await open(page, [], view);
    const objprop = page.locator('#objprop');
    if (!await objprop.isVisible()) await page.evaluate(() => setObjOpen(true));
    await page.keyboard.press('l');
    await expect(objprop.locator('[data-objprop-title]')).toContainText('NEXT LINE');
    const undo = await page.evaluate(() => undoStack.length);
    await objprop.locator('[data-line-weight="4"]').click();
    await objprop.locator('[data-line-style="dashed"]').click();
    // L starts as a CONSTRUCTION LINE; this pick is a plain one.
    await expect(objprop.locator('[data-line-construction="construction"]')).toHaveAttribute('aria-pressed', 'true');
    await objprop.locator('[data-line-construction="line"]').click();
    await expect(objprop.locator('[data-line-construction="line"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(objprop.locator('[data-line-weight="4"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => undoStack.length), 'nothing drawn was changed').toBe(undo);
    expect(await page.evaluate(() => activeTool)).toBe('line');
    const box = await page.locator('#plan').boundingBox();
    await page.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.45);
    await page.mouse.click(box.x + box.width * 0.55, box.y + box.height * 0.45);
    const drawn = await page.evaluate(v => (v ? drawing.elevationMarks : drawing.lines).slice(-1)[0], view);
    expect(drawn.weight).toBe(4);
    expect(drawn.style).toBe('dashed');
    expect(drawn.constructionLine).toBeUndefined();
    // Put down, the box goes back to waiting.
    await page.keyboard.press('Escape');
    await page.keyboard.press('s');
    await expect(objprop.locator('[data-objprop-title]')).not.toContainText('NEXT LINE');
  });
}

for (const view of ['cut:1', '']) {
  test(`A up shows the next shape's settings in OBJ / PROP ${view ? 'on a section' : 'on the plan'}`, async ({ page }) => {
    await open(page, [], view);
    const objprop = page.locator('#objprop');
    if (!await objprop.isVisible()) await page.evaluate(() => setObjOpen(true));
    await page.keyboard.press('a');
    await expect(objprop.locator('[data-objprop-title]')).toContainText('NEXT SHAPE');
    await expect(objprop.locator(`[data-shape-style="${view ? 'solid' : 'dashed'}"]`)).toHaveAttribute('aria-pressed', 'true');
    const undo = await page.evaluate(() => undoStack.length);
    await objprop.locator('[data-shape-hatch="diagonal"]').click();
    await objprop.locator('[data-shape-style="dotted"]').click();
    await expect(objprop.locator('[data-shape-hatch="diagonal"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => undoStack.length), 'nothing drawn was changed').toBe(undo);
    const box = await page.locator('#plan').boundingBox();
    for (const [x, y] of [[0.42, 0.42], [0.52, 0.42], [0.52, 0.55]]) await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
    await page.keyboard.press('Enter');
    const drawn = await page.evaluate(v => (v ? drawing.elevationMarks : drawing.shapes).slice(-1)[0], view);
    expect(drawn.hatch).toBe('diagonal');
    expect(drawn.style).toBe('dotted');
  });
}

test('a TRAY is no plain shape: OBJ / PROP offers it no hatch', async ({ page }) => {
  await open(page, [], '');
  await page.evaluate(() => { setObjOpen(true); setTool('shape'); floorChoice = 'tray'; markFloorChoice(); renderObjProp(); });
  expect(await page.evaluate(() => activeTool)).toBe('shape');
  await expect(page.locator('#objprop [data-shape-tool-panel]')).toHaveCount(0);
  await page.evaluate(() => { setTool('select'); setTool('shape'); });
  await expect(page.locator('#objprop [data-shape-tool-panel]')).toHaveCount(1);
});
