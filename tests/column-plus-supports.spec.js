// THE PLUS BESIDE A RED COLUMN ON THE WIREFRAME (boneyard-beams.js
// supportBelow), and LEVEL LOCK coming back on by itself.
//
// jb, 4 Dec 2026: "can we add a little PLUS in a circle beside diagonally to
// the RED COLMNS and the user can add the needed supports below any column
// missing beneath", then "can each 'line' of columns and pad footing be
// LOCKED together by default, and allow unlock, but after the user does a
// few things can the LOCK come back on by default again" -- he chose: back
// on after 3 changes made unlocked, and every time the drawing is opened.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const empty = () => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
});

async function boneyardOfTwoStorey(page) {
  await h.openEditor(page, { drawing: empty(), bucket: BUCKET, url: '/MODEL.html', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await h.openDriveThru(page);
  await page.locator('#dt-tiles [data-build-family="bungalow"]').click();
  await page.locator('#dt-tiles [data-build-entry="twoStorey"]').click();
  await page.locator('#dt-bone').click();
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await page.locator('#save').click();
  await h.waitForSaved(page);
  await page.goto('/BONEYARD.html');
  await expect(page.locator('body')).toHaveAttribute('data-boneyard-ready', '1', { timeout: 10000 });
  await expect(page.locator('body')).toHaveAttribute('data-boneyard-editable', '1');
}

const at = async (page, p) => {
  const canvas = page.locator('#bones2d');
  const frame = JSON.parse(await canvas.getAttribute('data-frame'));
  const box = await canvas.boundingBox();
  return [box.x + frame.ox + p.x * frame.s, box.y + frame.oy + p.z * frame.s];
};
const tapWorld = async (page, x, z) => page.mouse.click(...await at(page, { x, z }));
const saved = async (page, n) => {
  await expect(page.locator('body')).toHaveAttribute('data-boneyard-saves', String(n), { timeout: 5000 });
  return h.savedDrawing(page);
};
const savesNow = async page => Number(await page.locator('body').getAttribute('data-boneyard-saves') || 0);
const box = async page => {
  const loops = JSON.parse(await page.locator('#bones2d').getAttribute('data-loops'));
  const pts = loops[0];
  return { x0: Math.min(...pts.map(p => p[0])), x1: Math.max(...pts.map(p => p[0])),
    z0: Math.min(...pts.map(p => p[1])), z1: Math.max(...pts.map(p => p[1])) };
};
const level = (page, name) => page.locator(`[data-bone-level="${name}"]`).click();
const glow = async page => JSON.parse(await page.locator('#bones2d').getAttribute('data-column-glow') || '[]');
const pluses = async page => JSON.parse(await page.locator('#bones2d').getAttribute('data-column-plus') || '[]');
const near = (c, x, z) => Math.hypot(c.point.x - x, c.point.z - z) < 0.26;

// A line across the house on FOUNDATION, copied up to 2ND FL: posts on all
// three levels. Returns its z and the foundation posts.
async function stackedLine(page) {
  await level(page, 'FOUNDATION');
  const b = await box(page);
  const zAt = Math.round((b.z0 + b.z1) / 2) + 0.5;
  let n = await savesNow(page);
  const had = new Set((await h.savedDrawing(page)).beams.map(x => x.id));
  await page.locator('#beam-add').click();
  await tapWorld(page, b.x0, zAt);
  await tapWorld(page, b.x1, zAt);
  let d = await saved(page, ++n);
  const z = d.beams.find(x => !had.has(x.id)).start.z;
  const posts = d.columns.filter(c => c.levelId === 1 && Math.abs(c.point.z - z) < 1e-6);
  await page.locator('#beam-add').click();
  await page.keyboard.press('Control+c');
  await level(page, '2ND FL');
  await page.keyboard.press('Control+v');
  d = await saved(page, ++n);
  await page.keyboard.press('Escape');
  return { z, posts, n };
}

test('the plus under a red column adds the posts and pad under it, in one UNDO', async ({ page }) => {
  test.setTimeout(90000);
  await boneyardOfTwoStorey(page);
  let { z, posts, n } = await stackedLine(page);
  const p0 = posts[0].point;

  // Take MAIN FL's and FOUNDATION's posts out from under one (unlocked).
  await page.locator('#beam-lock').click();
  let d = await saved(page, ++n);
  for (const name of ['MAIN FL', 'FOUNDATION']) {
    await level(page, name);
    await tapWorld(page, p0.x, z);
    await expect(page.locator('#bones2d')).toHaveAttribute('data-beam-pick', /"type":"column"/);
    await page.locator('#beam-delete').click();
    d = await saved(page, ++n);
  }
  expect(d.beamLock, 'two changes unlocked: still unlocked').toBe(false);
  await page.locator('#beam-lock').click();
  d = await saved(page, ++n);
  expect(d.beamLock).toBeUndefined();

  await level(page, '2ND FL');
  const lone = d.columns.find(c => c.levelId === 5 && near(c, p0.x, z));
  expect((await glow(page)).find(x => x.id === lone.id)).toEqual({ id: lone.id, glow: 'red' });
  let marks = await pluses(page);
  const greens = (await glow(page)).filter(x => x.glow === 'green').map(x => x.id);
  expect(marks.map(m => m.id), 'a plus beside each red column').toContain(lone.id);
  greens.forEach(id => expect(marks.map(m => m.id), 'none beside a green one').not.toContain(id));
  const mark = marks.find(m => m.id === lone.id);

  // PRESS THE PLUS.
  const box2 = await page.locator('#bones2d').boundingBox();
  await page.mouse.click(box2.x + mark.x, box2.y + mark.y);
  d = await saved(page, ++n);
  const main = d.columns.find(c => c.levelId === 3 && near(c, p0.x, z));
  const fdn = d.columns.find(c => c.levelId === 1 && near(c, p0.x, z));
  expect(main, 'a post on MAIN FL').toBeTruthy();
  expect(fdn, 'a post on FOUNDATION').toBeTruthy();
  expect(['pad36', 'pad42']).toContain(fdn.footing);
  expect((await glow(page)).find(x => x.id === lone.id)).toEqual({ id: lone.id, glow: 'green' });
  expect((await pluses(page)).map(m => m.id)).not.toContain(lone.id);
  await expect(page.locator('#status')).toContainText(/post.*added under it/);

  // ONE UNDO takes both back.
  await page.locator('#undo').click();
  d = await saved(page, ++n);
  expect(d.columns.some(c => c.levelId === 3 && near(c, p0.x, z))).toBe(false);
  expect(d.columns.some(c => c.levelId === 1 && near(c, p0.x, z))).toBe(false);
  expect((await pluses(page)).map(m => m.id)).toContain(lone.id);
});

test('LEVEL LOCK comes back on after 3 changes unlocked, and on opening', async ({ page }) => {
  test.setTimeout(90000);
  await boneyardOfTwoStorey(page);
  let { z, posts, n } = await stackedLine(page);
  await page.locator('#beam-lock').click();
  let d = await saved(page, ++n);
  expect(d.beamLock).toBe(false);
  const names = ['MAIN FL', 'FOUNDATION', '2ND FL'];
  for (let i = 0; i < 3; i += 1) {
    await level(page, names[i]);
    await tapWorld(page, posts[0].point.x, z);
    await expect(page.locator('#bones2d')).toHaveAttribute('data-beam-pick', /"type":"column"/);
    await page.locator('#beam-delete').click();
    n += 1;
    if (i < 2) {
      d = await saved(page, n);
      await expect(page.locator('#beam-lock')).toHaveText('LEVEL UNLOCK');
    }
  }
  await expect(page.locator('#beam-lock')).toHaveText('LEVEL LOCK');
  await expect.poll(async () => (await h.savedDrawing(page)).beamLock).toBeUndefined();

  // Unlocked and opened again: on.
  await page.locator('#beam-lock').click();
  await expect.poll(async () => (await h.savedDrawing(page)).beamLock).toBe(false);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-boneyard-ready', '1', { timeout: 10000 });
  await expect(page.locator('#beam-lock')).toHaveText('LEVEL LOCK');
  await expect.poll(async () => (await h.savedDrawing(page)).beamLock).toBeUndefined();
});

test('a wall under a column holds it up: green, and no pad put under the wall', async ({ page }) => {
  await page.goto('/BONEYARD.html');
  const out = await page.evaluate(() => {
    const BB = window.DraftBoneyardBeams;
    const d = {
      walls: [{ id: 'w', levelId: 1, view: 'foundation', start: { x: 12, z: 0 }, end: { x: 12, z: 10 } }],
      beams: [{ id: 1, levelId: 3, start: { x: 0, z: 5 }, end: { x: 24, z: 5 } }],
      columns: [{ id: 1, levelId: 3, point: { x: 12.3, y: 0, z: 5 } }, { id: 2, levelId: 3, point: { x: 18, y: 0, z: 5 } }],
    };
    return { support: BB.columnSupport(d, 3, [1, 3, 5]),
      onWall: BB.supportBelow(d, { columnId: 1, levelOrder: [1, 3, 5] }).reason,
      off: BB.supportBelow(d, { columnId: 2, levelOrder: [1, 3, 5] }).report };
  });
  expect(out.support).toEqual([{ id: 1, supported: true, missing: [] }, { id: 2, supported: false, missing: [1] }]);
  expect(out.onWall).toBe('HELD_UP');
  // At 18 ft it carries half of 5'-8" and of 6'-0" of beam: a 36" pad, 6'-0" off the wall.
  expect(out.off.footing).toBe('pad36');
  expect(out.off.clearFt).toBeCloseTo(6, 3);
});
