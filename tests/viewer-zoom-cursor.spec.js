// ZOOM TOWARD THE CURSOR (jb, 3 Dec 2026) -- viewer/viewer-camera.js zoomAt.
//
// "can we make the zooming in the drone to zoome into the location the user
// places the cursor (not to middle)". The spot of the house under the
// pointer stays under it as the wheel flies the drone in or out.
const { test, expect } = require('@playwright/test');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-movie-2storey-garage.draft');

async function viewer(p) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  return errors;
}

// Where a world point lands on screen (page pixels) for the camera now.
const SCREEN = `(pt) => {
  const st = document.getElementById('stage').getBoundingClientRect();
  const cam = DraftViewer.state.camera, b = DraftViewerCamera.basis(cam);
  const q = b.toCamera(pt), focal = (st.height / 2) / Math.tan(cam.fov * Math.PI / 360);
  return { x: st.left + st.width / 2 + q.x * focal / q.z, y: st.top + st.height / 2 - q.y * focal / q.z };
}`;
// The world point of the house under page pixel (x, y).
const UNDER = `(x, y) => {
  const st = document.getElementById('stage').getBoundingClientRect();
  const cam = DraftViewer.state.camera, C = DraftViewerCamera, b = C.basis(cam);
  const ox = x - (st.left + st.width / 2), oy = y - (st.top + st.height / 2);
  const d = C.rayDepth(cam, DraftViewer.state.shown, ox, oy, st.height);
  if (!d) return null;
  const focal = (st.height / 2) / Math.tan(cam.fov * Math.PI / 360);
  const u = ox / focal * d, v = -oy / focal * d;
  return { d, x: b.eye.x + b.forward.x * d + b.right.x * u + b.up.x * v,
    y: b.eye.y + b.forward.y * d + b.up.y * v, z: b.eye.z + b.forward.z * d + b.right.z * u + b.up.z * v };
}`;

async function spotOnHouse(p) {
  // A spot left of and below the middle that is on the house.
  const st = await p.locator('#stage').boundingBox();
  for (const [fx, fy] of [[0.38, 0.6], [0.42, 0.55], [0.45, 0.62], [0.5, 0.6]]) {
    const x = Math.round(st.x + st.width * fx), y = Math.round(st.y + st.height * fy);
    const pt = await p.evaluate(([f, x, y]) => eval(f)(x, y), [UNDER, x, y]);
    if (pt) return { x, y, pt };
  }
  throw new Error('no house under any test spot');
}

