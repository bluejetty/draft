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
  // What grey is left is the two 1 ft porch stubs (13 Dec 2026), not a wall.
  expect(got.off, 'switched OFF they are left off the sheet').toBeLessThan(got.on / 2);
  if (process.env.GABLE_PICTURE) fs.writeFileSync(process.env.GABLE_PICTURE, Buffer.from(got.url.split(',')[1], 'base64'));
  expect(errors).toEqual([]);
});

// jb, 13 Dec 2026: "can we show the 2 1ft wide columns as grey as well, and
// for the 'gable wall' can we 'blend the corners so they don't croos /overlag
// like that". TIMBER's porch (roof-633) with the two 1 ft wall stubs that
// carry the front columns: the stubs fill grey, and where two grey pieces
// meet the corner is one even grey with no outline running through it.
test('the ROOF PLAN sheet fills the 1 ft porch stubs grey and blends gable corners into one outline', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const saved = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timberhouse-5dec.draft'), 'utf8'));
  const got = await page.evaluate(saved => {
    const W = 900, H = 900, x0 = -47, z0 = -22, s = 50;
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    const toS = p => ({ x: (p.x - x0) * s, y: (p.z - z0) * s });
    window.DraftLayoutPlan.drawPlan(ctx, toS, saved, 7, { levelMarks: false, inkScale: 1 });
    const px = (x, z) => { const q = toS({ x, z }); return Array.from(ctx.getImageData(Math.round(q.x), Math.round(q.y), 1, 1).data.slice(0, 3)); };
    return {
      band: px(-44.77, -12),            // the porch's left gable wall, mid run
      stubTop: px(-40.5, -19),          // wall-80, the 1 ft stub at the back
      stubFront: px(-40.5, -7),         // wall-69, the 1 ft stub at the front
      cornerIn: px(-44.9, -19.4),       // inside the corner where two bands overlap
      seamA: px(-44.54, -19.3),         // where the side band's inner line crossed
      seamB: px(-44.8, -19.04),         // where the back band's inner line crossed
    };
  }, saved);
  const isBand = rgb => rgb.every((v, i) => Math.abs(v - got.band[i]) <= 3);
  expect(got.band[0], 'the band is grey').toBeGreaterThan(150);
  expect(got.band[0]).toBeLessThan(200);
  expect(isBand(got.stubTop), `back stub grey, got ${got.stubTop}`).toBe(true);
  expect(isBand(got.stubFront), `front stub grey, got ${got.stubFront}`).toBe(true);
  expect(isBand(got.cornerIn), `corner overlap the same grey, got ${got.cornerIn}`).toBe(true);
  expect(isBand(got.seamA), `no line crosses the corner, got ${got.seamA}`).toBe(true);
  expect(isBand(got.seamB), `no line crosses the corner, got ${got.seamB}`).toBe(true);
  expect(errors).toEqual([]);
});
