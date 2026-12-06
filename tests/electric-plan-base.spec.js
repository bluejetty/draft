// THE ELECTRIC PLAN IS DRAWN ON ITS FLOOR (jb, 6 Dec 2026: "all the walls of
// the house and even fixtures and cabinets should show, just not most of the
// text and dimensions" -- "like how it is on those examples i sent"). The
// level's FLOOR PLAN (WALLS) set under the e-power view and on its card,
// without words or dimension strings, and not pickable.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));

const ink = page => page.evaluate(() => {
  const c = document.getElementById('plan');
  const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] < 200) n += 1;
  return n;
});

test('the ELECTRIC view draws the floor plan under it, words and dimensions left out', async ({ page }) => {
  await h.openEditor(page, { drawing: HOUSE, url: '/MODEL.html?mode=day&level=3&view=e-power', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(500);
  // DARK INK: the walls, fixtures and stairs of 1 MAIN FL (the grid is light).
  const electric = await ink(page);
  expect(electric, 'the electric plan is still blank under its symbols').toBeGreaterThan(3000);

  // NOT PICKABLE, and not counted as the electric plan's own: the picker's
  // walls are still the e-power set.
  expect(await page.evaluate(() => walls().length)).toBe(0);
  expect(await page.evaluate(() => fixtures().length)).toBe(0);

  // NO WORDS IN IT: nothing the base draws writes text.
  const words = await page.evaluate(() => {
    let n = 0;
    const real = ctx.fillText;
    ctx.fillText = function (...a) { n += 1; return real.apply(this, a); };
    try { paintElectricBase(); } finally { ctx.fillText = real; }
    return n;
  });
  expect(words, 'the electric base wrote words').toBe(0);

  // AND THE FIT FRAMES THE FLOOR, as the FLOOR PLAN's does.
  const frame = () => page.evaluate(() => Math.round(view.scale * 1000));
  const eScale = await frame();
  await h.pickModelLayer(page, 3, 'plan');
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  expect(Math.abs(await frame() - eScale) / eScale, 'the electric plan is fitted to something else')
    .toBeLessThan(0.25);
});

test('its ELECTRIC card shows the floor too', async ({ page }) => {
  await h.openEditor(page, { drawing: HOUSE, url: '/MODEL.html?mode=day&right=1&level=3', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(1500);
  const seatInk = await page.evaluate(() => {
    const c = document.querySelector('#view-rail .seat[data-seat="3:e-power"] canvas');
    const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    let n = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 8) n += 1;
    return n;
  });
  // 1,300 or so is the floor outline alone; the walls and fixtures add 4,000.
  expect(seatInk, 'the 1 MAIN FL ELECTRIC card shows no walls').toBeGreaterThan(3000);
});
