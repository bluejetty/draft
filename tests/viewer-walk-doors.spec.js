// DOORS OPEN AS YOU WALK UP (jb, 29 Nov 2026) -- viewer/walk-doors.js.
//
// "can we make the doors open to 90 degrees when the user walks near it".
const { test, expect } = require('@playwright/test');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(ROOT, 'proto', 'repro-movie-2storey-garage.draft');

async function viewer(p, painter = 'plain') {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto(`/viewer/index.html?painter=${painter}`);
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  return errors;
}

// Walk with both clocks in the spec's hands: `secs` of a key held.
const walkFor = (p, secs, key = 'fwd') => p.evaluate(([secs, key]) => {
  const W = DraftViewerWalk, D = DraftWalkDoors;
  W.keys.clear();
  if (secs > 0) W.keys.add(key);
  for (let t = 0; t < secs; t += 0.05) { W.step(0.05); D.update(0.05); }
  W.keys.clear();
  for (let t = 0; t < 1.5; t += 0.05) { W.step(0.05); D.update(0.05); }
  return { x: W.walker.x, z: W.walker.z };
}, [secs, key]);

// The garage-to-house door, in the wall at x = 8.77 from z = 21 to 24, hung
// at z = 21 and swinging into the house (-x).
const leaf = p => p.evaluate(() => {
  const d = DraftWalkDoors.doors().find(d => Math.abs(d.door.ax - 8.77) < 0.1 && d.door.az === 21);
  const f = d.leaves[0];
  const xs = f.pts.map(q => q.x), zs = f.pts.map(q => q.z);
  return { k: d.k, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs),
    shown: DraftViewer.state.shown.includes(f) };
});

async function standInGarage(p) {
  await p.evaluate(() => {
    const W = DraftViewerWalk;
    W.start();
    const at = W.floorAt(15, 22.5, 5, 3);
    W.standAt(15, at.y, 22.5, at.kind, at.group);
    W.walker.yaw = 90;   // looking -x, at the door
  });
  await expect(p.locator('body')).toHaveAttribute('data-walking', '1');
}

for (const painter of ['plain', 'webgl']) {
  test(`${painter}: a door swings open 90 degrees on its hinge as you walk up, into the side it swings to, and shuts when you walk away`, async ({ page: p }) => {
    const errors = await viewer(p, painter);
    await standInGarage(p);
    // Seven feet off: still shut, flat in the wall.
    await walkFor(p, 0);
    let l = await leaf(p);
    expect(l.k).toBe(0);
    expect(l.x1 - l.x0).toBeLessThan(0.05);
    // Walk up to it: open, the leaf now runs from the hinge into the house.
    const at = await walkFor(p, 0.55);
    expect(at.x).toBeLessThan(8.77 + 4.5);
    l = await leaf(p);
    expect(l.k).toBe(1);
    expect(l.x1).toBeCloseTo(8.77, 1);
    expect(l.x0).toBeCloseTo(8.77 - 2.67, 1);
    expect(l.z1 - l.z0).toBeLessThan(0.05);
    expect(l.z0).toBeCloseTo(21.17, 1);
    expect(l.shown).toBe(true);
    // Through it into the house: still open while you are by it. (Times
    // scaled with the walk: 0.8 s at the 8.4 ft/s walk of 5 Dec 2026 goes as
    // far as 1.2 s did at 5.6 and 1.5 s at 4.5.)
    const through = await walkFor(p, 0.8);
    expect(through.x).toBeLessThan(8.77 - 1);
    expect((await leaf(p)).k).toBe(1);
    // On and away into the house: it shuts behind you.
    const away = await walkFor(p, 1.35);
    expect(away.x).toBeLessThan(8.77 - 6);
    l = await leaf(p);
    expect(l.k).toBe(0);
    expect(l.x1 - l.x0).toBeLessThan(0.05);
    expect(errors).toEqual([]);
  });
}

