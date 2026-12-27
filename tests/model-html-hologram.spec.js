// HOLOGRAM: ANOTHER .draft SHOWN UNDER THIS ONE, ON MODEL.html.
//
// Movie, 8 Oct: "can we keep that [the neighborhood program] and also allow
// users to bring DRAFT 'HOLOGRAM' into another file" -- "will use it to bring
// existing house onto a property that has another house being added or an
// addition to a house". Light blue, a copy kept on the file with REFRESH to
// pick the newer one, and nothing on it can be edited.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const BLANK = {
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
};
const HOUSE = fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-movie-corner-garage.draft'));
const houseWalls = JSON.parse(HOUSE.toString('utf8')).walls.filter(w => w.levelId === 3);

async function open(page, drawing = BLANK) {
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, f }) => {
    try { localStorage.removeItem('draft.trace.on'); } catch { /* fine */ }
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, f: drawing });
  await page.goto('/MODEL.html?level=3');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
// PHOTO / HOLOGRAM are lines of the UNDERLAY chip's menu since 13 Nov.
const chip = page => ({ click: () => h.underlayPick(page, 'hologram') });
// The card covers SAVE and UNDO while it is up, as it does for images.
const closeCard = async page => {
  if (await page.locator('#trace-ask').isVisible()) await page.locator('[data-trace-later]').click();
  if (await page.locator('#hologram-ask').isVisible()) await page.locator('[data-hologram-close]').click();
};
const undo = async page => {
  await closeCard(page);
  await page.locator('#model-undo').click();
};
const saved = async page => {
  await closeCard(page);
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
};
const bringIn = async page => {
  await chip(page).click();
  await page.locator('[data-hologram-ask-upload]').click();
  await page.locator('[data-hologram-file]').setInputFiles(
    { name: 'existing-house.draft', mimeType: 'application/json', buffer: HOUSE });
  await expect.poll(async () => (await saved(page)).holograms?.length || 0).toBe(1);
};
// A building brought into a plan with no walls comes in a SHELL (27 Dec
// 2026), in the normal colours: HOLOGRAM pressed, it is the blue one.
const asBlue = async page => {
  if (!await page.locator('#hologram-ask').isVisible()) await chip(page).click();
  await page.locator('[data-hologram-mode][data-kind="hologram"]').click();
  await closeCard(page);
};
// Pixels the hologram's blue puts on the plan, centred on the house.
const bluePixels = page => page.evaluate(() => {
  const c = document.getElementById('plan');
  const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 2] > 150 && data[i + 2] - data[i] > 50) n += 1;
  }
  return n;
});

test('BRING IN keeps a copy of the other drawing, where its own file has it', async ({ page }) => {
  await open(page);
  await bringIn(page);
  await asBlue(page);
  const d = await saved(page);
  const [holo] = d.holograms;
  expect(holo.name).toBe('existing-house');
  expect([holo.x, holo.z, holo.angleDeg]).toEqual([0, 0, 0]);
  expect(holo.source.walls.filter(w => w.levelId === 3)).toHaveLength(houseWalls.length);
  // The house is drawn, in blue -- and it is not this drawing's.
  expect(d.walls).toHaveLength(0);
  expect(await bluePixels(page)).toBeGreaterThan(500);
  // And it is still there after the page is opened again.
  await page.goto('/MODEL.html?level=3');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  expect(await bluePixels(page)).toBeGreaterThan(500);
});

test('HIDE takes the blue off, SHOW puts it back', async ({ page }) => {
  await open(page);
  await bringIn(page);
  await asBlue(page);
  if (!await page.locator('#hologram-ask').isVisible()) await chip(page).click();
  await page.locator('[data-hologram-show]').click();
  await page.locator('[data-hologram-close]').click();
  expect(await bluePixels(page)).toBeLessThan(50);
  expect((await saved(page)).holograms[0].hidden).toBe(true);
  if (!await page.locator('#hologram-ask').isVisible()) await chip(page).click();
  await page.locator('[data-hologram-show]').click();
  await page.locator('[data-hologram-close]').click();
  expect(await bluePixels(page)).toBeGreaterThan(500);
});

