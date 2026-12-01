// A SOFFIT UNDER A GABLE WALL STANDING OUT PAST THE WALL BELOW.
//
// jb, 1 Dec 2026: "under the 'gable walls' for the 2nd floor roof that covers
// entry can we put a light line under where soffit would be and add the
// soffit for 3D". The porch roof's gable on TIMBER dragged out on the ROOF
// plan to the roof's edge stands 2 ft in front of the 2nd floor wall, on
// nothing. In 3D that underside was open (one looked up into the roof); now
// a level soffit closes it at the plate, from the gable's face back to the
// wall below. On the elevation the soffit's front edge is a light line
// across the gable's foot. With the gable standing on the wall, neither.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const H = require('../proto/harness-env.js');

const ROOT = path.join(__dirname, '..');
const TIMBER = out => {
  const f = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-main-end-out.draft'), 'utf8'));
  // Porch gable (roof-64 edge 2, at x = -41.5): set back 2 ft puts it on the
  // wall below at -39.5; 0 stands it out at the roof's edge.
  if (out) f.roofs.find(r => r.id === 'roof-64').edgeOverhang[2] = 0;
  return f;
};

test('3D: a level soffit from the out-standing gable back to the wall below, in the soffit material', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const read = saved => page.evaluate(s => {
    const faces = window.DraftHouseMesh.build(s).faces;
    // Under the porch gable: the strip from the gable to the wall below,
    // laid as the porch roof's ceiling (it stands mostly out past the 2nd
    // floor) or as the gable's own strip, in pieces or one.
    const under = faces.filter(f => (f.gableSoffit || f.canopySoffit) && f.pts.every(p => p.y > 15));
    const gable = faces.filter(f => f.kind === 'gable' && f.pts.every(p => Math.abs(p.x + 41.5) < 0.5));
    return {
      under: under.map(f => ({ xs: f.pts.map(p => p.x), ys: f.pts.map(p => p.y), zs: f.pts.map(p => p.z),
        kind: f.kind, vented: !!(f.finish && f.finish.pattern === 'vented') })),
      gableLow: gable.length ? Math.min(...gable.flatMap(f => f.pts.map(p => p.y))) : null,
      gableWears: [...new Set(gable.map(f => f.wears || null))],
    };
  }, saved);
  const out = await read(TIMBER(true));
  expect(out.under.length).toBeGreaterThan(0);
  expect(out.under.every(u => u.kind === 'soffit' && u.vented)).toBe(true);
  const s = { xs: out.under.flatMap(u => u.xs), ys: out.under.flatMap(u => u.ys), zs: out.under.flatMap(u => u.zs) };
  // From the gable's face at the roof's edge back to the wall below.
  expect(Math.min(...s.xs)).toBeCloseTo(-41.5, 3);
  expect(Math.max(...s.xs)).toBeCloseTo(-39.5, 3);
  expect(Math.min(...s.zs)).toBeCloseTo(-19.5, 3);
  expect(Math.max(...s.zs)).toBeCloseTo(-6.5, 3);
  // Level, a hair under the gable's foot (the plate).
  expect(Math.max(...s.ys) - Math.min(...s.ys)).toBeLessThan(1e-6);
  expect(s.ys[0]).toBeLessThan(out.gableLow);
  expect(s.ys[0]).toBeGreaterThan(out.gableLow - 0.05);
  // The gable out there still wears the wall below (not plain tan), from
  // its foot: no wall climbs under its heel band out there.
  expect(out.gableWears.every(w => w)).toBe(true);
  const on = await read(TIMBER(false));
  expect(on.under, 'gable on the wall below: nothing under it').toHaveLength(0);
});

