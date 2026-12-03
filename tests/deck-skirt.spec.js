// DECK SKIRT (jb, 2 Dec 2026): "for the 'DECK FLOOR' in OBJ PROP can we have
// a cover peice for the underside of the deck (maybe 1/2" in at the underside
// of the deck to create a small shadow to identify underside and then a flat
// peice sam color as the deck that goes to 2" above grade" -- "make it 1.5"
// similar to the window well".
//
// deck-skirt.js is the runs and the numbers; model/29-deck-skirt.js the
// OBJ / PROP row and the ground under it; cut-view.js the elevations and
// sections; viewer/house-mesh.js the 3D.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const wall = (id, a, b, levelId, view) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8 });
const ring = (prefix, levelId, view) => {
  const c = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
  return c.map((a, i) => wall(`${prefix}-${i}`, a, c[(i + 1) % 4], levelId, view));
};
const TH = 10 / 12;
const DECK = { id: 'deck-e', levelId: 3, view: 'floor', structure: 'floor', thickness: TH,
  points: [P(0, -16), P(8, -16), P(8, -4), P(0, -4)] };
const FIXTURE = {
  version: 1,
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true },
    { id: 7, name: 'ROOF', elev: 9, visible: true },
    { id: 3, name: 'MAIN FL', elev: 0, visible: true },
    { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation')],
  lines: [], outlines: [], groups: [], roofs: [], fenestrations: [], dimensions: [],
  shapes: [], surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [
    { id: 'house', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521,
      points: [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)] },
    // Off the +x end, 8 ft out, 12 ft wide; its west edge is the house.
    DECK,
  ],
};
const SKIRTED = { ...FIXTURE, floors: [FIXTURE.floors[0], { ...DECK, deckSkirt: true }] };
const STAIR = { id: 'deckstair-1', levelId: 3, deckId: 'deck-e', start: { x: 8, z: -10 }, dir: { x: 1, z: 0 }, widthIn: 42 };

async function open(page, view, file = FIXTURE) {
  await page.setViewportSize({ width: 1500, height: 900 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async file => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(file)], 'drawing.json', { type: 'application/json' }), 'model-drawing');
  }, file);
  await page.goto(`/MODEL.html?left=1&right=0&level=3&view=${encodeURIComponent(view)}`);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
const attr = (page, name) => page.evaluate(n => JSON.parse(document.getElementById('plan').getAttribute(n) || 'null'), name);
const SHOTS = process.env.DECK_SKIRT_SHOTS || null;
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null);

test('DECK SKIRT: OFF to start on the deck\'s OBJ / PROP; ON writes the deck and the ground under it', async ({ page }) => {
  await open(page, 'floor');
  await page.evaluate(() => {
    setSelection([{ type: 'floor', item: drawing.floors.find(f => f.id === 'deck-e') }]);
    showSelectionProps();
    paint();
  });
  const row = page.locator('[data-prop-row="deck-skirt"]');
  await expect(row).toHaveCount(1);
  await expect(row.locator('[data-prop-value="off"]')).toHaveAttribute('aria-pressed', 'true');
  await row.locator('[data-prop-value="on"]').evaluate(btn => btn.click());
  await expect.poll(() => page.evaluate(() => {
    const d = drawing.floors.find(f => f.id === 'deck-e');
    return { on: d.deckSkirt, g: d.deckSkirtGradeIn };
  })).toEqual({ on: true, g: 0 });
  // It saves and opens again.
  const saved = await page.evaluate(() => JSON.parse(JSON.stringify(serializeDrawing())));
  expect(saved.floors.find(f => f.id === 'deck-e')).toMatchObject({ deckSkirt: true, deckSkirtGradeIn: 0 });
  // A plain house floor has no such row.
  await page.evaluate(() => {
    setSelection([{ type: 'floor', item: drawing.floors.find(f => f.id === 'house') }]);
    showSelectionProps();
  });
  await expect(page.locator('[data-prop-row="deck-skirt"]')).toHaveCount(0);
});

test('DECK SKIRT runs: the three open edges, mitred at the corners, 1 1/2" thick and 1/2" in; a deck stair breaks it', async ({ page }) => {
  await open(page, 'floor', SKIRTED);
  const got = await page.evaluate(stair => {
    const deck = drawing.floors.find(f => f.id === 'deck-e');
    const walls = drawing.walls.filter(w => w.levelId === 3 && w.view === 'plan');
    const SK = window.DraftDeckSkirt;
    const runs = SK.runs(deck, { walls });
    const boards = SK.boards(deck, runs);
    const withStair = SK.runs(deck, { walls, stairs: [stair] });
    return { runs: runs.map(r => r.edge), rings: boards.map(b => b.ring), stairRuns: withStair.length,
      gap: withStair.filter(r => r.edge === 1).map(r => [r.a.z, r.b.z]) };
  }, STAIR);
  // The edge along the house (x = 0) has none.
  expect(got.runs).toEqual([0, 1, 2]);
  // The east board: its outside face at x = 8 - 1/2", inside 8 - 2", mitred
  // into the north and south boards at their corners.
  const east = got.rings[1];
  const xs = east.map(p => p.x).sort((a, b) => a - b);
  expect(xs[0]).toBeCloseTo(8 - 2 / 12, 6);
  expect(xs[3]).toBeCloseTo(8 - 0.5 / 12, 6);
  const corner = east.find(p => Math.abs(p.x - (8 - 0.5 / 12)) < 1e-6 && p.z < -10);
  expect(corner.z).toBeCloseTo(-16 + 0.5 / 12, 6);
  // The 42" stair at z = -10 splits the east edge in two, 1'-9" either side.
  expect(got.stairRuns).toBe(4);
  const gaps = got.gap.map(([a, b]) => [Math.min(a, b), Math.max(a, b)]).sort((p, q) => p[0] - q[0]);
  expect(gaps[0][1]).toBeCloseTo(-10 - 21 / 12, 6);
  expect(gaps[1][0]).toBeCloseTo(-10 + 21 / 12, 6);
});

