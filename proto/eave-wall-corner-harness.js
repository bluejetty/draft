#!/usr/bin/env node
// THE BEAM AND ITS GABLES ARE ONE BOX AT THE CORNER (jb, 5 Dec 2026).
//
// jb's TIMBER entry porch (roof-633: 0.5:12, an EAVE WALL/BEAM across the
// front set back 6", the end gables set back 6", every wall's bottom
// dropped to 8'-1 1/8"): "on the GABLE / EAVE wall / Beam the corners aren't
// blending in the ELEVs now, (they were previously)". PR #1405 drew a wall
// seen END ON as a little box of its own, so the beam's end showed on the
// side elevations and each gable's end on the front -- each inked round,
// standing inside the face of the piece it meets at the corner.
//
// An end seen on the corner of a piece facing the viewer, with that piece
// hanging as low, is now that piece's corner: no box of its own. The
// piece's own outer edge stays, and an end with nothing in front of it
// (a beam hanging free) still shows.
//
// Run: node proto/eave-wall-corner-harness.js            (checks)
//      node proto/eave-wall-corner-harness.js --mutate   (checks + mutation table)
const path = require('path');
const fs = require('fs');
const { mutate: MUTATE, files } = require('./harness-args.js').mutationModeWithFiles();
const H = require('./harness-env.js');
const ROOT = path.join(__dirname, '..');

const MUTATIONS = [
  ['every end seen on keeps its own box', 'cut-view.js',
    c => c.replace("      return out.filter(g => !g.capOf || !out.some(p => p.pieceOf === g.capOf", "      return out.filter(g => !g.capOf || !out.some(p => false && p.pieceOf === g.capOf")],
  ['an end hanging below the piece it meets is folded in too', 'cut-view.js',
    c => c.replace('        && p.floor <= g.floor + 0.05));', '        && true));')],
];

if (MUTATE) {
  const all = require('./mutant-subprocess.js').runMutations('eave-wall-corner-harness',
    MUTATIONS, { root: ROOT, harness: __filename, args: files });
  process.exit(all ? 0 : 1);
}

const win = H.loadDraftModules();
const CHECKS = [];
const check = (label, ok, got) => CHECKS.push({ label, ok, got });
const TIMBER = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'repro-jb-timber-eave-wall-3d.draft'), 'utf8'));
const BOTTOM = 8.09375;

// The plumb ink strokes standing on the walls' dropped bottom, below the
// fascia: each one a side of a wall piece's box.
const plumbs = (saved, id) => {
  const env = H.buildEnv(win, saved);
  const cut = H.standardElevationCuts(env).find(c => c.id === id);
  const v = H.paintElevation(win, env, cut, {});
  const us = new Set();
  v.strokes.forEach(s => s.pts.forEach((p, i) => {
    if (!i || p.move) return;
    const q = s.pts[i - 1];
    if (s.w !== 1.25 || Math.abs(p.u - q.u) > 0.01 || Math.abs(p.e - q.e) < 0.2) return;
    if (Math.abs(Math.min(p.e, q.e) - BOTTOM) > 0.02) return;
    us.add(p.u.toFixed(2));
  }));
  return [...us].map(Number).sort((a, b) => a - b);
};
const fmt = xs => xs.join(', ') || 'none';

// The plan is turned (planTurn 3): the harness's E2 looks at the porch's
// front (jb's E1), E1 and E3 at its ends (jb's E4 is one of them).
{
  const got = plumbs(TIMBER(), 'E2');
  check('front: the beam is one box from gable wall line to gable wall line (sides only at -19.50 and -6.50)',
    got.length === 2 && Math.abs(got[0] + 19.5) < 0.02 && Math.abs(got[1] + 6.5) < 0.02, fmt(got));
}
['E1', 'E3'].forEach(id => {
  const got = plumbs(TIMBER(), id);
  const outer = id === 'E1' ? -45 : 45;
  // Its back edge (at the house, 4 ft in) stays; nothing in the beam's
  // depth next to the front edge.
  check(`${id} side: the gable's face is one box with the beam's end, no side inside it at the front`,
    got.some(u => Math.abs(u - outer) < 0.02) && !got.some(u => Math.abs(u - outer) > 0.02 && Math.abs(u - outer) < 1.5), fmt(got));
});
// A beam hanging a foot below its gables shows its end below them: that
// part is the beam's own box, so its end stays drawn on the side.
{
  const f = TIMBER();
  const r = f.roofs.find(x => x.id === 'roof-633');
  r.edgeGableWall[4] = { ...r.edgeGableWall[4], bottom: BOTTOM - 1 };
  const env = H.buildEnv(win, f);
  const cut = H.standardElevationCuts(env).find(c => c.id === 'E1');
  const v = H.paintElevation(win, env, cut, {});
  const low = v.strokes.some(s => s.w === 1.25 && s.pts.some((p, i) => i && !p.move
    && Math.abs(p.e - (BOTTOM - 1)) < 0.02 && Math.abs(s.pts[i - 1].e - (BOTTOM - 1)) < 0.02 && Math.abs(p.u - s.pts[i - 1].u) > 0.3));
  check('E1 side: a beam hanging below its gable still shows its end (its own foot drawn)', low, String(low));
}

const failed = CHECKS.filter(c => !c.ok);
failed.forEach(c => console.log(`FAIL  ${c.label}\n      got  ${c.got}`));
console.log(`\n${CHECKS.length - failed.length}/${CHECKS.length} checks passed`);
if (failed.length) process.exitCode = 1;
