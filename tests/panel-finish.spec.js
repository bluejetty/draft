// PANEL EXTERIOR FINISH (jb, 6 Dec 2026).
//
// jb: "can we offer an exterior that is something like 'PANEL maybe just like
// a flat board. this one would want to be wood or PFM metal. and able to
// change colors", "draw seperation lines for panels at floor level / and then
// maybe offer 2 divisions or 3 or 4", "put the panels max 4ft wide", "for
// that peice i just want a FLAT peice with no BREAKS", and on his answers:
// rows in height per storey (sill plate to the ceiling line), "keep all the
// middle ones 4ft end ones even out the extra", the joint "just a small
// recess and shadow" or covered by a 1x4 / 1x6 batten, and "maybe allow the
// user to darken or lighten the paint in the gap".
//
// wall-types.js: six finishes (panel_pfm / panel_wood, each GAP, BATTEN,
// SOLID) and panelLayout (where the joints go); the wall piece keeps its own
// `panelLayout` { rows, dx, dy, gap }. cut-view.js + finish-patterns.js draw
// the joints on elevations; house-mesh.js frames every skin face and
// finish-texture.js paints them in 3D; viewer/ext-finish.js has the PANEL
// tile and its switches; EXTFINISH.html the drafter's PANEL LAYOUT block.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');
const H = require('../proto/harness-env.js');

const STRIP = path.join(__dirname, '..', 'proto', 'repro-jb-floor-strip-jog.draft');
const TIMBER = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');
const REPRO = JSON.parse(fs.readFileSync(STRIP, 'utf8'));
const WALL = 'wall-14';    // the front wall: start at u 0, end at u -41.5 on E1
const copy = (mutate = () => {}) => { const c = JSON.parse(JSON.stringify(REPRO)); mutate(c); return c; };
const wallOf = d => Object.values(d.walls).find(w => w.id === WALL);
const near = (a, b, tol = 1e-6) => Math.abs(a - b) < tol;

test('the joints: 4 ft middle panels, the leftover shared by both ends; rows per storey; a shift slides them', () => {
  const win = H.loadDraftModules();
  const WT = win.DraftWallTypes;
  const xs = L => WT.panelLayout({ sa: 0, sb: L, sill: 0, plate: 9, head: 9 }, null).xs;
  // 17 ft: 2'-6" ends, three 4 ft middles. 18 ft: 3 ft ends. 20 ft: all 4 ft.
  expect(xs(17)).toEqual([2.5, 6.5, 10.5, 14.5]);
  expect(xs(18)).toEqual([3, 7, 11, 15]);
  expect(xs(20)).toEqual([4, 8, 12, 16]);
  expect(xs(6)).toEqual([3]);           // two even panels
  expect(xs(3.5)).toEqual([]);          // one panel, no joint
  [17, 18.25, 21, 30.5, 41.96].forEach(L => {
    const j = xs(L);
    const ends = [j[0], L - j[j.length - 1]];
    expect(near(ends[0], ends[1]), `even ends at ${L}`).toBe(true);
    expect(ends[0]).toBeLessThanOrEqual(4 + 1e-9);
    expect(ends[0]).toBeGreaterThan(2 - 1e-9);
    for (let i = 1; i < j.length; i += 1) expect(near(j[i] - j[i - 1], 4)).toBe(true);
  });
  // UP: a joint at the ceiling line; the storey from its sill in 2, 3 or 4
  // rows; a gable over it carries on at the same row height.
  const ys = (set, head = 9) => WT.panelLayout({ sa: 0, sb: 10, sill: -1, plate: 8, head }, set).ys.map(v => Math.round(v * 1e6) / 1e6);
  expect(ys(null)).toEqual([3.5, 8]);
  expect(ys({ rows: 3 })).toEqual([2, 5, 8]);
  expect(ys({ rows: 4 })).toEqual([1.25, 3.5, 5.75, 8]);
  expect(ys({ rows: 3 }, 14)).toEqual([2, 5, 8, 11]);
  // A SHIFT: along, the whole run slides; up, the rows inside the storey
  // move and the ceiling joint stays on the floor line.
  expect(WT.panelLayout({ sa: 0, sb: 18, sill: 0, plate: 9, head: 9 }, { dx: 0.5 }).xs).toEqual([3.5, 7.5, 11.5, 15.5]);
  expect(ys({ rows: 3, dy: 0.5 })).toEqual([-0.5, 2.5, 5.5, 8]);
  // The record keeps departures only.
  expect(WT.normalizePanelLayout({ rows: 2, dx: 0, gap: 0.6 })).toBe(null);
  expect(WT.normalizePanelLayout({ rows: 3, dx: 9, gap: 0.95 })).toEqual({ rows: 3, dx: 4, gap: 0.9 });
  // Six finishes, metal or wood; SOLID draws no joints.
  ['panel_pfm', 'panel_pfm_batten', 'panel_pfm_solid', 'panel_wood', 'panel_wood_batten', 'panel_wood_solid']
    .forEach(id => expect(WT.finishById(id).id).toBe(id));
  expect(WT.finishById('panel_pfm_solid').pattern).toBe('none');
  expect(WT.finishById('panel_pfm').thicknessIn).toBe(0.5);
  expect(WT.finishById('panel_wood').thicknessIn).toBe(0.75);
});

