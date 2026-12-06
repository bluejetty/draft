// DECK FINISHES AND GLASS RAILINGS (jb, 5 Dec 2026): "allow the real estate
// agent, contractors to change the colors, and type ... a 'glass' panel
// (instead of bullusters) ... the rail color changing availble too, also
// should have ablility to change the side surfaces of a ext deck and also
// the walking surface changeable color/surface". On the card: "keep bottom
// rail top rail and posts just replace the bullasters with the glass
// panels"; the elevations show the type only.
//
// THE CLAIMS:
//   GLASS IS A RAILING'S INFILL   railings.js: no balusters, one panel per
//                                 bay, 1" off the posts, rail to rail; posts
//                                 and both rails kept; black aluminium frame
//   IT IS KEPT                    the file keeps infill / color, a deck its
//                                 surfaces (drawing-format.js)
//   OBJ / PROP                    a railing's INFILL and COLOUR, a deck's
//                                 WALKING SURFACE and DECK SIDES
//   EXT. FINISH                   DECKS area: type, colour, surfaces, saved
//   ELEVATIONS                    glass panels drawn, no balusters
//   3D                            glass sheets, rail colour, deck top boards
//                                 in the surface colour, sides in theirs
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
// The front deck (floor-109) on MAIN FL runs x 2..6, z 0..-13; its far edge is x = 6.
const GUARD = { id: 'railing-1', levelId: 3, view: 'floor', start: { x: 6, z: -0.003816 }, end: { x: 6, z: -13.003816 }, kind: 'guard', style: 'wood' };
const RAILED = { ...HOUSE, railings: [GUARD] };
const GLASSED = { ...HOUSE, railings: [{ ...GUARD, infill: 'glass' }] };

test('GLASS: no balusters, a panel in each bay between the posts, rails and posts kept', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const got = await page.evaluate(guard => {
    const R = window.DraftRailings;
    const ask = { surfaceFt: () => 0 };
    const wood = R.profile(guard, ask);
    const glass = R.profile({ ...guard, infill: 'glass' }, ask);
    const s = glass.spec;
    return {
      woodBalusters: wood.balusters.length, woodPanels: wood.panels.length, woodColour: wood.spec.color,
      balusters: glass.balusters.length, posts: glass.posts.length, wposts: wood.posts.length,
      top: glass.topRail.length, bottom: glass.bottomRail.length, colour: s.color,
      panels: glass.panels.map(p => ({ t0: p.t0, t1: p.t1, lo: p.edge[0].bottomFt, hi: p.edge[0].topFt })),
      postT: glass.posts.map(p => p.t), half: s.postIn / 24,
      picked: R.spec({ ...guard, infill: 'glass', color: '#F4F2EC' }).color,
      cleaned: R.clean({ ...guard, infill: 'glass', color: '#5A4632' }),
      cleanedOff: R.clean({ ...guard, infill: 'nonsense', color: 'red' }),
    };
  }, GUARD);
  expect(got.woodBalusters).toBeGreaterThan(20);
  expect(got.woodPanels).toBe(0);
  expect(got.woodColour).toBeNull();
  expect(got.balusters).toBe(0);
  expect(got.posts).toBe(got.wposts);
  expect(got.top).toBeGreaterThan(1);
  expect(got.bottom).toBeGreaterThan(1);
  expect(got.colour).toBe('#2b2d30');      // black aluminium unless picked
  expect(got.picked).toBe('#f4f2ec');
  // One panel per bay, each 1" off the post faces.
  expect(got.panels.length).toBe(got.postT.length - 1);
  got.panels.forEach((p, i) => {
    expect(p.t0).toBeCloseTo(got.postT[i] + got.half + 1 / 12, 4);
    expect(p.t1).toBeCloseTo(got.postT[i + 1] - got.half - 1 / 12, 4);
    expect(p.lo).toBeCloseTo(6 / 12, 4);                    // top of the bottom rail
    expect(p.hi).toBeCloseTo(42 / 12 - 1.5 / 12, 4);        // underside of the top rail
  });
  expect(got.cleaned).toMatchObject({ infill: 'glass', color: '#5a4632' });
  expect(got.cleanedOff.infill).toBeUndefined();
  expect(got.cleanedOff.color).toBeUndefined();
});

