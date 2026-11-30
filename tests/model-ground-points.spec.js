// ELEVATION POINTS ON THE GROUND (jb, 29 Nov 2026): "pick points at corners
// or on the surface to add elevation points" -- heights from the house's
// grade, the ground flat at the house "until user adjusts". model/24-ground.js,
// ground.js surface().
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const BUCKET = 'model-drawing';
const SITE = 8;
const HOUSE = [[0, 0], [32, 0], [32, 40], [0, 40]];
const LOT = [[-20, -30], [60, -30], [60, 70], [-20, 70]];
const pts = list => list.map(([x, z]) => ({ x, y: 0, z }));
const file = ground => ({
  version: 1, planTurn: 0, board: 'drafting',
  levels: [{ id: SITE, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 0,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [{ id: 'house', levelId: 3, closed: true, points: pts(HOUSE) },
    { id: 'lot', levelId: SITE, site: true, points: pts(LOT) }],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
  ...(ground ? { ground } : {}),
});
async function openOnSite(page, f) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await h.openEditor(page, { drawing: f, bucket: BUCKET, url: `/MODEL.html?left=1&level=${SITE}`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(200);
  return errors;
}
const press = async (page, x, z) => {
  const [sx, sy] = (await h.planFrame(page)).at(x, z);
  await page.mouse.click(sx, sy);
  await page.waitForTimeout(120);
};

test('+ ELEVATION POINT drops points on a corner (it catches) and on the grass, at the height already there; each UNDO', async ({ page }) => {
  const errors = await openOnSite(page, file({ heightIn: 6 }));
  await press(page, 45, 50);
  expect(await page.evaluate(() => selection.map(e => e.type))).toEqual(['ground']);
  await page.locator('#objprop-tab').click();
  const win = page.locator('#objprop');
  await win.locator('[data-ground-point-tool]').click();
  // Near the lot's far corner: caught onto it.
  await press(page, 59.6, 69.6);
  let list = await page.evaluate(() => drawing.ground.elevationPoints.map(p => [p.x, p.z, p.heightIn]));
  expect(list).toEqual([[60, 70, 6]]);
  expect(await page.evaluate(() => selection.map(e => e.type))).toEqual(['groundPoint']);
  // Set it to +3'-0": the panel's typed box.
  await expect(win.locator('[data-ground-point-panel]')).toBeVisible();
  await win.locator('[data-ground-point-height]').fill('36');
  await win.locator('[data-ground-point-height]').press('Enter');
  expect(await page.evaluate(() => drawing.ground.elevationPoints[0].heightIn)).toBe(36);
  // Still placing: a spot on the grass between the lot corner and the
  // house starts at the tilted ground's height there (between 6 and 36).
  await press(page, 46, 55);
  list = await page.evaluate(() => drawing.ground.elevationPoints.map(p => p.heightIn));
  expect(list.length).toBe(2);
  expect(list[1]).toBeGreaterThan(6);
  expect(list[1]).toBeLessThan(36);
  await page.screenshot({ path: test.info().outputPath('points.png') });
  await page.keyboard.press('Escape');
  // A press on the house is not a point (placing ended with Esc).
  await press(page, 16, 20);
  expect(await page.evaluate(() => drawing.ground.elevationPoints.length)).toBe(2);
  // UNDO x2: the second point, then the height.
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => drawing.ground.elevationPoints.length)).toBe(1);
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => drawing.ground.elevationPoints[0].heightIn)).toBe(6);
  expect(errors).toEqual([]);
});

test('a point picks, - / + steps it, drags (keeping its height), DELETE removes it; the block HEIGHT carries the points', async ({ page }) => {
  const errors = await openOnSite(page, file({ elevationPoints: [{ id: 'gpt-1', x: 45, z: 50, heightIn: 12 }] }));
  await press(page, 45, 50);
  expect(await page.evaluate(() => selection.map(e => e.type))).toEqual(['groundPoint']);
  await page.locator('#objprop-tab').click();
  const win = page.locator('#objprop');
  await win.locator('[data-ground-point-step="up"]').click();
  expect(await page.evaluate(() => drawing.ground.elevationPoints[0].heightIn)).toBe(13);
  // Drag it to (50, 55).
  const f = await h.planFrame(page);
  const [ax, ay] = f.at(45, 50), [bx, by] = f.at(50, 55);
  await page.mouse.move(ax, ay); await page.mouse.down();
  await page.mouse.move((ax + bx) / 2, (ay + by) / 2, { steps: 4 });
  await page.mouse.move(bx, by, { steps: 4 }); await page.mouse.up();
  const moved = await page.evaluate(() => drawing.ground.elevationPoints[0]);
  expect(Math.abs(moved.x - 50)).toBeLessThan(0.3);
  expect(Math.abs(moved.z - 55)).toBeLessThan(0.3);
  expect(moved.heightIn).toBe(13);
  // The block: pick the ground, + raises it and the point together.
  await page.keyboard.press('Escape');
  await press(page, -10, -20);
  expect(await page.evaluate(() => selection.map(e => e.type))).toEqual(['ground']);
  await win.locator('[data-ground-step="up"]').click();
  expect(await page.evaluate(() => [drawing.ground.heightIn, drawing.ground.elevationPoints[0].heightIn])).toEqual([1, 14]);
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => [drawing.ground.heightIn ?? 0, drawing.ground.elevationPoints[0].heightIn])).toEqual([0, 13]);
  // DELETE the point.
  await page.keyboard.press('Escape');
  await press(page, 50, 55);
  expect(await page.evaluate(() => selection.map(e => e.type))).toEqual(['groundPoint']);
  await page.keyboard.press('Delete');
  expect(await page.evaluate(() => drawing.ground.elevationPoints)).toBeUndefined();
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => drawing.ground.elevationPoints.length)).toBe(1);
  // SAVED with the file.
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const stored = await h.savedDrawing(page);
  expect(stored.ground.elevationPoints.map(p => [p.id, p.heightIn])).toEqual([['gpt-1', 13]]);
  expect(errors).toEqual([]);
});

test('the surface: flat at the house and at untouched corners, tilting to the points (ground.js)', async ({ page }) => {
  await openOnSite(page, file());
  const r = await page.evaluate(() => {
    const G = window.DraftGround;
    const saved = { ground: { heightIn: 0, elevationPoints: [{ x: 60, z: 70, heightIn: 48 }] } };
    const edge = [{ x: -20, z: -30 }, { x: 60, z: -30 }, { x: 60, z: 70 }, { x: -20, z: 70 }];
    const house = [{ x: 0, z: 0 }, { x: 32, z: 0 }, { x: 32, z: 40 }, { x: 0, z: 40 }];
    const s = G.surface(saved, edge, [house]);
    return { corner: s.heightAt(60, 70), far: s.heightAt(-20, -30), wall: s.heightAt(32, 20), wallTop: s.heightAt(16, 40),
      between: s.heightAt(46, 55), none: G.surface({ ground: {} }, edge, [house]) };
  });
  expect(r.corner).toBeCloseTo(48, 6);
  expect(r.far).toBeCloseTo(0, 6);
  expect(r.wall).toBeCloseTo(0, 6);
  expect(r.wallTop).toBeCloseTo(0, 6);
  expect(r.between).toBeGreaterThan(0);
  expect(r.between).toBeLessThan(48);
  expect(r.none).toBeNull();
});
