// THE BUILD RECORDING (jb, 5 Dec 2026): always on, every press made on
// MODEL kept in its own file for MAKE VIDEO, carried across reloads, a fresh
// one on NEW and OPEN, a checkpoint when the drawing was changed elsewhere,
// and its own file inside SAVE AS ZIP that OPEN carries on.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x4', refLine: 'center', baseHeight: 0, topHeight: 8 });
const DRAWING = {
  version: 1, levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0, nextDrawingItemId: 20,
  walls: [W('a', [0, 0], [20, 0]), W('b', [20, 0], [20, 16])],
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [], columns: [], beams: [],
  boneyardOutlines: [], groups: [], levelLocks: [],
};

const recorder = page => page.evaluate(() => window.DraftBuildRecorder.stats());
const recordingNow = page => page.evaluate(async () => JSON.parse(await window.DraftBuildRecorder.exportText()));
const waitRecording = page => expect.poll(async () => (await recorder(page)).recording, { timeout: 10000 }).toBe(true);
// The plan spot under a world point, in page pixels.
const screenOf = (page, x, z) => page.evaluate(({ x, z }) => {
  const r = canvas.getBoundingClientRect();
  const s = toS({ x, z });
  return { x: r.left + s.x, y: r.top + s.y };
}, { x, z });

test('presses on the plan are kept in feet, keys and buttons by name, and the recording survives a reload', async ({ page }) => {
  await h.openEditor(page, { drawing: DRAWING });
  await waitRecording(page);
  const first = await recordingNow(page);
  expect(first.format).toBe('rough-drafter-build-recording');
  expect(JSON.parse(first.start).walls.length, 'the start is the drawing as it stood').toBe(2);
  expect(first.events[0].e).toBe('s');

  const spot = await screenOf(page, 10, 8);
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.down();
  await page.mouse.up();
  await page.keyboard.press('w');
  await page.keyboard.press('Escape');
  await page.locator('#file-save-as').click();
  await page.keyboard.press('Escape');

  const rec = await recordingNow(page);
  const down = rec.events.find(e => e.e === 'pd' && e.x != null);
  expect(down, 'the plan press is kept').toBeTruthy();
  expect(Math.abs(down.x - 10)).toBeLessThan(0.05);
  expect(Math.abs(down.z - 8)).toBeLessThan(0.05);
  expect(rec.events.some(e => e.e === 'v'), 'the view it was made in').toBe(true);
  expect(rec.events.filter(e => e.e === 'kd').map(e => e.k)).toEqual(expect.arrayContaining(['w', 'Escape']));
  const press = rec.events.find(e => e.e === 'c' && e.el && /#file-save-as/.test(e.el.p));
  expect(press, 'the SAVE AS button, found again by its path').toBeTruthy();
  expect(press.el.l).toMatch(/SAVE AS/);
  expect(rec.events.every(e => Number.isInteger(e.t) && e.t >= 0), 'each with the gap before it').toBe(true);

  await page.evaluate(() => window.DraftBuildRecorder.flush());
  await page.reload();
  await waitRecording(page);
  const after = await recordingNow(page);
  expect(after.id, 'the same recording carries on').toBe(rec.id);
  expect(after.events.filter(e => e.e === 's').length).toBe(2);
  expect(after.events.some(e => e.e === 'cp'), 'nothing changed elsewhere, so no checkpoint').toBe(false);
  expect(after.events.length).toBeGreaterThan(rec.events.length);
});

test('a drawing changed by another page is taken in as a checkpoint on the next load', async ({ page }) => {
  await h.openEditor(page, { drawing: DRAWING });
  await waitRecording(page);
  await page.evaluate(() => window.DraftBuildRecorder.flush());
  const changed = { ...DRAWING, walls: [...DRAWING.walls, W('c', [20, 16], [0, 16])] };
  // ANOTHER PAGE (LAYOUT, PROJECT) writes the store; MODEL is reloaded after.
  await page.evaluate(({ bucket, f }) => window.SharedFileStore.saveSharedFile(
    new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), bucket), { bucket: BUCKET, f: changed });
  await page.reload();
  await waitRecording(page);
  const rec = await recordingNow(page);
  const cp = rec.events.find(e => e.e === 'cp');
  expect(cp, 'the changed drawing is kept whole').toBeTruthy();
  expect(JSON.parse(cp.d).walls.length).toBe(3);
});

test('NEW starts a fresh recording on the blank sheet', async ({ page }) => {
  await h.openEditor(page, { drawing: DRAWING });
  await waitRecording(page);
  const before = (await recorder(page)).id;
  await page.evaluate(() => newDrawing({ ask: false }));
  await expect.poll(async () => (await recorder(page)).id, { timeout: 10000 }).not.toBe(before);
  const rec = await recordingNow(page);
  expect(JSON.parse(rec.start).walls.length).toBe(0);
});

test('SAVE AS ZIP carries the recording as its own file, and OPEN of the zip carries it on', async ({ page }) => {
  await page.addInitScript(() => {
    try { delete window.showSaveFilePicker; } catch { window.showSaveFilePicker = undefined; }
  });
  await h.openEditor(page, { drawing: DRAWING });
  await waitRecording(page);
  const spot = await screenOf(page, 5, 5);
  await page.mouse.click(spot.x, spot.y);
  const id = (await recorder(page)).id;
  await page.locator('#file-save-as').click();
  await page.locator('#save-as-name').fill('smith house.draft');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-save-as-zip]').click(),
  ]);
  const bytes = fs.readFileSync(await download.path());
  const files = await page.evaluate(async b64 => {
    const bin = atob(b64); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) u[i] = bin.charCodeAt(i);
    const list = await window.DraftZipBundle.readZip(u);
    return Object.fromEntries(list.map(f => [f.name, new TextDecoder().decode(f.bytes)]));
  }, bytes.toString('base64'));
  const rec = JSON.parse(files['recording/smith house BUILD.rdrec']);
  expect(rec.id).toBe(id);
  expect(rec.events.some(e => e.e === 'pd' && e.x != null)).toBe(true);
  expect(files['smith house.draft'], 'the .draft itself carries no recording').not.toContain('rough-drafter-build-recording');

  // NEW throws it away; OPEN of the zip brings it back and carries on.
  await page.evaluate(() => newDrawing({ ask: false }));
  await expect.poll(async () => (await recorder(page)).id, { timeout: 10000 }).not.toBe(id);
  await page.locator('#file-input').setInputFiles({ name: 'smith house.zip', mimeType: 'application/zip', buffer: bytes });
  await expect.poll(async () => (await recorder(page)).id, { timeout: 10000 }).toBe(id);
  const back = await recordingNow(page);
  expect(back.events.length).toBeGreaterThan(rec.events.length);

  // A PLAIN .draft OPEN starts fresh.
  await page.locator('#file-input').setInputFiles({ name: 'plain.draft', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(DRAWING)) });
  await expect.poll(async () => (await recorder(page)).id, { timeout: 10000 }).not.toBe(id);
});
