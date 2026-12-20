// DECKS ON THE SITE PLAN (jb, 20 Dec 2026): "can we show the deck lines in a
// similar way as the outdoor stairs are shown on the site plan". Every deck
// draws on SITE as its stair does: page-coloured, outlined in the stair ink,
// with the deck's light diagonal hatch (model/26 paintSiteDecks).
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const wall = (id, a, b, levelId, view) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8 });
const ring = (prefix, levelId, view) => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => wall(`${prefix}-${i}`, a, c[(i + 1) % 4], levelId, view));
};
const FILE = {
  version: 1,
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true },
    { id: 7, name: 'ROOF', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true },
    { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation')],
  lines: [], groups: [], roofs: [], fenestrations: [], dimensions: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  outlines: [
    { id: 'lot', levelId: 8, site: true, points: [P(30, 25), P(-60, 25), P(-60, -45), P(30, -45)] },
    { id: 'house-o', levelId: 3, points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] },
  ],
  floors: [
    { id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521,
      points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] },
    { id: 'deck-e', levelId: 3, view: 'floor', structure: 'floor', thickness: 10 / 12,
      points: [P(0, -16), P(8, -16), P(8, -4), P(0, -4)] },
  ],
  deckStairs: [{ id: 'deckstair-1', levelId: 3, deckId: 'deck-e', start: { x: 8, z: -10 }, dir: { x: 1, z: 0 }, widthIn: 42 }],
};

test('SITE plan: a deck is drawn like its stair, page-coloured with an inked edge and the deck hatch', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async file => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(file)], 'drawing.json', { type: 'application/json' }), 'model-drawing');
  }, FILE);
  await page.goto('/MODEL.html?left=1&level=8');
  await expect(page.locator('#plan')).toHaveAttribute('data-site-decks', '1', { timeout: 10000 });
  // DAY skin, the one jb draws on.
  await page.getByRole('button', { name: 'DAY', exact: true }).click();
  await page.evaluate(() => { view.cx = 2; view.cz = -10; view.scale = 22; paint(); });
  // Inside the deck, clear of hatch lines, the page colour; on its far edge the ink.
  const px = await page.evaluate(() => {
    const cv = document.getElementById('plan'), c = cv.getContext('2d');
    const r = cv.getBoundingClientRect(), k = cv.width / r.width;
    const at = (x, z) => { const s = toS({ x, z }); return Array.from(c.getImageData(Math.round(s.x * k), Math.round(s.y * k), 1, 1).data); };
    // One pixel row across the deck's middle, 1 ft in from each side.
    const a = toS({ x: 1, z: -10 }), b = toS({ x: 7, z: -10 });
    const row = c.getImageData(Math.round(a.x * k), Math.round(a.y * k), Math.round((b.x - a.x) * k), 1).data;
    const ink = [];
    for (let i = 0; i < row.length; i += 4) ink.push([row[i], row[i + 1], row[i + 2]]);
    const edge = [-16.1, -16.05, -16, -15.95, -15.9].map(z => at(4, z));
    return { edge, ink };
  });
  if (process.env.SITE_DECK_SHOTS) await page.screenshot({ path: `${process.env.SITE_DECK_SHOTS}/site-decks.png` });
  const dark = p => p[0] + p[1] + p[2] < 450;
  expect(px.edge.some(dark)).toBe(true);
  // Across the deck: mostly the light page, with the faint hatch lines crossing it.
  const sum = p => p[0] + p[1] + p[2];
  const light = px.ink.filter(p => sum(p) > 600).length;
  const marked = px.ink.filter(p => sum(p) < Math.max(...px.ink.map(sum)) - 30).length;
  expect(light).toBeGreaterThan(px.ink.length * 0.7);
  expect(marked).toBeGreaterThan(0);
});
