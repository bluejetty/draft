// A LANDING WITH A DOOR ON IT RUNS TO THE WALL (jb, 4 Dec 2026, TIMBER's
// entry, MAIN FL PLAN sheet 4 and S4).
//
// "on the entry where the door is can you cut off the rail L shape in front
// of and behind the door. just leave the one goind down and the short one
// for the 2 treads up" ... "take out the purple floor line and on the top
// tread going down bring the purple line of the top tread so the landling
// looks like it goes to the edge where the door is" ... "the sheathing of
// that landing will overlap the sill plate on the foundation" ... on S4:
// "delete short horiz rail" and "show a short vert rail for those stairs to
// the main fl door". jb's pick: only a landing with a door on it.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-handrail-u.draft'), 'utf8'));
// The entry landing's door: D36 in the outside wall along its far edge.
const ENTRY_DOOR = 'fenestration-659';

async function open(page, saved, url) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: saved, url, webgl: false });
  return errors;
}
// The MAIN FL stair as the plan paints it.
const fitOf = page => page.evaluate(() => {
  const SG = window.DraftStairGeometry;
  const stair = drawing.stairs.find(s => Number(s.levelId) === 3);
  const levels = stairLevels();
  const parts = SG.stairPlanParts(stair, SG.stairCurrentLayout(stair, levels));
  const fit = SG.stairPlanWallFit(stair, parts, levels, drawing.walls, null, drawing.fenestrations);
  const r = v => Math.round(v * 100) / 100;
  const pt = p => [r(p.x), r(p.z)];
  return { landings: parts.landings.map(l => l.poly.map(pt)), raw: parts.rails.map(b => b.map(pt)),
    rails: fit.rails.map(b => b.map(pt)), edges: fit.edges.map(list => list.map(e => ({ i: e.i, gap: r(e.gapFt), far: r(e.farFt) }))),
    outlines: fit.outlines.map(o => o && o.map(([a, b]) => [pt(a), pt(b)])),
    outlinesOut: fit.outlinesOut.map(o => o && o.map(([a, b]) => [pt(a), pt(b)])) };
});
const inside = (poly, [x, z]) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) hit = !hit;
  }
  return hit;
};
// Every bar stretch's midpoint, to ask which part of the stair it is over.
const stretches = bars => bars.flatMap(b => b.slice(1).map((p, i) => [(p[0] + b[i][0]) / 2, (p[1] + b[i][1]) / 2]));

test('the entry landing loses its L of rail; the flights keep theirs', async ({ page }) => {
  const errors = await open(page, JB(), '/MODEL.html?left=0&right=0&level=3');
  const fit = await fitOf(page);
  const [upper, lower] = fit.landings;
  // Before: the bar ran level around the entry landing.
  expect(stretches(fit.raw).some(m => inside(upper, m))).toBe(true);
  // Now nothing over it ...
  expect(stretches(fit.rails).some(m => inside(upper, m))).toBe(false);
  // ... while the short flight up to MAIN FL and the flight going down keep
  // their bars: some rail off both landings either side of the entry one.
  const offLandings = stretches(fit.rails).filter(m => !inside(upper, m) && !inside(lower, m));
  expect(offLandings.length).toBeGreaterThanOrEqual(2);
  // The lower landing has no door, so it keeps its rail and its outline.
  expect(fit.edges[1]).toEqual([]);
  expect(fit.outlines[1]).toBeNull();
  expect(stretches(fit.rails).some(m => inside(lower, m))).toBe(true);
  expect(errors).toEqual([]);
});

test('the entry landing runs out to the wall: no floor line along it, the top tread line carries on to it', async ({ page }) => {
  await open(page, JB(), '/MODEL.html?left=0&right=0&level=3');
  const fit = await fitOf(page);
  const upper = fit.landings[0];
  const against = fit.edges[0];
  expect(against.length).toBeGreaterThan(0);
  // Its outline leaves out every edge against a wall ...
  const outline = fit.outlines[0];
  expect(outline.length).toBe(upper.length - against.length);
  // ... and the edge with the door's wall at its end runs on past the old
  // corner by the gap to the wall face.
  // (3" since 14 Dec 2026: the basement stair took a 15th riser when the
  // sill plate was counted in its drop, and the U moved a tread over.)
  const far = against.find(e => e.gap > 0.2);
  expect(far, 'the outside wall stands a little off the landing').toBeTruthy();
  const longer = outline.filter(([a, b]) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return upper.some((p, i) => {
      const q = upper[(i + 1) % upper.length];
      return Math.abs(Math.hypot(q[0] - p[0], q[1] - p[1]) + far.gap - l) < 0.03;
    });
  });
  expect(longer.length).toBeGreaterThan(0);
});

