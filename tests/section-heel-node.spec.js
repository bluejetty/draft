// THE TOP OF THE ROOF HEEL IS A SNAP NODE ON A SECTION.
//
// jb, 12 Dec 2026, on S2 zoomed in at the eave: "i drew a line in for where
// the heel should be measured from the top of the wall to the underside of
// roof sheating. can we place a 'node' at the location where the lines
// intersect (where the upper roof heel measurement should be so i can
// dimension it easily)".
//
// THE SNAP READS THE PAINTER'S INK (elev-snap.js), and nothing is drawn
// through that point: the heel's outer face stops at the top chord's
// underside, and the roof line runs on past the wall face to the fascia. So
// the painter hands the point out (`opts.snapNodes`): the wall's outside face
// carried up plumb, where it meets the roof surface -- the top of the top
// chord, i.e. the underside of the sheathing.
//
// WHAT IS CHECKED: each eave the cut crosses gives one node, above the plate
// by the heel; a hand a hair off it with DIMENSION up lights the node ring
// ON it.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-jb-raised-heel-gable.draft'), 'utf8'));
const URL = '/MODEL.html?theme=rough&mode=day&lpane=drafting&left=1&view=cut%3A2';

async function openS2(page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async ({ bucket, saved }) => {
    const f = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(f, bucket);
  }, { bucket: h.STORAGE_BUCKET, saved: HOUSE });
  await page.goto(URL);
  await expect(page.locator('#readout')).toContainText('section S2', { timeout: 10000 });
  await page.waitForFunction(() => !!window.__elevFrame);
  await page.waitForTimeout(300);
}
const state = page => page.evaluate(() => {
  const f = elevFrame;
  const c = document.getElementById('plan');
  const r = c.getBoundingClientRect();
  return { frame: { x0: f.x0, y0: f.y0, pxPerFt: f.pxPerFt, uMin: f.uMin, yTop: f.yTop, left: r.left, top: r.top },
    heels: JSON.parse(c.getAttribute('data-section-heel-nodes') || '[]'),
    nodes: (elevInk && elevInk.nodes) || [] };
});
const toClient = (f, p) => ({ x: f.left + f.x0 + (p.u - f.uMin) * f.pxPerFt,
  y: f.top + f.y0 + (f.yTop - p.e) * f.pxPerFt });
const snapNow = page => page.evaluate(() => {
  const raw = document.getElementById('plan').dataset.elevSnap;
  return raw ? JSON.parse(raw) : null;
});

test('each eave the section cuts has a node at the heel top, and DIMENSION catches it', async ({ page }) => {
  await openS2(page);
  let st = await state(page);
  expect(st.heels.length, 'both eaves give a heel node').toBe(2);
  st.heels.forEach(n => {
    // At least the 5 1/2" heel over the plate, and not a storey.
    expect(n.e - n.plate, 'the node is a heel above the plate').toBeGreaterThan(5.4 / 12);
    expect(n.e - n.plate).toBeLessThan(4);
  });
  expect(st.nodes.length, 'the snap is handed them').toBe(st.heels.length);

  // IN, about the left heel, the way he looks at it.
  const heel = st.heels.slice().sort((a, b) => a.u - b.u)[0];
  const c0 = toClient(st.frame, heel);
  await page.mouse.move(c0.x, c0.y);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(350);
  st = await state(page);
  const again = st.heels.find(n => Math.abs(n.u - heel.u) < 1e-3);
  expect(again, 'the node is still there zoomed in').toBeTruthy();

  await h.armFromRail(page, 'dimension');
  const c = toClient(st.frame, again);
  await page.mouse.move(c.x + 3, c.y + 2);
  await expect.poll(() => snapNow(page), { message: 'the ring lights beside the heel top' }).not.toBeNull();
  const lit = await snapNow(page);
  expect(lit.kind).toBe('node');
  expect(lit.at[0]).toBeCloseTo(again.u, 3);
  expect(lit.at[1]).toBeCloseTo(again.e, 3);
});
