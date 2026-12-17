// THE SUITE PLANNER (suites/index.html, jb 17 Dec 2026), stage 1.
//
// "very basic black and white PLAN view for each floor level", a side menu
// "that shows each hologram, how many, and when they pick one, all of that
// TYPE of hologram would light up ... different colors for each type ...
// multiple types at a time", "main and 2nd story on a splitscreen ... main on
// bottom and 2nd floor on top", "click something so he can bring up only one
// ... to full screen so he can zoom in further", and "save and then go into
// 3d Viewer to view what he changed".
//
// The building is proto/suite-planner-fixture.js: 1BD x3 on MAIN FL (two of
// them stacked in one spot), 2BD x1 on 2ND FL. The arithmetic behind the
// counts and places is proto/suite-plan-harness.js's; these check the page.
const { test, expect } = require('@playwright/test');
const { buildDrawing } = require('../proto/suite-planner-fixture.js');

const fileOf = (drawing, name = 'TEST BUILDING.draft') => ({
  name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(drawing)),
});

async function openPlanner(page) {
  // No save dialog in a test: SAVE .DRAFT falls back to a download.
  await page.addInitScript(() => { delete window.showSaveFilePicker; });
  await page.goto('/suites/');
  await page.waitForFunction(() => document.body.dataset.plannerReady === '1');
}

async function openBuilding(page, drawing = buildDrawing()) {
  await page.setInputFiles('#file', fileOf(drawing));
  await page.waitForFunction(() => document.body.dataset.plannerLoaded === '1');
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

// Pixels in a floor's canvas within a few steps of a colour.
async function pixelsOf(page, levelId, hex) {
  return page.evaluate(({ levelId, hex }) => {
    const canvas = document.querySelector(`.floor[data-level="${levelId}"] canvas`);
    const want = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (Math.abs(data[i] - want[0]) < 12 && Math.abs(data[i + 1] - want[1]) < 12 && Math.abs(data[i + 2] - want[2]) < 12) n++;
    }
    return n;
  }, { levelId, hex });
}
const colourOf = (page, type) => page.evaluate(t => window.DraftSuitePlanner.state.colour.get(t), type);
const dark = (page, levelId) => pixelsOf(page, levelId, '#111111');

test('a building opens as its floors, 2ND FL over MAIN FL, with the shell drawn black', async ({ page }) => {
  await openPlanner(page);
  await expect(page.locator('#drop-hint')).toBeVisible();
  await openBuilding(page);
  await expect(page.locator('#drop-hint')).toBeHidden();
  await expect(page.locator('.floor')).toHaveCount(2);
  await expect(page.locator('.floor').nth(0).locator('.floor-name')).toHaveText('2ND FL');
  await expect(page.locator('.floor').nth(1).locator('.floor-name')).toHaveText('MAIN FL');
  const top = await page.locator('.floor').nth(0).boundingBox();
  const bottom = await page.locator('.floor').nth(1).boundingBox();
  expect(top.y).toBeLessThan(bottom.y);
  expect(Math.abs(top.height - bottom.height)).toBeLessThan(4);
  // The shell's ICF walls on both floors.
  expect(await dark(page, 5)).toBeGreaterThan(200);
  expect(await dark(page, 3)).toBeGreaterThan(200);
  await expect(page.locator('#file-name')).toHaveText('TEST BUILDING.DRAFT');
  await expect(page.locator('#status')).toHaveText('4 suites on 2 floors.');
});