test('MOVE drags it, the arrows and [ ] turn it, and UNDO undoes each', async ({ page }) => {
  await open(page);
  await bringIn(page);
  if (!await page.locator('#hologram-ask').isVisible()) await chip(page).click();
  await page.locator('[data-hologram-right]').click();
  expect((await saved(page)).holograms[0].angleDeg).toBe(90);
  if (!await page.locator('#hologram-ask').isVisible()) await chip(page).click();
  await page.locator('[data-hologram-move]').click();
  // Turned while it is in hand; the drag that follows puts it down.
  await page.keyboard.press(']');
  await page.keyboard.press('Shift+BracketLeft');
  const box = await page.locator('#plan').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 60, cy + 30, { steps: 4 });
  await page.mouse.up();
  let holo = (await saved(page)).holograms[0];
  expect(holo.x).toBeGreaterThan(0.5);
  expect(Math.abs(holo.x / holo.z - 2)).toBeLessThan(0.05);
  expect(holo.angleDeg).toBe(104);
  // UNDO: the drag, the 1, the 15, the quarter -- one at a time.
  await undo(page);
  holo = (await saved(page)).holograms[0];
  expect([holo.x, holo.z]).toEqual([0, 0]);
  for (const angle of [105, 90]) {
    await undo(page);
    expect((await saved(page)).holograms[0].angleDeg).toBe(angle);
  }
  await undo(page);
  expect((await saved(page)).holograms[0].angleDeg).toBe(0);
});

test('REFRESH swaps in the newer file and keeps where it sits', async ({ page }) => {
  const placed = JSON.parse(HOUSE.toString('utf8'));
  placed.walls = placed.walls.slice(0, 3);
  await open(page, { ...BLANK, holograms: [{ id: 'hologram-1', name: 'old', x: 4, z: -2,
    angleDeg: 90, pivotX: 0, pivotZ: 0, source: placed }] });
  await chip(page).click();
  await page.locator('[data-hologram-refresh]').click();
  await page.locator('[data-hologram-file]').setInputFiles(
    { name: 'existing-house.draft', mimeType: 'application/json', buffer: HOUSE });
  await expect.poll(async () => (await saved(page)).holograms[0].name).toBe('existing-house');
  const holo = (await saved(page)).holograms[0];
  expect([holo.x, holo.z, holo.angleDeg]).toEqual([4, -2, 90]);
  expect(holo.source.walls.length).toBeGreaterThan(3);
  await undo(page);
  expect((await saved(page)).holograms[0].source.walls).toHaveLength(3);
});

// ONE SUITE FILE, FOUR SUITES (Movie, 17 Oct): "position multiples all within
// the EXTERIOR of the building" and "change as a block". COPY puts another
// of the same file in hand; REFRESH on any copy refreshes every copy of
// that file, one UNDO for the lot.
test('COPY puts another of the same file in hand, and REFRESH takes every copy to the newer file', async ({ page }) => {
  const placed = JSON.parse(HOUSE.toString('utf8'));
  placed.walls = placed.walls.slice(0, 3);
  await open(page, { ...BLANK, holograms: [{ id: 'hologram-1', name: 'suite', x: 4, z: -2,
    angleDeg: 90, pivotX: 0, pivotZ: 0, source: placed }] });
  await chip(page).click();
  await page.locator('[data-hologram-copy]').click();
  // In hand: the drag places it; Esc leaves it on its original.
  await expect(page.locator('#strip-message')).toContainText('copy of suite');
  const box = await page.locator('#plan').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 80, cy, { steps: 4 });
  await page.mouse.up();
  let d = await saved(page);
  expect(d.holograms).toHaveLength(2);
  const [first, copy] = d.holograms;
  expect(copy.id).not.toBe(first.id);
  expect(copy.name).toBe('suite');
  expect(copy.x).toBeGreaterThan(first.x + 0.5);
  expect([copy.z, copy.angleDeg]).toEqual([first.z, first.angleDeg]);
  expect(copy.source.walls).toHaveLength(3);
  // REFRESH on the first: both copies take the newer file, both stay put.
  if (!await page.locator('#hologram-ask').isVisible()) await chip(page).click();
  await page.locator('[data-hologram-refresh]').first().click();
  await page.locator('[data-hologram-file]').setInputFiles(
    { name: 'existing-house.draft', mimeType: 'application/json', buffer: HOUSE });
  await expect.poll(async () => (await saved(page)).holograms.map(h => h.name).join()).toBe('existing-house,existing-house');
  d = await saved(page);
  d.holograms.forEach(holo => expect(holo.source.walls.length).toBeGreaterThan(3));
  expect([d.holograms[0].x, d.holograms[0].z, d.holograms[0].angleDeg]).toEqual([4, -2, 90]);
  expect(d.holograms[1].x).toBeCloseTo(copy.x, 5);
  // One UNDO takes the refresh off both; the next takes the copy's move.
  await undo(page);
  d = await saved(page);
  expect(d.holograms.map(h => h.source.walls.length)).toEqual([3, 3]);
  expect(d.holograms.map(h => h.name)).toEqual(['suite', 'suite']);
});