test('a wall keeps its panelLayout through the drawing format', () => {
  const win = H.loadDraftModules();
  const WT = win.DraftWallTypes;
  const FORMAT = win.DraftDrawingFormat;
  const raw = Object.values(copy(d => {
    wallOf(d).finish = 'panel_pfm';
    wallOf(d).panelLayout = { rows: 3, dx: 0.25, gap: 0.8, junk: 1 };
  }).walls);
  const levels = new Set(REPRO.levels.map(l => l.id));
  const out = FORMAT.walls(raw, levels, { wallTypes: WT.WALL_TYPES, legacyWallTypes: WT.LEGACY_WALL_TYPES,
    finishIds: WT.EXTERIOR_FINISHES.map(f => f.id), legacyFinishes: WT.LEGACY_FINISH_IDS,
    finishAnchors: WT.FINISH_ANCHORS, defaultWallTopFt: 8 });
  const w = out.find(x => x.id === WALL);
  expect(w.finish).toBe('panel_pfm');
  expect(w.panelLayout).toEqual({ rows: 3, dx: 0.25, gap: 0.8 });
});

// The joints drawn on E1, as strokes in model feet.
const paintE1 = saved => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, saved);
  const cut = H.standardElevationCuts(env).find(c => c.id === 'E1');
  return { win, view: H.paintElevation(win, env, cut, { finishes: true }) };
};
// Each clipped stroke's straight pieces (a path is moveTo / lineTo pairs).
const segs = view => view.strokes.filter(s => s.clip).flatMap(s => {
  const out = [];
  for (let i = 1; i < s.pts.length; i += 1) if (!s.pts[i].move) out.push([s.pts[i - 1], s.pts[i]]);
  return out;
});
const uprights = view => [...new Set(segs(view).filter(([a, b]) => near(a.u, b.u)
  && Math.abs(a.e - b.e) > 8 && a.u < 0 && a.u > -41.5).map(([a]) => Math.round(a.u * 100) / 100))].sort((a, b) => b - a);

