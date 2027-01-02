// STEEL SIDING AND THE THREE FLAT ROOFS (jb, 2 Jan 2027: "make those 3 roof
// type 'hatch' and think we need pfm steel roof, and could also use that
// hatch for walls too").
//
// roof-types.js: membrane, torch-on, tar and gravel. wall-types.js: steel_v,
// the PFM roof's seams stood up on a wall. The painters' own claims are in
// proto/roof-pattern-harness.js and proto/finish-pattern-harness.js; these
// two are about the page keeping the pick.
const { test, expect } = require('@playwright/test');
const path = require('path');
const H = require('../proto/harness-env.js');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');

test('a steel wall, a steel shape and each flat roof survive the file', () => {
  const win = H.loadDraftModules();
  const F = win.DraftDrawingFormat, WT = win.DraftWallTypes, RT = win.DraftRoofTypes;
  const pan = row => row.params.find(p => p.key === 'panIn').in;
  expect(pan(WT.finishById('steel_v'))).toBe(pan(RT.roofingById('pfm_vertical')));
  const ring = [{ x: 0, z: 0 }, { x: 20, z: 0 }, { x: 20, z: 20 }, { x: 0, z: 20 }];
  const roofs = ['membrane', 'torch_on', 'tar_gravel'].map((roofing, i) => ({
    id: `r${i}`, levelId: 7, pitch: 0.25, overhang: 0, roofing, points: ring,
    edges: ['eave', 'gable', 'gable', 'gable'],
  }));
  const back = F.roofs(roofs, new Set([7]), { roofingIds: RT.ROOFING_TYPES.map(r => r.id) });
  expect(back.map(r => [r.roofing, r.pitch])).toEqual([['membrane', 0.25], ['torch_on', 0.25], ['tar_gravel', 0.25]]);
  expect(RT.HEAVY_ROOFING_IDS).toContain('tar_gravel');
});

test('3D EXT FINISH offers STEEL, and the wall picked wears its seams', async ({ page: p }) => {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  await p.click('#extfin-open');
  const wall = await p.evaluate(() => {
    const w = DraftViewerExtFinish.pieces().find(q => q.cat === 'wall' && q.finish === 'siding_h');
    DraftViewerExtFinish.select(w.id);
    return w;
  });
  await p.click('#extfin-mats [data-material="steel_v"]');
  const steel = await p.evaluate(() => DraftViewer.state.whole.faces.filter(f => f.finish === 'steel_v').length);
  expect(steel).toBe(wall.faces);
  // The 3D pattern: dark on a seam, plain between two, a pan apart.
  const shade = await p.evaluate(() => {
    const row = DraftWallTypes.finishById('steel_v');
    const T = window.DraftFinishTexture;
    return [0, 8 / 12, 16 / 12].map(s => T.shadeAt(row, s, 3, 0.005));
  });
  expect(shade[1]).toBeCloseTo(1, 2);
  expect(shade[0]).toBeLessThan(0.8);
  expect(shade[2]).toBeCloseTo(shade[0], 5);
  expect(errors).toEqual([]);
});
