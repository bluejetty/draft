// A RAISED HEEL FILLS IN TO THE ROOF.
//
// jb, 28 Nov 2026, E1 of his house with the heel raised: "i raised the heel
// but the gable and wall didn't fill in" (and "i like how the siding moves up
// automatically", so that stays). Two strips were left bare on TIMBERHOUSE's
// gable end (proto/repro-jb-timberhouse-notches.draft, the node bench's E4):
//   THE SHAKE GABLE   its bottom course drew no joints -- only the course
//                     line a course up -- so the strip over the siding read
//                     as unfilled
//   THE 2 FT COLUMNS  the stucco stubs either side of the front gable, seen
//                     end on, stopped at the plate instead of climbing to the
//                     raised soffit as the wall they belong to does
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const H = require('../proto/harness-env.js');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timberhouse-notches.draft');
const REPRO = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const raised = inches => {
  const c = JSON.parse(JSON.stringify(REPRO));
  c.roofs.forEach(r => { r.heelIn = inches; });
  return c;
};
const paint = (saved, id = 'E4') => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, saved);
  const cut = H.standardElevationCuts(env).find(c => c.id === id);
  const faceOutlines = [];
  const view = H.paintElevation(win, env, cut, { finishes: true, faceOutlines });
  return { view, faceOutlines };
};
const PLATE = 17.4167;

test('the stucco columns seen end on climb to the raised soffit with their wall', () => {
  const { faceOutlines } = paint(raised(12));
  ['wall-69', 'wall-80'].forEach(id => {
    const o = faceOutlines.find(x => x.wallId === id && Math.min(...x.lines) > 8);
    expect(o, `${id} end on`).toBeTruthy();
    o.tops.forEach(t => expect(t.top, `${id} at u ${t.u}`).toBeGreaterThan(PLATE + 0.95));
  });
  // NOT RAISED: at the plate, as before.
  const flat = paint(raised(0)).faceOutlines.find(x => x.wallId === 'wall-69' && Math.min(...x.lines) > 8);
  flat.tops.forEach(t => expect(t.top).toBeLessThan(PLATE + 0.35));
});

test('a shake gable over a raised heel has joints down to its bottom, not a bare course', () => {
  const { view, faceOutlines } = paint(raised(12));
  const o = faceOutlines.find(x => x.wallId === 'wall-30');
  const heelTop = o.heelTop;
  expect(heelTop).toBeCloseTo(PLATE + 1, 2);
  // The shake strokes clipped from the band's top up.
  const shake = view.strokes.filter(s => s.ink === '#1d1f20' && s.clip
    && Math.abs(Math.min(...s.clip.map(p => p.e)) - heelTop) < 0.03
    && Math.min(...s.clip.map(p => p.u)) > 12);
  expect(shake.length).toBeGreaterThan(0);
  const lowest = Math.min(...shake.flatMap(s => s.pts.map(p => p.e)));
  expect(lowest, 'joints start at the bottom of the gable').toBeLessThan(heelTop + 0.05);
});
