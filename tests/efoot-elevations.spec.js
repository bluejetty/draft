// ELEPHANT FOOT ON ELEVATIONS AND SECTIONS (jb, 3 Dec 2026).
//
// "the ELEPHANT foot conc pad looks right on the 3D but on elevation/section
// they look like piles" ... "2" below grade just resting near grade level
// with that shape like in 3D". jb's TIMBER: the deck posts stand on elephant
// feet. Each is drawn as the precast block, its foot 2" under grade, with no
// shaft running down the sheet; a pile still runs off the sheet.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const TIMBER = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-jb-timber-efoot.draft'), 'utf8'));
const GRADE = -2.5208;   // TIMBER's grade, -2'-6 1/4"

async function open(page, view, file = TIMBER) {
  await h.openEditor(page, { drawing: file, bucket: 'model-drawing', url: '/MODEL.html?left=1', webgl: false });
  await page.goto(`/MODEL.html?left=1&level=3&view=${encodeURIComponent(view)}`);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
const attr = (page, name) => page.evaluate(n => JSON.parse(document.getElementById('plan').getAttribute(n) || 'null'), name);

test('elephant feet stop 2" under grade on every elevation and on S4', async ({ page }) => {
  for (const id of ['E1', 'E2', 'E3', 'E4']) {
    await open(page, `cut:${id}`);
    const posts = await attr(page, 'data-posts');
    expect(posts.length, id).toBeGreaterThan(0);
    posts.forEach(p => {
      expect(p.efoot, id).toBe(true);
      expect(p.lowest, id).toBeCloseTo(GRADE - 2 / 12, 2);
    });
  }
  await open(page, 'cut:5');   // S4, across both decks
  const cut = await attr(page, 'data-section-posts');
  expect(cut.length).toBe(5);
  cut.forEach(p => expect(p.lowest).toBeCloseTo(GRADE - 2 / 12, 2));
});

test('a pile under the same deck still runs down off the sheet', async ({ page }) => {
  const file = { ...TIMBER, columns: TIMBER.columns.map(c => (c.footing === 'efoot' ? { ...c, footing: 'pile10' } : c)) };
  await open(page, 'cut:E2', file);
  const posts = await attr(page, 'data-posts');
  expect(posts.length).toBeGreaterThan(0);
  posts.forEach(p => {
    expect(p.efoot).toBeUndefined();
    expect(p.lowest).toBeLessThan(GRADE - 2);
  });
});

// jb, 3 Dec 2026, TIMBER S4 with DECK SKIRT on: "the elephant foot should be
// 'behind' the deck skirt in this section". Every S4 post stands inside a
// skirt board that is nearer (the left deck's near edge, the right deck's
// board the line slices), so each is painted behind it; with the skirts off
// nothing hides them.
test('a deck skirt nearer than an elephant foot hides it on S4', async ({ page }) => {
  const skirted = { ...TIMBER, floors: TIMBER.floors.map(f => (f.deckDropIn ? { ...f, deckSkirt: true } : f)) };
  await open(page, 'cut:5', skirted);
  const posts = await attr(page, 'data-section-posts');
  expect(posts.length).toBe(5);
  posts.forEach(p => expect(p.behindSkirt).toBe(true));
  await open(page, 'cut:5');
  (await attr(page, 'data-section-posts')).forEach(p => expect(p.behindSkirt).toBeUndefined());
});
