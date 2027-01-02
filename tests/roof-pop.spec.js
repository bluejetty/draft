// THE ROOF KEY'S POP-UP and ROOF VENT COPY / PASTE (jb, 13 Dec 2026):
// "can we put the roof vent button as a subbutton of the roof button, make
// 2 subbuttons 1 for roof and 1 for the vents (will probably add more later"
// and "also can i copy a 'roof vent and paste (like how the elec stuff is
// pasted) so i can place them wherever else i need them".
//
// model/34-roof-vents.js builds the pop-up from ROOF_POP_CHOICES and hands
// pasteHeld (model/08) a vent's landing.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const RING = [[0, 0], [40, 0], [40, 26], [0, 26]];
const M = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x6', refLine: 'left', baseHeight: 0, topHeight: 8 });
const ROOF = { id: 'roof-1', levelId: 7, sourceLevelId: 3,
  points: [[-2, -2], [42, -2], [42, 28], [-2, 28]].map(([x, z]) => ({ x, y: 0, z })),
  edges: ['eave', 'gable', 'eave', 'gable'], overhang: 2, pitch: 6, fascia: 5.5, garage: false, layer: 'A-ROOF' };
const FIXTURE = {
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 8 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 1, nextDrawingItemId: 40,
  walls: RING.map((a, i) => M(['n', 'e', 's', 'w'][i], a, RING[(i + 1) % 4])),
  lines: [], floors: [], roofs: [ROOF], dimensions: [], fixtures: [],
  fenestrations: [], outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  roofVents: [
    { id: 'rv-1', levelId: 7, point: { x: 10, z: 11.5 }, rot: 0, roofId: 'roof-1', ridge: 'r-a' },
    { id: 'rv-2', levelId: 7, point: { x: 20, z: 11.5 }, rot: 0, roofId: 'roof-1', ridge: 'r-a' },
  ],
};

async function open(page) {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing: FIXTURE, url: '/MODEL.html?level=7&left=1&lpane=build' });
  await page.evaluate(() => { view.cx = 20; view.cz = 13; view.scale = 18; paint(); });
  return h.planFrame(page);
}
const pick = (page, ids) => page.evaluate(ids => {
  setSelection(drawing.roofVents.filter(v => ids.includes(v.id)).map(item => ({ type: 'roofvent', item })));
  paint();
}, ids);

test('ROOF VENT has no key of its own: hovering ROOF shows ROOF and ROOF VENT, built from one list', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page);
  await expect(page.locator('[data-tool-key="roofvent"]')).toHaveCount(0);
  await page.locator('[data-tool-key="roof"]').hover();
  await expect(page.locator('#roof-pop')).toBeVisible();
  await expect(page.locator('#roof-pop [data-roof-pop-choice]')).toHaveText(['ROOF', 'ROOF VENT', 'ROOF DRAIN', 'SCUPPER']);
  expect(await page.evaluate(() => window.ModelRoofPop.choices.map(c => c.tool))).toEqual(['roof', 'roofvent', 'roofdrain', 'roofscupper']);
  await page.locator('[data-roof-pop-choice="roofvent"]').click();
  expect(await page.evaluate(() => activeTool)).toBe('roofvent');
  await expect(page.locator('[data-tool-key="roof"]'), 'the ROOF key stays lit').toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#roof-pop')).toBeHidden();
  // A plain press on the key is ROOF, as it always was.
  await page.evaluate(() => setTool(RESTING_TOOL));
  await page.locator('[data-tool-key="roof"]').click();
  expect(await page.evaluate(() => activeTool)).toBe('roof');
  // And the ROOF choice arms ROOF.
  await page.evaluate(() => setTool(RESTING_TOOL));
  await page.mouse.move(700, 450);
  await page.locator('[data-tool-key="roof"]').hover();
  await page.locator('[data-roof-pop-choice="roof"]').click();
  expect(await page.evaluate(() => activeTool)).toBe('roof');
  expect(errors).toEqual([]);
});

test('a roof vent copies and pastes 2 ft over, new id, no ridge, picked; one UNDO', async ({ page }) => {
  await open(page);
  await pick(page, ['rv-1']);
  await page.locator('#copy').click();
  await expect(page.locator('#paste')).toBeVisible();
  await page.locator('#paste').click();
  const all = await page.evaluate(() => drawing.roofVents.map(v => ({ ...v })));
  expect(all).toHaveLength(3);
  const copy = all[2];
  expect(copy.id).not.toBe('rv-1');
  expect(copy.levelId).toBe(7);
  expect(copy.ridge).toBeUndefined();
  expect(copy.point.x).toBeCloseTo(12, 3);
  expect(copy.point.z).toBeCloseTo(11.5, 3);
  expect(await page.evaluate(() => selection.map(en => en.item.id))).toEqual([copy.id]);
  expect(String(await page.evaluate(() => stripNotice))).toContain('PASTED 1 roof vent');
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => drawing.roofVents.length)).toBe(2);
});

test('two pasted vents drag as one; a paste off the ROOF plan is refused', async ({ page }) => {
  const { at } = await open(page);
  await page.evaluate(() => { snapOn = false; });
  await pick(page, ['rv-1', 'rv-2']);
  expect(await page.evaluate(() => { const n = copySelection(); return n ? pasteHeld() : 0; })).toBe(2);
  const [a, b] = await page.evaluate(() => drawing.roofVents.slice(2).map(v => ({ ...v.point })));
  expect(b.x - a.x).toBeCloseTo(10, 3);
  // Drag the first of the pair 4 ft down: the other follows.
  await page.mouse.move(...at(a.x, a.z));
  await page.mouse.down();
  await page.mouse.move(...at(a.x, a.z + 2), { steps: 4 });
  await page.mouse.move(...at(a.x, a.z + 4), { steps: 4 });
  await page.mouse.up();
  const [a2, b2] = await page.evaluate(() => drawing.roofVents.slice(2).map(v => ({ ...v.point })));
  expect(a2.z - a.z).toBeGreaterThan(3);
  expect(b2.z - b.z).toBeCloseTo(a2.z - a.z, 2);
  expect(b2.x - a2.x).toBeCloseTo(10, 2);
  // On MAIN FL the paste is refused and says why.
  await h.pickModelLayer(page, 3, 'plan');
  expect(Number(await page.evaluate(() => activeLevelId()))).toBe(3);
  const n = await page.evaluate(() => pasteHeld());
  expect(n).toBe(0);
  expect(String(await page.evaluate(() => stripNotice))).toContain('pastes on the ROOF plan');
  expect(await page.evaluate(() => drawing.roofVents.length)).toBe(4);
});
