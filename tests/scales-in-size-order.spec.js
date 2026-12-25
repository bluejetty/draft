// THE SCALE LISTS RUN BY SIZE, largest drawing first (jb, 24 Dec 2026: "can we
// resort them according to size so biggest on one end and littlest on the
// other end"). They ran 1/16" up to 1", then 1" = 10' down to 1" = 500'.
const { test, expect } = require('@playwright/test');

const ORDER = ['1" = 1\'-0"', '3/4" = 1\'-0"', '1/2" = 1\'-0"', '3/8" = 1\'-0"', '1/4" = 1\'-0"', '3/16" = 1\'-0"',
  '1/8" = 1\'-0"', '1" = 10\'', '3/32" = 1\'-0"', '1/16" = 1\'-0"', '1" = 20\'', '1" = 30\'', '1" = 40\'', '1" = 50\'',
  '1" = 60\'', '1" = 80\'', '1" = 100\'', '1" = 200\'', '1" = 300\'', '1" = 400\'', '1" = 500\''];

async function layout(page) {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
}

test('the sheet lists its scales biggest to smallest, 1/4" still the one it starts on', async ({ page }) => {
  await layout(page);
  const buttons = page.locator('[data-scale-list] button');
  expect((await buttons.allTextContents()).map(t => t.trim())).toEqual(ORDER);
  expect(await page.evaluate(() => SCALES[WORKING_SCALE_IDX].label)).toBe('1/4" = 1\'-0"');
});

test('a saved profile keeps its scale, whichever way it was written', async ({ page }) => {
  await layout(page);
  const read = await page.evaluate(() => {
    const of = layout => SCALES[__layoutPage._profileStatePatch({ content: { layout } }).activeScale]?.label;
    return [of({ activeScale: 4, activeScalePif: 1 / 8 }), of({ activeScale: 4 }), of({ activeScale: 0 })];
  });
  expect(read).toEqual(['1/8" = 1\'-0"', '1/4" = 1\'-0"', '1/16" = 1\'-0"']);
});

test('a plan too long for the scale picked steps down past 1/16" until it fits', async ({ page }) => {
  await layout(page);
  const got = await page.evaluate(() => {
    const p = __layoutPage;
    const at = (wFt, pif) => {
      p.state.activeScale = SCALES.findIndex(s => s.pif === pif);
      p._viewFootprintFt = () => ({ wFt, hFt: 30 });
      p._composeRegionIn = () => ({ w: 14.75, h: 9 });
      return scaleLabelOf(p._placementPif(3));
    };
    return [at(40, 1 / 4), at(120, 1 / 4), at(150, 1 / 4), at(382, 1 / 4), at(750, 1 / 4), at(382, 1 / 10)];
  });
  // 120' and 150' take an architect's scale; 1" = 10' is never dealt on that walk.
  expect(got).toEqual(['1/4" = 1\'-0"', '3/32" = 1\'-0"', '3/32" = 1\'-0"', '1" = 30\'', '1" = 60\'', '1" = 30\'']);
});

test('the model’s SCALE box runs the same way', async ({ page }) => {
  await page.goto('/MODEL.html');
  await expect.poll(() => page.locator('[data-dim-scale] option').count()).toBeGreaterThan(10);
  // The first is the sheet's own scale, whatever that is.
  const pifs = await page.evaluate(() => [...document.querySelectorAll('[data-dim-scale] option')]
    .slice(1).map(o => Number(o.value)).filter(n => n > 0));
  expect(pifs.length).toBeGreaterThan(10);
  expect(pifs).toEqual([...pifs].sort((a, b) => b - a));
});
