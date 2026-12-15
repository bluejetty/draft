// THREE THINGS jb FOUND ON HIS FIRST PERMIT SET (14 Dec 2026, TIMBER):
//
// 1. E2/E4: a white gap in the 1 ft stucco column where the porch canopy
//    meets it. The canopy roof is notched round the two 1 ft fins; seen end
//    on it is a band one fascia deep, and the whole band took the depth of
//    its NEAREST corner, so it painted over the fin it really stands behind.
//    It is now cut into stretches at each corner, each at its own depth.
// 2. E1: a white hairline up the gable shingles beside the porch's stucco
//    gable. Each face clipped its finish to its own pixels, so the hatch of
//    one stopped a pixel short of the next. A face now reaches one pixel
//    over a joint with a face of the same skin beside it.
// 3. Every elevation: window and door size tags with mullions through them
//    (W 72 X 42), dark on a dark door (D14/36/14), and the basement W 30 X 30
//    tags cut by the grade. Every tag now sits on its own paper backing, is
//    drawn after its glass, mullions and leaf lines, and a foundation tag
//    waits until the painter's sort is done.
//
// jb's file as of 14 Dec (proto/repro-jb-timber-s2-dropped-beam-end-on.draft).
// The harness's cut ids are turned from his: his E1 = harness E2, his E2 =
// harness E3, his E3 = harness E4, his E4 = harness E1.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const H = require('../proto/harness-env.js');

const FILE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-s2-dropped-beam-end-on.draft');
const paint = cutId => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, JSON.parse(fs.readFileSync(FILE, 'utf8')));
  const cut = H.standardElevationCuts(env).find(c => c.id === cutId);
  return H.paintElevation(win, env, cut, { finishes: true });
};
const box = pts => {
  const us = pts.map(p => p.u), es = pts.map(p => p.e);
  return { u0: Math.min(...us), u1: Math.max(...us), e0: Math.min(...es), e1: Math.max(...es) };
};
const holds = (b, u, e) => u >= b.u0 && u <= b.u1 && e >= b.e0 && e <= b.e1;

test('his E2: the stucco fin beside the canopy is painted over the canopy band, not under it', () => {
  const view = paint('E3');
  // The fin runs u 39.5..41.5; the canopy band crosses it about e 8.6..9.8.
  const last = view.modelFills.filter(f => holds(box(f.pts), 40.5, 9.5))
    .sort((a, b) => a.seq - b.seq).pop();
  expect(last, 'something is painted there').toBeTruthy();
  expect(box(last.pts).e1, 'the last paint at the fin is the fin itself, standing past the canopy')
    .toBeGreaterThan(10);
});

test('his E1: the shingle hatch and the stucco gable hatch overlap across their joint', () => {
  const view = paint('E2');
  const clips = new Map();
  view.rawStrokes.forEach(s => {
    if (!s.clip) return;
    const xs = s.clip.map(p => p.x);
    const k = `${Math.min(...xs)}|${Math.max(...xs)}`;
    clips.set(k, { x0: Math.min(...xs), x1: Math.max(...xs) });
  });
  const list = [...clips.values()];
  // Two finish boxes side by side (one ends within a few px of where the
  // other starts): they must overlap by more than the old single pixel.
  const pairs = list.flatMap(a => list.filter(b => b !== a && b.x0 > a.x0 && Math.abs(a.x1 - b.x0) < 4)
    .map(b => a.x1 - b.x0));
  expect(pairs.length, 'faces meeting at a joint').toBeGreaterThan(0);
  expect(Math.max(...pairs), 'the hatches reach a pixel over the joint each').toBeGreaterThan(2.5);
});

// A tag on a wall that stands behind a nearer one (the main floor's W 72 X 42
// behind the porch on his E1) is rightly painted over with its window, so
// the check names the tags his sheets show and counts the clean ones.
const cleanTags = (view, label) => view.texts.filter(t => t.text === label).filter(t => {
  const backing = view.modelFills.filter(f => f.seq < t.seq && holds(box(f.pts), t.u, t.e))
    .sort((a, b) => a.seq - b.seq).pop();
  if (!backing || backing.seq !== t.seq - 1) return false;
  if (view.modelFills.some(f => f.seq > t.seq && holds(box(f.pts), t.u, t.e))) return false;
  const b = box(backing.pts);
  return !view.strokes.some(s => s.seq > t.seq && s.pts.some(p => !p.move && holds(b, p.u, p.e)));
}).length;

const SHOWN = [
  // his E1: the upper W 72 X 42 (two mullions through it) and the entry door
  ['E2', 'W 72 X 42', 1], ['E2', 'D14/36/14', 1], ['E2', 'W 36 X 48', 1],
  // his E3: both basement windows (cut by the grade), the back door
  ['E4', 'W 30 X 30', 2], ['E4', 'D36', 1], ['E4', 'W 72 X 42', 1],
];
for (const [cutId, label, n] of SHOWN) {
  test(`harness ${cutId}: ${label} on its backing, drawn over its glass, nothing over it`, () => {
    expect(cleanTags(paint(cutId), label)).toBeGreaterThanOrEqual(n);
  });
}