test('elevations draw the joints where the layout puts them: even ends, the rows and the floor line', () => {
  const { win, view } = paintE1(copy(d => { wallOf(d).finish = 'panel_pfm'; delete wallOf(d).finishBands; }));
  const WT = win.DraftWallTypes;
  const w = wallOf(REPRO);
  const L = Math.hypot(w.end.x - w.start.x, w.end.z - w.start.z);
  const half = WT.wallThicknessFt(w) / 2;
  const want = WT.panelLayout({ sa: -half, sb: L + half, sill: 0, plate: 1, head: 1 }, null).xs;
  // The wall runs from u 0 toward u -41.5: a joint at s draws at u -s, the
  // gap's two edges a hair either side of it.
  const got = uprights(view);
  want.forEach(s => expect(got.some(u => Math.abs(u + s) < 0.05), `joint at ${s.toFixed(2)}`).toBe(true));
  expect(want.length).toBe(10);
  // Level joints: the middle of the main floor storey and its ceiling line.
  const level = segs(view).filter(([a, b]) => near(a.e, b.e)
    && Math.abs(a.u - b.u) > 30 && a.e > -1 && a.e < 8.3).map(([a]) => a.e);
  expect(level.some(e => Math.abs(e - 8.1) < 0.05), 'ceiling line').toBe(true);
  expect(level.some(e => e > 2 && e < 5), 'a row joint between sill and ceiling').toBe(true);

  // SOLID: one flat piece, no joints.
  const solid = paintE1(copy(d => { wallOf(d).finish = 'panel_pfm_solid'; delete wallOf(d).finishBands; })).view;
  expect(uprights(solid)).toEqual([]);

  // A shift of 6" along slides every joint 6" toward the wall's end.
  const moved = uprights(paintE1(copy(d => {
    wallOf(d).finish = 'panel_pfm'; delete wallOf(d).finishBands; wallOf(d).panelLayout = { dx: 0.5 };
  })).view);
  want.forEach(s => expect(moved.some(u => Math.abs(u + s + 0.5) < 0.05), `moved joint at ${s + 0.5}`).toBe(true));
});

async function viewer(p) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.setViewportSize({ width: 1366, height: 720 });
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', TIMBER);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  await p.click('#extfin-open');
  return errors;
}
const pick = (p, re) => p.evaluate(src => {
  const q = DraftViewerExtFinish.pieces().find(x => new RegExp(src).test(x.name));
  DraftViewerExtFinish.select(q.id);
  return q;
}, re.source);
// What the picked part's faces wear: id, and the laid-out joints.
const worn = p => p.evaluate(() => {
  const FT = window.DraftFinishTexture;
  const faces = DraftViewer.state.whole.faces;
  const q = DraftViewerExtFinish.pieces().find(x => x.name === document.getElementById('extfin-name').textContent);
  const f = q.fids.map(i => faces[i]).find(x => x.panelFrame && typeof x.finish === 'string');
  const r = f && FT.finishOfFace(f);
  return f ? { id: f.finish, colour: f.colour.join(','), layout: r && r.layout ? { xs: r.layout.xs, ys: r.layout.ys, shade: r.layout.shade } : null } : null;
});