test('elevation: a light line across the out-standing gable\'s foot, face on', () => {
  const paint = saved => {
    const win = H.loadDraftModules();
    win.DraftWallTypes.adoptDrawing(saved);
    const env = H.buildEnv(win, saved);
    const CV = win.DraftCutView;
    const stack = CV.sectionLevelStack(env);
    const roof = env.roofs().find(r => r.id === 'roof-64');
    const base = CV.roofBaseElev(roof, stack, env);
    // E2 here looks at the house's -x side, the porch gable face on.
    const cut = H.standardElevationCuts(env).find(c => c.id === 'E2');
    const r = H.paintElevation(win, env, cut, {});
    const light = r.strokes.filter(st => st.pts.length === 2 && st.w === 0.75 && /0\.45\)$/.test(String(st.ink))
      && st.pts.every(p => Math.abs(p.e - base) < 0.01));
    return light.map(st => st.pts.map(p => p.u).sort((a, b) => a - b));
  };
  const out = paint(TIMBER(true));
  expect(out).toHaveLength(1);
  expect(out[0][0]).toBeCloseTo(-19.5, 2);
  expect(out[0][1]).toBeCloseTo(-6.5, 2);
  expect(paint(TIMBER(false)), 'gable on the wall below: no line').toHaveLength(0);
});

// ── THE ENTRY CANOPY OVER THE FRONT DOOR (jb, 1 Dec 2026) ─────────────────
// "the soffit between the gables not showing, and on the plan the gables
// look right, but on the 3D they cut of before the building". TIMBER's
// canopy (roof-633, drawn on the 2nd floor, bearing on MAIN FL) runs 6'-6"
// out from the house with gable walls down both sides; the 2nd floor porch
// roof overhangs it high above. That roof, read from straight above, cut
// the canopy's side gables and rake boards off part way back. Now they run
// to the house, and the underside between them is closed at the plate.
const CANOPY = () => {
  const f = TIMBER(false);
  const r = f.roofs.find(x => x.id === 'roof-633');
  r.edgeOpen = [false, false, false, false];
  // jb's drag: one side's gable 6 1/2" out, its edge with it.
  r.points[0].z -= 6.5 / 12; r.points[3].z -= 6.5 / 12;
  r.footprint = r.points.map(p => ({ ...p }));
  return f;
};

test('3D: the canopy\'s side gables run back to the house, and its ceiling is closed', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const r = await page.evaluate(s => {
    const faces = window.DraftHouseMesh.build(s).faces;
    const canopy = f => f.pts.every(p => p.x < -38.9 && p.x > -46 && p.z < -7 && p.z > -19.2 && p.y < 15);
    const reach = kind => Math.max(...faces.filter(f => f.kind === kind && canopy(f)).flatMap(f => f.pts.map(p => p.x)));
    const ceiling = faces.filter(f => f.canopySoffit);
    const area = ceiling.reduce((sum, f) => {
      let a = 0;
      f.pts.forEach((p, i) => { const q = f.pts[(i + 1) % f.pts.length]; a += p.x * q.z - q.x * p.z; });
      return sum + Math.abs(a) / 2;
    }, 0);
    return { gable: reach('gable'), fascia: reach('fascia'), ceiling: ceiling.length, area,
      ys: [...new Set(ceiling.flatMap(f => f.pts.map(p => p.y.toFixed(3))))],
      gableLow: Math.min(...faces.filter(f => f.kind === 'gable' && canopy(f)).flatMap(f => f.pts.map(p => p.y))) };
  }, CANOPY());
  // Back to the roof's edge at the house (x = -39.04), not stopped at -42.2.
  expect(r.gable).toBeGreaterThan(-39.2);
  expect(r.fascia).toBeGreaterThan(-39.2);
  // The ceiling: off the house's front (x -39.5) out to the eave (-45.5),
  // between the gables (z -19.04 .. -7.5): 6 x 11.54 sq ft, level at the
  // gables' foot.
  expect(r.ceiling).toBeGreaterThan(0);
  expect(r.area).toBeCloseTo(6 * (19.04 - 7.5), 0);
  expect(r.ys).toHaveLength(1);
  expect(Number(r.ys[0])).toBeLessThan(r.gableLow);
  expect(Number(r.ys[0])).toBeGreaterThan(r.gableLow - 0.05);
});
