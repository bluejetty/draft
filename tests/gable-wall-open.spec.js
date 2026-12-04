// GABLE WALL ON / OFF PER GABLE EDGE (jb, 30 Nov 2026).
//
// "can we make the standalone roofs not have the autogables for SHED roof";
// "the gable is the roof between the soffit of the roof and usually the
// exterior wal"; "yes on and off for those". A gable edge switched OFF keeps
// its rake board but has no gable wall under it: not in 3D, not in the
// elevations (no infill, the wall below stops at its plate), drawn on the
// ROOF / CEILING plans as an empty dashed band that can be picked and
// switched back ON. Stored as roof.edgeOpen (geometry-2d roofGableOpen).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');
const H = require('../proto/harness-env.js');

const ROOT = path.join(__dirname, '..');
const TIMBER = () => {
  const f = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));
  f.planTurn = 0;
  return f;
};
// jb's porch SHED ROOF on TIMBERHOUSE (30 Nov 2026), drawn from the house
// wall out 6'-6" over the porch, its two rakes over the 2 ft wing walls.
const PORCH = () => {
  const f = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-porch-end-out.draft'), 'utf8'));
  f.roofs = f.roofs.filter(r => r.id !== 'roof-64');
  f.roofs.push({ id: 'roof-shed', points: [[-39.5, -19.5], [-39.5, -6.5], [-46, -6], [-46, -19.5]].map(([x, z]) => ({ x, y: 0, z })),
    levelId: 7, sourceLevelId: 3, drawnOn: 5, edges: ['gable', 'gable', 'eave', 'gable'], overhang: 0,
    edgeOverhang: [0, 1.2748, 0, 1.25], pitch: 8, fascia: 5.5, garage: false, follows: 'none', layer: 'A-ROOF' });
  return f;
};
const withOpen = (f, open) => { f.roofs.find(r => r.id === 'roof-shed').edgeOpen = open; return f; };

async function open(page, drawing, level = 7) {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing, url: `/MODEL.html?level=${level}&left=1&lpane=drafting` });
  await page.keyboard.press('0');
  await page.waitForTimeout(300);
  return h.planFrame(page);
}
const openOf = (page, id) => page.evaluate(id => drawing.roofs.find(r => r.id === id).edgeOpen || null, id);

test('OBJ/PROP GABLE WALL OFF opens the porch gable; the band stays to pick, dashed; ON and UNDO put it back', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER());
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-walls', '3');
  await page.mouse.click(...at(2, -6.5));
  await page.waitForTimeout(120);
  const row = page.locator('[data-prop-row="gable wall"]');
  await expect(row.locator('[data-prop-value="on"]')).toHaveAttribute('aria-pressed', 'true');
  await row.locator('[data-prop-value="off"]').click();
  expect(await openOf(page, 'roof-64')).toEqual([false, false, true, false]);
  await expect(page.locator('#strip-message')).toContainText('GABLE WALL OFF');
  await expect(page.locator('#plan'), 'still drawn, to pick again').toHaveAttribute('data-gable-walls', '3');
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-walls-open', '1');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect(await openOf(page, 'roof-64'), 'one undo').toBe(null);
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-walls-open', '0');
  // OFF again, then ON from the panel.
  await page.locator('[data-prop-row="gable wall"] [data-prop-value="off"]').click();
  await page.locator('[data-prop-row="gable wall"] [data-prop-value="on"]').click();
  expect(await openOf(page, 'roof-64'), 'nothing open: the list is dropped').toBe(null);
  expect(errors).toEqual([]);
});