test('the menu lists each suite type with its count and its floors', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  const rows = page.locator('#types .type');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator('.nm')).toHaveText('1BD');
  await expect(rows.nth(0).locator('.ct')).toHaveText('×3');
  await expect(rows.nth(0).locator('.fl')).toHaveText('MAIN FL 3');
  await expect(rows.nth(1).locator('.nm')).toHaveText('2BD');
  await expect(rows.nth(1).locator('.ct')).toHaveText('×1');
  await expect(rows.nth(1).locator('.fl')).toHaveText('2ND FL 1');
  // The stacked pair is reported, and FIND takes the view there.
  await expect(page.locator('#checks li')).toHaveCount(1);
  await expect(page.locator('#checks li span')).toHaveText('2 × 1BD stacked in one spot on MAIN FL');
  await expect(page.locator('#checks-ok')).toBeHidden();
  const before = await page.evaluate(() => ({ ...window.DraftSuitePlanner.state.cam }));
  await page.locator('#checks li button', { hasText: 'FIND' }).click();
  const after = await page.evaluate(() => ({ ...window.DraftSuitePlanner.state.cam }));
  expect(after.ppf).toBeGreaterThan(before.ppf);
  expect(after.x).toBeCloseTo(53, 0);     // h2/h3 stand 40..66
});

test('a type lights up in its own colour, on the floors it is on, several at once', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  const c1 = await colourOf(page, '1BD'), c2 = await colourOf(page, '2BD');
  expect(c1).not.toBe(c2);
  expect(await pixelsOf(page, 3, c1)).toBe(0);
  await page.locator('#types .type[data-type="1BD"]').click();
  await expect(page.locator('#types .type[data-type="1BD"]')).toHaveClass(/lit/);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await pixelsOf(page, 3, c1)).toBeGreaterThan(100);   // MAIN FL's 1BDs
  expect(await pixelsOf(page, 5, c1)).toBe(0);                // none upstairs
  await page.locator('#types .type[data-type="2BD"]').click();
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await pixelsOf(page, 5, c2)).toBeGreaterThan(100);
  expect(await pixelsOf(page, 3, c1)).toBeGreaterThan(100);   // still lit
  // A second press on a lit type turns that one off, and only that one.
  await page.locator('#types .type[data-type="1BD"]').click();
  await expect(page.locator('#types .type[data-type="1BD"]')).not.toHaveClass(/lit/);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await pixelsOf(page, 3, c1)).toBe(0);
  expect(await pixelsOf(page, 5, c2)).toBeGreaterThan(100);
  await page.locator('#types .type[data-type="1BD"]').click();
  await page.locator('#light-none').click();
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await pixelsOf(page, 3, c1)).toBe(0);
  expect(await pixelsOf(page, 5, c2)).toBe(0);
  await page.locator('#light-all').click();
  await expect(page.locator('#types .type.lit')).toHaveCount(2);
});

test('FULL SCREEN shows one floor to zoom in on; ALL FLOORS brings both back', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  const full = await page.locator('.floor').nth(0).boundingBox();
  await page.locator('.floor[data-level="5"] .floor-full').click();
  await expect(page.locator('.floor[data-level="3"]')).toBeHidden();
  const alone = await page.locator('.floor[data-level="5"]').boundingBox();
  expect(alone.height).toBeGreaterThan(full.height * 1.8);
  await expect(page.locator('.floor[data-level="5"] .floor-full')).toHaveText('ALL FLOORS');
  await expect(page.locator('#floor-btns button[data-level="5"]')).toHaveClass(/lit/);
  // Zooming in, alone: the wheel works on the one floor.
  const ppf = await page.evaluate(() => window.DraftSuitePlanner.state.cam.ppf);
  await page.mouse.move(alone.x + alone.width / 2, alone.y + alone.height / 2);
  await page.mouse.wheel(0, -400);
  await expect.poll(() => page.evaluate(() => window.DraftSuitePlanner.state.cam.ppf)).toBeGreaterThan(ppf * 1.5);
  // Escape, like the button, goes back to both.
  await page.keyboard.press('Escape');
  await expect(page.locator('.floor')).toHaveCount(2);
  await expect(page.locator('.floor[data-level="3"]')).toBeVisible();
  await expect(page.locator('#both')).toHaveClass(/lit/);
  // And the MAIN FL button in the menu shows that floor alone.
  await page.locator('#floor-btns button[data-level="3"]').click();
  await expect(page.locator('.floor[data-level="5"]')).toBeHidden();
  await expect(page.locator('.floor[data-level="3"]')).toBeVisible();
});

