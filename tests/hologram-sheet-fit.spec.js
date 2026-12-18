// THE HOLOGRAM SHEET IN THE DRAFTING AREA (jb, 18 Dec 2026): "can we have a
// 'scroll down' on the right side so i can scroll down the hologram list" and
// "can it open so the top of the hologram sheet is close to the top of the
// page, but not covering the rows of buttons (only the drafting area)". On a
// short window the sheet opened part way down and ran off the bottom.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const { buildDrawing } = require('../proto/suite-planner-fixture.js');

// Twelve suite holograms, so the list is longer than a short window.
const many = () => {
  const d = buildDrawing();
  const one = d.holograms[0];
  d.holograms = Array.from({ length: 12 }, (_, i) => ({ ...one, id: `hs-${i}`, name: `TYPE ${i % 4}`, x: 10 + 30 * (i % 3) }));
  return d;
};

test('the hologram sheet stands in the drafting area, under the top strip, and its list scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 600 });
  await h.openEditor(page, { drawing: many(), url: '/MODEL.html?level=3&right=1&pane=levels&lpane=drafting&left=1', webgl: false });
  await page.evaluate(() => document.querySelector('[data-underlay-pop-hologram]').click());
  await expect(page.locator('#hologram-ask')).toBeVisible();
  const m = await page.evaluate(() => {
    const r = el => el.getBoundingClientRect();
    const list = document.querySelector('#hologram-ask [data-hologram-list]');
    return {
      strip: r(document.getElementById('strip')).bottom, house: r(document.getElementById('house-strip')).top,
      leftRail: r(document.getElementById('left-rail')).right, rightRail: r(document.getElementById('right-rail')).left,
      chip: r(document.getElementById('strip-3d')).right,
      card: (({ top, bottom, left, right }) => ({ top, bottom, left, right }))(r(document.querySelector('#hologram-ask .promote-card'))),
      close: r(document.getElementById('hologram-ask-close')).bottom,
      scroll: list.scrollHeight - list.clientHeight, overflow: getComputedStyle(list).overflowY,
    };
  });
  expect(m.card.top).toBeGreaterThanOrEqual(m.strip);
  expect(m.card.top - m.strip).toBeLessThan(20);               // near the top
  expect(m.card.bottom).toBeLessThanOrEqual(m.house);           // over the house strip
  expect(m.close).toBeLessThanOrEqual(m.house);                 // CLOSE on screen
  expect(m.card.left).toBeGreaterThanOrEqual(Math.max(m.leftRail, m.chip));
  expect(m.card.right).toBeLessThanOrEqual(m.rightRail);
  expect(m.scroll).toBeGreaterThan(0);                          // more list than room ...
  expect(m.overflow).toBe('auto');                              // ... and it scrolls
  // Closed, the card's overlay goes back to the whole window for the others.
  await page.locator('#hologram-ask-close').click();
  expect(await page.evaluate(() => { const u = document.getElementById('underlay-ask'); return [u.classList.contains('hologram-sheet'), u.style.top]; })).toEqual([false, '']);
});
