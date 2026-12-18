// THE STUCCO COLUMN'S EDGE UNDER THE 2ND FLOOR CAP (jb, 18 Dec 2026, TIMBER
// E2): "something happend with this fron column ... on the side view the
// thick line is missing in that location". The 1 ft stucco columns stand 2 ft
// out from the front wall, a piece on each floor. On the side views the
// upper piece's outside edge drew nothing from the porch roof (+10'-4") up to
// the cap (+18'-5") -- a faint seam line instead.
//
// The porch roof carries a little gable on the column's wall line, past its
// end, and the edge rule (cut-view.js carriesOn) read that piece as covering
// the column's end up to its storey's plate, 19'-5", though the piece itself
// stops under its rake at 8'-8 3/4". An end covered by a wall carrying on in
// the same plane is no corner, so the line was left out. A gable piece now
// covers only to its own top.
//
// jb's own file, address and site notes taken out
// (proto/repro-jb-timber-fin-corner.draft).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const H = require('../proto/harness-env.js');

const FILE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-fin-corner.draft');
const INK = '#1d1f20';

// Every vertical stroke on one u, as [lo, hi, ink].
const edgeOf = (view, u) => view.strokes.flatMap(s => s.pts.slice(1).map((b, i) => ({ a: s.pts[i], b, ink: s.ink }))
  .filter(g => !g.b.move && Math.abs(g.a.u - u) < 0.03 && Math.abs(g.b.u - u) < 0.03 && Math.abs(g.a.e - g.b.e) > 0.05))
  .map(g => [Math.min(g.a.e, g.b.e), Math.max(g.a.e, g.b.e), g.ink]);
// How much of [lo, hi] the strokes in one ink cover.
const covered = (runs, lo, hi) => {
  const r = runs.map(([a, b]) => [Math.max(a, lo), Math.min(b, hi)]).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
  let reach = lo, got = 0;
  r.forEach(([a, b]) => { if (b <= reach) return; got += b - Math.max(a, reach); reach = b; });
  return got / (hi - lo);
};

test('his file: both side views draw the column\'s outside edge from the porch roof to the cap, in ink, no seam', () => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, JSON.parse(fs.readFileSync(FILE, 'utf8')));
  const cuts = Object.fromEntries(H.standardElevationCuts(env).map(c => [c.id, c]));
  // E3 sees the back column's outside edge at u 41.5, E1 the front one's at
  // u -41.5 (the harness's own cut names; MODEL shows them as the sides).
  for (const [id, u] of [['E3', 41.5], ['E1', -41.5]]) {
    const runs = edgeOf(H.paintElevation(win, env, cuts[id], { finishes: true }), u);
    const ink = runs.filter(r => r[2] === INK);
    // The upper piece of the column: its floor (+10'-4") to the cap.
    expect(covered(ink, 10.4, 18.35), `${id}: the edge is inked up the 2nd floor piece`).toBeGreaterThan(0.99);
    // And the main floor piece, as before.
    expect(covered(ink, 0.1, 8.05), `${id}: and up the main floor piece`).toBeGreaterThan(0.99);
    // The faint seam pen is not on it above the porch's little gable.
    const seam = runs.filter(r => /^rgba\(29,31,32,0\.4\)$/.test(String(r[2]).replace(/\s/g, '')));
    expect(covered(seam, 9.2, 18.35), `${id}: no seam line up the column`).toBe(0);
  }
});

// AND ON THE FRONT (jb, 18 Dec 2026, TIMBER E1: "the front view column not
// showing still"). The porch roof's little front gable stands in front of
// both upper column pieces; the rule that hides a face behind a nearer one
// (cut-view.js faceHidden) asked that piece's storey's plate (19'-5") for its
// height, though it stops at 8'-6", and the left column's upper piece was
// never painted. A gable piece now hides only up to its own top.
test('his file, front view: both upper column pieces show, each outlined from the 2nd floor to its top', () => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, JSON.parse(fs.readFileSync(FILE, 'utf8')));
  // The harness's E2 is MODEL's front (E1): u runs along z; the columns
  // stand at z -19.5 (1 ft wide, to -19.04) and -6.5 (to -6.96).
  const cut = H.standardElevationCuts(env).find(c => c.id === 'E2');
  const view = H.paintElevation(win, env, cut, { finishes: true });
  for (const u of [-19.042, -6.958]) {
    const ink = edgeOf(view, u).filter(r => r[2] === INK);
    expect(covered(ink, 10.4, 19.35), `the column's inside edge at u ${u}, 2nd floor to its top`).toBeGreaterThan(0.99);
  }
});