// A point on a floor, in page pixels.
async function at(page, levelId, x, z) {
  const box = await page.locator(`.floor[data-level="${levelId}"]`).boundingBox();
  const s = await page.evaluate(([l, p]) => window.DraftSuitePlanner.toS(l, p), [levelId, { x, z }]);
  return { x: box.x + s.x, y: box.y + s.y };
}
async function dragOnPlan(page, levelId, from, toFt) {
  const a = await at(page, levelId, from.x, from.z);
  const b = await at(page, levelId, toFt.x, toFt.z);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
}
const holoX = (page, id) => page.evaluate(i => window.DraftSuitePlanner.state.saved.holograms.find(h => h.id === i).x, id);

test('dragging the empty floor moves both floors together, so they stay one over the other', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  const before = await page.evaluate(() => ({ ...window.DraftSuitePlanner.state.cam }));
  // 100,45 on MAIN FL: inside the shell, no suite there.
  const a = await at(page, 3, 100, 45);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 100, a.y, { steps: 5 });
  await page.mouse.up();
  const after = await page.evaluate(() => ({ ...window.DraftSuitePlanner.state.cam }));
  expect(after.x).toBeCloseTo(before.x - 100 / before.ppf, 1);
  expect(after.z).toBeCloseTo(before.z, 3);
});

// ── STAGE 2: picking and sliding ─────────────────────────────────────────

test('a suite dragged slides along its wall, clicks against its neighbour inside 2\', and never overlaps', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  // h1 stands 10..36, h2 40..66. Dragged 2.5' toward h2 -- and 3' off the
  // wall, which a slide ignores (past 4' it would come loose) -- it clicks
  // the last 1.5' and stops touching.
  await dragOnPlan(page, 3, { x: 20, z: 15 }, { x: 22.5, z: 18 });
  expect(await holoX(page, 'h1')).toBeCloseTo(14, 6);
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[0].z)).toBe(0);
  await expect(page.locator('#status')).toContainText('clicked against its neighbour');
  await expect(page.locator('#save')).toHaveClass(/lit/);
  // Pushed on into h2: it does not go.
  await dragOnPlan(page, 3, { x: 25, z: 15 }, { x: 45, z: 15 });
  expect(await holoX(page, 'h1')).toBeCloseTo(14, 6);
  // Pulled 5' away: free, on the half inch.
  await dragOnPlan(page, 3, { x: 25, z: 15 }, { x: 20, z: 15 });
  expect(await holoX(page, 'h1')).toBeCloseTo(9, 1);
  // Pulled 1' away from the end wall's face: clicks back onto the wall.
  await dragOnPlan(page, 3, { x: 25, z: 15 }, { x: 15, z: 15 });
  expect(await holoX(page, 'h1')).toBeCloseTo(0.9375, 6);
});

test('a tap picks a suite, SHIFT adds one, SELECT JOINED takes the whole row, the floor clears it', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  const sel = () => page.evaluate(() => [...window.DraftSuitePlanner.state.sel].sort().join(','));
  const tap = async (levelId, x, z, shift = false) => {
    const p = await at(page, levelId, x, z);
    if (shift) await page.keyboard.down('Shift');
    await page.mouse.click(p.x, p.y);
    if (shift) await page.keyboard.up('Shift');
  };
  await tap(3, 20, 15);
  expect(await sel()).toBe('h1');
  await expect(page.locator('#sel-said')).toContainText('1BD picked');
  await tap(5, 80, 45, true);
  expect(await sel()).toBe('h1,h4');
  await tap(3, 100, 45);
  expect(await sel()).toBe('');
  // Slide h1 up against h2, then SELECT JOINED: h1, h2 and h2's stacked twin.
  await dragOnPlan(page, 3, { x: 20, z: 15 }, { x: 23, z: 15 });
  await page.locator('#joined').click();
  expect(await sel()).toBe('h1,h2,h3');
  // Dragging one slides them all: 10' along.
  await dragOnPlan(page, 3, { x: 30, z: 15 }, { x: 40, z: 15 });
  expect(await holoX(page, 'h1')).toBeCloseTo(24, 1);
  expect(await holoX(page, 'h2')).toBeCloseTo(50, 1);
  expect(await holoX(page, 'h3')).toBeCloseTo(50, 1);
  await page.locator('#unpick').click();
  expect(await sel()).toBe('');
});

