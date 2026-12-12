// THE PLATE OVER A DOOR'S RETURN IS SEEN BEYOND (jb, 12 Dec 2026, TIMBER S3
// at the side door, his markup: "the 'sill plate' is showing dark, but should
// be in the background (white with outline like the line below) and can we
// darken the 'background line' just a bit more").
//
// The side door runs down into the lined foundation wall. The cut is through
// the opening, so the 1 1/2" strip between the concrete's top and where the
// floor bears, over the return, is the plate beside the opening past the cut:
// white with a thin outline, not the crossing's grey cut fill.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-s2-stair-heads.draft'), 'utf8'));

test('S3: the plate over the side door return is drawn white, not cut', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: JB(), url: '/MODEL.html?left=0&right=0&level=3&view=cut:4', webgl: false });
  // DAY skin, where the face is white (jb's screenshot).
  await page.getByText('DAY', { exact: true }).first().click();
  await page.waitForTimeout(200);
  const out = await page.evaluate(() => {
    const c = document.querySelector('#plan');
    const plates = JSON.parse(c.getAttribute('data-section-plates-beyond') || '[]');
    return { plates };
  });
  expect(out.plates.length).toBe(1);
  const p = out.plates[0];
  expect(p.hi - p.lo).toBeCloseTo(1.5 / 12, 3);
  expect(p.u1 - p.u0).toBeGreaterThan(0.3);
  // The middle of the strip on the canvas: the face white, not the grey cut fill.
  const px = await page.evaluate((r) => {
    const c = document.querySelector('#plan');
    const ctx = c.getContext('2d');
    const k = ctx.getTransform().a || 1;
    return Array.from(ctx.getImageData(Math.round((r[0] + r[2] / 2) * k), Math.round((r[1] + r[3] / 2) * k), 1, 1).data);
  }, p.px);
  expect(Math.min(px[0], px[1], px[2])).toBeGreaterThan(230);
  expect(errors).toEqual([]);
});
