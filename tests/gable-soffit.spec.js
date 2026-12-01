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
    const under = faces.filter(f => f.gableSoffit);
    const gable = faces.filter(f => f.kind === 'gable' && f.pts.every(p => Math.abs(p.x + 41.5) < 0.5));
    return {
      under: under.map(f => ({ xs: f.pts.map(p => p.x), ys: f.pts.map(p => p.y), zs: f.pts.map(p => p.z),
        kind: f.kind, vented: !!(f.finish && f.finish.pattern === 'vented') })),
      gableLow: gable.length ? Math.min(...gable.flatMap(f => f.pts.map(p => p.y))) : null,
      gableWears: [...new Set(gable.map(f => f.wears || null))],
    };
  }, saved);
  const out = await read(TIMBER(true));
  expect(out.under).toHaveLength(1);
  const s = out.under[0];
  expect(s.kind).toBe('soffit');
  expect(s.vented).toBe(true);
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
