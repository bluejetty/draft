// ROOM TAG: AREA OFF BY DEFAULT, TAB STEPS THE NAME (jb, 30 Nov 2026).
//
// jb: "for the ROOM TAG can we have the AREA OFF by default - just show the
// room name. and can i have a few room names change by pressing tab when
// i'm placing it ... the first name to be BEDROOM 1 (once a bedroom is
// placed make the next one BEDROOM 2) ... BEDROOM (1), WC (1), KITCHEN,
// LIVING RM, DINING RM, ENTRY, GARAGE, UTIL., MECH."
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const V = (x, z) => ({ x, y: 0, z });
const MAIN_FL = 3;
const FILE = {
  version: 1,
  levels: [{ id: 1, name: 'FOUNDATION', elev: -8 }, { id: MAIN_FL, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 1,
  board: 'drafting',
  walls: [
    ['n', V(-20, -20), V(20, -20)], ['e', V(20, -20), V(20, 20)],
    ['s', V(20, 20), V(-20, 20)], ['w', V(-20, 20), V(-20, -20)],
  ].map(([id, start, end]) => ({ id, start, end, levelId: MAIN_FL, view: 'plan',
    wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' })),
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [],
  groups: [], levelLocks: [], underlays: [],
};

async function open(page, drawing = FILE) {
  await h.openEditor(page, { drawing, bucket: BUCKET, url: `/MODEL.html?level=${MAIN_FL}&view=plan&left=1`, webgl: false });
  await expect(page.locator('#readout')).toContainText('floors', { timeout: 10000 });
  await page.evaluate(() => setTool('roomtag'));
}

const tags = page => page.evaluate(() => drawing.roomTags.map(t => ({ name: t.name, areaShown: t.areaShown })));
async function press(page, x, z) {
  const frame = await h.planFrame(page);
  const [px, py] = frame.at(x, z);
  await page.mouse.click(px, py);
  await page.waitForTimeout(100);
}

test('a new tag is BEDROOM 1 with its area off; the next press offers BEDROOM 2', async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => stripNotice)).toContain('BEDROOM 1');
  await press(page, -10, -10);
  await press(page, 10, -10);
  expect(await tags(page)).toEqual([{ name: 'BEDROOM 1', areaShown: false }, { name: 'BEDROOM 2', areaShown: false }]);
  // SHOW AREA reads off on the panel and turns it on.
  const chip = page.locator('[data-room-area-shown]');
  await expect(chip).toHaveAttribute('aria-pressed', 'false');
  await chip.click();
  expect((await tags(page))[1].areaShown).toBeUndefined();
});

test('Tab on the tag just placed steps its name through the list and wraps; Shift+Tab steps back', async ({ page }) => {
  await open(page);
  await press(page, -10, -10);
  const names = [];
  for (let i = 0; i < 9; i += 1) {
    await page.keyboard.press('Tab');
    names.push((await tags(page))[0].name);
  }
  expect(names).toEqual(['WC 1', 'KITCHEN', 'LIVING RM', 'DINING RM', 'ENTRY', 'GARAGE', 'UTIL.', 'MECH.', 'BEDROOM 1']);
  await page.keyboard.press('Shift+Tab');
  expect((await tags(page))[0].name).toBe('MECH.');
  await expect(page.locator('[data-prop-text="name"]')).toHaveValue('MECH.');
  // The next press starts at BEDROOM again, and a WC counts up.
  await press(page, 10, -10);
  expect((await tags(page))[1].name).toBe('BEDROOM 1');
  await page.keyboard.press('Tab');
  expect((await tags(page))[1].name).toBe('WC 1');
  await press(page, 10, 10);
  await page.keyboard.press('Tab');
  expect((await tags(page))[2].name).toBe('WC 2');
});

test('Tab before the press picks the name the press puts down; typing a name keeps it', async ({ page }) => {
  await open(page);
  await page.mouse.move(5, 5);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => stripNotice)).toContain('KITCHEN');
  await press(page, -10, -10);
  expect((await tags(page))[0].name).toBe('KITCHEN');
  // Typed over: Tab is the box's own again, the name is the typed one.
  await page.keyboard.type('DEN');
  await page.keyboard.press('Enter');
  expect((await tags(page))[0].name).toBe('DEN');
});

test('BEDROOM and WC count the whole house, every level, and a WC 1 washroom', async ({ page }) => {
  const drawing = { ...FILE, roomTags: [
    { id: 1, at: { x: 0, z: 0 }, levelId: 1, view: 'plan', name: 'BEDROOM 1' },
    { id: 2, at: { x: 2, z: 0 }, levelId: 1, view: 'plan', name: 'WC 1' },
  ] };
  await open(page, drawing);
  await press(page, -10, -10);
  expect((await tags(page))[2].name).toBe('BEDROOM 2');
  await page.keyboard.press('Tab');
  expect((await tags(page))[2].name).toBe('WC 2');
});
