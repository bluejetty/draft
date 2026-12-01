// FINISH TEXTURES IN 3D (jb, 27 Nov 2026), step 3 of 3.
//
// jb: *"maybe also have TEXTURES on the shapes for 3D like the brick joints
// and siding [laps] etc"* -- *"you think you'll have bricks with lines in
// it?"*. The surface of each finish skin is shaded from the same numbers the
// elevation hatch uses (viewer/finish-texture.js), in both painters; the
// TEXTURES chip turns them off for the view, and a finish's own TEXTURE IN
// 3D tick (step 1) turns that finish off for good.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const HOUSE = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-movie-2storey-garage.draft'), 'utf8'));
const clad = () => {
  const d = JSON.parse(JSON.stringify(HOUSE));
  d.walls.forEach(w => {
    if ((w.view || 'plan') !== 'plan' || !(w.levelId > 1)) return;
    w.finish = Math.abs(w.start.x - w.end.x) < 0.01 && w.levelId === 3 ? 'brick' : 'siding_h';
  });
  return d;
};

test('a brick is lit in its middle and dark in its joint, at the house\'s own sizes', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const r = await page.evaluate(() => {
    const T = window.DraftFinishTexture, WT = window.DraftWallTypes;
    WT.adoptFinishSettings({});
    const brick = WT.finishById('brick');
    // Modular brick: 7 5/8 x 2 1/4 in a 3/8 joint, so a course is 2 5/8".
    const course = 2.625 / 12, joint = 0.375 / 12;
    const close = 0.002;   // a pixel covers a fiftieth of an inch: right up close
    const inBrick = T.shadeAt(brick, 2 / 12, course * 0.6, close);
    const inBedJoint = T.shadeAt(brick, 2 / 12, joint / 2, close);
    const farAway = T.shadeAt(brick, 2 / 12, joint / 2, 0.2);   // a pixel is 2.4": no joints
    const lap = T.shadeAt(WT.finishById('siding_h'), 1, 0.01, close);
    const midBoard = T.shadeAt(WT.finishById('siding_h'), 1, 2 / 12, close);
    WT.adoptFinishSettings({ finishSettings: { brick: { texture: false } } });
    const off = T.shadeAt(WT.finishById('brick'), 2 / 12, joint / 2, close);
    WT.adoptFinishSettings({});
    return { inBrick, inBedJoint, farAway, lap, midBoard, off };
  });
  expect(r.inBrick).toBeGreaterThan(0.85);
  expect(r.inBedJoint).toBeLessThan(r.inBrick - 0.25);
  expect(r.farAway, 'a joint finer than a pixel fades out').toBeGreaterThan(0.95);
  expect(r.lap, 'each siding course throws its lap shadow').toBeLessThan(r.midBoard - 0.2);
  expect(r.off, 'TEXTURE IN 3D off: plain').toBe(1);
});

test('the skins carry texture co-ordinates, and the TEXTURES chip changes the picture', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const r = await page.evaluate(saved => {
    const M = window.DraftHouseMesh;
    const faces = M.build(saved).faces.filter(f => f.kind === 'finish');
    const walls = faces.filter(f => f.tex);
    const ledges = faces.filter(f => !f.tex && f.pts.every(p => Math.abs(p.y - f.pts[0].y) < 1e-6));
    const off = M.build({ ...saved, finishSettings: { brick: { texture: false } } }).faces
      .filter(f => f.kind === 'finish' && f.finish === 'brick' && f.tex);
    return { walls: walls.length, brick: walls.filter(f => f.finish === 'brick').length, ledges: ledges.length, off: off.length };
  }, clad());
  expect(r.walls).toBeGreaterThan(20);
  expect(r.brick).toBeGreaterThan(4);
  expect(r.ledges, 'a top or underside takes no pattern').toBeGreaterThan(0);
  expect(r.off, 'a finish turned off has none').toBe(0);

  const file = path.join(test.info().outputDir, 'clad.draft');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(clad()));
  await page.setInputFiles('#file', file);
  await page.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  // The viewer paints on the next animation frame, so the picture is read
  // two frames after the camera is set.
  const grab = () => page.evaluate(() => new Promise(done => {
    const s = window.DraftViewer.state;
    s.camera = { ...s.camera, target: { x: -31, y: 1.5, z: 28 }, yaw: -40, pitch: 8, dist: 16 };
    window.DraftViewer.redraw();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const c = document.getElementById('plain');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
      done(sum / (d.length / 4));
    }));
  }));
  await grab();   // the first frame after a load settles the canvas size
  const on = await grab();
  await page.locator('#textures').click();
  await expect(page.locator('#textures')).not.toHaveClass(/lit/);
  await grab();
  const plain = await grab();
  expect(plain, 'joints and laps darken the picture').toBeGreaterThan(on);
});

