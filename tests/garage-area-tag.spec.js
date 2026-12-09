// THE PURPLE "GARAGE" WORD IS GONE; A GARAGE ROOM TAG WITH ITS AREA TAKES
// ITS PLACE (jb, 9 Dec 2026: "can we take of the PURPLE garage mark - i think
// its old version. can we place a new GARAGE tag showing the AREA").
//
// model/08 settleGarageTags: every garage outline gets one ROOM TAG named
// GARAGE, its shape the garage loop, AREA ON. Once per garage: a deleted tag
// stays deleted; UNDO of the garage takes its tag; an old file gets its tag
// on open.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const empty = () => ({
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
});

// A HOUSE AT 9'-1 1/8", WHICH THE GARAGE'S 10'-1 3/4" DEFAULT TOPS OUT LEVEL
// WITH (Movie, 6 Oct: the garage stands on the house sill, one MAIN floor
// package below the house's floor). At the office's 8'-1 1/8" the garage
// stands a foot taller and gets its own roof -- tests/project-garage-height
// covers that; the checks here are about a garage under the house's plate.
const matchedTops = () => ({ ...empty(), levelAssemblies: { 3: { wallHeightFt: 109.125 / 12 } } });

async function open(page, file = empty()) {
  await h.openEditor(page, { drawing: file, bucket: BUCKET, url: '/MODEL.html', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}

// The board, the type, and CLICK HERE to draw it.
async function drawType(page, family, entry) {
  await h.openDriveThru(page);
  await page.locator(`[data-build-family="${family}"]`).click();
  await page.locator(`[data-build-entry="${entry}"]`).click();
  await page.locator('#dt-banner-outline').click();
  await expect(page.locator('#drivethru')).toHaveAttribute('data-shut', '');
  // The sign slides down for 220 ms and takes a press until it is gone: a
  // corner in its path would land on the sign, not the plan.
  await expect(page.locator('#drivethru')).toBeHidden();
  // AND THE PRESS SEEDS A CORNER ON THE BULLSEYE, which the houses below are
  // not drawn around; taken back the way a drafter would.
  await h.dropSeededCorner(page);
}

async function trace(page, corners) {
  const { at } = await h.planFrame(page);
  for (const [x, z] of [...corners, corners[0]]) await page.mouse.click(...at(x, z));
  // PROFESSOR GRUFF'S GARAGE LESSON comes up when a house that hangs a
  // garage closes; ENTER puts him away, as his button says.
  if (await page.locator('#garage-lesson').isVisible()) {
    await page.keyboard.press('Enter');
    await expect(page.locator('#garage-lesson')).toBeHidden();
  }
  // CONNECT AT CORNER, answered the way a drafter does: Enter, 1'-0".
  await page.waitForTimeout(150);
  if (await page.locator('#corner-join').isVisible()) {
    await page.keyboard.press('Enter');
    await expect(page.locator('#corner-join')).toBeHidden();
  }
}
// The old page's OPEN garage run: presses only, no closing press.
async function run(page, corners) {
  const { at } = await h.planFrame(page);
  for (const [x, z] of corners) await page.mouse.click(...at(x, z));
}

// CLOSING THE LAST LOOP BUILDS IT (Movie, 3 Oct: "Build right away") --
// no bone press. What is left is to save and read the file back.
async function build(page) {
  await page.waitForTimeout(500);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
}

const HOUSE = [[-10, -8], [10, -8], [10, 8], [-10, 8]];
const GARAGE = [[-2, 8], [12, 8], [12, 24], [-2, 24]];

const garageTags = d => (d.roomTags || []).filter(t => t.name === 'GARAGE');

test('a built garage gets a GARAGE tag showing its area, and no purple word', async ({ page }) => {
  await open(page, matchedTops());
  await drawType(page, 'bungalow', 'bungalow-garage');
  await trace(page, HOUSE);
  await trace(page, GARAGE);
  const d = await build(page);
  const garage = d.outlines.find(o => o.garage);
  expect(garage.garageTag, 'the garage remembers its tag').toBe(true);
  const tags = garageTags(d);
  expect(tags.length, 'one GARAGE tag').toBe(1);
  const tag = tags[0];
  expect(tag.garageOf).toBe(garage.id);
  expect(tag.levelId).toBe(3);
  expect(tag.areaShown, 'AREA on (absent = shown)').toBeUndefined();
  // 14 x 16 plus the 2 x 1 jog at the house corner, to the wall faces.
  expect(tag.areaSqFt).toBe(226);
  // Inside the garage, not at the corner average.
  expect(tag.at.x).toBeGreaterThan(-2);
  expect(tag.at.x).toBeLessThan(12);
  expect(tag.at.z).toBeGreaterThan(8);
  expect(tag.at.z).toBeLessThan(24);

  // ONE CTRL+Z takes the house and its garage tag with it.
  await page.locator('#model-undo').click();
  await page.waitForTimeout(100);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const back = await h.savedDrawing(page);
  expect(garageTags(back).length, 'the tag went with the garage').toBe(0);
});

test('a deleted GARAGE tag stays deleted; an old file gets one on open', async ({ page }) => {
  await open(page, matchedTops());
  await drawType(page, 'bungalow', 'bungalow-garage');
  await trace(page, HOUSE);
  await trace(page, GARAGE);
  const d = await build(page);
  expect(garageTags(d).length).toBe(1);

  // Deleted by the drafter and saved: the garage is still flagged as tagged.
  await open(page, { ...d, roomTags: [] });
  expect(await page.evaluate(() => drawing.roomTags.length), 'not handed back').toBe(0);

  // A file from before today: no flag, no tag -- it gets one.
  const old = { ...d, roomTags: [], outlines: d.outlines.map(o => { const c = { ...o }; delete c.garageTag; return c; }) };
  await open(page, old);
  const tags = await page.evaluate(() => drawing.roomTags.filter(t => t.name === 'GARAGE').length);
  expect(tags, 'the old file\'s garage is tagged').toBe(1);

  // A file whose drafter already tagged the garage keeps that one tag.
  const theirs = { ...old, roomTags: [{ id: 9, at: { x: 4, z: 16 }, levelId: 3, view: 'plan', name: 'DBL GARAGE',
    areaSqFt: 0, underMin: false, stamped: true }] };
  await open(page, theirs);
  const names = await page.evaluate(() => drawing.roomTags.map(t => t.name));
  expect(names).toEqual(['DBL GARAGE']);
});