test('UNDO (and Ctrl+Z) takes back each move in turn', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  await expect(page.locator('#undo')).toBeDisabled();
  await dragOnPlan(page, 3, { x: 20, z: 15 }, { x: 22.5, z: 15 });
  await dragOnPlan(page, 3, { x: 25, z: 15 }, { x: 20, z: 15 });
  const after = await holoX(page, 'h1');
  expect(after).not.toBeCloseTo(14, 3);
  await page.locator('#undo').click();
  expect(await holoX(page, 'h1')).toBeCloseTo(14, 6);
  await page.keyboard.press('Control+z');
  expect(await holoX(page, 'h1')).toBe(10);
  await expect(page.locator('#undo')).toBeDisabled();
});

test('REMOVE EXTRAS takes the hidden copy of a stacked suite out; UNDO brings it back', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  await expect(page.locator('#types .type[data-type="1BD"] .ct')).toHaveText('×3');
  await page.locator('#checks .remove-extras').click();
  await expect(page.locator('#checks li')).toHaveCount(0);
  await expect(page.locator('#checks-ok')).toBeVisible();
  await expect(page.locator('#types .type[data-type="1BD"] .ct')).toHaveText('×2');
  await expect(page.locator('#status')).toContainText('Removed 1 hidden 1BD from MAIN FL');
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms.map(h => h.id).join(','))).toBe('h1,h2,h4,h5,h6');
  await page.locator('#undo').click();
  await expect(page.locator('#types .type[data-type="1BD"] .ct')).toHaveText('×3');
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms.map(h => h.id).join(','))).toBe('h1,h2,h3,h4,h5,h6');
});

test('a slide saved goes out as the suite\'s new x, everything else as it came in', async ({ page }) => {
  await openPlanner(page);
  const drawing = buildDrawing();
  await openBuilding(page, drawing);
  await dragOnPlan(page, 3, { x: 20, z: 15 }, { x: 22.5, z: 15 });
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const fs = require('fs');
  const out = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  const want = buildDrawing();
  want.holograms[0].x = 14;
  expect(out).toEqual(want);
  await expect(page.locator('#save')).not.toHaveClass(/lit/);
});

// ── AREAS: the special rooms ─────────────────────────────────────────────