test('DECK SKIRT on the elevations: under the deck\'s band down to 2" over grade; none while OFF', async ({ page }) => {
  await open(page, 'cut:E4', FIXTURE);
  await expect.poll(() => attr(page, 'data-deck-skirts')).toEqual([]);
  const seen = {};
  for (const id of ['E1', 'E2', 'E3', 'E4']) {
    await open(page, `cut:${id}`, SKIRTED);
    await expect.poll(() => attr(page, 'data-deck-skirts')).not.toBeNull();
    seen[id] = await attr(page, 'data-deck-skirts');
    await shot(page, `elevation-${id}`);
  }
  const grade = await page.evaluate(() => window.DraftCutView.sectionLevelStack(cutEnv()).foundation.grade);
  for (const id of ['E1', 'E2', 'E3', 'E4']) {
    expect(seen[id].length, id).toBeGreaterThan(0);
    seen[id].forEach(s => {
      // The deck's top 2" under MAIN FL, its 10" of framing, then the skirt.
      expect(s.top, id).toBeCloseTo(-2 / 12 - TH, 4);
      expect(s.bottom, id).toBeCloseTo(grade + 2 / 12, 4);
    });
  }
  // Square on, the board runs the deck's 12 ft less the 1/2" set in at each end.
  const wide = Math.max(...Object.values(seen).flat().map(s => s.hi - s.lo));
  expect(wide).toBeCloseTo(12 - 1 / 12, 2);
});

test('DECK SKIRT on a section: the 1 1/2" board cut under the deck\'s edge', async ({ page }) => {
  const S1 = { id: 'S1', name: 'S1', elev: 0, levelId: null,
    startPt: { x: -36, z: -10.5625 }, endPt: { x: 20, z: -10.5625 }, dirVec: { x: 0, z: 1 } };
  await open(page, 'cut:S1', { ...SKIRTED, cuts: [S1] });
  await expect.poll(() => attr(page, 'data-section-deck-skirts')).not.toBeNull();
  const [said] = await attr(page, 'data-section-deck-skirts');
  expect(said.id).toBe('deck-e');
  expect(said.cut).toHaveLength(1);
  const [c] = said.cut;
  expect(c.hi - c.lo).toBeCloseTo(1.5 / 12, 4);
  expect(Math.max(Math.abs(c.lo), Math.abs(c.hi))).toBeCloseTo(8 - 0.5 / 12, 4);
  expect(c.top).toBeCloseTo(-2 / 12 - TH, 4);
  await shot(page, 'section-S1');
});

test('DECK SKIRT in 3D: three closed boards in the deck\'s wood under its open edges', async ({ page }, info) => {
  const fs = require('fs');
  const file = info.outputPath('deck-skirt.draft');
  fs.writeFileSync(file, JSON.stringify(SKIRTED));
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  await page.setInputFiles('#file', file);
  await page.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  const got = await page.evaluate(() => {
    const faces = DraftViewer.state.faces;
    // Under the deck's framing, out past the house.
    const under = faces.filter(f => f.kind === 'stringer' && f.pts.every(p => p.x > -1e-6 && p.y < -1 + 1e-6));
    return { count: DraftViewer.state.counts.deckSkirts, faces: under.length,
      wood: [...new Set(under.map(f => String(f.colour)))] };
  });
  expect(got.count).toBe(1);
  // Three boards, six faces each.
  expect(got.faces).toBe(18);
  expect(got.wood).toEqual(['176,150,116']);
  await shot(page, 'viewer-3d');
  expect(errors).toEqual([]);
});

// PRINT MODEL (print-model-3d-printing.md): the boards are closed solids
// and the piece they join stays one strict solid with them in it.
test('DECK SKIRT in PRINT MODEL: every deck skirted, each piece still one closed solid', async ({ page }) => {
  const fs = require('fs'), path = require('path');
  const saved = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timberhouse-notches.draft'), 'utf8'));
  (saved.floors || []).forEach(f => { f.deckSkirt = true; });
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const r = await page.evaluate(async s => {
    const built = DraftHouseMesh.build(s, { print: { minFt: DraftPrintModel.minFtAt(96) } });
    const placed = DraftPrintModel.prepare(s, { ratio: 96, split: 'lift' });
    const f = await DraftPrintModel.write(placed, 'house', '3mf');
    const z = await DraftZipBundle.readZip(f.blob);
    const doc = new DOMParser().parseFromString(new TextDecoder().decode(z.find(e => e.name === '3D/3dmodel.model').bytes), 'application/xml');
    return { skirts: built.counts.deckSkirts || 0, merged: f.merged, objects: [...doc.getElementsByTagName('object')].map(o => {
      const t = [...o.getElementsByTagName('triangle')].map(e => ['v1', 'v2', 'v3'].map(a => Number(e.getAttribute(a))));
      const dir = new Map();
      t.forEach(([a, b, c]) => [[a, b], [b, c], [c, a]].forEach(([x, y]) => dir.set(`${x}>${y}`, (dir.get(`${x}>${y}`) || 0) + 1)));
      let unpaired = 0;
      dir.forEach((n, k) => { const [x, y] = k.split('>'); if ((dir.get(`${y}>${x}`) || 0) !== n) unpaired += 1; });
      return { name: o.getAttribute('name'), unpaired };
    }) };
  }, saved);
  expect(r.skirts).toBeGreaterThan(0);
  expect(r.merged).toBe(true);
  r.objects.forEach(o => expect(o.unpaired, o.name).toBe(0));
});
