// A RAISED TRAY'S SIDES READ AS FRAMING ON A SECTION.
//
// jb, 14 Dec 2026, on the TIMBER 10 SECTIONS sheet: "tray ceiling on section
// looks good except on the edges the 2x4 or 2x6 width gap on the sides should
// match the top gap.. so it will look like framing (kindof for illustrative
// purposes)". The lid had two lines (the bottom chord's 3 1/2" band) but each
// plumb side was one line: the chord's upper line stepped up at the very same
// spot as the ceiling. Now the upper line steps the chord width further out,
// so the band turns down each side the same width as the top.
//
// WHAT IS CHECKED: S2 through a 12" raised tray on TIMBER; each of the two
// sides has its outer face 3 1/2" outside the inner one, away from the tray.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-jb-raised-heel-gable.draft'), 'utf8'));
const URL = '/MODEL.html?theme=rough&mode=day&lpane=drafting&left=1&view=cut%3A2';

const withTray = () => {
  const d = JSON.parse(JSON.stringify(HOUSE));
  const roofAt = d.levels.findIndex(l => Number(l.id) === 7);
  d.levels.splice(roofAt + 1, 0, { id: 6, name: 'CEILING', elev: d.levels[roofAt].elev, visible: true });
  const sq = (x0, z0, x1, z1) => [{ x: x0, y: 0, z: z0 }, { x: x1, y: 0, z: z0 }, { x: x1, y: 0, z: z1 }, { x: x0, y: 0, z: z1 }];
  d.shapes = (d.shapes || []).concat([{ id: 'tray', levelId: 6, points: sq(-8, -15, 0, -5), layer: 'SHAPE',
    ceiling: { kind: 'tray', edges: 'raise', riseIn: 12 } }]);
  return d;
};

test('S2 through a raised tray: each side is a band as wide as the lid band', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: withTray(), url: URL });
  await expect(page.locator('#readout')).toContainText('section S2', { timeout: 10000 });
  await page.waitForFunction(() => !!document.getElementById('plan').getAttribute('data-section-tray-sides'));
  const sides = await page.evaluate(() => JSON.parse(document.getElementById('plan').getAttribute('data-section-tray-sides')));
  expect(sides.length, 'the cut crosses both sides of the tray').toBe(2);
  const chord = 3.5 / 12;
  const [up, down] = sides.slice().sort((a, b) => b.rise - a.rise);
  expect(up.rise).toBeCloseTo(1, 3);
  expect(down.rise).toBeCloseTo(-1, 3);
  // Out from the tray: the rising side's outer face before it, the falling
  // side's after it.
  expect(up.inner - up.outer).toBeCloseTo(chord, 4);
  expect(down.outer - down.inner).toBeCloseTo(chord, 4);
  expect(down.inner - up.inner, 'the tray is 10 ft across the cut').toBeCloseTo(10, 2);
});
