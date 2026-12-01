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
  // Read off the wall's top where it starts at the corner (the face's own
  // white edge no longer climbs past the corner's ink, 1 Dec 2026).
  const corner = segments(views.E2).filter(({ a, b }) => Math.abs(a.u + 6.5) < 1e-3 && Math.abs(b.u + 6.5) > 0.1 && Math.abs(b.u + 6.5) < 0.6)
    .map(({ a }) => a.e);
  expect(Math.max(...corner)).toBeGreaterThan(24);
});

// THE LEFT COLUMN'S INSIDE LINE UNDER A RAISED HEEL (jb, 30 Nov 2026): "i'm
// making the roofs line up at high heel and it is missing a line on the left
// top inside by the column". The porch's heel raised 16": the two 1 ft stucco
// columns are the porch's side walls seen end on, and a wall's end climbs to
// the soffit only where heelTopAt finds an eave within a foot -- the left
// wall sits 1/20" further from its eave than the right one, so its inside
// corner stopped at the plate and left a gap under the 18" board. A wall's
// end is one end under one soffit: both its corners now climb as far as
// either does.
test('his file, porch heel raised 16": the left column\'s inside line runs up under the board like the right one', async ({ page }) => {
  const h = require('./helpers');
  const drawing = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  drawing.roofs.find(r => r.id === 'roof-64').heelIn = 16;
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing, url: '/MODEL.html?level=7&view=cut:E1' });
  await page.waitForTimeout(400);
  const tops = await page.evaluate(() => {
    // Each edge is drawn twice, a face-coloured halo and the ink over it;
    // the lower of the two from the floor band up is the ink.
    const top = u => Math.min(...elevInkFeet()
      .filter(s => Math.abs(s.a.u - u) < 0.05 && Math.abs(s.b.u - u) < 0.05 && Math.abs(Math.min(s.a.e, s.b.e) - 10.3) < 0.1)
      .map(s => Math.max(s.a.e, s.b.e)));
    // The columns' inside edges, 1 ft in from each side of the porch.
    return { left: top(-18.49), right: top(-7.48) };
  });
  expect(tops.right).toBeGreaterThan(19);
  expect(tops.left).toBeCloseTo(tops.right, 1);
});

// AND THE MAIN GABLE'S OWN END OUT 6" (jb, 30 Nov 2026, the same E1 later
// that day, "the line still there"): the main roof's gable edge given 6" of
// overhang stands half a foot out past the porch's JOINT. jogGableTopAt only
// recognised the big gable ON the joint line, missed it, fell back to the
// porch's 2'-0" overhang for its window, and the main front wall's end at the
// joint read the porch's eave height again. The big gable's wall is now read
// off its own edge plus its overhang, wherever it stands.
// jb's own file, as sent (proto/repro-jb-timber-main-end-out.draft).
test('his later file: main gable END out 6" past the porch joint, still no leaning line', () => {
  const file = path.join(__dirname, '..', 'proto', 'repro-jb-timber-main-end-out.draft');
  const drawing = JSON.parse(fs.readFileSync(file, 'utf8'));
  const main = drawing.roofs.find(r => r.id === 'roof-61');
  expect(main.points[0].x).toBe(-39);
  expect(main.edgeOverhang[3]).toBe(0.5);
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, drawing);
  for (const cut of H.standardElevationCuts(env)) {
    const view = H.paintElevation(win, env, cut, { finishes: true });
    const leaning = segments(view).filter(({ a, b }) => {
      const du = Math.abs(a.u - b.u), de = Math.abs(a.e - b.e);
      return du > 0.1 && du < 1 && de > 2;
    });
    expect(leaning, `${cut.id}: no line leaning up a wall`).toEqual([]);
    if (cut.id !== 'E2') continue;
    // The main front wall's top at the porch's corner is on the main rake.
    const tops = segments(view).filter(({ a, b }) => Math.abs(a.u + 6.5) < 1e-3 && Math.abs(b.u + 6.5) > 0.1 && Math.abs(b.u + 6.5) < 0.6)
      .map(({ a }) => a.e);
    expect(Math.max(...tops)).toBeGreaterThan(24);
  }
});

// THE WHITE HAIRLINE ABOVE IT (jb, 1 Dec 2026, same E1: "the hairline in E1,
// from the lower eave upwards?"). Each wall face strokes its own colour round
// its sides and top to close the half pixel where two faces of one plane
// meet. The main front wall climbs into the gable beside the porch with no
// face of its own plane next to it, so that stroke ran a white pixel up
// through the shingles of the gable behind, from the porch's eave corner to
// the main rake. A side with no face of its plane beside it is stroked only
// as far up as that end's ink line goes.
test('his later file: no white hairline up the main gable\'s shingles at the porch corner', () => {
  const file = path.join(__dirname, '..', 'proto', 'repro-jb-timber-main-end-out.draft');
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, JSON.parse(fs.readFileSync(file, 'utf8')));
  const cut = H.standardElevationCuts(env).find(c => c.id === 'E2');
  const view = H.paintElevation(win, env, cut, { finishes: true });
  const white = view.strokes.filter(s => /^#fff/i.test(String(s.ink)))
    .flatMap(s => s.pts.slice(1).map((b, i) => ({ a: s.pts[i], b })).filter(g => !g.b.move))
    .filter(({ a, b }) => Math.abs(a.u + 6.5) < 0.02 && Math.abs(b.u + 6.5) < 0.02 && Math.max(a.e, b.e) > 20.5);
  expect(white).toEqual([]);
});
