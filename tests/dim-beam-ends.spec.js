// A BEAM'S ENDS CATCH THE DIMENSION, AND HOLD IT (jb, 21 Dec 2026: "can we
// make the end of the beam a snap node for dims"). On 2 2ND FL LAYOUT the
// MAIN FL beam it stands on is drawn; a DIMENSION point pressed near either
// end of it lands on the end (model/07 beamDimEnds) and holds it (ref kind
// 'beam', end 'start' / 'end'), so the dimension follows the beam.
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const h = require('./helpers');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-movie-2storey-garage.draft');
const FILE = () => {
  const d = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  // A beam out in the room, five feet clear of every wall, so nothing else
  // is near its ends to catch the press.
  d.beams.push({ id: 99, start: { x: -26, y: 0, z: 8 }, end: { x: -16, y: 0, z: 8 },
    levelId: 3, view: 'floor', mode: 'flush', layer: 'S-BEAM' });
  return d;
};

async function dim(page, at, a, b, stand) {
  await page.evaluate(() => document.activeElement?.blur?.());
  const key = page.locator('[data-tool-key="dimension"]');
  if (await key.getAttribute('aria-pressed') !== 'true') await page.keyboard.press('d');
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  for (const pt of [a, b]) {
    await page.mouse.move(...at(...pt));
    await page.waitForTimeout(60);
    await page.mouse.click(...at(...pt));
    await page.waitForTimeout(60);
  }
  await page.keyboard.press('Enter');
  await page.mouse.click(...at(...stand));
  await page.waitForTimeout(60);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
}

test('2ND FL LAYOUT: a dimension pressed near the beam ends lands on them and holds them', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: FILE(), url: '/MODEL.html?right=1&level=5&view=floor', webgl: false });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  const f = await h.planFrame(page);
  // Each end pressed an inch and a bit off, up and to the left.
  await dim(page, f.at, [-26.1, 7.9], [-16.1, 7.9], [-21, 4]);
  const dims = await page.evaluate(() => drawing.dimensions.filter(d => d.layer === 'A-DIMS-HAND')
    .map(d => ({ xs: [d.start.x, d.end.x].sort((m, n) => m - n), zs: [d.start.z, d.end.z],
      refs: [d.startRef, d.endRef].map(r => (r?.kind ? `${r.kind}:${r.id}:${r.end}` : null)).sort() })));
  expect(dims.length, JSON.stringify(dims)).toBe(1);
  expect(dims[0].xs).toEqual([-26, -16]);
  expect(dims[0].refs).toEqual(['beam:99:end', 'beam:99:start']);
  // The beam's end pulled in two feet: the dimension follows, 8'-0".
  await page.evaluate(() => {
    const b = drawing.beams.find(x => x.id === 99);
    b.end.x = -18;
    followDimLinks();
  });
  const xs = await page.evaluate(() => drawing.dimensions.filter(d => d.layer === 'A-DIMS-HAND')
    .map(d => [d.start.x, d.end.x].sort((m, n) => m - n))[0]);
  expect(xs).toEqual([-26, -18]);
});
