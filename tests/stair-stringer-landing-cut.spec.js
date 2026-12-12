// THE STRINGER STOPS AT THE LANDING'S END (jb, 12 Dec 2026, S4 zoomed on
// the foot of a flight: "can you cut the line that overlaps the landing
// (stringer diag line)"). A flight down onto a landing ran its underside on
// past the landing's end, across the landing band's bottom corner, and left
// a small darker triangle inside the landing. The stringer now ends on the
// landing's end, where its underside line reaches it.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

test('a flight onto a landing draws no stringer past the landing end', async ({ page }) => {
  await h.openEditor(page, { url: '/MODEL.html?left=0&right=0', webgl: false });
  const out = await page.evaluate(() => {
    const SS = window.DraftStairSection, SG = window.DraftStairGeometry;
    const pts = [];
    let path = [];
    const ctx = new Proxy({}, {
      get: (t, k) => (k === 'beginPath' ? () => { path = []; }
        : k === 'moveTo' || k === 'lineTo' ? (x, y) => path.push([x, y])
          : k === 'stroke' ? () => { if (!pts.length) pts.push(...path); }
            : () => {}),
      set: () => true,
    });
    const layout = { riserIn: 7.5 };
    const flight = { u0: 0, e0: 0, risers: 6, ontoLanding: true };
    SS.drawFlight(ctx, flight, layout, u => u, e => e, {});
    const runFt = pts[3][0] - pts[0][0];  // faceU(2) - faceU(1): one tread's run
    const endU = runFt * 5 + pts[0][0] - SS.STAIR_RISER_THICK_IN / 12;
    const footE = -6 * 7.5 / 12;
    return { pts, endU, footE, faceIn: SG.STAIR_RISER_FACE_IN };
  });
  // Every point of the stringer below the landing's top (y here is the
  // elevation itself) stands on or uphill of the landing's end...
  out.pts.filter(([, y]) => y < out.footE - 1e-9)
    .forEach(([u]) => expect(u).toBeLessThanOrEqual(out.endU + 1e-9));
  // ...and its foot is the landing end, down to where the underside meets it,
  // above the landing's 8" underside.
  const foot = out.pts.filter(([u]) => Math.abs(u - out.endU) < 1e-9);
  expect(foot.length).toBe(2);
  const low = Math.min(...foot.map(p => p[1]));
  expect(low).toBeLessThan(out.footE);
  expect(low).toBeGreaterThan(out.footE - 8 / 12);
});