test('an edge made EAVE and back to GABLE comes back with its wall', async ({ page }) => {
  const { at } = await open(page, withOpen(PORCH(), [false, true, false, true]));
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-walls-open', '2');
  // One press on the open rake's dashed band picks it.
  const mid = await page.evaluate(() => {
    const b = gableWallBands().find(b => b.roof.id === 'roof-shed' && b.index === 1);
    return [(b.quad[0].x + b.quad[2].x) / 2, (b.quad[0].z + b.quad[2].z) / 2];
  });
  await page.mouse.click(...at(...mid));
  await page.waitForTimeout(150);
  await expect(page.locator('[data-prop-row="gable wall"] [data-prop-value="off"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-prop-row="edge"] [data-prop-value="eave"]').click();
  await page.locator('[data-prop-row="edge"] [data-prop-value="gable"]').click();
  expect(await openOf(page, 'roof-shed')).toEqual([false, false, false, true]);
});

test('the file keeps the switch; a list that no longer fits the roof reads as every wall on', () => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, withOpen(PORCH(), [false, true, false, true]));
  const roof = env.roofs().find(r => r.id === 'roof-shed');
  expect(roof.edgeOpen).toEqual([false, true, false, true]);
  expect(win.DraftGeometry2D.roofGableOpen(roof, 1)).toBe(true);
  const bad = H.buildEnv(win, withOpen(PORCH(), [true, true]));
  expect(bad.roofs().find(r => r.id === 'roof-shed').edgeOpen, 'dropped on load').toBeUndefined();
  expect(win.DraftGeometry2D.roofGableOpen({ points: [1, 2, 3, 4], edgeOpen: [true, true] }, 0)).toBe(false);
});

test('elevations: each side switched OFF loses its gable infill, the rake board stays', () => {
  const paint = (saved, id) => {
    const win = H.loadDraftModules();
    win.DraftWallTypes.adoptDrawing(saved);
    const env = H.buildEnv(win, saved);
    return H.paintElevation(win, env, H.standardElevationCuts(env).find(c => c.id === id), {});
  };
  const fills = open => ['E1', 'E3'].map(id => paint(withOpen(PORCH(), open), id).fills.length);
  const on = fills(undefined), off = fills([false, true, false, true]), one = fills([false, false, false, true]);
  expect(off[0] + off[1], 'one infill gone off each side').toBe(on[0] + on[1] - 2);
  expect(one[0] + one[1], 'only the side left OFF').toBe(on[0] + on[1] - 1);
  // Strokes: the rake board is still drawn on both sides (the roof is not gone).
  const none = PORCH(); none.roofs.pop();
  const bare = ['E1', 'E3'].map(id => paint(none, id).fills.length);
  expect(off[0] + off[1], 'the roof itself still drawn').toBeGreaterThan(bare[0] + bare[1]);
});

test('3D: no gable wall slab under a side switched OFF', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const count = saved => page.evaluate(s => window.DraftHouseMesh.build(s).faces.filter(f => f.kind === 'gable').length, saved);
  const on = await count(PORCH());
  const off = await count(withOpen(PORCH(), [false, true, false, true]));
  const one = await count(withOpen(PORCH(), [false, false, false, true]));
  expect(off, 'both sides open').toBeLessThan(one);
  expect(one, 'one side open').toBeLessThan(on);
});

test('an OFF gable is dashed on the drafter\'s own plan only: a LAYOUT seat or picture leaves it out', async ({ page }) => {
  // jb, 4 Dec 2026: "can we show them like this on model (dotted) but n the
  // const layout window don't print the dotted gables?"
  await open(page, withOpen(PORCH(), [false, true, false, true]));
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-walls-open', '2');
  const dashes = await page.evaluate(() => {
    const live = document.getElementById('plan');
    const seen = { live: 0, other: 0 };
    const was = CanvasRenderingContext2D.prototype.setLineDash;
    CanvasRenderingContext2D.prototype.setLineDash = function (d) {
      if (Array.isArray(d) && d.length === 2 && d[0] === 5 && d[1] === 4) seen[this.canvas === live ? 'live' : 'other'] += 1;
      return was.call(this, d);
    };
    try {
      paint();
      const screen = document.createElement('canvas');
      screen.width = 400; screen.height = 300;
      paintPlanThumb(screen, 7, null);
    } finally {
      CanvasRenderingContext2D.prototype.setLineDash = was;
    }
    return seen;
  });
  expect(dashes.live).toBeGreaterThanOrEqual(2);
  expect(dashes.other).toBe(0);
});
