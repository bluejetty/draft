// A HANDRAIL WALL COVERS THE STAIR UNDER IT ON A SHEET (jb, 11 Dec 2026, his
// TIMBER 2ND FL PLAN sheet): "just allow the wall to 'cover' the purple so it
// doesn't show behind where the wall is". The sheet had dropped the wall's
// pony record, drawn it as a full wall's outline, then painted the stair over
// it: the landing corners showed inside the wall's ends.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timberhouse-5dec.draft'), 'utf8'));
const S = 80, X0 = -40, Z0 = -8;

async function sheet(page, saved) {
  // jb's file as drawn at a 10" tread run (before 14 Dec 2026): the probe
  // is on the middle flight's bottom riser line where it stood then.
  await require('./helpers').pinStairStandards(page, { treadRunIn: 10 });
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  return page.evaluate(({ saved, S, X0, Z0 }) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1500; canvas.height = 700;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1500, 700);
    window.DraftLayoutPlan.drawPlan(ctx, p => ({ x: (p.x - X0) * S, y: (p.z - Z0) * S }), saved, 5, { view: 'plan' });
    // The middle flight's bottom riser line (x -34.08) where it crosses the
    // HANDRAIL wall along the flight (wall-717, drawn on its line at z -4.17
    // to 3 1/2" past it, z -4.46).
    const px = Math.round((-34.083 + 40) * S), pz = Math.round((-4.31 + 8) * S);
    const d = ctx.getImageData(px - 1, pz - 2, 3, 5).data;
    let purple = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 2] > d[i] + 30) purple += 1;
    return purple;
  }, { saved, S, X0, Z0 });
}

test('the handrail wall covers the landing corner at its end', async ({ page }) => {
  expect(await sheet(page, JB())).toBe(0);
});

test('a full wall in the same spot still lets the stair show (only low walls cover)', async ({ page }) => {
  const file = JB();
  file.walls.forEach(w => { if (w.id === 'wall-717') delete w.pony; });
  expect(await sheet(page, file)).toBeGreaterThan(0);
});