// MIRROR (Movie, 17 Oct): a handed suite is the same file turned over, not a
// second file. The card's MIRROR, or F while it is in hand; the blue crosses
// the hologram's own axis, and nothing else about it moves.
test('MIRROR turns it over across its own axis, F in hand does too, and the blue follows', async ({ page }) => {
  await open(page);
  await bringIn(page);
  await asBlue(page);
  // The blue's own halves: the pivot is the centre of the walls' box, so a
  // mirror keeps the box and swaps what is in its left and right halves.
  const halves = async () => page.evaluate(() => {
    const c = document.getElementById('plan');
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const xs = [];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 2] > 150 && data[i + 2] - data[i] > 50) xs.push((i / 4) % c.width);
    }
    const lo = Math.min(...xs), hi = Math.max(...xs), mid = (lo + hi) / 2;
    return { lo, hi, left: xs.filter(x => x < mid).length, right: xs.filter(x => x > mid).length };
  });
  const before = await halves();
  // The garage puts the house's blue off its own axis: the heavier half is
  // the one it stands in. (The halves do not swap to the pixel -- the
  // stair's lettering keeps its own way round -- so the test is the SIDE.)
  expect(before.right - before.left).toBeGreaterThan(before.left * 0.1);
  if (!await page.locator('#hologram-ask').isVisible()) await chip(page).click();
  await page.locator('[data-hologram-mirror]').click();
  await closeCard(page);
  let holo = (await saved(page)).holograms[0];
  expect(holo.flip).toBe(true);
  expect([holo.x, holo.z, holo.angleDeg]).toEqual([0, 0, 0]);
  const after = await halves();
  // Turned over about its own axis: the same box on the screen, the heavy
  // half now the other one.
  expect(Math.abs(after.lo - before.lo)).toBeLessThan(3);
  expect(Math.abs(after.hi - before.hi)).toBeLessThan(3);
  expect(after.left - after.right).toBeGreaterThan(after.right * 0.1);
  // F while it is in hand turns it back.
  if (!await page.locator('#hologram-ask').isVisible()) await chip(page).click();
  await page.locator('[data-hologram-move]').click();
  await page.keyboard.press('KeyF');
  await page.keyboard.press('Escape');
  holo = (await saved(page)).holograms[0];
  expect(holo.flip).toBe(false);
  const back = await halves();
  expect(back.right - back.left).toBeGreaterThan(back.left * 0.1);
  // And UNDO is one step per turn-over.
  await undo(page);
  expect((await saved(page)).holograms[0].flip).toBe(true);
});

test('DELETE takes it off, UNDO brings it back, and its own holograms come in with it', async ({ page }) => {
  const nested = { ...JSON.parse(HOUSE.toString('utf8')),
    holograms: [{ id: 'hologram-1', source: JSON.parse(HOUSE.toString('utf8')) }] };
  await open(page);
  await chip(page).click();
  await page.locator('[data-hologram-ask-upload]').click();
  await page.locator('[data-hologram-file]').setInputFiles(
    { name: 'nested.draft', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(nested)) });
  await expect.poll(async () => (await saved(page)).holograms?.length || 0).toBe(1);
  // ITS OWN HOLOGRAMS COME WITH IT (Movie, 18 Oct: PHASE 1's suites "need to
  // also show as part of the PHASE 1 hologram").
  expect((await saved(page)).holograms[0].source.holograms?.map(h => h.id)).toEqual(['hologram-1']);
  if (!await page.locator('#hologram-ask').isVisible()) await chip(page).click();
  await page.locator('[data-hologram-delete]').click();
  await expect(page.locator('[data-hologram-row]')).toHaveCount(0);
  expect((await saved(page)).holograms).toHaveLength(0);
  await undo(page);
  expect((await saved(page)).holograms).toHaveLength(1);
});

