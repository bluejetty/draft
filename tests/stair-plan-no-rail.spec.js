// NO HANDRAIL ON THE FLOOR PLAN (jb, 21 Dec 2026):
// "i think we should take the RAIL off the floor plan (but leave it on the
// sections) it kindof is confusing on the floor plan".
// The bars are still worked out for the sections (stair-geometry
// parts.rails / stairPlanWallFit); the plan paints none of them.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-handrail-u.draft'), 'utf8'));

test('the MAIN FL U stair paints no handrail bar on the plan; the geometry still has them', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: JB(), url: '/MODEL.html?left=0&right=0&level=3', webgl: false });
  const out = await page.evaluate(() => {
    const SG = window.DraftStairGeometry;
    const stair = drawing.stairs.find(s => Number(s.levelId) === 3);
    const levels = stairLevels();
    const parts = SG.stairPlanParts(stair, SG.stairCurrentLayout(stair, levels));
    const fit = SG.stairPlanWallFit(stair, parts, levels, drawing.walls, null, drawing.fenestrations);
    // Every straight piece the plan strokes in one paint, in canvas pixels.
    const segs = [];
    const P = CanvasRenderingContext2D.prototype;
    const mt = P.moveTo, lt = P.lineTo;
    let at = null;
    P.moveTo = function (x, y) { at = [x, y]; return mt.call(this, x, y); };
    P.lineTo = function (x, y) { if (at) segs.push([at[0], at[1], x, y]); at = [x, y]; return lt.call(this, x, y); };
    try { paint(); } finally { P.moveTo = mt; P.lineTo = lt; }
    const plan = document.getElementById('plan');
    const [cx, cz, scale] = plan.getAttribute('data-view').trim().split(/\s+/).map(Number);
    const w = plan.clientWidth, hgt = plan.clientHeight;
    const toS = p => [w / 2 + (p.x - cx) * scale, hgt / 2 + (p.z - cz) * scale];
    const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1;
    const drawn = (a, b) => segs.some(s => (near([s[0], s[1]], a) && near([s[2], s[3]], b))
      || (near([s[0], s[1]], b) && near([s[2], s[3]], a)));
    let railPieces = 0, railDrawn = 0;
    fit.rails.forEach(bar => bar.slice(1).forEach((p, i) => {
      railPieces += 1;
      if (drawn(toS(bar[i]), toS(p))) railDrawn += 1;
    }));
    return { segs: segs.length, railPieces, railDrawn };
  });
  expect(out.segs).toBeGreaterThan(0);
  expect(out.railPieces, 'the sections still have bars to draw').toBeGreaterThan(0);
  expect(out.railDrawn).toBe(0);
  expect(errors).toEqual([]);
});
