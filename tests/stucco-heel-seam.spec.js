// TWO STUCCO WALLS IN ONE PLANE, A TICK WHERE THEY MEET UNDER A RAISED HEEL
// (jb, 1 Dec 2026, TIMBER E4: "there is a little line where 2 edges meet
// both are stucco should blend (maybe eave height?").
//
// On his E4 the stucco strip beside the siding is two walls on one line
// (wall-69 and wall-31, 2ND FL, z = -6.5), both climbing past the plate
// (+18'-5") to the raised heel under the soffit. Where two walls of one
// plane meet, an end is drawn only where the neighbour does not carry on
// (cut-view.js carriesOn) -- and the neighbour was taken to stop at its
// PLATE, so the shared end was drawn from the plate (+18'-5") up to their
// head. The shingles over the strip cover most of it; the 3 1/2" between
// the plate and the shingles showed as a tick, at the eave, as jb guessed.
//
// The neighbour now covers up to its own top at that end when it wears the
// same finish there. A different finish above the plate keeps the line.
//
// jb's own file (proto/repro-jb-timber-main-end-out.draft, 1 Dec 2026).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const H = require('../proto/harness-env.js');

const FILE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-main-end-out.draft');
const PLATE = 18 + 5 / 12;
const INK = '#1d1f20';
// The thin finish seam's pen (cut-view.js finishSeamsAt): ink at 0.4, 0.75 px.
const SEAM = 'rgba(29,31,32,0.4)';

// His E4 is the harness's E1 (his plan is turned): u = -39.5 is the joint.
// His E2 is the harness's E3, where the same joint is at u = +39.5.
const jointInk = (drawing, ink = INK, cutId = 'E1', u = -39.5) => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, drawing);
  const cut = H.standardElevationCuts(env).find(c => c.id === cutId);
  const view = H.paintElevation(win, env, cut, { finishes: true });
  return view.strokes.filter(s => s.ink === ink)
    .flatMap(s => s.pts.slice(1).map((b, i) => ({ a: s.pts[i], b })).filter(g => !g.b.move))
    .filter(({ a, b }) => Math.abs(a.u - u) < 0.05 && Math.abs(b.u - u) < 0.05)
    .map(({ a, b }) => [Math.min(a.e, b.e), Math.max(a.e, b.e)]);
};
const load = () => JSON.parse(fs.readFileSync(FILE, 'utf8'));
// The two walls of the strip's front plane, and the run up past the plate.
const upPastPlate = ([lo, hi]) => lo < PLATE + 0.02 && hi > PLATE + 1;

test('his file, E4: no line from the plate up where the two stucco walls meet', () => {
  const drawing = load();
  expect(['wall-31', 'wall-69'].map(id => drawing.walls.find(w => w.id === id).finishBands[0].finishId))
    .toEqual(['stucco_dark', 'stucco_dark']);
  expect(jointInk(drawing).filter(upPastPlate), 'a line up the stucco joint above the plate').toEqual([]);
  expect(jointInk(drawing, SEAM).filter(upPastPlate), 'nor a seam: one finish runs on').toEqual([]);
});

test('his file, one of the two clad in siding instead: the joint above the plate is a thin seam', () => {
  const drawing = load();
  drawing.walls.find(w => w.id === 'wall-31').finishBands = [{ finishId: 'siding_h', lowFt: 0, toTop: true }];
  expect(jointInk(drawing, SEAM).filter(upPastPlate).length, 'stucco beside siding is a seam').toBeGreaterThan(0);
  expect(jointInk(drawing).filter(upPastPlate), 'drawn thin, not in the heavy pen').toEqual([]);
});

// A THIN LINE BETWEEN THE STUCCO AND THE SIDING (jb, 1 Dec 2026, his E2):
// "we should put a light /thin line to seperate the stucco from the siding.
// maybe not as thick as that small line up top where the top of the seam
// would be." The siding wall and the stucco strip meet in one plane; the
// joint was drawn only from the plate to the heel, heavy. Now the whole
// joint where the finishes differ is one thin light seam, drawn once, and
// the heavy tick at the top is gone (it was the same seam).
test('his file, E2: one thin seam up the stucco / siding joint, no heavy tick at the top', () => {
  const drawing = load();
  const heavy = jointInk(drawing, INK, 'E3', 39.5);
  expect(heavy.filter(([lo, hi]) => lo < PLATE + 0.05 && hi > PLATE + 0.1 && hi < 19.5),
    'no heavy tick from the plate to the heel').toEqual([]);
  const seams = jointInk(drawing, SEAM, 'E3', 39.5).sort((p, q) => p[0] - q[0]);
  expect(seams.length, 'the seam is drawn').toBeGreaterThan(0);
  expect(seams[0][0], 'from the bottom of the wall').toBeLessThan(0.5);
  expect(seams[seams.length - 1][1], 'up to the heel').toBeGreaterThan(18.6);
  seams.slice(1).forEach((r, i) => expect(r[0], 'drawn once, no overlaps').toBeGreaterThanOrEqual(seams[i][1] - 0.01));
});

