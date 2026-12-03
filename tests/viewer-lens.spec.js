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
// What the readout says: the typed-angle box, then the word.
const reads = (p, want) => expect.poll(() => p.evaluate(() =>
  `${document.getElementById('lens-deg').value}° ${document.getElementById('lens-word').textContent}`)).toBe(want);

test('the lens starts at the viewer\'s usual 40 degrees, NORMAL lit, and the house opens exactly as before', async ({ page: p }) => {
  const errors = await viewer(p);
  await reads(p, '40° NORMAL');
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
  await reads(p, '80° WIDE');
  await expect(p.locator('#lens-normal')).not.toHaveClass(/lit/);
  await slide(p, 20);
  await reads(p, '20° TELE');
  await p.locator('#lens-normal').click();
  expect((await p.evaluate(() => DraftViewer.state.camera)).fov).toBe(40);
  await reads(p, '40° NORMAL');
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
  await reads(p, '65° NORMAL');
  expect((await p.evaluate(() => DraftViewer.state.camera)).fov).toBe(65);
  await slide(p, 95);
  await p.evaluate(() => { DraftViewerWalk.step(0.05); });
  expect((await p.evaluate(() => DraftViewer.state.camera)).fov).toBe(95);
  await p.keyboard.press('Escape');
  await expect(p.locator('body')).toHaveAttribute('data-walking', '');
  expect((await p.evaluate(() => DraftViewer.state.camera)).fov).toBe(30);
  await reads(p, '30° TELE');
  // Walking again remembers the wide walking lens.
  await p.evaluate(() => { DraftViewerWalk.start(); DraftViewerWalk.standAt(20, -2.34375, 40, 'ground', 'ground'); });
  await reads(p, '95° WIDE');
  expect(errors).toEqual([]);
});

test('the lens sits on the left bar, and not on a sheet\'s 3D viewport', async ({ page: p }) => {
  await p.setViewportSize({ width: 1400, height: 800 });
  await viewer(p);
  const bar = await p.locator('header').boundingBox();
  const lens = await p.locator('#lens').boundingBox();
  expect(lens.x).toBeGreaterThanOrEqual(bar.x);
  expect(lens.x + lens.width).toBeLessThanOrEqual(bar.x + bar.width + 1);
  await p.goto('/viewer/index.html?painter=plain&embed=1');
  await expect(p.locator('#lens')).toBeHidden();
});

// jb, 3 Dec 2026: "can we have a box for the text that show current LENS
// angles and they can change it with text manually".
test('the angle is a box: typing an angle and Enter sets the lens and the slider; out of range is kept to 15-100', async ({ page: p }) => {
  const errors = await viewer(p);
  const box = p.locator('#lens-deg');
  const before = await p.evaluate(() => DraftViewer.state.camera);
  await box.fill('25');
  await box.press('Enter');
  const cam = await p.evaluate(() => DraftViewer.state.camera);
  expect(cam.fov).toBe(25);
  expect(cam.dist).toBe(before.dist);
  expect(await p.locator('#lens').inputValue()).toBe('-25');
  await reads(p, '25° TELE');
  await box.fill('250');
  await box.press('Enter');
  await reads(p, '100° WIDE');
  await box.fill('3');
  await box.press('Tab');                       // leaving the box sets it too
  await reads(p, '15° TELE');
  await slide(p, 70);                           // and the slider fills the box
  await reads(p, '70° WIDE');
  expect(errors).toEqual([]);
});

test('a blank or Esc puts the angle back, and typing in the box does not turn or fit the house', async ({ page: p }) => {
  const errors = await viewer(p);
  const box = p.locator('#lens-deg');
  const before = await p.evaluate(() => DraftViewer.state.camera);
  await box.fill('');
  await box.press('Enter');
  await reads(p, '40° NORMAL');
  await box.focus();
  for (const k of ['ArrowLeft', 'ArrowRight', 'f', 'F', '-', '+']) await box.press(k);
  expect(await p.evaluate(() => DraftViewer.state.camera)).toEqual(before);
  await box.fill('55');
  await box.press('Escape');
  await reads(p, '40° NORMAL');
  expect((await p.evaluate(() => DraftViewer.state.camera)).fov).toBe(40);
  expect(errors).toEqual([]);
});

test('walking, typing W A S D into the box does not move the walker', async ({ page: p }) => {
  const errors = await viewer(p);
  await p.evaluate(() => {
    DraftViewerWalk.start();
    DraftViewerWalk.standAt(20, -2.34375, 40, 'ground', 'ground');
  });
  const box = p.locator('#lens-deg');
  const eye = () => p.evaluate(() => JSON.stringify(DraftViewer.state.camera));
  const before = await eye();
  await box.focus();
  for (const k of ['w', 'a', 's', 'd', 'Escape']) await box.press(k);
  await p.waitForTimeout(150);
  expect(await eye()).toBe(before);
  await expect(p.locator('body')).toHaveAttribute('data-walking', '1');
  await box.fill('90');
  await box.press('Enter');
  expect((await p.evaluate(() => DraftViewer.state.camera)).fov).toBe(90);
  await reads(p, '90° WIDE');
  expect(errors).toEqual([]);
});