test('an AREA is marked on a floor, dragged, renamed, deleted and undone -- and saved as a MODEL note', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  const notes = () => page.evaluate(() => JSON.parse(JSON.stringify(window.DraftSuitePlanner.state.saved.notes || [])));
  // NURSE STATION, then a tap in the empty space upstairs (20..56 x 32..62 is free).
  await page.locator('#area-names button[data-name="NURSE STATION"]').click();
  await expect(page.locator('#area-names button[data-name="NURSE STATION"]')).toHaveClass(/lit/);
  await expect(page.locator('#status')).toContainText('Tap the floor where the NURSE STATION goes');
  const spot = await at(page, 5, 30, 45);
  await page.mouse.click(spot.x, spot.y);
  let n = await notes();
  expect(n).toHaveLength(1);
  expect(n[0]).toMatchObject({ id: 1, levelId: 5, view: 'plan', body: 'NURSE STATION', end: 'none', layer: 'A-ANNO-NOTE', areaMark: true });
  expect(n[0].text.x).toBeCloseTo(30, 0);
  expect(n[0].text.z).toBeCloseTo(45, 0);
  await expect(page.locator('#area-names button.lit')).toHaveCount(0);
  await expect(page.locator('#area-delete')).toBeEnabled();
  await expect(page.locator('#save')).toHaveClass(/lit/);
  // Dragged 10' along: anchor and words go together.
  await dragOnPlan(page, 5, { x: 30, z: 45 }, { x: 40, z: 45 });
  n = await notes();
  expect(n[0].text.x).toBeCloseTo(40, 0);
  expect(n[0].anchor.x).toBe(n[0].text.x);
  // The suite under it did not move (none there), and nothing else did.
  expect(await holoX(page, 'h4')).toBe(60);
  // OTHER...: its own name, on MAIN FL.
  page.once('dialog', d => d.accept('mech room'));
  await page.locator('#area-names button[data-name="OTHER…"]').click();
  const spot2 = await at(page, 3, 100, 45);
  await page.mouse.click(spot2.x, spot2.y);
  n = await notes();
  expect(n.map(x => `${x.id}:${x.levelId}:${x.body}`)).toEqual(['1:5:NURSE STATION', '2:3:MECH ROOM']);
  // RENAME the first.
  const first = await at(page, 5, 40, 45);
  await page.mouse.click(first.x, first.y);
  page.once('dialog', d => d.accept('Lounge'));
  await page.locator('#area-rename').click();
  expect((await notes())[0].body).toBe('LOUNGE');
  // DELETE it (the key does the same as the button), then UNDO.
  await page.keyboard.press('Delete');
  expect((await notes()).map(x => x.body)).toEqual(['MECH ROOM']);
  await page.locator('#undo').click();
  expect((await notes()).map(x => x.body)).toEqual(['LOUNGE', 'MECH ROOM']);
  // Saved: the areas go out as notes.
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const fs = require('fs');
  const out = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  expect(out.notes.map(x => x.body)).toEqual(['LOUNGE', 'MECH ROOM']);
  expect(out.holograms).toEqual(buildDrawing().holograms);
});

test('an AREA name waiting is put down with Esc, and a press on a suite does not slide it while one waits', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  await page.locator('#area-names button[data-name="LOUNGE"]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#area-names button.lit')).toHaveCount(0);
  const spot = await at(page, 3, 100, 45);
  await page.mouse.click(spot.x, spot.y);
  expect(await page.evaluate(() => (window.DraftSuitePlanner.state.saved.notes || []).length)).toBe(0);
  // Armed, a drag on a suite moves the view, not the suite.
  await page.locator('#area-names button[data-name="OFFICE"]').click();
  await dragOnPlan(page, 3, { x: 20, z: 15 }, { x: 22.5, z: 15 });
  expect(await holoX(page, 'h1')).toBe(10);
});

test('a suite off its exterior wall is reported; LINE UP puts it on the wall, UNDO takes it back', async ({ page }) => {
  await openPlanner(page);
  const d = buildDrawing();
  d.holograms[0].z = 0.75;   // h1 9" proud of the front wall
  await openBuilding(page, d);
  const row = page.locator('#checks li', { hasText: 'off the exterior wall' });
  await expect(row).toHaveCount(1);
  await expect(row.locator('span')).toHaveText('1BD sits 0\'-9" off the exterior wall on MAIN FL');
  await row.locator('.line-up').click();
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[0].z)).toBe(0);
  await expect(page.locator('#checks li', { hasText: 'off the exterior wall' })).toHaveCount(0);
  await expect(page.locator('#save')).toHaveClass(/lit/);
  await page.locator('#undo').click();
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[0].z)).toBe(0.75);
  await expect(page.locator('#checks li', { hasText: 'off the exterior wall' })).toHaveCount(1);
});

// ── COPY / PASTE, DRAG FROM THE MENU, CHANGE TO ──────────────────────────

