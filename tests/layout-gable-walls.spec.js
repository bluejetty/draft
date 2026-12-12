// THE GREY GABLE WALLS ON THE CONSTRUCTION LAYOUT ROOF PLAN (jb, 12 Dec 2026).
//
// "the 'grey gable walls' aren't showing the same way on the construction
// layout can we show those grey ones". MODEL's ROOF plan paints every gable
// edge's wall as a grey 5 1/2" band (model/01 paintGableWallBands); the
// LAYOUT ROOF PLAN sheet now prints the same bands (layout-plan drawRoofPlan,
// geometry-2d roofGableWallBands). A wall switched OFF stays off the sheet.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TIMBER = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));

test('the ROOF PLAN sheet prints the grey gable wall bands MODEL shows; an OFF wall stays off', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const got = await page.evaluate(saved => {
    const G = window.DraftGeometry2D;
    const bands = saved.roofs.filter(r => r.levelId === 7).flatMap(r => G.roofGableWallBands(r));
    const paint = drawing => {
      const canvas = document.createElement('canvas');
      canvas.width = 900; canvas.height = 700;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 900, 700);
      const xs = drawing.roofs.flatMap(r => r.points.map(p => p.x)), zs = drawing.roofs.flatMap(r => r.points.map(p => p.z));
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
      const toS = p => ({ x: 450 + (p.x - cx) * 12, y: 350 + (p.z - cz) * 12 });
      window.DraftLayoutPlan.drawPlan(ctx, toS, drawing, 7, { levelMarks: false, inkScale: 1 });
      const data = ctx.getImageData(0, 0, 900, 700).data;
      // The band's grey over white paper: about rgb(170,173,177).
      let grey = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
        if (r > 150 && r < 195 && b - r > 2 && b - r < 12 && Math.abs(g - (r + b) / 2) < 4) grey += 1;
      }
      return { grey, url: canvas.toDataURL('image/png') };
    };
    const on = paint(saved);
    const off = JSON.parse(JSON.stringify(saved));
    off.roofs.forEach(r => { if (r.levelId === 7) r.edgeOpen = r.points.map(() => true); });
    return { bands: bands.length, on: on.grey, off: paint(off).grey, url: on.url };
  }, TIMBER());
  expect(got.bands, 'TIMBER has gable walls on its roofs').toBeGreaterThanOrEqual(3);
  expect(got.on, 'the bands print grey').toBeGreaterThan(500);
  expect(got.off, 'switched OFF they are left off the sheet').toBeLessThan(got.on / 10);
  if (process.env.GABLE_PICTURE) fs.writeFileSync(process.env.GABLE_PICTURE, Buffer.from(got.url.split(',')[1], 'base64'));
  expect(errors).toEqual([]);
});