test('a file that is not a drawing is refused, and nothing is added', async ({ page }) => {
  await open(page);
  await chip(page).click();
  await page.locator('[data-hologram-ask-upload]').click();
  await page.locator('[data-hologram-file]').setInputFiles(
    { name: 'notes.draft', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await expect(page.locator('body')).toContainText('is not a drawing this page can read');
  expect((await saved(page)).holograms).toBeUndefined();
});

// ── DEMO (Movie, 8 Oct) ─────────────────────────────────────────────────────
//
// "would it be possible to make stuff for 'demo' and redraw the new stuff
// overtop (have both showing or turn on or off which ones you want to look
// at) - the hologram will stay, but just parts will be 'removed' from the new
// 'hologram' the DEMO parts".
//
// A one-wall existing house with a window in it, so the wall can be found on
// screen by its own blue rather than by knowing the camera.
const LEVELS = BLANK.levels;
const ONE_WALL = { ...BLANK, levels: LEVELS,
  walls: [{ id: 'w1', levelId: 3, view: 'plan', start: { x: -10, y: 0, z: 0 }, end: { x: 10, y: 0, z: 0 },
    wallType: 'stud_2x6', refLine: 'center', baseHeight: 0, topHeight: 9 }],
  fenestrations: [{ id: 'f1', wallId: 'w1', levelId: 3, view: 'plan', type: 'window', layer: 'A-GLAZ',
    offset: 5, width: 3, sillHeight: 3, headHeight: 7, casement: 'single' }] };
const withHologram = (extra = {}) => ({ ...BLANK, ...extra,
  holograms: [{ id: 'hologram-1', name: 'existing', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0,
    source: ONE_WALL }] });
// The hologram wall's screen row and its two ends, read off the blue.
const findWall = page => page.evaluate(() => {
  const c = document.getElementById('plan');
  const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  const blue = (x, y) => { const i = (y * c.width + x) * 4; return data[i + 2] > 150 && data[i + 2] - data[i] > 50; };
  const mid = Math.floor(c.width / 2);
  let row = -1;
  for (let y = 0; y < c.height && row < 0; y += 1) if (blue(mid, y)) row = y;
  // The whole row, not a walk out from the middle: the window's cut is a
  // different blue and would stop a walk at its jamb.
  let left = c.width, right = 0;
  for (let x = 0; x < c.width; x += 1) {
    if (blue(x, row + 1)) { left = Math.min(left, x); right = Math.max(right, x); }
  }
  const r = c.getBoundingClientRect(), k = r.width / c.width;
  return { y: r.top + (row + 2) * k, left: r.left + left * k, right: r.left + right * k };
});
// TRACE on opens the card; when it is already on, off and on again does.
const openCard = async page => {
  if (!await page.locator('#hologram-ask').isVisible()) await chip(page).click();
};

test('DEMO marks a wall coming out -- dashed, gone from the existing plan -- and a click again keeps it', async ({ page }) => {
  await open(page, withHologram());
  const wall = await findWall(page);
  expect(wall.right - wall.left).toBeGreaterThan(100);
  const solid = await bluePixels(page);
  await openCard(page);
  await page.locator('[data-hologram-demo]').click();
  await expect(page.locator('#hologram-ask')).toBeHidden();
  // The middle of the wall, clear of the window at its quarter.
  await page.mouse.click((wall.left + wall.right) / 2 + 20, wall.y);
  let holo = (await saved(page)).holograms[0];
  expect(holo.demo).toEqual({ walls: ['w1'] });
  // Dashed now: far less blue than the solid wall it was.
  const dashed = await bluePixels(page);
  expect(dashed).toBeGreaterThan(20);
  expect(dashed).toBeLessThan(solid * 0.8);
  // Again: it stays after all.
  await page.mouse.click((wall.left + wall.right) / 2 + 20, wall.y);
  holo = (await saved(page)).holograms[0];
  expect(holo.demo).toBeUndefined();
  // And UNDO takes the second click back.
  await undo(page);
  expect((await saved(page)).holograms[0].demo).toEqual({ walls: ['w1'] });
});

test('DEMO on a window takes the window and leaves the wall', async ({ page }) => {
  await open(page, withHologram());
  const wall = await findWall(page);
  await openCard(page);
  await page.locator('[data-hologram-demo]').click();
  // offset 5 of a 20 ft wall: a quarter of the way along.
  await page.mouse.click(wall.left + (wall.right - wall.left) * 0.25, wall.y);
  await page.keyboard.press('Escape');
  expect((await saved(page)).holograms[0].demo).toEqual({ fenestrations: ['f1'] });
  // Esc ended it: a click now marks nothing.
  await page.mouse.click((wall.left + wall.right) / 2 + 20, wall.y);
  expect((await saved(page)).holograms[0].demo).toEqual({ fenestrations: ['f1'] });
  await openCard(page);
  await expect(page.locator('[data-hologram-demo]')).toHaveText('DEMO (1)');
});

test('EXISTING, DEMO and NEW each switch their part of the picture', async ({ page }) => {
  await open(page, withHologram({
    walls: [{ id: 'mine', levelId: 3, view: 'plan', start: { x: -10, y: 0, z: 8 }, end: { x: 10, y: 0, z: 8 },
      wallType: 'stud_2x6', refLine: 'center', baseHeight: 0, topHeight: 9 }],
  }));
  const own = () => page.evaluate(() => {
    const c = document.getElementById('plan');
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 150 && data[i + 1] > 150 && Math.abs(data[i] - data[i + 2]) < 25) n += 1;
    }
    return n;
  });
  const ownOn = await own();
  const blueOn = await bluePixels(page);
  await openCard(page);
  const view = key => page.locator(`[data-hologram-view="${key}"]`);
  for (const key of ['existing', 'demo', 'new']) await expect(view(key)).toHaveAttribute('aria-pressed', 'true');
  await view('existing').click();
  await expect(view('existing')).toHaveAttribute('aria-pressed', 'false');
  expect(await bluePixels(page)).toBeLessThan(blueOn * 0.2);
  await view('existing').click();
  await view('new').click();
  expect(await own()).toBeLessThan(ownOn * 0.5);
  expect(await bluePixels(page)).toBeGreaterThan(blueOn * 0.8);
  // Kept for this browser, not written into the file.
  await page.goto('/MODEL.html?level=3');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await openCard(page);
  await expect(view('new')).toHaveAttribute('aria-pressed', 'false');
  const d = await saved(page);
  expect(JSON.stringify(d)).not.toContain('"existing":');
});