const holoIds = page => page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms.map(h => h.id).join(','));
const pieceBox = (page, id, lv) => page.evaluate(([i, l]) => {
  const p = window.DraftSuitePlanner.state.plan.pieces.find(q => q.id === i && q.levelId === l);
  return p ? p.box : null;
}, [id, lv]);

test('COPY a suite, PASTE, tap a floor: the copy lands lined up on the nearest wall; UNDO takes it away', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  await expect(page.locator('#copy')).toBeDisabled();
  const p1 = await at(page, 3, 20, 15);
  await page.mouse.click(p1.x, p1.y);
  await page.locator('#copy').click();
  await expect(page.locator('#paste')).toBeEnabled();
  await page.locator('#paste').click();
  await expect(page.locator('#paste')).toHaveClass(/lit/);
  // A tap on the 2ND FL near its front wall, in the empty stretch.
  const spot = await at(page, 5, 30, 8);
  await page.mouse.click(spot.x, spot.y);
  expect(await holoIds(page)).toBe('h1,h2,h3,h4,h5,h6,hologram-1');
  const b = await pieceBox(page, 'hologram-1', 5);
  expect(b.z0).toBeCloseTo(0, 6);       // on the front wall
  expect(b.x1 - b.x0).toBeCloseTo(26, 6);
  await expect(page.locator('#status')).toContainText('1BD put down on 2ND FL');
  await expect(page.locator('#types .type[data-type="1BD"] .ct')).toHaveText('×4');
  // Ctrl+C / Ctrl+V do the same.
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect(page.locator('#paste')).toHaveClass(/lit/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#paste')).not.toHaveClass(/lit/);
  await page.locator('#undo').click();
  expect(await holoIds(page)).toBe('h1,h2,h3,h4,h5,h6');
});

test('a suite type dragged from the SUITES menu and dropped on a floor is put down there', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  const row = await page.locator('#types .type[data-type="2BD"]').boundingBox();
  // Dropped on the MAIN FL nearer the back wall: it turns to face it.
  const spot = await at(page, 3, 30, 50);
  await page.mouse.move(row.x + 40, row.y + 10);
  await page.mouse.down();
  await page.mouse.move(spot.x, spot.y, { steps: 10 });
  await page.mouse.up();
  const ids = (await holoIds(page)).split(',');
  expect(ids).toHaveLength(7);
  const b = await pieceBox(page, ids[6], 3);
  expect(b.z1).toBeCloseTo(62, 6);      // its front on the back wall
  expect(b.x1 - b.x0).toBeCloseTo(36, 6);
  // The drag did not toggle the light; a plain tap still does.
  await expect(page.locator('#types .type[data-type="2BD"]')).not.toHaveClass(/lit/);
  await page.locator('#types .type[data-type="2BD"]').click();
  await expect(page.locator('#types .type[data-type="2BD"]')).toHaveClass(/lit/);
});

test('CHANGE TO turns the picked suite into another type, where it stood, without overlapping; UNDO turns it back', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  await expect(page.locator('#change-to')).toBeHidden();
  const p1 = await at(page, 3, 20, 15);
  await page.mouse.click(p1.x, p1.y);
  await expect(page.locator('#change-to')).toBeVisible();
  await expect(page.locator('#change-to .ct-label')).toHaveText('CHANGE THIS 1BD TO');
  await expect(page.locator('#change-to button')).toHaveText(['2BD']);
  await page.locator('#change-to button[data-change-to="2BD"]').click();
  const b = await pieceBox(page, 'h1', 3);
  expect([b.x0, b.x1]).toEqual([4, 40]);   // 36' wide, against h2, not over it
  await expect(page.locator('#types .type[data-type="2BD"] .ct')).toHaveText('×2');
  await page.locator('#undo').click();
  const back = await pieceBox(page, 'h1', 3);
  expect([back.x0, back.x1]).toEqual([10, 36]);
  await expect(page.locator('#types .type[data-type="1BD"] .ct')).toHaveText('×3');
});