test('deck surfaces: patches keep the record rule, and the file keeps them', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const got = await page.evaluate(() => {
    const DF = window.DraftDeckFinishes;
    const deck = {};
    const plain = { top: DF.topOf(deck), side: DF.sideOf(deck) };
    const toComposite = DF.topPatch(deck, { id: 'composite' });
    Object.assign(deck, toComposite, DF.topPatch({ ...deck, ...toComposite }, { colour: '#4a4a48' }));
    const back = DF.topPatch(deck, { id: 'wood' });
    const side = DF.sidePatch({}, { id: 'painted' });
    return { plain, toComposite, deck, back, side, wear: DF.topOf(deck) };
  });
  expect(got.plain.top).toMatchObject({ id: 'wood', colour: '#b09674', boards: true });
  expect(got.plain.side).toMatchObject({ id: 'wood', colour: '#b09674' });
  expect(got.toComposite).toEqual({ deckTop: 'composite' });
  expect(got.deck).toEqual({ deckTop: 'composite', deckTopColor: '#4a4a48' });
  expect(got.wear).toMatchObject({ id: 'composite', colour: '#4a4a48' });
  // Back to wood: the composite's charcoal is not a wood colour, so it goes.
  expect(got.back).toEqual({ deckTop: null, deckTopColor: null });
  expect(got.side).toEqual({ deckSide: 'painted' });
});

async function openModel(page, saved) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: saved, bucket: BUCKET, url: '/MODEL.html?left=1&right=1&level=3&view=floor', webgl: false });
  return errors;
}

test('OBJ / PROP: a railing turns GLASS and takes a colour; a deck its surfaces; all saved', async ({ page }) => {
  const errors = await openModel(page, RAILED);
  await page.evaluate(() => {
    setSelection(drawing.railings.map(item => ({ type: 'railing', item })));
    showSelectionProps();
    paint();
  });
  const panel = page.locator('[data-railing-panel]');
  await expect(panel.locator('[data-railing-infill="balusters"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.locator('[data-railing-field="baluster"]')).toHaveCount(1);
  await panel.locator('[data-railing-infill="glass"]').click();
  await expect(panel.locator('[data-railing-infill="glass"]')).toHaveAttribute('aria-pressed', 'true');
  // No baluster sizes on a glass railing; the posts are still there.
  await expect(panel.locator('[data-railing-field="baluster"]')).toHaveCount(0);
  await expect(panel.locator('[data-railing-field="post"]')).toHaveCount(1);
  await panel.locator('[data-railing-colour="#f4f2ec"]').click();
  let r = await page.evaluate(() => ({ ...drawing.railings[0] }));
  expect(r).toMatchObject({ infill: 'glass', color: '#f4f2ec' });
  // ONE UNDO puts the colour back.
  await page.mouse.click(5, 500);
  await page.keyboard.press('Control+z');
  r = await page.evaluate(() => ({ ...drawing.railings[0] }));
  expect(r.color).toBeUndefined();
  expect(r.infill).toBe('glass');

  // THE DECK.
  await page.evaluate(() => {
    const deck = drawing.floors.find(f => String(f.id) === 'floor-109');
    setSelection([{ type: 'floor', item: deck }]);
    showSelectionProps();
    paint();
  });
  const top = page.locator('[data-prop-row="deck-top"]');
  await expect(top.locator('[data-prop-value="wood"]')).toHaveAttribute('aria-pressed', 'true');
  await top.locator('[data-prop-value="composite"]').click();
  await page.locator('[data-prop-row="deck-top-colour"] [data-deck-colour="#4a4a48"]').click();
  await page.locator('[data-prop-row="deck-side"] [data-prop-value="painted"]').click();
  await page.locator('[data-prop-row="deck-side-colour"] [data-deck-colour="#2b2d30"]').click();
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const saved = await h.savedDrawing(page);
  const deck = saved.floors.find(f => String(f.id) === 'floor-109');
  expect(deck).toMatchObject({ deckTop: 'composite', deckTopColor: '#4a4a48', deckSide: 'painted', deckSideColor: '#2b2d30' });
  expect(saved.railings[0]).toMatchObject({ infill: 'glass' });
  expect(errors).toEqual([]);
});

test('ELEVATIONS: a glass railing draws its panels and no balusters', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: GLASSED, bucket: BUCKET, url: '/MODEL.html?level=3&view=cut:E1&right=0', webgl: false });
  const elev = await page.evaluate(() => JSON.parse(document.querySelector('#plan').getAttribute('data-railings') || '[]'));
  const rail = elev.find(e => e.id === 'railing-1');
  expect(rail).toBeTruthy();
  expect(rail.balusters).toBe(0);
  // 13 ft with posts no more than 6'-0" apart: four posts, three bays.
  expect(rail.posts).toBe(4);
  expect(rail.panels).toBe(3);
  expect(errors).toEqual([]);
});

