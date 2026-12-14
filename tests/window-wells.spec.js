// WINDOW WELLS (jb, 2 Dec 2026): "i will need to place 'WINDOW WELLS' on the
// Basement plan and Foundation plan, and sections if they cut through. can
// we make it outside deck material make a 1.5" x 1.5" box that is open at
// the house/window side against the house and other 2 dimensions make them
// 3ftx3ft ... allow user to adjust the side" -- "at the base should be 6"
// 'granular rock fill' and a round drainage pipe that leads to the footing
// and connects to the footing drainage pipe" -- "ok ya 4"" -- "can we draw
// that pipe around the outside of the footing too". Asked: 1 1/2" walls,
// "about 2" above grade"; the fill's top "4" to the bottom of the window";
// "yes add snaps please but allow user to adjust location and sizings";
// elevations and 3D "yes".
//
// window-wells.js is the record and the numbers; model/28-window-wells.js the
// tool, the plans and the panel; cut-view.js windowWellBuilds, the sections
// and elevations; viewer/house-mesh.js the 3D; footing-outline.js
// drainTileLines the tile round the footing.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const SHOTS = process.env.WINDOW_WELL_SHOTS || '';
const STOCK = 'wt_stock_conc8_bsmt';
const F = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 1, view: 'foundation', wallType: STOCK, widthIn: 14, refLine: 'left', baseHeight: 0, topHeight: 8 });
const M = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x6', baseHeight: 0, topHeight: 8 });
const RING = [[0, 0], [20, 0], [20, 16], [0, 16]];
// The east wall runs +z at x = 20; its line is the outside face (refLine
// left, the wall's body to the -x side), so the well stands at x 20 to 23.
const FIXTURE = (extra = {}) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 4, nextDrawingItemId: 40,
  walls: [
    ...RING.map((a, i) => F(['fn', 'fe', 'fs', 'fw'][i], a, RING[(i + 1) % 4])),
    ...RING.map((a, i) => M(['mn', 'me', 'ms', 'mw'][i], a, RING[(i + 1) % 4])),
  ],
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [],
  fenestrations: [{ id: 'bw', wallId: 'fe', levelId: 1, view: 'foundation', type: 'window',
    offset: 8, width: 3, sillHeight: 4, headHeight: 7 }],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  ...extra,
});
const WELL = { id: 'windowwell-1', levelId: 1, wallId: 'fe', alongFt: 8, side: -1 };
const S1 = { id: 'S1', name: 'S1', elev: 0, levelId: null,
  startPt: { x: -4, z: 8 }, endPt: { x: 26, z: 8 }, dirVec: { x: 0, z: 1 } };

async function open(page, view, file) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing');
  }, file);
  await page.goto(`/MODEL.html?left=1&right=1&level=1&view=${encodeURIComponent(view)}&mode=day`);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
const attr = (page, name) => page.evaluate(n => JSON.parse(document.getElementById('plan').getAttribute(n) || 'null'), name);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const centre = async page => {
  await page.evaluate(() => { view.cx = 18; view.cz = 8; view.scale = 34; paint(); });
};

test('WINDOW WELL: one click outside the wall by a window lands it on the window\'s middle, 3\'x3\' out from the outside face', async ({ page }) => {
  await open(page, 'plan', FIXTURE());
  await centre(page);
  await page.evaluate(() => setTool('windowwell'));
  const { at } = await h.planFrame(page);
  // A foot and a bit off the window's middle, outside the wall.
  const [x, y] = at(21.5, 9.1);
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
  await expect.poll(() => page.evaluate(() => (drawing.windowWells || []).length)).toBe(1);
  const [w] = await attr(page, 'data-window-wells');
  expect(w.wallId).toBe('fe');
  expect(w.alongFt).toBeCloseTo(8, 4);
  expect(w.window).toBe('bw');
  const xs = w.outline.map(p => p.x), zs = w.outline.map(p => p.z);
  expect(Math.min(...xs)).toBeCloseTo(20, 3);
  expect(Math.max(...xs)).toBeCloseTo(23, 3);
  expect(Math.min(...zs)).toBeCloseTo(6.5, 3);
  expect(Math.max(...zs)).toBeCloseTo(9.5, 3);
  // THE DEPTH: the rock fill's top 4" under the window's foot, 6" of fill,
  // the top 2" over grade.
  expect(w.fillTopFt).toBeCloseTo(w.windowFootFt - 4 / 12, 4);
  expect(w.fillTopFt - w.bottomFt).toBeCloseTo(0.5, 4);
  const stack = await page.evaluate(() => window.DraftCutView.sectionLevelStack(cutEnv()).foundation);
  expect(w.topFt).toBeCloseTo(stack.grade + 2 / 12, 4);
  expect(w.tileFt).toBeCloseTo(stack.footingBottom + 2 / 12, 4);
  await shot(page, '1-basement-plan');
  // NO GRAVEL ON PLAN (jb 4 Dec 2026): the well paints its walls, the drain
  // circle only, no stipple dots and no grey fill, and no W.W. (jb 14 Dec).
  const marks = await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('2d');
    let arcs = 0, fills = 0;
    const arc = c.arc.bind(c), fill = c.fill.bind(c);
    c.arc = (...a) => { arcs++; return arc(...a); };
    c.fill = (...a) => { fills++; return fill(...a); };
    const words = [];
    const text = c.fillText.bind(c);
    c.fillText = (t, ...a) => { words.push(String(t)); return text(t, ...a); };
    window.ModelWindowWells.paint(c);
    return { arcs, fills, words };
  });
  expect(marks.words.filter(w => /W\.W\./.test(w))).toEqual([]);
  expect(marks.arcs).toBe(1); // the drain only
  expect(marks.fills).toBe(3); // the three wood walls only
  // OBJ / PROP: wider, the depth follows the window.
  await expect(page.locator('[data-window-well-panel]')).toBeVisible();
  const width = page.locator('[data-window-well-field="width"] input');
  await width.fill('48');
  await width.press('Enter');
  await expect.poll(async () => (await attr(page, 'data-window-wells'))[0].outline.map(p => p.z).sort((a, b) => a - b)[0]).toBeCloseTo(6, 3);
});

