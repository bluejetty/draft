// THE ROOF VENTS ON THE CONSTRUCTION LAYOUT ROOF PLAN (jb, 13 Dec 2026).
//
// "the 1ft vents aren't showing on the construction plan". MODEL's ROOF plan
// paints each vent in drawing.roofVents as a plain 1'-0" square (model/34);
// the LAYOUT ROOF PLAN sheet now prints the same squares (layout-plan
// drawRoofPlan, roof-vents.js corners), and only on the roof sheet.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TIMBER = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));

test('the ROOF PLAN sheet prints the 1\'-0" roof vents MODEL shows, and no other sheet does', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const got = await page.evaluate(saved => {
    const G = window.DraftGeometry2D, RV = window.DraftRoofVents;
    // Vents along every ridge of the roof level, laid by the tool's own rules.
    const vents = [];
    saved.roofs.filter(r => r.levelId === 7 && (r.points || []).length >= 3).forEach(roof => {
      const kind = i => (roof.edges?.[i] === 'joint' ? 'joint' : roof.edges?.[i] === 'gable' ? 'gable' : 'eave');
      RV.ridgesOf(roof, G.roofSkeleton(roof), kind).forEach(ridge => {
        RV.layout(ridge, { outline: roof.points }).forEach(v => vents.push({
          id: `rv${vents.length}`, levelId: 7, point: v.point, rot: v.rot }));
      });
    });
    const paint = (drawing, levelId) => {
      const canvas = document.createElement('canvas');
      canvas.width = 900; canvas.height = 700;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 900, 700);
      const xs = drawing.roofs.flatMap(r => r.points.map(p => p.x)), zs = drawing.roofs.flatMap(r => r.points.map(p => p.z));
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
      const toS = p => ({ x: 450 + (p.x - cx) * 12, y: 350 + (p.z - cz) * 12 });
      window.DraftLayoutPlan.drawPlan(ctx, toS, drawing, levelId, { levelMarks: false, inkScale: 1 });
      // Each vent's outline: dark ink at the middle of each side.
      const dark = vents.map(v => RV.corners(v).every((p, i, ring) => {
        const q = ring[(i + 1) % 4], m = toS({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 });
        const d = ctx.getImageData(Math.round(m.x) - 1, Math.round(m.y) - 1, 3, 3).data;
        let min = 255;
        for (let k = 0; k < d.length; k += 4) min = Math.min(min, d[k], d[k + 1], d[k + 2]);
        return min < 120;
      })).filter(Boolean).length;
      return { dark, data: ctx.getImageData(0, 0, 900, 700).data, url: canvas.toDataURL('image/png') };
    };
    const without = paint(saved, 7);
    const withVents = { ...saved, roofVents: vents };
    const on = paint(withVents, 7);
    let changed = 0;
    for (let i = 0; i < on.data.length; i += 4) if (on.data[i] !== without.data[i]) changed += 1;
    // The MAIN FL sheet of the same file stays as it was.
    const a = paint(saved, 3).data, b = paint(withVents, 3).data;
    let mainChanged = 0;
    for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i]) mainChanged += 1;
    return { vents: vents.length, dark: on.dark, darkWithout: without.dark, changed, mainChanged,
      before: without.url, after: on.url };
  }, TIMBER());
  expect(got.vents, 'TIMBER has ridges that take vents').toBeGreaterThanOrEqual(4);
  expect(got.dark, 'every vent prints its square').toBe(got.vents);
  expect(got.changed, 'the vents change the sheet').toBeGreaterThan(got.vents * 20);
  expect(got.mainChanged, 'and only the roof sheet').toBe(0);
  if (process.env.VENT_PICTURE) {
    fs.writeFileSync(`${process.env.VENT_PICTURE}-before.png`, Buffer.from(got.before.split(',')[1], 'base64'));
    fs.writeFileSync(`${process.env.VENT_PICTURE}-after.png`, Buffer.from(got.after.split(',')[1], 'base64'));
  }
  expect(errors).toEqual([]);
});
