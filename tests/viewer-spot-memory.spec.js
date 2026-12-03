// WHERE YOU WERE (jb, 3 Dec 2026) -- viewer/spot-memory.js.
//
// "on the 3D walkthrough can you save the location of a user so if they
// leave and come back they will be in the same location, and allow them to
// RESET the walkthrough (maybe a reset button beside DRONE / WALK) also keep
// location of DRONE and RESET on press of RESET". WALK and DRONE keep a spot
// each, per house; RESET forgets both and goes back to the start.
const { test, expect } = require('@playwright/test');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(ROOT, 'proto', 'repro-movie-2storey-garage.draft');
const OTHER = path.join(ROOT, 'proto', 'repro-L-house.draft');

async function open(p, file = FIXTURE) {
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', file);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  await expect(p.locator('#walk')).toBeEnabled();
}

const cam = p => p.evaluate(() => { const c = DraftViewer.state.camera; return { x: c.target.x, y: c.target.y, z: c.target.z, yaw: c.yaw, pitch: c.pitch, dist: c.dist }; });
const walker = p => p.evaluate(() => { const w = DraftViewerWalk.walker; return { on: w.on, x: w.x, z: w.z, feet: w.feet, yaw: w.yaw, pitch: w.pitch, kind: w.kind }; });
const saved = p => p.evaluate(() => { DraftViewerSpots.flush(); return JSON.parse(localStorage.getItem('draft-viewer-spots') || '{}'); });
const near = (a, b, tol = 0.01) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);

test('DRONE: the house opens again where it was turned to, and RESET puts it back to the start', async ({ page: p }) => {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await open(p);
  const start = await cam(p);
  // Turn the house with the arrow keys and zoom in.
  await p.locator('#stage').click({ position: { x: 20, y: 20 } });
  for (let i = 0; i < 6; i += 1) await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('+');
  await p.waitForTimeout(100);
  const moved = await cam(p);
  expect(Math.abs(moved.yaw - start.yaw)).toBeGreaterThan(5);
  await expect.poll(async () => Object.keys(await saved(p)).length).toBe(1);

  // Leave the page and come back: the same view.
  await open(p);
  const back = await cam(p);
  near(back.yaw, moved.yaw); near(back.pitch, moved.pitch); near(back.dist, moved.dist);
  near(back.x, moved.x); near(back.z, moved.z);

  // RESET: back to where it first opened, and nothing kept.
  await expect(p.locator('#walk-reset')).toBeEnabled();
  await p.locator('#walk-reset').click();
  await p.waitForTimeout(100);
  const reset = await cam(p);
  near(reset.yaw, start.yaw); near(reset.pitch, start.pitch); near(reset.dist, start.dist);
  await open(p);
  near((await cam(p)).yaw, start.yaw);
  expect(errors).toEqual([]);
});

test('WALK: leaving and coming back stands you where you were, looking the same way; DRONE keeps its own spot', async ({ page: p }) => {
  await open(p);
  await p.locator('#walk').click();
  const front = await walker(p);
  expect(front.on).toBe(true);
  // Walk somewhere else and look round: by the garage-to-house door.
  await p.evaluate(() => {
    const W = DraftViewerWalk;
    W.standAt(5, 0, 20, 'floor', W.walker.group);
    W.step(0.05);
    W.walker.yaw = 123; W.walker.pitch = -10;
    DraftViewer.redraw();
  });
  await p.waitForTimeout(100);
  const there = await walker(p);
  // Back to DRONE and WALK again: the same spot, not out front.
  await p.locator('#walk').click();
  expect((await walker(p)).on).toBe(false);
  await p.locator('#walk').click();
  let again = await walker(p);
  near(again.x, there.x); near(again.z, there.z); near(again.yaw, there.yaw); near(again.pitch, there.pitch);

  // Close the page and come back: DRONE opens as it was, WALK stands you there again.
  await p.keyboard.press('Escape');
  await p.waitForTimeout(100);
  const drone = await cam(p);
  await open(p);
  near((await cam(p)).yaw, drone.yaw);
  await p.locator('#walk').click();
  again = await walker(p);
  near(again.x, there.x); near(again.z, there.z); near(again.yaw, there.yaw);

  // RESET while walking: out front facing the front door, as a first WALK.
  await p.locator('#walk-reset').click();
  const reset = await walker(p);
  expect(reset.on).toBe(true);
  near(reset.x, front.x); near(reset.z, front.z); near(reset.yaw, front.yaw); near(reset.pitch, 0);
  // And the DRONE was forgotten too.
  await p.keyboard.press('Escape');
  await open(p);
  const fresh = await p.evaluate(() => DraftViewer.startCamera().yaw);
  near((await cam(p)).yaw, fresh);
});

test('another house does not open at this house\'s spot', async ({ page: p }) => {
  await open(p);
  await p.locator('#stage').click({ position: { x: 20, y: 20 } });
  for (let i = 0; i < 6; i += 1) await p.keyboard.press('ArrowLeft');
  await p.waitForTimeout(100);
  const turned = await cam(p);
  await open(p, OTHER);
  const other = await cam(p);
  expect(Math.abs(other.yaw - turned.yaw)).toBeGreaterThan(5);
  // The drafter's OPEN IN 3D names every house the same: the house's size tells them apart.
  const keys = await p.evaluate(() => {
    const s = DraftViewer.state;
    return [DraftViewerSpots.houseKey(s), DraftViewerSpots.houseKey({ ...s, name: 'Rough Drafter — Model Space' })];
  });
  expect(keys[0]).toMatch(/^(file|project):/);
  expect(keys[1]).toMatch(/^(size|project):/);
});

test('RESET sits right beside WALK / DRONE on the picture, level with it, and on a phone stays on the picture', async ({ page: p }) => {
  for (const size of [{ width: 1366, height: 680 }, { width: 390, height: 800 }, { width: 320, height: 640 }]) {
    await p.setViewportSize(size);
    await open(p);
    await p.waitForTimeout(50);
    const stage = await p.locator('#stage').boundingBox();
    const w = await p.locator('#walk').boundingBox();
    const r = await p.locator('#walk-reset').boundingBox();
    expect(r.x).toBeGreaterThanOrEqual(stage.x);
    expect(r.x + r.width).toBeLessThanOrEqual(stage.x + stage.width);
    if (size.width >= 820) {
      near(r.y + r.height / 2, w.y + w.height / 2, 2);
      expect(r.x).toBeGreaterThan(w.x + w.width);
      expect(r.x - (w.x + w.width)).toBeLessThan(16);
    } else {
      // Not over WALK / DRONE.
      expect(r.y + r.height <= w.y || r.x >= w.x + w.width).toBe(true);
    }
  }
});

test('a house opens like a real estate photo: the front (E1) with a bit of the right side, a little from above', async ({ page: p }) => {
  // jb, 3 Dec 2026: "can the drone be positioned like this at the begining
  // showing front an a bit on one side (typical real estate type photo)".
  await open(p);
  const c = await cam(p);
  const front = await p.evaluate(() => DraftViewer.frontYaw());
  near(c.yaw, (front + 25) % 360);
  near(c.pitch, 12);
  // E1 follows the house turned round the plan: the start turns with it.
  const turned = await p.evaluate(() => {
    DraftViewer.state.saved = { ...DraftViewer.state.saved, planTurn: 1 };
    return DraftViewer.startCamera().yaw;
  });
  near(turned, (270 + 25) % 360);
});