// ── DEMO PART (hologram PR 3) ───────────────────────────────────────────────
//
// Two clicks on one wall cut out the run between them -- the opening an
// addition needs -- and the rest of the wall stands.
const alongX = (wall, x) => wall.left + (x + 10) / 20 * (wall.right - wall.left);
// The window's cut is the deepest blue on the plan; a dashed line is too thin
// to count for much.
const windowPixels = page => page.evaluate(() => {
  const c = document.getElementById('plan');
  const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i + 2] - data[i] > 90) n += 1;
  return n;
});

test('DEMO PART cuts the piece between two clicks out of a wall, to the inch', async ({ page }) => {
  await open(page, withHologram());
  const wall = await findWall(page);
  const solid = await bluePixels(page);
  await openCard(page);
  await page.locator('[data-hologram-demo-part]').click();
  await page.mouse.click(alongX(wall, 2), wall.y);
  expect((await saved(page)).holograms[0].demo).toBeUndefined();
  await page.mouse.click(alongX(wall, 6), wall.y);
  const [piece] = (await saved(page)).holograms[0].demo.pieces;
  expect(piece.wallId).toBe('w1');
  expect(Math.abs(piece.from - 12)).toBeLessThan(0.25);
  expect(Math.abs(piece.to - 16)).toBeLessThan(0.25);
  expect(Math.round(piece.from * 12)).toBeCloseTo(piece.from * 12, 6);
  expect(await bluePixels(page)).toBeLessThan(solid);
  // The window is not in the piece, so it stays.
  expect(await windowPixels(page)).toBeGreaterThan(500);
  // A click inside the piece puts it back.
  await page.mouse.click(alongX(wall, 4), wall.y);
  expect((await saved(page)).holograms[0].demo).toBeUndefined();
  await undo(page);
  expect((await saved(page)).holograms[0].demo.pieces).toHaveLength(1);
});

