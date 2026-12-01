// RAILINGS IN 3D, AND WALK STOPS AT THEM (jb, 30 Nov 2026, part 2 of the
// RAILING command): the guard round TIMBERHOUSE's front deck stands up in
// the viewer as its elevations draw it -- posts, the two rails, balusters
// -- and the walker going for the deck's edge is held back by it.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const HOUSE = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
// The front deck (floor-109, MAIN FL) runs x 2..6, z 0..-13; its far edge is x = 6.
const RAILED = { ...HOUSE, railings: [
  { id: 'railing-1', levelId: 3, view: 'floor', start: { x: 6, z: -0.003816 }, end: { x: 6, z: -13.003816 }, kind: 'guard', style: 'wood' },
  { id: 'railing-2', levelId: 3, view: 'plan', start: { x: -13.75, z: -15.333 }, end: { x: -5.4167, z: -15.333 }, kind: 'guard', style: 'metal' },
] };

async function viewer(p, drawing) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rail-')), 'house.draft');
  fs.writeFileSync(file, JSON.stringify(drawing));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', file);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  return errors;
}
const railFaces = p => p.evaluate(() => DraftViewer.state.faces.filter(f => f.kind === 'railing').map(f => ({
  group: f.group, y0: Math.min(...f.pts.map(q => q.y)), y1: Math.max(...f.pts.map(q => q.y)),
  x0: Math.min(...f.pts.map(q => q.x)), x1: Math.max(...f.pts.map(q => q.x)),
})));
// Stand on the deck and walk toward +x (yaw 270) for `secs`.
const walkOff = (p, secs) => p.evaluate(secs => {
  const deckY = Math.max(...DraftViewer.state.faces.filter(f => f.kind === 'deck').flatMap(f => f.pts)
    .filter(q => q.x > 1.9 && q.x < 6.1).map(q => q.y));
  const W = DraftViewerWalk;
  if (!W.walker.on) W.start();
  W.standAt(4, deckY, -6, 'deck', 'L3');
  W.walker.yaw = 270;
  W.keys.clear();
  W.keys.add('fwd');
  for (let t = 0; t < secs; t += 0.05) W.step(0.05);
  W.keys.clear();
  for (let t = 0; t < 1; t += 0.05) W.step(0.05);
  return { x: W.walker.x, feet: W.walker.feet, deckY };
}, secs);

test('the deck guard and the stair guard stand up in 3D, on MAIN FL, 3\'-6" over the deck', async ({ page: p }) => {
  const errors = await viewer(p, RAILED);
  const faces = await railFaces(p);
  expect(faces.length).toBeGreaterThan(100);   // posts, two rails, balusters
  faces.forEach(f => expect(f.group).toBe('L3'));
  const deck = faces.filter(f => f.x0 > 5.5 && f.x1 < 6.5);
  const deckY = await p.evaluate(() => Math.max(...DraftViewer.state.faces.filter(f => f.kind === 'deck').flatMap(f => f.pts)
    .filter(q => q.x > 1.9 && q.x < 6.1).map(q => q.y)));
  expect(Math.max(...deck.map(f => f.y1)) - deckY).toBeCloseTo(3.5, 2);
  expect(Math.min(...deck.map(f => f.y0)) - deckY).toBeCloseTo(0, 2);
  // The stair guard slopes: its top runs from the 2nd floor down toward MAIN FL.
  const stair = faces.filter(f => f.x1 < -5 && f.x0 > -14.5);
  expect(Math.max(...stair.map(f => f.y1)) - Math.min(...stair.map(f => f.y1))).toBeGreaterThan(4);
  expect(errors).toEqual([]);
});

test('WALK: the guard holds you on the deck; with no railing you step off it', async ({ page: p }) => {
  const errors = await viewer(p, RAILED);
  const held = await walkOff(p, 4);
  expect(held.x).toBeLessThan(6 - 0.5);
  expect(held.feet).toBeCloseTo(held.deckY, 2);
  // The same file without it: no railing in the house, and the deck (about
  // 2 ft up) lets you step straight off it onto the grass.
  await viewer(p, HOUSE);
  expect((await railFaces(p)).length).toBe(0);
  const off = await walkOff(p, 4);
  expect(off.x).toBeGreaterThan(10);
  expect(off.feet).toBeLessThan(off.deckY - 1);
  expect(errors).toEqual([]);
});