test('3D EXT FINISH: the PANEL tile, METAL / WOOD, GAP / BATTEN / SOLID, rows, shift and gap paint', async ({ page: p }) => {
  const errors = await viewer(p);
  await pick(p, /^FRONT WALL · MAIN FL · SIDING$/);
  await expect(p.locator('#extfin-panel')).toBeHidden();
  await p.click('#extfin-mats [data-material="panel_pfm"]');
  // A new pick starts PFM with GAP joints, in charcoal.
  let now = await worn(p);
  expect(now.id).toBe('panel_pfm');
  expect(now.colour).toBe('60,64,70');
  expect(now.layout.xs.length).toBeGreaterThan(0);
  await expect(p.locator('#extfin-panel')).toBeVisible();
  await expect(p.locator('#extfin-panel-joint button.on')).toHaveText('GAP');
  await expect(p.locator('#extfin-panel-gaprow')).toBeVisible();
  // Joints 4 ft apart with even ends.
  const xs = now.layout.xs;
  for (let i = 1; i < xs.length; i += 1) expect(xs[i] - xs[i - 1]).toBeCloseTo(4, 6);

  // ROWS 3: one more level joint in the storey.
  const ys2 = now.layout.ys.length;
  await p.click('#extfin-panel-rows button[data-value="3"]');
  now = await worn(p);
  expect(now.layout.ys.length).toBe(ys2 + 1);

  // SHIFT: an inch a tap, along the wall.
  await p.click('#extfin-panel-right');
  await p.click('#extfin-panel-right');
  now = await worn(p);
  const moved = now.layout.xs.map((x, i) => x - xs[i]);
  expect(Math.abs(moved[0])).toBeCloseTo(2 / 12, 6);
  await p.click('#extfin-panel-centre');
  now = await worn(p);
  expect(now.layout.xs).toEqual(xs);

  // PAINT IN THE GAP: darker.
  const shade0 = now.layout.shade;
  await p.click('#extfin-panel-darker');
  now = await worn(p);
  expect(now.layout.shade).toBeCloseTo(shade0 + 0.1, 6);

  // WOOD: the wood stains; BATTEN; SOLID has no layout to move.
  await p.click('#extfin-panel-mat button[data-value="wood"]');
  now = await worn(p);
  expect(now.id).toBe('panel_wood');
  expect(now.colour).toBe('185,135,90');
  await p.click('#extfin-panel-joint button[data-value="batten"]');
  expect((await worn(p)).id).toBe('panel_wood_batten');
  await expect(p.locator('#extfin-panel-gaprow')).toBeHidden();
  await p.click('#extfin-panel-joint button[data-value="solid"]');
  now = await worn(p);
  expect(now.id).toBe('panel_wood_solid');
  expect(now.layout).toBe(null);
  await expect(p.locator('#extfin-panel-layout')).toBeHidden();

  // The choices keep the layout and read it back to the drafter.
  const kept = await p.evaluate(() => DraftViewerExtFinish.choices ? DraftViewerExtFinish.choices() : null);
  if (kept) expect(kept.looks.some(l => l.panel && l.panel.rows === 3)).toBe(true);
  const said = await p.evaluate(() => DraftViewerExtFinish.changes().map(c => c.now).join(' | '));
  expect(said).toMatch(/panel wood solid/);
  expect(errors).toEqual([]);
});

test('EXT. FINISH page: a PANEL wall gets PANEL LAYOUT, and rows / shift / gap are kept on the wall', async ({ page }) => {
  await h.suppressEntryCoach(page);
  const saved = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-garage-house.draft'), 'utf8'));
  await page.goto('/EXTFINISH.html');
  await page.waitForFunction(() => !!window.SharedFileStore, null, { timeout: 10000 });
  await page.evaluate(async s => {
    await window.SharedFileStore.saveSharedFile(new File([JSON.stringify(s)], 'drawing.json', { type: 'application/json' }), 'model-drawing');
  }, saved);
  await page.goto('/EXTFINISH.html');
  await page.waitForSelector('#elev-list [data-elev]', { timeout: 10000 });
  const box = await page.locator('#elev').boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.6);
  await expect(page.locator('#wall-props')).toBeVisible();
  await expect(page.locator('#panel-area')).toBeHidden();
  await page.locator('#base-finish').selectOption('panel_pfm');
  await expect(page.locator('#panel-area')).toBeVisible();
  await page.locator('#panel-rows').selectOption('3');
  await page.click('#panel-dx-up');
  await page.click('#panel-gap-up');
  await page.waitForFunction(async () => {
    const file = await window.SharedFileStore.loadSharedFile('model-drawing');
    const s = JSON.parse(await file.text());
    const w = (s.walls || []).find(x => x.finish === 'panel_pfm');
    return !!w && w.panelLayout && w.panelLayout.rows === 3 && w.panelLayout.gap === 0.7 && Math.abs(w.panelLayout.dx - 1 / 12) < 1e-3;
  });
  // FINISH THICKNESS & TEXTURE lists the panel's own numbers.
  await expect(page.locator('[data-finish-set="panel_pfm"]')).toBeVisible();
});