// Is the window's solid cut drawn at its middle? Read off the screen there.
const deepBlueAt = (page, x, y) => page.evaluate(([px, py]) => {
  const c = document.getElementById('plan');
  const r = c.getBoundingClientRect(), k = c.width / r.width;
  const d = c.getContext('2d').getImageData(Math.round((px - r.left) * k), Math.round((py - r.top) * k), 1, 1).data;
  return d[2] - d[0] > 90;
}, [x, y]);

test('a piece over a window takes the window out with it', async ({ page }) => {
  await open(page, withHologram());
  const wall = await findWall(page);
  // Half a wall below the top face: inside the wall, clear of the dashes.
  const mid = wall.y + 10;
  expect(await deepBlueAt(page, alongX(wall, -5), mid)).toBe(true);
  await openCard(page);
  await page.locator('[data-hologram-demo-part]').click();
  await page.mouse.click(alongX(wall, -8), wall.y);
  await page.mouse.click(alongX(wall, -2), wall.y);
  await page.keyboard.press('Escape');
  expect((await saved(page)).holograms[0].demo.pieces).toHaveLength(1);
  expect(await deepBlueAt(page, alongX(wall, -5), mid)).toBe(false);
  await openCard(page);
  await expect(page.locator('[data-hologram-demo]')).toHaveText('DEMO (1)');
});

// ── IN THE ELEVATIONS (hologram PR 5) ───────────────────────────────────────
//
// Movie, 8 Oct: elevations and sections now, 3D "once i get 2D perfected".
// The existing house stands beside the addition in E1, in blue, UNDER the
// addition's own lines; E1 to E4 stand round both.
const box = (prefix, x0, z0, x1, z1) => [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]
  .map(([sx, sz, ex, ez], i) => ({ id: `${prefix}${i + 1}`, levelId: 3, view: 'plan',
    start: { x: sx, y: 0, z: sz }, end: { x: ex, y: 0, z: ez },
    wallType: 'stud_2x6', refLine: 'left', baseHeight: 0, topHeight: 9 }));
const beside = (extra = {}) => ({ ...BLANK, walls: box('n', 0, 0, 16, 16),
  holograms: [{ id: 'hologram-1', name: 'existing', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0,
    source: { ...BLANK, walls: box('e', 16, -4, 44, 20) }, ...extra }] });
const openE1 = async (page, drawing) => {
  await open(page, drawing);
  await page.goto('/MODEL.html?level=3&mode=day&view=cut:E1');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(300);
};

test('E1 shows the existing house in blue beside the addition', async ({ page }) => {
  await openE1(page, beside());
  // Its outlines in blue (the pale faces read too close to the day page to
  // count), against under fifty with the hologram hidden.
  expect(await bluePixels(page)).toBeGreaterThan(800);
});

test('a hidden hologram is out of the elevation too', async ({ page }) => {
  await openE1(page, beside({ hidden: true }));
  expect(await bluePixels(page)).toBeLessThan(50);
});

test('NEW off leaves the existing house alone in the elevation', async ({ page }) => {
  await openE1(page, beside());
  const dark = () => page.evaluate(() => {
    const c = document.getElementById('plan');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 60 && d[i + 1] < 60 && d[i + 2] < 60) n += 1;
    return n;
  });
  const both = { blue: await bluePixels(page), dark: await dark() };
  await page.evaluate(() => localStorage.setItem('draft.hologram.show',
    JSON.stringify({ existing: true, demo: true, new: false })));
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(300);
  expect(await bluePixels(page)).toBeGreaterThan(both.blue * 0.8);
  expect(await dark()).toBeLessThan(both.dark);
});