// AND THE SHORT EAVE LINE AT THE SAME STRIP (jb, 1 Dec 2026, on his LAYOUT
// sheet 2 ELEVATIONS, E2): "for this short eave line can we make it
// lighterweight, if a user needs it darker they can draw over on the
// elevation with a LINE" -- "about 1 ft long horiz line near bottom of 18"
// fascia". The main eave's board ends over the stucco strip, and the last
// foot of its foot (the heavy 2.25 shadow line) was all of it left showing.
// A piece of foot under SHORT_FOOT_FT (1'-6") now goes on in the board's
// light top pen; long runs keep the heavy line.
test('his file, E2: the foot-long eave line over the strip is light, the long ones stay heavy', () => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, load());
  // His E2 is the harness's E3.
  const cut = H.standardElevationCuts(env).find(c => c.id === 'E3');
  const view = H.paintElevation(win, env, cut, { finishes: true });
  const flat = view.strokes.flatMap(s => s.pts.slice(1).map((b, i) => ({ a: s.pts[i], b, s })).filter(g => !g.b.move))
    .filter(({ a, b }) => Math.abs(a.e - b.e) < 1e-6);
  const short = flat.filter(({ a, b }) => Math.abs(a.e - 18.72) < 0.02 && Math.min(a.u, b.u) > 38.4 && Math.max(a.u, b.u) < 39.6);
  expect(short.length, 'the short eave line is still drawn').toBeGreaterThan(0);
  short.forEach(({ s }) => expect(s.w, 'drawn light').toBeLessThan(2));
  const heavyLong = flat.filter(({ a, b, s }) => s.w === 2.25 && s.ink === INK && Math.abs(a.u - b.u) > 10);
  expect(heavyLong.length, 'the long eave feet keep their heavy line').toBeGreaterThan(0);
});

// AND THE SHORT LINE AT THE HEEL ON E3, BACK (jb, 1 Dec 2026): "cut from
// probably the front eave where its shorter is showing through on the back
// as a short line where the heel is" -- "shouldn't show". It was the porch
// roof's fascia CREASE at its corner on the far side of the house: 18" of
// board whose top, at 20.21, sits right on the main rake's top edge at that
// u, so the one visibility probe at the top read it as showing and the
// whole crease ran down through the main rake board. A crease whose middle
// is behind a roof is now not drawn, and the wall's corner, which the crease
// had been standing in for, climbs the last 4" to the foot of its gable.
test('his file, E3: no crease from the far side runs down through the main rake at the corner', () => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, load());
  // His E3 is the harness's E4.
  const cut = H.standardElevationCuts(env).find(c => c.id === 'E4');
  const view = H.paintElevation(win, env, cut, { finishes: true });
  const plumb = view.strokes.filter(s => s.ink === INK)
    .flatMap(s => s.pts.slice(1).map((b, i) => ({ a: s.pts[i], b })).filter(g => !g.b.move))
    .filter(({ a, b }) => Math.abs(a.u - 19.5) < 0.02 && Math.abs(b.u - 19.5) < 0.02)
    .map(({ a, b }) => [Math.min(a.e, b.e), Math.max(a.e, b.e)]);
  // The wall's own corner runs up to the foot of its gable (19.77), right
  // under the rake, as the other corner does ...
  expect(plumb.some(([lo, hi]) => lo < 11 && hi > 19.7), 'the back wall\'s corner line up to the rake').toBe(true);
  // ... and nothing climbs on up into the rake board (top 20.22 there).
  expect(plumb.filter(([lo, hi]) => lo < 19.5 && hi > 19.85), 'a line up through the main rake').toEqual([]);
});

// AND ACROSS THE FLOORS (jb, 6 Dec 2026, his E2: "fix where the stucco edge
// line at floors ... its missing"). Both claddings run on down over the floor
// package to their sill, so the seam between them does too: from the main
// floor's sill to the heel with no break at the 2nd floor's floor package.
test('his file, E2: the stucco / siding seam runs on through the floor lines, sill to heel', () => {
  const seams = jointInk(load(), SEAM, 'E3', 39.5).sort((p, q) => p[0] - q[0]);
  const runs = seams.reduce((acc, [lo, hi]) => {
    const last = acc[acc.length - 1];
    if (last && lo <= last[1] + 0.05) last[1] = Math.max(last[1], hi); else acc.push([lo, hi]);
    return acc;
  }, []);
  expect(runs.length, `one unbroken seam, got ${JSON.stringify(runs)}`).toBe(1);
  expect(runs[0][0], 'down to the main floor sill, below 0').toBeLessThan(-0.5);
  expect(runs[0][1], 'up to the heel').toBeGreaterThan(18.6);
});
