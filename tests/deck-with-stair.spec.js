// DECK WITH STAIR (jb, 8 Dec 2026): "can we have a scroll over for STAIR, and
// in there have a DECK with STAIR and conc pad at bottom with the rails
// already drawn (if its more that 2ft height to floor level from grade) and
// then the user can place it easily and manipulate the location and size" --
// "how about 4ftx4ft" -- "deck stair i think" -- "put in a beam and 2 columns
// with elephant foot or pile if more than 6ft height from grade to deck
// surface". model/26-deck-stairs.js, the end of it.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const wall = (id, a, b, levelId, view) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8 });
const ring = (prefix, levelId, view) => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => wall(`${prefix}-${i}`, a, c[(i + 1) % 4], levelId, view));
};
const HOUSE = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
// `upper`: a 2ND FL too, the deck going on it (well over 6 ft above grade).
const fixture = upper => ({
  version: 1,
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true },
    { id: 7, name: 'ROOF', elev: 18, visible: true },
    ...(upper ? [{ id: 5, name: '2ND FL', elev: 9, visible: true }] : []),
    { id: 3, name: 'MAIN FL', elev: 0, visible: true },
    { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: upper ? 2 : 2,
  walls: [...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation'), ...(upper ? ring('u', 5, 'plan') : [])],
  lines: [], outlines: [], groups: [], roofs: [], fenestrations: [], dimensions: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [{ id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521, points: HOUSE },
    ...(upper ? [{ id: 'house2', levelId: 5, view: 'floor', structure: 'floor', thickness: 1.0521, points: HOUSE }] : [])],
});

async function open(page, file, level = 3) {
  await page.setViewportSize({ width: 1500, height: 900 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async file => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(file)], 'drawing.json', { type: 'application/json' }), 'model-drawing');
  }, file);
  await page.goto(`/MODEL.html?left=1&lpane=build&level=${level}&view=floor`);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.evaluate(() => { view.cx = 2; view.cz = -10; view.scale = 22; paint(); });
}
const SHOTS = process.env.DECK_PRESET_SHOTS || null;
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null);
const pieces = page => page.evaluate(() => ({
  floors: drawing.floors.filter(f => !String(f.id).startsWith('house')),
  stairs: drawing.deckStairs || [],
  railings: drawing.railings || [],
  beams: drawing.beams || [],
  columns: drawing.columns || [],
}));

test('hovering DECK STAIR shows DECK STAIR / DECK WITH STAIR; a plain press is the plain tool', async ({ page }) => {
  await open(page, fixture(false));
  const pop = page.locator('#deckstair-pop');
  await expect(pop).toBeHidden();
  await page.locator('[data-tool-key="deckstair"]').hover();
  await expect(pop).toBeVisible();
  await expect(pop.locator('[data-deckstair-pop-choice]')).toHaveText(['DECK STAIR', 'DECK WITH STAIR', 'BALCONY', 'CANTILEVER BALCONY']);
  await shot(page, '0-pop-up');
  await page.locator('[data-tool-key="deckstair"]').click();
  await expect(pop).toBeHidden();
  expect(await page.evaluate(() => [activeTool, window.ModelDeckStairs.presetArmed()])).toEqual(['deckstair', false]);
});