// ZOOMED, THE HOLOGRAM STOPS AT THE EDGE THE HOUSE DOES (jb, 25 Nov 2026:
// "when i zoom in and out of the elevations weird stuff happens ... on the
// edges left and right"). A zoomed elevation clips its own building to the
// room inside the margins; the holograms behind it were drawn before that
// clip and ran on under the level readings and the rails, so each zoom
// showed a different set of walls and openings at the sides.
test('zoomed in, a hologram behind the house is clipped where the house is', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await openE1(page, { ...BLANK, walls: box('n', 0, 0, 16, 16),
    holograms: [{ id: 'hologram-1', name: 'existing', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0,
      source: { ...BLANK, walls: box('e', -60, -60, 76, -30) } }] });
  const f = await page.evaluate(() => window.__elevFrame);
  const r = await page.locator('#plan').boundingBox();
  await page.mouse.move(r.x + f.x0 + 8 * f.pxPerFt, r.y + f.y0 + (f.yTop - 4) * f.pxPerFt);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(300);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(300);
  const counts = await page.evaluate(() => {
    const z = window.__elevFrame;
    const c = document.getElementById('plan');
    const k = c.width / c.getBoundingClientRect().width;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const n = { inside: 0, outside: 0 };
    for (let i = 0; i < d.length; i += 4) {
      if (!(d[i + 2] > 150 && d[i + 2] - d[i] > 50)) continue;
      const x = ((i / 4) % c.width) / k;
      if (x >= z.marginL - 1 && x <= z.w - z.marginR + 1) n.inside += 1; else n.outside += 1;
    }
    return { ...n, pinned: z.pxPerFt };
  });
  expect(counts.pinned, 'zoomed in').toBeGreaterThan(f.pxPerFt);
  expect(counts.inside, 'the hologram still shows inside the room').toBeGreaterThan(200);
  expect(counts.outside, 'and none of it under the readings or the rails').toBe(0);
});

// PICTURES ONLY ON THE PHOTO CARD (Movie, 26 Oct: "can the IMAGE Loading
// area ONLY show images (not holograms) i think the HOLOGRAM area only shows
// hologram"). The holograms' rows and BRING IN are on the HOLOGRAM card.
test('the PHOTO card lists pictures only; the holograms are on their own card', async ({ page }) => {
  await open(page);
  await bringIn(page);
  await page.keyboard.press('Escape');
  if (await page.locator('#hologram-ask').isVisible()) await page.locator('[data-hologram-close]').click();
  await h.underlayPick(page, 'trace');
  const photo = page.locator('#trace-ask');
  await expect(photo).toBeVisible();
  await expect(photo.locator('[data-hologram-list], [data-hologram-count], [data-hologram-upload]')).toHaveCount(0);
  await expect(photo).not.toContainText('HOLOGRAM');
  await photo.locator('[data-trace-later]').click();
  await h.underlayPick(page, 'hologram');
  await expect(page.locator('#hologram-ask [data-hologram-count]')).toContainText('1 hologram');
  await expect(page.locator('#hologram-ask [data-hologram-ask-upload]')).toBeVisible();
});

// ── A DRAWING OF HOLOGRAMS ALONE (jb, 24 Nov 2026) ──────────────────────────
//
// jb built a file of PHASE 1, 2 and 3 SUITES and nothing else: the plan and
// the roof showed them, the elevations said "the cut line crosses no walls"
// and the rail was blank. With no walls of its own the drawing set no frame,
// so the holograms' passes were never called.
const alone = () => ({ ...BLANK, walls: [],
  holograms: [{ id: 'hologram-1', name: 'existing', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0,
    source: { ...BLANK, walls: box('e', 16, -4, 44, 20) } }] });

test('a drawing of holograms alone still draws its elevations', async ({ page }) => {
  await openE1(page, alone());
  expect(await bluePixels(page), 'the hologram drawn in E1').toBeGreaterThan(800);
  // A frame came back, so a press on the view reads in feet as on any other.
  const frame = await page.evaluate(() => window.__elevFrame);
  expect(frame && frame.pxPerFt).toBeGreaterThan(0);
  // And framed on it: the 28 ft hologram, not a 4 ft scrap of nothing.
  expect(frame.uMax - frame.uMin).toBeGreaterThan(24);
});