test('the wheel zooms in toward the cursor: the house spot under it stays put', async ({ page: p }) => {
  const errors = await viewer(p);
  const { x, y, pt } = await spotOnHouse(p);
  const before = await p.evaluate(() => DraftViewer.state.camera);
  await p.mouse.move(x, y);
  for (let i = 0; i < 4; i += 1) await p.mouse.wheel(0, -200);
  await expect.poll(() => p.evaluate(() => DraftViewer.state.camera.dist)).toBeLessThan(before.dist * 0.6);
  const after = await p.evaluate(() => DraftViewer.state.camera);
  expect(after.yaw).toBe(before.yaw);      // flew in, did not turn
  expect(after.pitch).toBe(before.pitch);
  const at = await p.evaluate(([f, q]) => eval(f)(q), [SCREEN, pt]);
  expect(Math.abs(at.x - x)).toBeLessThan(1);
  expect(Math.abs(at.y - y)).toBeLessThan(1);
  // The middle of the window moved toward the cursor spot: not a zoom to the middle.
  const mid = await p.evaluate(([f, t]) => eval(f)(t), [SCREEN, before.target]);
  const st = await p.locator('#stage').boundingBox();
  expect(Math.hypot(mid.x - (st.x + st.width / 2), mid.y - (st.y + st.height / 2))).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

test('zooming out at the same spot keeps it put too, and comes back where it started', async ({ page: p }) => {
  await viewer(p);
  const { x, y, pt } = await spotOnHouse(p);
  const before = await p.evaluate(() => DraftViewer.state.camera);
  await p.mouse.move(x, y);
  await p.mouse.wheel(0, -300);
  await expect.poll(() => p.evaluate(() => DraftViewer.state.camera.dist)).toBeLessThan(before.dist);
  await p.mouse.wheel(0, 300);
  await expect.poll(async () => {
    const at = await p.evaluate(([f, q]) => eval(f)(q), [SCREEN, pt]);
    return Math.round(Math.hypot(at.x - x, at.y - y));
  }).toBeLessThan(1);
  // The pivot came forward onto the house, so the distance is the spot's, not the old one.
  const cam = await p.evaluate(() => DraftViewer.state.camera);
  expect(cam.dist).toBeLessThanOrEqual(before.dist + 1e-6);
});

test('off the house the wheel still zooms about the cursor, at the pivot depth', async ({ page: p }) => {
  await viewer(p);
  const st = await p.locator('#stage').boundingBox();
  const before = await p.evaluate(() => DraftViewer.state.camera);
  // Top-left corner: sky.
  const x = st.x + 20, y = st.y + 20;
  expect(await p.evaluate(([f, x, y]) => eval(f)(x, y), [UNDER, x, y])).toBeNull();
  await p.mouse.move(x, y);
  await p.mouse.wheel(0, -200);
  await expect.poll(() => p.evaluate(() => DraftViewer.state.camera.dist)).toBeLessThan(before.dist);
  const after = await p.evaluate(() => DraftViewer.state.camera);
  expect(after.dist / before.dist).toBeCloseTo(Math.exp(-200 * 0.0015), 3);
});

test('FIT and RESET still bring back the start view after a cursor zoom', async ({ page: p }) => {
  await viewer(p);
  const start = await p.evaluate(() => DraftViewer.startCamera());
  const { x, y } = await spotOnHouse(p);
  await p.mouse.move(x, y);
  await p.mouse.wheel(0, -400);
  await expect.poll(() => p.evaluate(() => DraftViewer.state.camera.dist)).toBeLessThan(start.dist);
  await p.locator('#fit').click();
  const fitted = await p.evaluate(() => DraftViewer.state.camera);
  expect(fitted.yaw).toBeCloseTo(start.yaw, 6);
  expect(fitted.pitch).toBeCloseTo(start.pitch, 6);
  await p.mouse.wheel(0, -400);
  await p.evaluate(() => DraftViewer.home());
  const home = await p.evaluate(() => DraftViewer.state.camera);
  expect(home).toEqual(start);
});

test('the camera maths: zoomAt keeps the spot fixed and never passes through it', async ({ page: p }) => {
  await viewer(p);
  const r = await p.evaluate(() => {
    const C = DraftViewerCamera;
    const cam = { target: { x: 0, y: 5, z: 0 }, yaw: 30, pitch: 15, dist: 60, fov: 40 };
    const H = 600, ox = -120, oy = 80, depth = 35;
    const pt = (c, d) => { const b = C.basis(c), f = (H / 2) / Math.tan(c.fov * Math.PI / 360);
      const u = ox / f * d, v = -oy / f * d;
      return { x: b.eye.x + b.forward.x * d + b.right.x * u + b.up.x * v, y: b.eye.y + b.forward.y * d + b.up.y * v, z: b.eye.z + b.forward.z * d + b.right.z * u + b.up.z * v }; };
    const P = pt(cam, depth);
    let c = cam;
    for (let i = 0; i < 60; i += 1) c = C.zoomAt(c, 0.8, ox, oy, H, C.basis(c).toCamera(P).z);
    const q = C.basis(c).toCamera(P), f = (H / 2) / Math.tan(c.fov * Math.PI / 360);
    return { sx: q.x * f / q.z, sy: -q.y * f / q.z, z: q.z, dist: c.dist };
  });
  expect(r.sx).toBeCloseTo(-120, 4);
  expect(r.sy).toBeCloseTo(80, 4);
  expect(r.z).toBeGreaterThan(1.9);   // stops 2 ft short, never through the wall
  expect(r.dist).toBeGreaterThanOrEqual(2 - 1e-9);
});