test('DECK WITH STAIR, low deck: one click puts a 4x4 deck on the wall face, its stair off the far edge, rails over 2 ft, a beam and 2 posts on elephant feet; one UNDO', async ({ page }) => {
  await open(page, fixture(false));
  await page.locator('[data-tool-key="deckstair"]').hover();
  await page.locator('[data-deckstair-pop-choice="deck"]').click();
  expect(await page.evaluate(() => [activeTool, window.ModelDeckStairs.presetArmed()])).toEqual(['deckstair', true]);
  const f = await h.planFrame(page);
  await page.mouse.move(...f.at(2.5, -9));
  await page.mouse.move(...f.at(2.5, -10), { steps: 3 });
  await expect(page.locator('#plan')).toHaveAttribute('data-deck-preset-ghost', 'front');
  await shot(page, '1-ghost');
  await page.mouse.click(...f.at(2.5, -10));
  const got = await pieces(page);
  expect(got.floors).toHaveLength(1);
  const deck = got.floors[0];
  expect(deck.deck).toBe(true);
  const xs = deck.points.map(p => p.x), zs = deck.points.map(p => p.z);
  // Against the wall's outside face (the wall line, refLine LEFT on this
  // ring), 4 ft out and 4 ft along, centred on the click.
  expect(Math.min(...xs)).toBeCloseTo(0, 3);
  expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(4, 3);
  expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(4, 3);
  expect((Math.max(...zs) + Math.min(...zs)) / 2).toBeCloseTo(-10, 3);
  // The stair off the far edge, running out.
  expect(got.stairs).toHaveLength(1);
  expect(got.stairs[0].deckId).toBe(deck.id);
  expect(got.stairs[0].start.x).toBeCloseTo(Math.max(...xs), 3);
  expect(got.stairs[0].dir.x).toBeCloseTo(1, 6);
  // MAIN FL deck top is 2'-2" above grade here (over 2 ft): a guard each
  // side of the deck, house face to far corner, and one down each side of
  // the stair; none across the stair's top.
  expect(got.railings).toHaveLength(4);
  const across = got.railings.filter(r => Math.abs(r.start.x - r.end.x) < 1e-6);
  expect(across).toHaveLength(0);
  // A beam across, 1 ft in from the far edge, and two posts on it.
  expect(got.beams).toHaveLength(1);
  expect(got.beams[0].start.x).toBeCloseTo(Math.max(...xs) - 1, 3);
  expect(got.beams[0].view).toBe('foundation');
  expect(got.columns).toHaveLength(2);
  got.columns.forEach(c => { expect(c.footing).toBe('efoot'); expect(c.view).toBe('foundation'); expect(c.point.x).toBeCloseTo(Math.max(...xs) - 1, 3); });
  // Picked, so the edges push at once.
  expect(await page.evaluate(() => [activeTool, selection.map(e => e.type)])).toEqual(['select', ['floor']]);
  await shot(page, '2-placed-low');
  // One UNDO takes the lot.
  await page.evaluate(() => undoOnce());
  const after = await pieces(page);
  expect([after.floors.length, after.stairs.length, after.railings.length, after.beams.length, after.columns.length]).toEqual([0, 0, 0, 0, 0]);
});

test('DECK WITH STAIR, high deck: rails on the open sides and down the stair; over 6 ft the posts are on piles; TAB turns the stair', async ({ page }) => {
  await open(page, fixture(true), 5);
  await page.evaluate(() => window.ModelDeckStairs.armPreset());
  const f = await h.planFrame(page);
  await page.mouse.move(...f.at(2.5, -10), { steps: 3 });
  await page.keyboard.press('Tab');
  await expect(page.locator('#plan')).toHaveAttribute('data-deck-preset-ghost', 'right');
  await page.mouse.click(...f.at(2.5, -10));
  const got = await pieces(page);
  expect(got.stairs).toHaveLength(1);
  // Off a side edge: running along the wall.
  expect(Math.abs(got.stairs[0].dir.z)).toBeCloseTo(1, 6);
  // Guards: the far edge, the other side, and the two down the stair.
  expect(got.railings.length).toBeGreaterThanOrEqual(4);
  got.railings.forEach(r => expect(r.kind).toBe('guard'));
  // Posts on FOUNDATION, down to the ground, on piles.
  expect(got.columns).toHaveLength(2);
  got.columns.forEach(c => { expect(c.footing).toBe('pile10'); expect([c.levelId, c.view]).toEqual([1, 'foundation']); });
  // The beam where a beam under the 2ND FL layout files: MAIN FL's walls plan.
  expect([got.beams[0].levelId, got.beams[0].view]).toEqual([3, 'plan']);
  expect(await page.evaluate(() => stripNotice)).toContain('PILES');
  await shot(page, '3-placed-high');
});