test('a drawing of holograms alone shows them in its rail seat', async ({ page }) => {
  await open(page, alone());
  await page.goto('/MODEL.html?left=1&right=1&level=3&view=plan');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const seat = page.locator('#view-rail .seat', { hasText: 'MAIN FL PLAN' });
  await expect(seat).toHaveCount(1);
  await page.waitForTimeout(800);
  const blue = await seat.evaluate(el => {
    const c = el.querySelector('canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40 && d[i + 2] > 150 && d[i + 2] - d[i] > 50) n += 1;
    return n;
  });
  expect(blue).toBeGreaterThan(40);
});

// jb, 24 Nov 2026, after the elevations drew: "in the layout views not
// showing" -- E1 to E4 in the main view, and their seats in the rail blank.
test('a drawing of holograms alone shows them in its elevation seats', async ({ page }) => {
  await open(page, alone());
  await page.goto('/MODEL.html?left=1&right=1&level=3&view=plan');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  const seat = page.locator('#view-rail .seat', { hasText: 'E1' });
  await expect(seat).toHaveCount(1);
  await page.waitForTimeout(800);
  const inked = await seat.evaluate(el => {
    const c = el.querySelector('canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40) n += 1;
    return n;
  });
  expect(inked).toBeGreaterThan(200);
});

// jb, 25 Nov 2026, on the PHASE master plan turned so E1 looks along the
// row: "the FRONT Elevation doesn't work looks like it cutting through end of
// suite 1 near suite 2". The holograms were painted in the file's order, so
// the one BEHIND, listed last, was painted over the one in front. Here the
// far one is listed last; the near one's side edge must still show.
test('a hologram in front is drawn over the one behind it, whatever the file order', async ({ page }) => {
  const holo = (id, walls) => ({ id, name: id, x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0,
    source: { ...BLANK, walls } });
  await openE1(page, { ...BLANK, walls: [],
    holograms: [holo('near', box('n', 10, 30, 20, 40)), holo('far', box('f', 0, 0, 40, 20))] });
  const edge = await page.evaluate(() => {
    const f = window.__elevFrame;
    const c = document.getElementById('plan');
    const k = c.width / c.getBoundingClientRect().width;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const inked = (px, py) => {
      for (let dx = -2; dx <= 2; dx += 1) {
        const i = (Math.round(py * k) * c.width + Math.round(px * k) + dx) * 4;
        if (d[i + 3] > 40 && d[i] < 200) return true;
      }
      return false;
    };
    // E1 looks north: u runs with x. The near box's west edge at x = 10,
    // from a foot over the floor to a foot under its top.
    const X = u => f.x0 + (u - f.uMin) * f.pxPerFt;
    const Y = e => f.y0 + (f.yTop - e) * f.pxPerFt;
    let on = 0, n = 0;
    for (let e = 1; e <= 8; e += 0.25) { n += 1; if (inked(X(10), Y(e))) on += 1; }
    return on / n;
  });
  expect(edge, 'the near hologram\'s edge over the far one\'s face').toBeGreaterThan(0.8);
});

// NOTHING BEHIND THE CUT (jb, 3 Dec 2026, North Point S1: "the PHASE 1
// hologram is showing in the section view (should be behind where the cut
// line shows)"). A section line between two holograms, crossing neither,
// looking at one: the one on the viewer's side was drawn whole, as an
// elevation, over the one in view. Here the one behind is the wider, so the
// frame says which was drawn.
test('a section between two holograms leaves out the one behind it', async ({ page }) => {
  const holo = (id, walls) => ({ id, name: id, x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0,
    source: { ...BLANK, walls } });
  const S1 = dirX => ({ id: 1, name: 'S1', startPt: { x: 30, z: -60 }, endPt: { x: 30, z: 80 },
    dirVec: { x: dirX, z: 0 }, elev: 4, levelId: 3 });
  const look = async dirX => {
    await open(page, { ...BLANK, walls: [], cuts: [S1(dirX)],
      holograms: [holo('seen', box('s', 0, 0, 20, 16)), holo('behind', box('b', 40, -40, 60, 56))] });
    await page.goto('/MODEL.html?level=3&mode=day&view=cut%3A1');
    await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
    await page.waitForTimeout(300);
    // How wide the blue runs, in feet.
    return page.evaluate(() => {
      const f = window.__elevFrame;
      const c = document.getElementById('plan');
      const k = c.width / c.getBoundingClientRect().width;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let lo = Infinity, hi = -Infinity, blue = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (!(d[i + 2] > 150 && d[i + 2] - d[i] > 50)) continue;
        const x = ((i / 4) % c.width) / k;
        blue += 1; lo = Math.min(lo, x); hi = Math.max(hi, x);
      }
      return { blue, span: blue ? (hi - lo) / f.pxPerFt : 0 };
    });
  };
  // Looking west (the dirVec points at the viewer): the 16 ft box alone.
  const west = await look(1);
  expect(west.blue, 'the hologram in view is drawn').toBeGreaterThan(300);
  expect(west.span, 'the 16 ft box alone, not the 96 ft one behind').toBeLessThan(30);
  // Turned round, the wide one is in view and the small one is behind.
  const east = await look(-1);
  expect(east.span, 'the 96 ft box in view').toBeGreaterThan(90);
});
