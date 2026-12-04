// THE DRONE TURNS ROUND THE MIDDLE OF THE HOUSE (jb, 4 Dec 2026) --
// viewer/viewer.js onHouse + viewer-camera.js aimAt.
//
// "when moving the drone around the camera location of focus could be the
// very middle of the house so it stays in the middle when they spin it".
// A slide (right-drag) moves the turn pivot off the house; the next turn
// glides it back so the house sits in the middle while it spins. Zoomed in
// close on a spot, the turn stays round that spot.
const { test, expect } = require('@playwright/test');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');

async function viewer(p) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  return errors;
}

// Pixels from the middle of the stage to where the house middle lands.
const OFF_MIDDLE = `() => {
  const st = document.getElementById('stage').getBoundingClientRect();
  const cam = DraftViewer.state.camera, m = DraftViewer.houseMiddle();
  const q = DraftViewerCamera.basis(cam).toCamera(m), focal = (st.height / 2) / Math.tan(cam.fov * Math.PI / 360);
  return Math.hypot(q.x * focal / q.z, q.y * focal / q.z);
}`;

async function drag(p, from, by, button = 'left', steps = 30) {
  await p.mouse.move(from.x, from.y);
  await p.mouse.down({ button });
  await p.mouse.move(from.x + by.x, from.y + by.y, { steps });
  await p.mouse.up({ button });
}

test('after a slide, turning brings the house back to the middle and spins round it', async ({ page: p }) => {
  const errors = await viewer(p);
  const st = await p.locator('#stage').boundingBox();
  const mid = { x: st.x + st.width / 2, y: st.y + st.height / 2 };
  // Slide the house off to the lower left, like jb's picture.
  await drag(p, mid, { x: -200, y: 120 }, 'right');
  expect(await p.evaluate(f => eval(f)(), OFF_MIDDLE)).toBeGreaterThan(150);
  const eye0 = await p.evaluate(() => DraftViewerCamera.eyeOf(DraftViewer.state.camera));
  const m = await p.evaluate(() => DraftViewer.houseMiddle());
  const far0 = Math.hypot(eye0.x - m.x, eye0.y - m.y, eye0.z - m.z);
  // Turn: the house glides to the middle and stays there.
  await drag(p, mid, { x: 300, y: 0 });
  expect(await p.evaluate(f => eval(f)(), OFF_MIDDLE)).toBeLessThan(1);
  const cam = await p.evaluate(() => DraftViewer.state.camera);
  expect(Math.hypot(cam.target.x - m.x, cam.target.y - m.y, cam.target.z - m.z)).toBeLessThan(0.06);
  // The drone kept (near enough) its distance from the house: it went round, not in or out.
  expect(Math.abs(cam.dist - far0) / far0).toBeLessThan(0.05);
  await drag(p, mid, { x: -250, y: 60 });
  expect(await p.evaluate(f => eval(f)(), OFF_MIDDLE)).toBeLessThan(1);
  expect(errors).toEqual([]);
});

test('the arrow keys turn round the house middle too', async ({ page: p }) => {
  await viewer(p);
  const st = await p.locator('#stage').boundingBox();
  await drag(p, { x: st.x + st.width / 2, y: st.y + st.height / 2 }, { x: 180, y: -90 }, 'right');
  expect(await p.evaluate(f => eval(f)(), OFF_MIDDLE)).toBeGreaterThan(150);
  await p.keyboard.press('ArrowLeft');
  expect(await p.evaluate(f => eval(f)(), OFF_MIDDLE)).toBeLessThan(1);
});

test('the house middle leaves out the grass and stands at mid height above it', async ({ page: p }) => {
  await viewer(p);
  const r = await p.evaluate(() => {
    const s = DraftViewer.state, m = DraftViewer.houseMiddle();
    const ys = s.faces.filter(f => f.group !== 'ground' && !f.hologram).flatMap(f => f.pts.map(q => q.y));
    return { m, top: Math.max(...ys), low: Math.min(...ys), grade: s.dirt ? s.dirt.top : null };
  });
  expect(r.grade).not.toBeNull();
  expect(r.m.y).toBeCloseTo((Math.max(r.low, r.grade) + r.top) / 2, 6);
  expect(r.m.y).toBeGreaterThan((r.low + r.top) / 2);   // footings under the grass do not pull it down
});

test('zoomed in close on a spot, the turn stays round that spot', async ({ page: p }) => {
  await viewer(p);
  const st = await p.locator('#stage').boundingBox();
  const x = st.x + st.width * 0.45, y = st.y + st.height * 0.6;
  await p.mouse.move(x, y);
  for (let i = 0; i < 12; i += 1) await p.mouse.wheel(0, -300);
  const r = await p.evaluate(() => {
    const m = DraftViewer.houseMiddle(), e = DraftViewerCamera.eyeOf(DraftViewer.state.camera);
    return { near: Math.hypot(e.x - m.x, e.y - m.y, e.z - m.z) < m.reach * 1.2, target: DraftViewer.state.camera.target };
  });
  expect(r.near).toBe(true);
  await drag(p, { x, y }, { x: 80, y: 0 });
  const after = await p.evaluate(() => DraftViewer.state.camera.target);
  expect(after).toEqual(r.target);
});

test('the camera maths: aimAt keeps the eye and looks at the point', async ({ page: p }) => {
  await viewer(p);
  const r = await p.evaluate(() => {
    const C = DraftViewerCamera;
    const cam = { target: { x: 3, y: 4, z: -2 }, yaw: 70, pitch: 20, dist: 80, fov: 40 };
    const P = { x: -10, y: 9, z: 6 };
    const a = C.aimAt(cam, P);
    const e0 = C.eyeOf(cam), e1 = C.eyeOf(a), q = C.basis(a).toCamera(P);
    return { moved: Math.hypot(e0.x - e1.x, e0.y - e1.y, e0.z - e1.z), qx: q.x, qy: q.y };
  });
  expect(r.moved).toBeLessThan(1e-9);
  expect(Math.abs(r.qx)).toBeLessThan(1e-9);
  expect(Math.abs(r.qy)).toBeLessThan(1e-9);
});