// A finish with no pattern to repeat (here jb's TIMBERHOUSE) must not stop
// the WebGL painter: the sheet's 3D views are drawn through it.
test('a finish with nothing to repeat is drawn plain in WebGL', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/viewer/index.html?painter=webgl');
  await page.waitForSelector('body[data-ready="1"]');
  const saved = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
  const r = await page.evaluate(d => {
    try { window.DraftViewer.loadDrawing(d, 'timber'); window.DraftViewer.redraw(); return 'ok'; } catch (e) { return String(e); }
  }, saved);
  expect(r).toBe('ok');
  expect(errors).toEqual([]);
});

// THE LAPS DO NOT GO OFF AND ON TRIANGLE BY TRIANGLE (jb, 1 Dec 2026: the
// siding on the long side wall *"goes off and on ... looks like triangle ...
// keep them all solid up close"*). How fine a pixel is on the wall was one
// figure per triangle, from its middle, spread both ways by the slant: a
// long wall seen at an angle lost its laps on the far triangle of the two
// and kept them on the near one, split along the diagonal. Now it is worked
// out at each pixel, and a lap (running along the wall) thins only by how
// close the laps come UP the screen.
test('a long siding wall at a slant keeps its laps on both its triangles (plain painter)', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const r = await page.evaluate(() => {
    const s = window.DraftViewer.state;
    // One 60 ft long, 18 ft high siding wall: two triangles split corner to corner.
    s.faces = [{ kind: 'finish', finish: 'siding_h', colour: [230, 230, 230], twoSided: true,
      tex: { ox: 0, oz: 0, ax: { x: 1, z: 0 } },
      pts: [{ x: 0, y: 0, z: 0 }, { x: 60, y: 0, z: 0 }, { x: 60, y: 18, z: 0 }, { x: 0, y: 18, z: 0 }] }];
    s.painter.setFaces(s.faces);
    // From near the right end, looking along it.
    s.camera = { target: { x: 40, y: 9, z: 0 }, yaw: 70, pitch: 10, dist: 30, fov: 40 };
    s.painter.render(s.camera, { background: '#dfe6ee', ambient: 1, edges: false, textures: true });
    const c = document.getElementById('plain');
    const { width: W, height: H } = c;
    const d = c.getContext('2d').getImageData(0, 0, W, H).data;
    const wall = (x, y) => { const i = (y * W + x) * 4; return Math.abs(d[i] - 0xdf) + Math.abs(d[i + 1] - 0xe6) + Math.abs(d[i + 2] - 0xee) > 12 ? d[i] : -1; };
    // In each column, the lap contrast in the top and the bottom third of the
    // wall: the diagonal puts them on different triangles over much of the wall.
    const spread = v => Math.max(...v) - Math.min(...v);
    let worst = 1, cols = 0;
    for (let x = 4; x < W - 4; x += 6) {
      const run = [];
      for (let y = 0; y < H; y += 1) { const v = wall(x, y); if (v >= 0) run.push(v); }
      // Up close only: the wall at least 400 px tall here, a lap every 7 px
      // or more. Further off they rightly start to thin.
      if (run.length < 400) continue;
      const n = Math.floor(run.length / 3);
      const top = spread(run.slice(2, n)), bottom = spread(run.slice(run.length - n, run.length - 2));
      cols += 1;
      worst = Math.min(worst, Math.min(top, bottom) / Math.max(top, bottom, 1));
    }
    return { cols, worst };
  });
  expect(r.cols).toBeGreaterThan(20);
  expect(r.worst, 'top and bottom of the wall keep laps alike in every column').toBeGreaterThan(0.6);
});