test('pulled off its wall a suite comes loose: let go near the far wall it lands there turned to face it; let go outside it parks', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  // h1 (10..36 x 0..30) carried to the back wall's stretch at 20..46 x 32..62.
  await dragOnPlan(page, 3, { x: 23, z: 15 }, { x: 33, z: 50 });
  const b = await pieceBox(page, 'h1', 3);
  expect(b.z1).toBeCloseTo(62, 6);
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[0].angleDeg)).toBe(180);
  await expect(page.locator('#status')).toContainText('put on the wall there');
  // Pulled off the wall and carried out past the end wall: parked where it
  // was let go. (Straight along the wall it would only slide to the end.)
  const c = { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 };
  await dragOnPlan(page, 3, c, { x: c.x - 70, z: c.z + 25 });
  const parked = await pieceBox(page, 'h1', 3);
  expect(parked.x1).toBeLessThan(0);
  await expect(page.locator('#status')).toContainText('parked');
  // UNDO twice: back where it started.
  await page.locator('#undo').click();
  await page.locator('#undo').click();
  const home = await pieceBox(page, 'h1', 3);
  expect([home.x0, home.x1, home.z0, home.z1]).toEqual([10, 36, 0, 30]);
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[0].angleDeg)).toBe(0);
});

test('FLIP mirrors the picked suite side to side on its wall; UNDO flips it back', async ({ page }) => {
  await openPlanner(page);
  await openBuilding(page);
  const p1 = await at(page, 3, 20, 15);
  await page.mouse.click(p1.x, p1.y);
  await page.locator('#flip').click();
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[0].flip)).toBe(true);
  const b = await pieceBox(page, 'h1', 3);
  expect([b.x0, b.x1, b.z0, b.z1]).toEqual([10, 36, 0, 30]);
  await page.locator('#undo').click();
  expect(await page.evaluate(() => window.DraftSuitePlanner.state.saved.holograms[0].flip)).toBe(false);
});

test('SAVE .DRAFT writes the building back out, nothing in it changed', async ({ page }) => {
  await openPlanner(page);
  const drawing = buildDrawing();
  await openBuilding(page, drawing);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  expect(download.suggestedFilename()).toBe('TEST BUILDING.draft');
  const fs = require('fs');
  const text = fs.readFileSync(await download.path(), 'utf8');
  expect(JSON.parse(text)).toEqual(drawing);
});

test('OPEN IN 3D hands the building to the 3D viewer in a new tab', async ({ page, context }) => {
  await openPlanner(page);
  await openBuilding(page);
  const [tab] = await Promise.all([context.waitForEvent('page'), page.locator('#open-3d').click()]);
  await expect(tab).toHaveURL(/viewer\/index\.html\?from=drafter/);
  await tab.waitForFunction(() => Number(document.body.dataset.loaded) > 0, null, { timeout: 30000 });
});

test('a locked copy is refused with a plain answer; a SAVE AS ZIP opens', async ({ page }) => {
  await openPlanner(page);
  await page.setInputFiles('#file', fileOf({ format: 'rough-3d', version: 1, view: {}, pack: 'sealed' }, 'LOCKED.draft'));
  await expect(page.locator('#status')).toContainText('locked copy');
  await expect(page.locator('#status')).toHaveClass(/warn/);
  await expect(page.locator('.floor')).toHaveCount(0);
  // The same building inside a zip, the drawing at its top.
  const zipped = await page.evaluate(async text => {
    const bytes = await window.DraftZipBundle.writeZip([{ name: 'ZIPPED.draft', data: new TextEncoder().encode(text) }]);
    const file = new File([bytes], 'ZIPPED.zip', { type: 'application/zip' });
    await window.DraftSuitePlanner.openFile(file);
    return document.querySelectorAll('.floor').length;
  }, JSON.stringify(buildDrawing()));
  expect(zipped).toBe(2);
  await expect(page.locator('#file-name')).toHaveText('ZIPPED.DRAFT');
});
