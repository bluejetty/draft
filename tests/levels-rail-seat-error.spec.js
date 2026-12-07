// ONE CARD THAT THROWS MUST NOT BLANK THE LEVELS / LAYERS RAIL (jb, 7 Dec
// 2026: "the side viewports aren't showing"). The rail paints one seat a
// frame; a throw used to leave the rest of the pass unpainted with the epoch
// marked done, so every card after it stayed blank until the next edit -- and
// that pass died on the same seat. SITE is seat 0, so a site seat that threw
// blanked the whole rail while the main view drew fine.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const empty = () => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 2,
  walls: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
});
const HOUSE = `ROUGH-DRAFTER HOUSE
NAME     RAIL TEST
TYPE     BUNGALOW
GARAGE   NONE
FRONT    S
OUTLINE  (outside face of wall, start at front right corner)
 1  W  40'-0"
 2  N  28'-0"
 3  E  40'-0"
 4  S  28'-0"
`;

// Inked pixels on each seat's picture, by its label.
const inked = page => page.evaluate(() => Object.fromEntries([...document.getElementById('view-rail').children].map(seat => {
  const c = seat.querySelector('canvas');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i]) n += 1;
  return [seat.dataset.seatKey, n];
})));

test('a card that throws is left clear and marked; every other card still draws', async ({ page }) => {
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && /LEVELS \/ LAYERS/.test(m.text())) errors.push(m.text()); });
  await h.openEditor(page, { drawing: empty(), bucket: BUCKET, url: '/MODEL.html?right=1&pane=levels' });
  const tab = page.locator('#notes-tab');
  if (await tab.getAttribute('aria-expanded') !== 'true') await tab.click();
  await page.locator('[data-pad-tab="notes"]').click();
  await page.locator('[data-notes-text]').fill(HOUSE);
  await page.locator('[data-house-text-build]').click();
  await expect(page.locator('#strip-message')).toContainText('RAIL TEST built', { timeout: 10000 });

  // The SITE seat's painter throws; every picture is wiped; one edit's worth
  // of repaint is asked for.
  await page.evaluate(() => {
    const seats = [...document.getElementById('view-rail').children];
    const site = seats.find(s => /^plan:8:/.test(s.dataset.seatKey)).querySelector('canvas');
    const real = CanvasRenderingContext2D.prototype.setTransform;
    CanvasRenderingContext2D.prototype.setTransform = function (...a) {
      if (this.canvas === site) throw new Error('site seat broke');
      return real.apply(this, a);
    };
    seats.forEach(s => { const c = s.querySelector('canvas'); c.getContext('2d').clearRect(0, 0, c.width, c.height); });
    bumpModelEpoch();
    paint();
  });

  await expect.poll(async () => {
    const n = await inked(page);
    return Object.entries(n).filter(([k, v]) => !/^plan:8:/.test(k) && v > 0).length;
  }, { timeout: 10000 }).toBeGreaterThanOrEqual(8);
  const site = page.locator('#view-rail [data-seat-key^="plan:8:"]');
  await expect(site).toHaveAttribute('data-seat-error', 'site seat broke');
  expect((await inked(page))[await site.getAttribute('data-seat-key')]).toBe(0);
  expect(errors.length, 'said once in the console').toBe(1);
});
