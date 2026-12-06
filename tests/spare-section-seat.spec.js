// ONE + CUT SEAT ALWAYS READY (jb, 6 Dec 2026: "can you always add another
// +cut window when i use one so there will always be one ready for another
// cut (before details)"). TIMBERHOUSE with S1-S4 all cut had no empty
// section seat left on the LEVELS / LAYERS rail.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const timberhouse = (names) => {
  const d = JSON.parse(fs.readFileSync(
    path.join(__dirname, '..', 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));
  const [first] = d.cuts;
  d.cuts = names.map((name, i) => ({
    ...first, id: i + 1, name,
    startPt: { ...first.startPt, x: first.startPt.x + i * 4 },
    endPt: { ...first.endPt, x: first.endPt.x + i * 4 },
  }));
  return d;
};

test.use({ viewport: { width: 1280, height: 720 } });

// THE SEATS LESS THE ELECTRIC AND STAIR CARDS, which sit between the
// sections and DETAILS since 6 Dec 2026: the spare still comes straight after
// the last section.
const seatOrder = page => page.evaluate(() =>
  [...document.querySelectorAll('#view-rail .seat')].map(s => s.dataset.seat)
    .filter(id => !/:e-power$|^stair:/.test(id)));

test('with every section cut, one spare + CUT seat waits before DETAILS', async ({ page }) => {
  await h.openEditor(page, { drawing: timberhouse(['S1', 'S2', 'S3', 'S4']),
    url: '/MODEL.html?left=1&right=1&level=3' });
  const spare = page.locator('.seat[data-seat="S5"]');
  await expect(spare).toContainText('+ CUT');
  await expect(spare).toContainText('S5');
  const order = await seatOrder(page);
  expect(order.slice(-3)).toEqual(['S4', 'S5', 'DETAILS']);
  // The spare is a seat only: the drawing still holds four cuts.
  expect(await page.evaluate(() => cuts().length)).toBe(4);
});

test('using the spare seat lays out the next spare', async ({ page }) => {
  await h.openEditor(page, { drawing: timberhouse(['S1', 'S2']),
    url: '/MODEL.html?left=1&right=1&level=3' });
  let order = await seatOrder(page);
  expect(order.slice(-3)).toEqual(['S2', 'S3', 'DETAILS']);
  // A third cut, as + CUT makes it, and the rail grows a fresh S4 spare.
  await page.evaluate(() => {
    drawing.cuts.push({ ...drawing.cuts[0], id: 3, name: freeSectionNames(1)[0] });
    markDirty();
    buildChrome();
    paint();
  });
  await expect(page.locator('.seat[data-seat="S4"]')).toContainText('+ CUT');
  order = await seatOrder(page);
  expect(order.slice(-3)).toEqual(['S3', 'S4', 'DETAILS']);
});

test('no cuts keeps the two ready chairs', async ({ page }) => {
  await h.openEditor(page, { drawing: timberhouse([]),
    url: '/MODEL.html?left=1&right=1&level=3' });
  const order = await seatOrder(page);
  expect(order.slice(-3)).toEqual(['S1', 'S2', 'DETAILS']);
});