async function viewer(p, drawing) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'deckfin-')), 'house.draft');
  fs.writeFileSync(file, JSON.stringify(drawing));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', file);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  return errors;
}

test('3D: glass sheets between the posts, the rail colour, the deck top and sides in theirs', async ({ page }) => {
  const house = JSON.parse(JSON.stringify(GLASSED));
  house.railings[0].color = '#f4f2ec';
  const deck = house.floors.find(f => String(f.id) === 'floor-109');
  Object.assign(deck, { deckTop: 'composite', deckTopColor: '#4a4a48', deckSide: 'painted', deckSideColor: '#f4f2ec' });
  const errors = await viewer(page, house);
  const got = await page.evaluate(() => {
    const faces = DraftViewer.state.faces;
    const glass = faces.filter(f => f.railGlass);
    const rail = faces.filter(f => f.kind === 'railing');
    // The front deck's own faces (x 0..6); the house's other decks are untouched.
    const front = f => f.pts.every(q => q.x > -0.1 && q.x < 6.1 && q.z < 0.1 && q.z > -13.1);
    const top = faces.filter(f => f.deckTop && front(f));
    const side = faces.filter(f => f.deckSide && front(f));
    const others = faces.filter(f => f.deckTop && !front(f));
    return {
      glass: glass.length, glassKind: [...new Set(glass.map(f => f.kind))],
      glassTop: Math.max(...glass.flatMap(f => f.pts.map(q => q.y))), glassLow: Math.min(...glass.flatMap(f => f.pts.map(q => q.y))),
      railColours: [...new Set(rail.map(f => f.colour.join(',')))],
      tops: top.map(f => ({ c: f.colour.join(','), finish: f.finish && f.finish.pattern })),
      sides: [...new Set(side.map(f => f.colour.join(',')))],
      others: [...new Set(others.map(f => f.colour.join(',')))],
    };
  });
  expect(got.glass).toBe(3);   // one sheet per bay, four posts
  expect(got.glassKind).toEqual(['glass']);
  expect(got.glassTop - got.glassLow).toBeCloseTo((42 - 1.5 - 6) / 12, 2);
  expect(got.railColours).toEqual(['244,242,236']);
  expect(got.tops.length).toBeGreaterThan(0);
  got.tops.forEach(t => expect(t).toEqual({ c: '74,74,72', finish: 'deckboards' }));
  expect(got.sides).toEqual(['244,242,236']);
  got.others.forEach(c => expect(c).toBe('176,150,116'));
  expect(errors).toEqual([]);
});

test('EXT. FINISH: the DECKS area sets the railing type, colour and the surfaces, and saves them', async ({ page }) => {
  await h.suppressEntryCoach(page);
  await page.goto('/EXTFINISH.html');
  await page.waitForFunction(() => !!window.SharedFileStore, null, { timeout: 10000 });
  await page.evaluate(async ({ bucket, drawing }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(drawing)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, drawing: RAILED });
  await page.goto('/EXTFINISH.html');
  const deckBtn = page.locator('#deck-list [data-deck="floor-109"]');
  await expect(deckBtn).toBeVisible({ timeout: 10000 });
  await deckBtn.click();
  await expect(page.locator('#deck-props')).toBeVisible();
  await page.locator('#deck-infill').selectOption('glass');
  await page.locator('#deck-rail-colours [data-swatch="#2b2d30"]').click();
  await page.locator('#deck-top').selectOption('vinyl');
  await page.locator('#deck-top-colours [data-swatch="#c9b996"]').click();
  await page.locator('#deck-side').selectOption('composite');
  const stored = () => page.evaluate(async bucket => {
    const file = await window.SharedFileStore.loadSharedFile(bucket);
    const saved = JSON.parse(await file.text());
    return { deck: saved.floors.find(f => String(f.id) === 'floor-109'), rail: saved.railings[0] };
  }, BUCKET);
  await expect.poll(async () => (await stored()).deck.deckSide, { timeout: 5000 }).toBe('composite');
  const s = await stored();
  expect(s.rail).toMatchObject({ infill: 'glass', color: '#2b2d30' });
  expect(s.deck).toMatchObject({ deckTop: 'vinyl', deckTopColor: '#c9b996', deckSide: 'composite' });
  // UNDO takes the last step back.
  await page.locator('#ef-undo').click();
  await expect.poll(async () => (await stored()).deck.deckSide ?? null, { timeout: 5000 }).toBeNull();
});
