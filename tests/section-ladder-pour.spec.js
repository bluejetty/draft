// A PT LADDER IS CAST INTO THE TOP OF THE WALL (jb, 28 Dec 2026, TIMBER S2:
// "almost worked perfect but there is a little blank spot that should fill in
// with concrete"). FND ATTACHMENT on LADDER drew the two members with the
// pour stopping 1 1/2" under their tops, a white slot between them. The pour
// comes up between them to the top; on a SILL PLATE it still stops under it.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = (extra) => Object.assign(JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-jb-timber-s2-stair-heads.draft'), 'utf8')), extra);

const open = async (page, extra) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: JB(extra), url: '/MODEL.html?left=0&right=0&level=3&view=cut:2', webgl: false });
  await page.getByText('DAY', { exact: true }).first().click();
  await page.waitForTimeout(200);
};
const ladders = page => page.evaluate(() =>
  JSON.parse(document.querySelector('#plan').getAttribute('data-section-ladders') || '[]'));
// The darkest and lightest grey in a canvas box, inset off its own lines.
const greys = (page, r) => page.evaluate((r) => {
  const ctx = document.querySelector('#plan').getContext('2d');
  const k = ctx.getTransform().a || 1;
  const d = ctx.getImageData(Math.round(r[0] * k), Math.round(r[1] * k),
    Math.max(1, Math.round(r[2] * k)), Math.max(1, Math.round(r[3] * k))).data;
  const g = [];
  for (let i = 0; i < d.length; i += 4) g.push((d[i] + d[i + 1] + d[i + 2]) / 3);
  return { min: Math.min(...g), max: Math.max(...g) };
}, r);

test('the pour comes up between a ladder\'s two members, no white slot', async ({ page }) => {
  await open(page, { foundationAttachment: 'ladder', foundationLadderIn: 3.5 });
  const first = await ladders(page);
  expect(first.length).toBeGreaterThan(0);
  // Wheel in on it until the band is several pixels deep.
  const box = await page.locator('#plan').boundingBox();
  let l = first[0];
  for (let i = 0; i < 40 && l.px[3] < 16; i++) {
    await page.mouse.move(box.x + l.px[0] + l.px[2] / 2, box.y + l.px[1] + l.px[3] / 2);
    await page.mouse.wheel(0, -240);
    await page.waitForTimeout(60);
    l = (await ladders(page)).find(q => q.id === first[0].id);
  }
  expect(l.px[3]).toBeGreaterThan(12);
  const [x, y, w, d] = l.px;
  const band = await greys(page, [x + 3, y + 3, w - 6, d - 5]);
  const under = await greys(page, [x + 3, y + d + 3, w - 6, d - 5]);
  expect(band.max, 'concrete right across, nothing white').toBeLessThan(200);
  // One pour: no line across it where a sill plate would have sat.
  const seam = await greys(page, [x + 3, y + d - 2, w - 6, 4]);
  expect(seam.min, 'no line across the pour').toBeGreaterThan(Math.min(band.min, under.min) - 12);
});

test('a sill plate draws no ladder', async ({ page }) => {
  await open(page, { foundationAttachment: 'sill' });
  expect(await ladders(page)).toEqual([]);
});
