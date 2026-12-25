// COPY / PASTE ELECTRIC SYMBOLS (jb, 12 Dec 2026): "can i make the electric
// symbols so i can COPY and then PASTE in a new location" -- "can you drop
// the electric symbol a foot or 2 over from the original copied one". COPY
// used to say NOTHING COPIED for an outlet, naming holes, deck stairs and
// window wells. A pasted symbol is HAND, has an id of its own, lands 2 ft
// over (a wall one along its wall), keeps a wire only to a switch copied
// with it, pastes onto another floor's walls, and several picked drag as one.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const M = (id, a, b, levelId = 3) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId, view: 'plan', wallType: 'stud_2x6', baseHeight: 0, topHeight: 8 });
const RING = [[0, 0], [24, 0], [24, 16], [0, 16]];
const ring = (levelId, p) => RING.map((a, i) => M(`${p}${['n', 'e', 's', 'w'][i]}`, a, RING[(i + 1) % 4], levelId));
const FILE = () => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 60,
  walls: [...ring(3, 'm'), ...ring(5, 'u')], lines: [], floors: [], roofs: [], dimensions: [], fixtures: [],
  fenestrations: [], outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  electricDevices: [
    { id: 'ae-o1', levelId: 3, kind: 'outlet', wallId: 'mn', offset: 6, side: 1, auto: true },
    { id: 'ae-s1', levelId: 3, kind: 'switch', wallId: 'mw', offset: 3, side: 1, auto: true },
    { id: 'ae-l1', levelId: 3, kind: 'light', at: { x: 12, y: 0, z: 8 }, switchId: 'ae-s1', auto: true },
    { id: 'ae-l2', levelId: 3, kind: 'light', at: { x: 6, y: 0, z: 8 }, switchId: 'ae-s1', auto: true },
  ],
});

async function open(page, level = 3) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: FILE(), url: `/MODEL.html?left=1&right=1&level=${level}&view=e-power&mode=day`, webgl: false });
  await page.evaluate(() => { localStorage.removeItem('model.electricHidden'); view.cx = 12; view.cz = 8; view.scale = 34; paint(); });
}
const devices = page => page.evaluate(() => JSON.parse(JSON.stringify(drawing.electricDevices || [])));
const pick = (page, ids) => page.evaluate(list => {
  setSelection(drawing.electricDevices.filter(d => list.includes(d.id)).map(item => ({ type: 'electric', item })));
  paint();
}, ids);
const copyPaste = page => page.evaluate(() => { const n = copySelection(); return n ? pasteHeld() : 0; });

test('COPY and PASTE buttons: an outlet picked shows PASTE', async ({ page }) => {
  await open(page);
  await pick(page, ['ae-o1']);
  await page.locator('#copy').click();
  await expect(page.locator('#paste')).toBeVisible();
  expect(String(await page.evaluate(() => stripNotice))).not.toContain('NOTHING COPIED');
  await page.locator('#paste').click();
  expect(await devices(page)).toHaveLength(5);
});

test('an outlet copies and pastes 2 ft along its wall, HAND, new id, picked; one UNDO', async ({ page }) => {
  await open(page);
  await pick(page, ['ae-o1']);
  expect(await copyPaste(page)).toBe(1);
  const all = await devices(page);
  expect(all).toHaveLength(5);
  const copy = all[4];
  expect(copy).toMatchObject({ kind: 'outlet', wallId: 'mn', side: 1, levelId: 3 });
  expect(copy.offset).toBeCloseTo(8, 2);
  expect(copy.auto).toBeUndefined();
  expect(copy.id).not.toBe('ae-o1');
  expect(String(await page.evaluate(() => stripNotice))).not.toContain('NOTHING COPIED');
  expect(await page.evaluate(() => selection.map(en => en.item.id))).toEqual([copy.id]);
  // REGENERATE keeps it: it is the drafter's.
  const regen = page.locator('[data-electric-chip="regen"]');
  if (await regen.isVisible()) {
    await regen.click();
    expect((await devices(page)).find(d => d.id === copy.id)).toMatchObject({ wallId: 'mn', side: 1 });
  }
});

test('one UNDO takes the paste back', async ({ page }) => {
  await open(page);
  await pick(page, ['ae-o1']);
  await copyPaste(page);
  expect(await devices(page)).toHaveLength(5);
  await page.keyboard.press('Control+z');
  expect(await devices(page)).toHaveLength(4);
});

test('a switch and its lights paste wired to each other; a light copied alone has no wire', async ({ page }) => {
  await open(page);
  await pick(page, ['ae-s1', 'ae-l1']);
  await copyPaste(page);
  let all = await devices(page);
  const sw = all.find((d, i) => i >= 4 && d.kind === 'switch');
  const lt = all.find((d, i) => i >= 4 && d.kind === 'light');
  expect(sw.offset).toBeCloseTo(5, 2);
  expect(lt.at.x).toBeCloseTo(14, 2);
  expect(lt.at.z).toBeCloseTo(8, 2);
  expect(lt.switchId).toBe(sw.id);
  expect(lt.auto).toBeUndefined();

  await pick(page, ['ae-l2']);
  await copyPaste(page);
  all = await devices(page);
  const alone = all[all.length - 1];
  expect(alone.kind).toBe('light');
  expect(alone.switchId).toBeUndefined();
  // The originals keep their wires.
  expect(all.find(d => d.id === 'ae-l2').switchId).toBe('ae-s1');
});

test('copied on MAIN FL, pasted on 2ND FL: the outlet lands on that floor\'s wall', async ({ page }) => {
  await open(page);
  await pick(page, ['ae-o1', 'ae-l1']);
  await page.evaluate(() => copySelection());
  await h.pickModelLayer(page, 5, 'e-power');
  expect(Number(await page.evaluate(() => activeLevelId()))).toBe(5);
  await page.evaluate(() => pasteHeld());
  const all = await devices(page);
  const out = all.find(d => d.levelId === 5 && d.kind === 'outlet');
  expect(out).toMatchObject({ wallId: 'un', side: 1 });
  expect(out.offset).toBeCloseTo(8, 2);
  expect(all.find(d => d.levelId === 5 && d.kind === 'light')).toBeTruthy();
});

test('NOTHING COPIED no longer lists holes and window wells for what was not picked', async ({ page }) => {
  await open(page);
  const said = await page.evaluate(() => {
    setSelection([{ type: 'hole', item: { id: 'x' } }]);
    copySelection();
    return String(stripNotice);
  });
  // A hand-cut hole copies now (jb, 25 Dec 2026); a stair's says so.
  expect(said).toContain('hole');
  expect(said).not.toContain('DECK STAIR');
  expect(said).not.toContain('WINDOW WELL');
});

test('several picked drag together: the others keep their distance', async ({ page }) => {
  await open(page);
  await pick(page, ['ae-l1', 'ae-l2']);
  const { at } = await h.planFrame(page);
  const [x0, y0] = at(12, 8), [x1, y1] = at(12, 11);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move(x0, (y0 + y1) / 2, { steps: 4 });
  await page.mouse.move(x1, y1, { steps: 4 });
  await page.mouse.up();
  const all = await devices(page);
  const l1 = all.find(d => d.id === 'ae-l1'), l2 = all.find(d => d.id === 'ae-l2');
  expect(l1.at.z).toBeCloseTo(11, 0);
  expect(l2.at.z).toBeCloseTo(11, 0);
  expect(l2.at.x).toBeCloseTo(6, 0);
  expect(l1.auto).toBeUndefined();
  expect(l2.auto).toBeUndefined();
});
