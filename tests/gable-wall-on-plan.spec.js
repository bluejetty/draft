// GABLE WALL ON ELEVATION / ON PLAN, EACH ON ITS OWN (jb, 14 Dec 2026).
//
// "i need a method to show the some gables on the elevation but not on the
// floor plan" -- "some i'd like to not show on both" -- "and some to show on
// both". The wall's ON / OFF (roof.edgeOpen) still says whether it is built:
// elevations, sections, 3D. ON PLAN (roof.edgeGableWall[i].plan, geometry-2d
// roofWallOnPlan) says whether its grey band is drawn on the ROOF / CEILING
// plans and printed on the LAYOUT ROOF PLAN sheet. No `plan` = the plan
// follows the wall, so every file saved before opens as it was.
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
const porch = f => f.roofs.find(r => r.id === 'roof-64');
// The porch's front gable is edge 2 (gable-wall-open.spec.js).
const withPlan = (f, plan) => {
  const r = porch(f);
  r.edgeGableWall = r.points.map((_, i) => (i === 2 ? { plan } : null));
  return f;
};

async function open(page, drawing, level = 7) {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing, url: `/MODEL.html?level=${level}&left=1&lpane=drafting` });
  await page.keyboard.press('0');
  await page.waitForTimeout(300);
  return h.planFrame(page);
}

test('the four cases: ON PLAN follows the wall unless set, and the file keeps it', () => {
  const win = H.loadDraftModules();
  const G = win.DraftGeometry2D;
  const roof = { points: [0, 1, 2, 3].map(() => ({ x: 0, z: 0 })), edges: ['gable', 'eave', 'gable', 'eave'] };
  expect(G.roofWallOnPlan(roof, 0), 'both (as every old file)').toBe(true);
  expect(G.roofWallOnPlan({ ...roof, edgeOpen: [true, false, false, false] }, 0), 'neither (old OFF)').toBe(false);
  expect(G.roofWallOnPlan({ ...roof, edgeGableWall: [{ plan: false }, null, null, null] }, 0), 'elevation only').toBe(false);
  expect(G.roofWallOnPlan({ ...roof, edgeOpen: [true, false, false, false], edgeGableWall: [{ plan: true }, null, null, null] }, 0), 'plan only').toBe(true);
  // Saved and opened again.
  const env = H.buildEnv(win, withPlan(TIMBER(), false));
  const kept = env.roofs().find(r => r.id === 'roof-64');
  expect(kept.edgeGableWall[2]).toEqual({ plan: false });
  expect(G.roofWallOnPlan(kept, 2)).toBe(false);
  expect(G.roofGableOpen(kept, 2), 'still built').toBe(false);
});

test('OBJ/PROP ON PLAN OFF: band dashed on MODEL, wall still ON ELEVATION; one UNDO', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, TIMBER());
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-walls-off-plan', '0');
  await page.mouse.click(...at(2, -6.5));
  await page.waitForTimeout(120);
  await expect(page.locator('[data-prop-row="gable wall"] .props-title')).toHaveText('ON ELEVATION');
  const row = page.locator('[data-prop-row="on plan"]');
  await expect(row.locator('[data-prop-value="on"]')).toHaveAttribute('aria-pressed', 'true');
  await row.locator('[data-prop-value="off"]').click();
  await expect(page.locator('#strip-message')).toContainText('OFF PLAN');
  const rec = () => page.evaluate(() => drawing.roofs.find(r => r.id === 'roof-64').edgeGableWall || null);
  expect((await rec())[2]).toEqual({ plan: false });
  expect(await page.evaluate(() => drawing.roofs.find(r => r.id === 'roof-64').edgeOpen || null), 'still built').toBe(null);
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-walls-off-plan', '1');
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-walls-open', '0');
  await expect(page.locator('[data-prop-row="gable wall"] [data-prop-value="on"]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect(await rec(), 'one undo').toBe(null);
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-walls-off-plan', '0');
  // Wall OFF, then ON PLAN back ON: drawn solid though not built.
  await page.locator('[data-prop-row="gable wall"] [data-prop-value="off"]').click();
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-walls-off-plan', '1');
  await page.locator('[data-prop-row="on plan"] [data-prop-value="on"]').click();
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-walls-off-plan', '0');
  await expect(page.locator('#plan')).toHaveAttribute('data-gable-walls-open', '1');
  expect(errors).toEqual([]);
});

test('elevations and 3D keep a wall set OFF PLAN', async ({ page }) => {
  const paint = (saved, id) => {
    const win = H.loadDraftModules();
    win.DraftWallTypes.adoptDrawing(saved);
    const env = H.buildEnv(win, saved);
    return H.paintElevation(win, env, H.standardElevationCuts(env).find(c => c.id === id), {});
  };
  expect(paint(withPlan(TIMBER(), false), 'E1').fills.length).toBe(paint(TIMBER(), 'E1').fills.length);
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const count = saved => page.evaluate(s => window.DraftHouseMesh.build(s).faces.filter(f => f.kind === 'gable').length, saved);
  expect(await count(withPlan(TIMBER(), false))).toBe(await count(TIMBER()));
});

test('the ROOF PLAN sheet leaves off a wall set OFF PLAN and prints one set ON PLAN though OFF', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const grey = async saved => page.evaluate(drawing => {
    const canvas = document.createElement('canvas');
    canvas.width = 900; canvas.height = 700;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 900, 700);
    const xs = drawing.roofs.flatMap(r => r.points.map(p => p.x)), zs = drawing.roofs.flatMap(r => r.points.map(p => p.z));
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const toS = p => ({ x: 450 + (p.x - cx) * 12, y: 350 + (p.z - cz) * 12 });
    window.DraftLayoutPlan.drawPlan(ctx, toS, drawing, 7, { levelMarks: false, inkScale: 1 });
    const data = ctx.getImageData(0, 0, 900, 700).data;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (r > 150 && r < 195 && b - r > 2 && b - r < 12 && Math.abs(g - (r + b) / 2) < 4) n += 1;
    }
    return n;
  }, saved);
  const on = await grey(TIMBER());
  const offPlan = await grey(withPlan(TIMBER(), false));
  expect(offPlan, 'one band fewer').toBeLessThan(on - 50);
  const planOnly = withPlan(TIMBER(), true);
  porch(planOnly).edgeOpen = porch(planOnly).points.map((_, i) => i === 2);
  expect(Math.abs(await grey(planOnly) - on), 'OFF wall set ON PLAN prints as before').toBeLessThan(20);
  expect(errors).toEqual([]);
});
