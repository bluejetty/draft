// FRAME, MULLION AND COLOUR ON WINDOWS AND DOORS (jb, 28 Nov 2026):
//
//   "an option for windows and doors to change the FRAME material/color/
//    thickness and also the MULLION material/color"
//   "it would be nice to be able to change all windows as one. all doors as
//    one and then also un'connect' a 'special door that needs different
//    colors or specs etc"
//
// MAIN WINDOWS / MAIN DOORS live on the drawing (openingLook); SPECIAL gives
// the picked opening a record of its own (look) that MAIN no longer reaches.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const V = (x, z) => ({ x, y: 0, z });
const MAIN_FL = 3;

const opening = (id, wallId, offset, type, extra = {}) => ({
  id, wallId, levelId: MAIN_FL, view: 'plan', type, offset, width: type === 'door' ? 3 : 4,
  sillHeight: type === 'door' ? 0 : 3, headHeight: type === 'door' ? 6 + 8 / 12 : 7, ...extra,
});
const file = () => ({
  version: 1,
  levels: [{ id: MAIN_FL, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0,
  walls: [
    ['n', V(-10, -10), V(10, -10)], ['e', V(10, -10), V(10, 10)],
    ['s', V(10, 10), V(-10, 10)], ['w', V(-10, 10), V(-10, -10)],
  ].map(([id, start, end]) => ({ id, start, end, levelId: MAIN_FL, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' })),
  lines: [], floors: [], roofs: [], dimensions: [],
  fenestrations: [
    opening('w1', 'n', 10, 'window', { casement: 'double' }),
    opening('w2', 'n', 4, 'window'),
    opening('d1', 's', 10, 'door', { doorType: 'ext', doorStyle: 'single' }),
  ],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [],
  groups: [], levelLocks: [], underlays: [],
});

async function open(page) {
  await h.openEditor(page, { drawing: file(), bucket: BUCKET, url: '/MODEL.html?left=1&right=1', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
async function save(page) {
  await expect(page.locator('#save')).toBeEnabled({ timeout: 4000 });
  await page.locator('#save').click();
  await expect(page.locator('#save')).toHaveText('SAVED', { timeout: 6000 });
}
// The file as saved, and what each opening WEARS by the shared rule.
const saved = page => page.evaluate(async bucket => {
  const raw = JSON.parse(await (await window.SharedFileStore.loadSharedFile(bucket)).text());
  const F = window.DraftDrawingFormat;
  const main = F.openingLook(raw.openingLook);
  const levelIds = new Set((raw.levels || []).map(level => Number(level.id)));
  const wears = Object.fromEntries(F.fenestrations(raw.fenestrations, levelIds)
    .map(o => [o.id, F.resolveOpeningLook(main, o)]));
  return { main: raw.openingLook || null, own: Object.fromEntries(raw.fenestrations.map(o => [o.id, o.look || null])), wears };
}, BUCKET);
const pick = async (page, x, z) => {
  await h.armFromRail(page, 'select');
  const f = await h.planFrame(page);
  await page.mouse.click(...f.at(x, z));
  await page.waitForTimeout(150);
};
const look = page => page.locator('#props-slot [data-opening-look]');
const chip = (page, row, value) => look(page).locator(`[data-prop-row="${row}"] [data-prop-value="${value}"]`);

test('MAIN WINDOWS changes every window; SPECIAL disconnects one; MAIN takes it back', async ({ page }) => {
  await open(page);
  await pick(page, 0, -10);
  await expect(look(page)).toHaveAttribute('data-opening-look', 'window');
  await expect(look(page)).toContainText('MAIN WINDOWS');
  // Untouched, every window is white vinyl with a 2" frame.
  await expect(chip(page, 'frame', 'vinyl')).toHaveAttribute('aria-pressed', 'true');

  await chip(page, 'frame', 'aluminum').click();
  await chip(page, 'frame colour', 'black').click();
  await save(page);
  let s = await saved(page);
  expect(s.main.window).toEqual({ frameMaterial: 'aluminum', frameColor: '#26282a' });
  expect(s.wears.w1.frameMaterial).toBe('aluminum');
  expect(s.wears.w2.frameMaterial, 'the other window follows MAIN too').toBe('aluminum');
  expect(s.wears.w2.frameColour).toBe('#26282a');
  // Mullions are the frame's colour until told otherwise.
  expect(s.wears.w1.mullionColour).toBe('#26282a');
  expect(s.wears.d1.frameMaterial, 'doors are their own MAIN').toBe('vinyl');

  // SPECIAL: this window alone.
  await look(page).locator('[data-prop-row="opening look link"] [data-prop-value="special"]').click();
  await expect(look(page).locator('[data-opening-look-says]')).toHaveAttribute('data-opening-look-says', 'special');
  await chip(page, 'frame colour', 'bronze').click();
  await chip(page, 'mullion colour', 'white').click();
  const width = look(page).locator('[data-prop-row="frame width"] input');
  await width.fill('4');
  await width.press('Enter');
  await save(page);
  s = await saved(page);
  expect(s.own.w1).toEqual({ frameMaterial: 'aluminum', frameColor: '#5b4a3a', mullionColor: '#f4f3ee', frameIn: 4 });
  expect(s.wears.w1.special).toBe(true);
  expect(s.wears.w1.frameIn).toBe(4);
  expect(s.wears.w2.frameColour, 'MAIN is untouched by a SPECIAL').toBe('#26282a');
  expect(s.wears.w2.frameIn).toBe(2);

  // And a MAIN change no longer reaches it.
  await pick(page, -6, -10);
  await expect(look(page).locator('[data-opening-look-says]')).toHaveAttribute('data-opening-look-says', 'main');
  await chip(page, 'frame', 'wood').click();
  await save(page);
  s = await saved(page);
  expect(s.wears.w2.frameMaterial).toBe('wood');
  expect(s.wears.w1.frameMaterial, 'the SPECIAL keeps its own').toBe('aluminum');

  // MAIN puts it back.
  await pick(page, 0, -10);
  await look(page).locator('[data-prop-row="opening look link"] [data-prop-value="main"]').click();
  await save(page);
  s = await saved(page);
  expect(s.own.w1).toBe(null);
  expect(s.wears.w1.frameMaterial).toBe('wood');
});

test('a door has FRAME and DOOR COLOUR (no mullion), for all doors at once', async ({ page }) => {
  await open(page);
  await pick(page, 0, 10);
  await expect(look(page)).toHaveAttribute('data-opening-look', 'door');
  await expect(look(page)).toContainText('MAIN DOORS');
  await expect(look(page).locator('[data-prop-row="mullion"]')).toHaveCount(0);
  await chip(page, 'door colour', 'black').click();
  await chip(page, 'frame', 'steel').click();
  await save(page);
  const s = await saved(page);
  expect(s.main.door).toEqual({ slabColor: '#26282a', frameMaterial: 'steel' });
  expect(s.wears.d1.slabColour).toBe('#26282a');
  expect(s.wears.d1.frameColour).toBe('#55595d');
  expect(s.wears.w1.slabColour).toBe(null);
});
