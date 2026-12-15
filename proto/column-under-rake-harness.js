#!/usr/bin/env node
// THE COLUMN RUNS UP TO THE RAKE ON BOTH SIDES (jb, 14 Dec 2026).
//
// jb's TIMBERHOUSE E1 (proto/repro-jb-timber-front-gable.draft; planTurn 1,
// so the harness's E2): the 1 ft stucco column each side of the bay is a
// short wall seen END ON. Under the bay roof's raised heel its corners
// climb (cornerTopAt), but its FILL took each station's own height, and the
// left column stood a hair past heelTopAt's one-foot reach: only its outer
// corner rose, the rest stopped at the plate, and a leaning stub ran from
// the rake down to the plate line. "the column should go all the way up",
// "make it symetrical like the other side". An end cap now shares the heel
// lift of either end across its width; the rake's own climb stays each
// station's, so the right column still follows the rake down.
//
// Run: node proto/column-under-rake-harness.js
const path = require('path');
const fs = require('fs');
require('./harness-args.js').noFlags();
const H = require('./harness-env.js');

const win = H.loadDraftModules();
const CHECKS = [];
const check = (label, ok, got) => CHECKS.push({ label, ok, got });
const saved = JSON.parse(fs.readFileSync(path.join(__dirname, 'repro-jb-timber-front-gable.draft'), 'utf8'));
const env = H.buildEnv(win, saved);
const cut = H.standardElevationCuts(env).find(c => c.id === 'E2');
const v = H.paintElevation(win, env, cut, { finishes: true });

// The column's own fill on the 2ND FL: the polygon spanning exactly its
// 5 1/2" of u and reaching past +15'.
const fillOf = (lo, hi) => v.modelFills.find(f => {
  const us = f.pts.map(p => p.u);
  return f.pts.length > 4 && Math.max(...f.pts.map(p => p.e)) > 15 && Math.abs(Math.min(...us) - lo) < 0.02 && Math.abs(Math.max(...us) - hi) < 0.02;
});
const topLine = f => f.pts.filter(p => p.e > 15).sort((a, b) => a.u - b.u);
const fmt = pts => pts.map(p => `${p.u.toFixed(2)},${p.e.toFixed(2)}`).join(' ');

{
  const f = fillOf(-19.5, -19.05);
  const top = f ? topLine(f) : [];
  check('left column: every point of its top stands at the heel (20.77), none at the plate (19.42)',
    top.length >= 2 && top.every(p => Math.abs(p.e - 20.77) < 0.03), fmt(top));
}
{
  const f = fillOf(-6.97, -6.5);
  const top = f ? topLine(f) : [];
  // Still following the rake: higher at its inner side than at its outer.
  check('right column: its top still follows the rake down (21.07 inside to 20.77 outside), no square top',
    top.length >= 2 && Math.abs(top[0].e - 21.07) < 0.03 && Math.abs(top[top.length - 1].e - 20.77) < 0.03, fmt(top));
}

const failed = CHECKS.filter(c => !c.ok);
failed.forEach(c => console.log(`FAIL  ${c.label}\n      got  ${c.got}`));
console.log(`\n${CHECKS.length - failed.length}/${CHECKS.length} checks passed`);
if (failed.length) process.exitCode = 1;