test('WALK off shuts every door, and a garage door tips up into the garage', async ({ page: p }) => {
  const errors = await viewer(p);
  await standInGarage(p);
  await walkFor(p, 0.55);
  expect((await leaf(p)).k).toBe(1);
  // The garage door at x = 34.77: walk up to it from inside the garage.
  const lift = await p.evaluate(() => {
    const W = DraftViewerWalk, D = DraftWalkDoors;
    W.walker.x = 31; W.walker.z = 7;
    for (let t = 0; t < 1.5; t += 0.05) { W.step(0.05); D.update(0.05); }
    const f = D.doors().find(d => d.leaves[0].swing.mode === 'lift').leaves[0];
    const ys = f.pts.map(q => q.y), xs = f.pts.map(q => q.x);
    return { y0: Math.min(...ys), y1: Math.max(...ys), x0: Math.min(...xs), x1: Math.max(...xs), hy: f.swing.hy };
  });
  expect(lift.y1 - lift.y0).toBeLessThan(0.05);   // level
  expect(lift.y0).toBeCloseTo(lift.hy, 1);        // at its head
  expect(lift.x1).toBeCloseTo(34.77, 1);          // and in the garage
  expect(lift.x0).toBeLessThan(30);
  await p.keyboard.press('Escape');
  await expect(p.locator('body')).toHaveAttribute('data-walking', '');
  await p.waitForFunction(() => DraftWalkDoors.doors().every(d => d.k === 0));
  const flat = await p.evaluate(() => DraftWalkDoors.doors().every(d => d.leaves.every(f =>
    f.pts.every((q, i) => Math.abs(q.x - f.swing.base[i].x) + Math.abs(q.y - f.swing.base[i].y) + Math.abs(q.z - f.swing.base[i].z) < 1e-9))));
  expect(flat).toBe(true);
  expect(errors).toEqual([]);
});

test('each style opens its own way: french both leaves, pocket into the wall, barn on the face, a slider over its other half', async ({ page: p }) => {
  const errors = await viewer(p);
  const out = await p.evaluate(() => {
    const D = DraftWalkDoors;
    // A 6 ft door in a wall along +x at z = 0, 4.5" thick, swinging to +z.
    const base = [{ x: 0, y: 0, z: 0 }, { x: 6, y: 0, z: 0 }, { x: 6, y: 7, z: 0 }, { x: 0, y: 7, z: 0 }];
    const sv = (o) => ({ base, hx: 0, hz: 0, ux: 1, uz: 0, nx: 0, nz: 1, len: 6, ...o });
    const box = pts => ({ x0: Math.min(...pts.map(q => q.x)), x1: Math.max(...pts.map(q => q.x)), z0: Math.min(...pts.map(q => q.z)), z1: Math.max(...pts.map(q => q.z)) });
    const half = [{ x: 3, y: 0, z: 0 }, { x: 6, y: 0, z: 0 }, { x: 6, y: 7, z: 0 }, { x: 3, y: 7, z: 0 }];
    return {
      swing: box(D.moved(sv({ mode: 'swing' }), 1)),
      second: box(D.moved(sv({ mode: 'swing', base: half, hx: 6, ux: -1, len: 3 }), 1)),
      pocket: box(D.moved(sv({ mode: 'pocket' }), 1)),
      barn: box(D.moved(sv({ mode: 'barn', off: 0.3 }), 1)),
      slide: box(D.moved(sv({ mode: 'slideOver', base: [{ x: 0, y: 0, z: 0 }, { x: 3, y: 0, z: 0 }, { x: 3, y: 7, z: 0 }, { x: 0, y: 7, z: 0 }], len: 3, off: 2 / 12 }), 1)),
    };
  });
  const near = (a, b) => expect(Math.abs(a - b)).toBeLessThan(1e-6);
  near(out.swing.x0, 0); near(out.swing.x1, 0); near(out.swing.z1, 6);                 // turned to the swing side
  near(out.second.x0, 6); near(out.second.z1, 3);                                       // a FRENCH second leaf off the far jamb
  near(out.pocket.x0, -6); near(out.pocket.x1, 0); near(out.pocket.z0, 0);              // back past the hinge jamb, in the wall
  near(out.barn.x1, 0); near(out.barn.z0, 0.3);                                         // the same, out on the face
  near(out.slide.x0, 3); near(out.slide.x1, 6); near(out.slide.z0, 2 / 12);             // over the fixed half, 2" off it
  expect(errors).toEqual([]);
});