test('the well slides along its wall and catches a window\'s middle', async ({ page }) => {
  await open(page, 'plan', FIXTURE({ windowWells: [{ ...WELL, alongFt: 4 }] }));
  await centre(page);
  await page.evaluate(() => {
    setSelection([{ type: 'windowwell', item: drawing.windowWells[0] }]);
    const md = { ...window.ModelWindowWells.moveGrab(drawing.windowWells[0], { x: 21, z: 4 }) };
    window.ModelWindowWells.dragTo(md, { x: 21, z: 7.8 });
    window.ModelWindowWells.dragEnd(md);
    paint();
  });
  const [w] = await attr(page, 'data-window-wells');
  expect(w.alongFt).toBeCloseTo(8, 4);
  // The arrows slide it a foot.
  await page.evaluate(() => { window.ModelWindowWells.nudge(drawing.windowWells[0], 0, 1); paint(); });
  expect((await attr(page, 'data-window-wells'))[0].alongFt).toBeCloseTo(9, 4);
});

test('FOUNDATION shows the well but not the footing drain tile (sections only)', async ({ page }) => {
  await open(page, 'foundation', FIXTURE({ windowWells: [WELL] }));
  await centre(page);
  await expect.poll(() => attr(page, 'data-window-wells')).toHaveLength(1);
  // jb 3 Dec: the footing drain tile is confusing on the plan; sections only.
  expect(await page.locator('#plan').getAttribute('data-drain-tile')).toBeNull();
  await shot(page, '2-foundation-plan');
});

test('a section through the well cuts its walls, the rock fill and the drain; the footing tile beside each footing', async ({ page }) => {
  await open(page, 'cut:S1', FIXTURE({ windowWells: [WELL], cuts: [S1] }));
  await expect.poll(() => attr(page, 'data-section-window-wells')).not.toBeNull();
  const [cut] = await attr(page, 'data-section-window-wells');
  expect(cut.id).toBe('windowwell-1');
  expect(cut.cut.sort()).toEqual(['fill', 'pipe', 'wall'].sort());
  const tiles = await attr(page, 'data-section-drain-tile');
  expect(tiles).toHaveLength(2);
  // Outside each footing: one past the west wall, one past the east.
  const us = tiles.map(t => t.u).sort((a, b) => a - b);
  expect(us[0]).toBeLessThan(-0.5);
  expect(us[1]).toBeGreaterThan(20.5);
  await shot(page, '3-section');
});

test('on the elevation that faces it the well shows 2" over grade, dashed below; the back one shows none', async ({ page }) => {
  const seen = {};
  for (const id of ['E1', 'E2', 'E3', 'E4']) {
    await open(page, `cut:${id}`, FIXTURE({ windowWells: [WELL] }));
    await expect.poll(() => attr(page, 'data-window-wells-elev')).not.toBeNull();
    seen[id] = await attr(page, 'data-window-wells-elev');
    if (seen[id].length && seen[id][0].hi - seen[id][0].lo > 2.5) await shot(page, `4-elevation-${id}`);
  }
  const faces = Object.values(seen).filter(list => list.length);
  // Seen square on (3 ft wide) from the east, end on (3 ft out) from the
  // north and south; not at all from the west, behind the house.
  expect(faces.length).toBe(3);
  expect(faces.map(l => Math.round(l[0].hi - l[0].lo)).sort()).toEqual([3, 3, 3]);
});

test('WINDOW WELL in 3D: three deck-wood walls, the rock fill, and the grass open over it', async ({ page }, info) => {
  const fs = require('fs');
  const file = info.outputPath('window-well.draft');
  fs.writeFileSync(file, JSON.stringify(FIXTURE({ windowWells: [WELL] })));
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  await page.setInputFiles('#file', file);
  await page.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  const got = await page.evaluate(() => {
    const faces = DraftViewer.state.faces;
    const inWell = f => f.pts.every(p => p.x > 19.99 && p.x < 23.01 && p.z > 6.49 && p.z < 9.51);
    const over = (f, x, z) => {
      let inside = false;
      for (let i = 0, j = f.pts.length - 1; i < f.pts.length; j = i++) {
        const a = f.pts[i], b = f.pts[j];
        if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) inside = !inside;
      }
      return inside;
    };
    return {
      count: DraftViewer.state.counts.windowWells,
      wood: [...new Set(faces.filter(f => f.kind === 'stringer' && inWell(f)).map(f => String(f.colour)))],
      fill: faces.filter(f => f.kind === 'slab' && inWell(f)).length,
      grassOver: faces.filter(f => f.kind === 'ground' && over(f, 21.5, 8)).length,
      grassBeside: faces.filter(f => f.kind === 'ground' && over(f, 21.5, 3)).length,
    };
  });
  expect(errors).toEqual([]);
  expect(got.count).toBe(1);
  expect(got.wood).toEqual(['176,150,116']);
  expect(got.fill).toBe(6);
  expect(got.grassOver).toBe(0);
  expect(got.grassBeside).toBeGreaterThan(0);
  await shot(page, '5-viewer-3d');
});
