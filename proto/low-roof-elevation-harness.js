// A LOW ROOF OFF THE 2ND FLOOR, ON THE ELEVATIONS (jb, 7 Dec 2026, E2 of a
// dining bump-out built from house text: a 3/12 shed off the 2nd floor wall
// over main walls raised 2 ft -- "the wall looks funny at the connection and
// also the fascia looks extended down").
//
// proto/repro-low-roof-shed.draft is BUILD FROM TEXT of a generic 40 x 28
// 2 STOREY whose 2nd floor stops 10 ft short of the back, the last 10 ft a
// LOW ROOF ON WALL 2 SHED WALLS 11'-1 1/8" PITCH 3/12 (main walls 9'-1 1/8").
// Seen from the sides (E2, E4, u = z):
//
//   1. THE SIDE WALL CLIMBS PLUMB AT THE 2ND FLOOR'S CORNER (z = 30). A
//      station within a foot of the upper wall's END, out past it under the
//      low roof, kept its plate and the next one climbed: a slant from
//      (31.0, 9.10) to (31.5, 13.60).
//   2. THE SHED'S EAVE, SEEN END ON (z = 41.5), DROPS ONE BOARD (5 1/2")
//      from its raised top, 11.58 -> 11.10 -- not down to the board hung at
//      the plate (9.10), and its corner crease stands up there too.
//
// node proto/low-roof-elevation-harness.js
const path = require('path');
const fs = require('fs');
const H = require('./harness-env.js');

const win = H.loadDraftModules();
const saved = JSON.parse(fs.readFileSync(path.join(__dirname, 'repro-low-roof-shed.draft'), 'utf8'));
const env = H.buildEnv(win, saved);
const cuts = H.standardElevationCuts(env);
let pass = 0, fail = 0;
const check = (ok, msg) => { if (ok) pass += 1; else { fail += 1; console.log('FAIL', msg); } };

const segs = r => r.strokes.flatMap(s => s.pts.slice(1).map((b, i) => ({ a: s.pts[i], b, s }))
  .filter(g => !g.b.move));

['E2', 'E4'].forEach(id => {
  const r = H.paintElevation(win, env, cuts.find(c => c.id === id));
  const all = segs(r);
  const near = (u, lo, hi) => Math.abs(u) >= lo && Math.abs(u) <= hi;
  // 1. no slant off the plate at the 2nd floor's corner
  const slants = all.filter(g => near(g.a.u, 29.5, 33) && near(g.b.u, 29.5, 33)
    && Math.abs(g.b.u - g.a.u) > 0.1 && Math.abs(g.b.e - g.a.e) > 2);
  check(slants.length === 0, `${id}: wall top slants at the 2nd floor corner ${JSON.stringify(slants.map(g => [g.a.u, g.a.e, g.b.u, g.b.e].map(v => +v.toFixed(2))))}`);
  const climb = all.filter(g => near(g.a.u, 29.9, 30.2) && Math.abs(g.b.u - g.a.u) < 0.1
    && Math.min(g.a.e, g.b.e) < 9.2 && Math.max(g.a.e, g.b.e) > 13.5);
  check(climb.length > 0, `${id}: the side wall climbs plumb at z = 30`);
  // 2. the eave end drops one board, no lower
  const ends = all.filter(g => near(g.a.u, 41.3, 41.6) && Math.abs(g.b.u - g.a.u) < 0.02
    && Math.max(g.a.e, g.b.e) > 9 && Math.min(g.a.e, g.b.e) < 12);
  check(ends.length > 0, `${id}: the shed's eave end is drawn`);
  const low = ends.filter(g => Math.min(g.a.e, g.b.e) < 11.0);
  check(low.length === 0, `${id}: the eave end hangs below its raised board ${JSON.stringify(low.map(g => [g.a.u, g.a.e, g.b.u, g.b.e].map(v => +v.toFixed(2))))}`);
});

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
