// BALCONY (jb, 25 Dec 2026): "i should do the balconies ... the ext deck i
// guess will do that hey, but with no stairs on most of them" -- "will need
// piles under those due to height" -- "or maybe they could be build as
// cantilevers ... if they are only 4 ft out , or maybe 5".
// model/26-deck-stairs.js, DECK WITH STAIR less its stair.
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

const arm = async (page, id) => {
  await page.locator('[data-tool-key="deckstair"]').hover();
  await page.locator(`[data-deckstair-pop-choice="${id}"]`).click();
};
const size = f => {
  const xs = f.points.map(p => p.x), zs = f.points.map(p => p.z);
  return [Math.max(...zs) - Math.min(...zs), Math.max(...xs) - Math.min(...xs)];   // along the wall, out from it
};
const callouts = page => page.evaluate(() => window.DraftBuildHouse.joistCalloutSeeds(drawing, 5, []).map(s => s.text));

test('BALCONY on the 2nd floor: no stair, rails round it, a beam and 2 posts on piles; TAB sizes it; one UNDO', async ({ page }) => {
  await open(page, fixture(true), 5);
  await arm(page, 'balcony');
  const f = await h.planFrame(page);
  await page.mouse.move(...f.at(2.5, -9));
  await page.mouse.move(...f.at(2.5, -10), { steps: 3 });
  await expect(page.locator('#plan')).toHaveAttribute('data-deck-preset-ghost', 'balcony');
  await page.mouse.click(...f.at(2.5, -10));
  let got = await pieces(page);
  expect(size(got.floors[0])[0]).toBeCloseTo(10, 3);
  expect(size(got.floors[0])[1]).toBeCloseTo(5, 3);
  expect(got.stairs).toHaveLength(0);
  expect(got.railings).toHaveLength(3);
  expect(got.beams).toHaveLength(1);
  expect(got.columns.map(c => [c.footing, c.levelId])).toEqual([['pile10', 1], ['pile10', 1]]);
  expect(await callouts(page)).toContain('2x10 DECK JOISTS');
  await page.keyboard.press('Control+z');
  got = await pieces(page);
  expect([got.floors, got.railings, got.beams, got.columns].map(l => l.length)).toEqual([0, 0, 0, 0]);
  // TAB: the next size, and it stays for the one after.
  await arm(page, 'balcony');
  await page.keyboard.press('Tab');
  await page.mouse.click(...f.at(2.5, -10));
  got = await pieces(page);
  expect(size(got.floors[0])[0]).toBeCloseTo(12, 3);
  expect(await page.evaluate(() => window.ModelDeckStairs.presetArmed())).toBe(false);
});

test('CANTILEVER BALCONY: rails round it and nothing under it, said on the layout, kept through a save', async ({ page }) => {
  await open(page, fixture(true), 5);
  await arm(page, 'cantilever');
  const f = await h.planFrame(page);
  await page.mouse.move(...f.at(2.5, -10), { steps: 3 });
  await page.mouse.click(...f.at(2.5, -10));
  const got = await pieces(page);
  expect(size(got.floors[0])[1]).toBeCloseTo(4, 3);
  expect(got.railings).toHaveLength(3);
  expect([got.stairs, got.beams, got.columns].map(l => l.length)).toEqual([0, 0, 0]);
  expect(await page.evaluate(() => stripNotice)).toContain('ENGINEER');
  await page.locator('#save').click();
  await h.waitForSaved(page);
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  expect(await callouts(page)).toContain('CANTILEVER JOISTS');
  expect(await callouts(page)).not.toContain('2x10 DECK JOISTS');
});
