// THE LENS (jb, 29 Nov 2026) -- viewer/lens.js.
//
// "can we add on the sidebar the ability to change the camera lens
// wideness" ... "can you make it a slider". One slider, WIDE at the left,
// TELE at the right; round the house and WALK keep a lens each.
const { test, expect } = require('@playwright/test');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-movie-2storey-garage.draft');

async function viewer(p, painter = 'plain') {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto(`/viewer/index.html?painter=${painter}`);
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  return errors;
}
const slide = (p, deg) => p.locator('#lens').evaluate((el, d) => {
  el.value = String(-d); el.dispatchEvent(new Event('input', { bubbles: true }));
}, deg);

test('the lens starts at the viewer\'s usual 40 degrees, NORMAL lit, and the house opens exactly as before', async ({ page: p }) => {
  const errors = await viewer(p);
  await expect(p.locator('#lens-read')).toHaveText('40° NORMAL');
  await expect(p.locator('#lens-normal')).toHaveClass(/lit/);
  const cam = await p.evaluate(() => DraftViewer.state.camera);
  expect(cam.fov).toBe(40);
  expect(errors).toEqual([]);
});

test('sliding left widens the lens from where the eye stands; NORMAL puts it back', async ({ page: p }) => {
  const errors = await viewer(p);
  const before = await p.evaluate(() => DraftViewer.state.camera);
  await slide(p, 80);
  const wide = await p.evaluate(() => DraftViewer.state.camera);
  expect(wide.fov).toBe(80);
  expect(wide.dist).toBe(before.dist);           // the eye did not move
  expect(wide.target).toEqual(before.target);
  await expect(p.locator('#lens-read')).toHaveText('80° WIDE');
  await expect(p.locator('#lens-normal')).not.toHaveClass(/lit/);
  await slide(p, 20);
  await expect(p.locator('#lens-read')).toHaveText('20° TELE');
  await p.locator('#lens-normal').click();
  expect((await p.evaluate(() => DraftViewer.state.camera)).fov).toBe(40);
  await expect(p.locator('#lens-read')).toHaveText('40° NORMAL');
  expect(errors).toEqual([]);
});

test('FIT frames the house the same at any lens: a wider lens stands closer', async ({ page: p }) => {
  await viewer(p);
  await p.locator('#fit').click();
  const normal = await p.evaluate(() => DraftViewer.state.camera);
  await slide(p, 80);
  await p.locator('#fit').click();
  const wide = await p.evaluate(() => DraftViewer.state.camera);
  expect(wide.fov).toBe(80);
  const half = c => c.dist * Math.tan(c.fov * Math.PI / 360);   // half the height seen at the target
  expect(half(wide)).toBeCloseTo(half(normal), 6);
  expect(wide.dist).toBeLessThan(normal.dist);
});

test('WALK has its own lens: the slider shows 65 walking, changes it, and the house lens comes back after', async ({ page: p }) => {
  const errors = await viewer(p);
  await slide(p, 30);
  await p.evaluate(() => {
    DraftViewerWalk.start();
    DraftViewerWalk.standAt(20, -2.34375, 40, 'ground', 'ground');
  });
  await expect(p.locator('#lens-read')).toHaveText('65° NORMAL');
  expect((await p.evaluate(() => DraftViewer.state.camera)).fov).toBe(65);
  await slide(p, 95);
  await p.evaluate(() => { DraftViewerWalk.step(0.05); });
  expect((await p.evaluate(() => DraftViewer.state.camera)).fov).toBe(95);
  await p.keyboard.press('Escape');
  await expect(p.locator('body')).toHaveAttribute('data-walking', '');
  expect((await p.evaluate(() => DraftViewer.state.camera)).fov).toBe(30);
  await expect(p.locator('#lens-read')).toHaveText('30° TELE');
  // Walking again remembers the wide walking lens.
  await p.evaluate(() => { DraftViewerWalk.start(); DraftViewerWalk.standAt(20, -2.34375, 40, 'ground', 'ground'); });
  await expect(p.locator('#lens-read')).toHaveText('95° WIDE');
  expect(errors).toEqual([]);
});

test('the lens sits on the left bar, under WALK THROUGH, and not on a sheet\'s 3D viewport', async ({ page: p }) => {
  await p.setViewportSize({ width: 1400, height: 800 });
  await viewer(p);
  const bar = await p.locator('header').boundingBox();
  const lens = await p.locator('#lens').boundingBox();
  expect(lens.x).toBeGreaterThanOrEqual(bar.x);
  expect(lens.x + lens.width).toBeLessThanOrEqual(bar.x + bar.width + 1);
  const walk = await p.locator('#walk').boundingBox();
  expect(lens.y).toBeGreaterThan(walk.y);
  await p.goto('/viewer/index.html?painter=plain&embed=1');
  await expect(p.locator('#lens')).toBeHidden();
});
