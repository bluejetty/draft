// THE PORCH GABLE END PULLED OUT, AND A LINE LEANING UP THE MAIN GABLE
// (jb, 30 Nov 2026): "i moved the front of the eave back and when i looked at
// the elev. i noticed this extra line" -- the front porch roof's END (the one
// with the 18" fascia) at a 2'-0" overhang, and on E1 a line leaned from the
// porch's eave corner up through the main gable's shingles to the main rake.
//
// It was the main gable wall's own top. That wall stands on the porch roof's
// JOINT, and the rule that hands "the wall under the small gable" to the
// porch roof (cut-view.js jogGableTopAt) took it for the porch's: its window
// reached half the porch's depth past the porch's own wall line, which only
// stops short of the big gable's wall when the two overhangs match. With the
// porch's overhang grown and the main gable flush, its corner read the porch
// eave height and the top ran a slant from there to the main rake.
//
// jb's own file, as sent (proto/repro-jb-timber-porch-end-out.draft).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const H = require('../proto/harness-env.js');

const FILE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-porch-end-out.draft');
const paint = () => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, JSON.parse(fs.readFileSync(FILE, 'utf8')));
  return Object.fromEntries(H.standardElevationCuts(env).map(cut => [cut.id, H.paintElevation(win, env, cut, { finishes: true })]));
};
const segments = view => view.strokes.flatMap(s => s.pts.slice(1).map((b, i) => ({ a: s.pts[i], b })).filter(g => !g.b.move));

test('his file: the porch END is out 2\'-0" and the main gable meets it plumb, no leaning line', () => {
  const drawing = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  expect(drawing.roofs.find(r => r.id === 'roof-64').edgeOverhang).toEqual([0, 0, 2, 0]);
  const views = paint();
  for (const [id, view] of Object.entries(views)) {
    // A steep line between an inch and a foot off plumb: the slant the step
    // became (6" over 5 ft on his E1).
    const leaning = segments(view).filter(({ a, b }) => {
      const du = Math.abs(a.u - b.u), de = Math.abs(a.e - b.e);
      return du > 0.1 && du < 1 && de > 2;
    });
    expect(leaning, `${id}: no line leaning up a wall`).toEqual([]);
  }
  // The main gable's wall beside the porch climbs to its own rake right at the
  // porch's corner (z = -6.5), not to the porch's eave there.
  const corner = segments(views.E2).filter(({ a, b }) => Math.abs(a.u + 6.5) < 1e-3 && Math.abs(b.u + 6.5) < 1e-3)
    .map(({ a, b }) => Math.max(a.e, b.e));
  expect(Math.max(...corner)).toBeGreaterThan(24);
});
