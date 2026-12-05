// jb, 4 Dec 2026, TIMBER's porch roof: "maybe we should allow user to drop
// or lift the soffit in the same way" -- "leave that 0,0 at bot of fascia
// ref location". One SOFFIT (FROM BOTTOM OF FASCIA 0'-0"), IN box per roof:
// + lifts, - drops; blank puts each soffit back where it stood.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const ROOT = path.join(__dirname, '..');
const PORCH = (extra = {}) => {
  const f = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));
  f.planTurn = 0;
  const r = f.roofs.find(x => x.id === 'roof-64');
  r.edges = ['joint', 'gable', 'eave', 'gable'];
  r.pitch = 0.5;
  r.fascia = 12;
  r.edgeGableWall = [null, null, { on: true }, null];
  Object.assign(r, extra);
  return f;
};
async function open(page, drawing) {
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing, url: '/MODEL.html?level=7&left=1&lpane=drafting' });
  await page.keyboard.press('0');
  await page.waitForTimeout(300);
  return h.planFrame(page);
}
const soffitIn = page => page.evaluate(() => drawing.roofs.find(r => r.id === 'roof-64').soffitIn ?? null);

test('the EAVE WALL/BEAM panel carries the roof\'s SOFFIT box: -6 drops it, blank puts it back, one UNDO each', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { at } = await open(page, PORCH());
  await page.mouse.click(...at(1.8, -6.5));
  await page.waitForTimeout(150);
  const box = page.locator('[data-roof-soffit] input');
  await expect(box).toHaveAttribute('placeholder', 'AS DRAWN');
  await box.fill('-6');
  await box.press('Enter');
  await page.waitForTimeout(150);
  expect(await soffitIn(page)).toBe(-6);
  await expect(page.locator('#strip-message')).toContainText('below the bottom of the fascia');
  // 5 ft is out of reach: refused, kept.
  await page.locator('[data-roof-soffit] input').fill("5'");
  await page.locator('[data-roof-soffit] input').press('Enter');
  await page.waitForTimeout(150);
  expect(await soffitIn(page)).toBe(-6);
  // Blank: back where it stood.
  await page.locator('[data-roof-soffit] input').fill('');
  await page.locator('[data-roof-soffit] input').press('Enter');
  await page.waitForTimeout(150);
  expect(await soffitIn(page)).toBe(null);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  expect(await soffitIn(page)).toBe(-6);
  // The file keeps it.
  const kept = await page.evaluate(() => window.DraftDrawingFormat.roofs(drawing.roofs, new Set((drawing.levels || []).map(l => l.id).concat([0,1,2,3,4,5,6,7,8,9]))).find(r => r.id === 'roof-64').soffitIn);
  expect(kept).toBe(-6);
  expect(errors).toEqual([]);
});

test('3D: the porch ceiling and the eave soffit hang off the bottom of the fascia by the roof\'s SOFFIT', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=webgl');
  await page.waitForSelector('body[data-ready="1"]');
  const file = fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-eave-wall-3d.draft'), 'utf8');
  const got = await page.evaluate(text => [null, 0, -12, 3].map(v => {
    const saved = JSON.parse(text);
    const roof = saved.roofs.find(r => r.id === 'roof-633');
    if (v != null) roof.soffitIn = v;
    const faces = window.DraftHouseMesh.build(saved).faces;
    const ceil = faces.filter(f => f.canopySoffit && f.pts.every(p => p.x < -39.4 && p.x > -45.6));
    // The porch's front eave board (x -45.5), its foot.
    const board = faces.filter(f => f.kind === 'fascia' && f.pts.every(p => p.x <= -45.37 && p.x >= -45.51 && p.y > 7 && p.y < 11));
    return { ceil: ceil.length ? ceil[0].pts[0].y : null, foot: Math.min(...board.flatMap(f => f.pts.map(p => p.y))) };
  }), file);
  // As drawn: the ceiling at the plate, above the board's foot.
  expect(got[0].ceil).toBeGreaterThan(got[0].foot + 0.3);
  // 0: at the board's foot; -12 a foot under it; 3 three inches up.
  const tuck = got[0].foot - got[1].ceil;
  expect(Math.abs(tuck)).toBeLessThan(0.05);
  expect(got[2].ceil).toBeCloseTo(got[1].ceil - 1, 3);
  expect(got[3].ceil).toBeCloseTo(got[1].ceil + 0.25, 3);
});