test('no door, no change: the same landing keeps its outline and rail', async ({ page }) => {
  const file = JB();
  file.fenestrations = file.fenestrations.filter(f => f.id !== ENTRY_DOOR);
  await open(page, file, '/MODEL.html?left=0&right=0&level=3');
  const fit = await fitOf(page);
  expect(fit.edges.every(list => list.length === 0)).toBe(true);
  expect(fit.outlines.every(o => o === null)).toBe(true);
  expect(fit.rails).toEqual(fit.raw);
});

test('S4: no short level rail over the entry landing; the 2 steps up show their rail end-on', async ({ page }) => {
  const errors = await open(page, JB(), '/MODEL.html?left=0&right=0&level=3&view=cut:5');
  const got = await page.evaluate(() => {
    paint();
    const plan = document.querySelector('#plan');
    return { level: JSON.parse(plan.getAttribute('data-section-landing-rails') || '[]'),
      endOn: JSON.parse(plan.getAttribute('data-section-end-on-rails') || '[]') };
  });
  // The entry landing stands about 14" under MAIN FL.
  expect(got.level.filter(r => r.level === 3 && r.e > -2 && r.e < -1)).toEqual([]);
  // The top flight's rail, seen end-on: a short upright from 36" over its
  // top nosing (MAIN FL) down to 36" over the landing.
  const up = got.endOn.find(r => r.level === 3 && r.top === 3);
  expect(up).toBeTruthy();
  expect(up.top - up.bottom).toBeGreaterThan(1);
  expect(up.top - up.bottom).toBeLessThan(1.5);
  expect(errors).toEqual([]);
});

// jb, 21 Dec 2026, on the BASEMENT (WALLS) plan: "when the landing sheathing
// overlaps the ext foundation wall (for the door access) can we show the
// purple line on each side of the landing extend all the way to the edge of
// the wall on both sides of the landing" -- and not on the OBJ / PROP
// sidebar's little stair, which draws from the plain plan parts.
test('on the floor below, both sides of the entry landing run across the door wall to its outside edge', async ({ page }) => {
  // TIMBER as it stands since 14 Dec: the landing 8" in off the outside wall.
  const file = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-stair-headroom.draft'), 'utf8'));
  const errors = await open(page, file, '/MODEL.html?left=0&right=0&level=1&view=plan');
  const fit = await fitOf(page);
  const upper = fit.landings[0];
  const door = fit.edges[0].find(e => e.gap > 0.2);
  const side = fit.edges[0].find(e => e !== door);
  // The door wall is crossed to its far face (5 1/2" at least past its
  // near one); the stair's own wall beside the landing is not.
  expect(door.far - door.gap).toBeGreaterThan(0.45);
  expect(side.far).toBe(side.gap);
  // The door edge's line and its outward side.
  const a = upper[door.i], b = upper[(door.i + 1) % upper.length];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let n = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (inside(upper, [mid[0] + n[0] * 0.05, mid[1] + n[1] * 0.05])) n = [-n[0], -n[1]];
  const past = p => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1];
  const ends = o => o.flat().filter(p => Math.abs(past(p) - door.far) < 0.02);
  // Two lines reach the outside edge, one at each end of the door edge ...
  const out = ends(fit.outlinesOut[0]);
  expect(out.length).toBe(2);
  const along = p => (p[0] - a[0]) * (b[0] - a[0]) / len + (p[1] - a[1]) * (b[1] - a[1]) / len;
  const at = out.map(along).sort((x, y) => x - y);
  expect(at[0]).toBeLessThan(0.05);
  expect(at[1]).toBeGreaterThan(len - 0.05);
  // ... while the stair's own floor keeps stopping at the wall's near face.
  expect(ends(fit.outlines[0])).toEqual([]);
  expect(fit.outlines[0].flat().some(p => Math.abs(past(p) - door.gap) < 0.02)).toBe(true);
  // The lower landing, with no door, is untouched.
  expect(fit.outlinesOut[1]).toBeNull();
  expect(errors).toEqual([]);
});
