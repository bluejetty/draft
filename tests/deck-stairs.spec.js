// DECK STAIRS (jb, 30 Nov 2026): "a 'special' set of stairs for the exterior
// that i can put on the edge of the deck ... default 42" wide ... a 4x4 conc
// pad that sits 1" above grade that the edge of the stair stringers can rest
// ... 6" min to 7.5" max rise. run same as int stairs ... the deck wood
// colour" -- "just straight one for now" -- "length will depend on height
// from top of deck to grade level (top of placed conc pad)".
//
// deck-stairs.js is the record and the numbers; model/26-deck-stairs.js the
// tool, the plan and the panel; cut-view.js the elevations and sections;
// viewer/house-mesh.js the 3D.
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
    // Off the +x end, 8 ft out, 12 ft wide.
    { id: 'deck-e', levelId: 3, view: 'floor', structure: 'floor', thickness: TH,
      points: [P(0, -16), P(8, -16), P(8, -4), P(0, -4)] },
  ],
};

async function open(page, view, file = FIXTURE) {
  await page.setViewportSize({ width: 1500, height: 900 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async file => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(file)], 'drawing.json', { type: 'application/json' }), 'model-drawing');
  }, file);
  await page.goto(`/MODEL.html?left=1&level=3&view=${encodeURIComponent(view)}`);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  // The deck and its stair in the middle of the sheet, clear of the seats.
  await page.evaluate(() => { view.cx = 4; view.cz = -10; view.scale = 22; paint(); });
}
const says = page => page.evaluate(() => JSON.parse(document.getElementById('plan').getAttribute('data-deck-stairs') || 'null'));

const SHOTS = process.env.DECK_STAIR_SHOTS || null;
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null);
const PLACED = { id: 'deckstair-1', levelId: 3, deckId: 'deck-e', start: { x: 8, z: -10 }, dir: { x: 1, z: 0 }, widthIn: 42 };
const WITH_STAIR = { ...FIXTURE, deckStairs: [PLACED] };
const attr = (page, name) => page.evaluate(n => JSON.parse(document.getElementById('plan').getAttribute(n) || 'null'), name);

test('DECK STAIR: a click on the deck edge puts a 42" straight flight square off it, down to a 4x4 pad', async ({ page }) => {
  await open(page, 'floor');
  await page.evaluate(() => setTool('deckstair'));
  const f = await h.planFrame(page);
  // The ghost follows the hand along the edge before the click.
  await page.mouse.move(...f.at(8.1, -9));
  await page.mouse.move(...f.at(8.1, -10), { steps: 3 });
  await shot(page, '1-ghost-on-deck-edge');
  await page.mouse.click(...f.at(8.1, -10));
  const st = await page.evaluate(() => drawing.deckStairs);
  expect(st).toHaveLength(1);
  expect(st[0].start.x).toBeCloseTo(8, 3);
  expect(st[0].start.z).toBeCloseTo(-10, 3);
  expect(st[0].dir.x).toBeCloseTo(1, 6);
  expect(st[0].dir.z).toBeCloseTo(0, 6);
  expect(st[0].widthIn).toBe(42);
  expect(st[0].deckId).toBe('deck-e');
  // Picked, with its panel, and the tool put down.
  expect(await page.evaluate(() => [activeTool, selection.map(e => e.type)])).toEqual(['select', ['deckstair']]);
  await expect(page.locator('[data-deck-stair-panel]')).toHaveCount(1);
  const [said] = await says(page);
  // Deck top 2" under MAIN FL; pad 1" over grade: the rise between them
  // in risers no taller than 7 1/2" and no shorter than 6".
  expect(said.riserIn).toBeLessThanOrEqual(7.5);
  expect(said.riserIn).toBeGreaterThanOrEqual(6);
  expect(said.risers).toBe(Math.ceil(said.riseIn / 7.5));
  expect(said.treads).toBe(said.risers - 1);
  // The run is the interior stair's 10" tread.
  expect(said.runFt).toBeCloseTo(said.treads * 10.5 / 12, 4);
  await shot(page, '2-placed-floor-layout');
  // UNDO takes it away.
  await page.evaluate(() => { undoOnce(); paint(); });
  expect(await page.evaluate(() => drawing.deckStairs.length)).toBe(0);
});

test('DECK STAIR: an edge against the house is refused, and a click off any deck says where to go', async ({ page }) => {
  await open(page, 'floor');
  await page.evaluate(() => setTool('deckstair'));
  await page.evaluate(() => window.ModelDeckStairs.place({ x: 0.05, z: -10 }));
  expect(await page.evaluate(() => (drawing.deckStairs || []).length)).toBe(0);
  expect(await page.evaluate(() => stripNotice)).toContain('against the house');
  await page.evaluate(() => window.ModelDeckStairs.place({ x: 20, z: -40 }));
  expect(await page.evaluate(() => (drawing.deckStairs || []).length)).toBe(0);
  expect(await page.evaluate(() => stripNotice)).toContain('ON the edge');
});

test('DECK STAIR: risers + / - stay inside 6" to 7 1/2"; the pad and the ground under it set the rise', async ({ page }) => {
  await open(page, 'floor', WITH_STAIR);
  const first = (await says(page))[0];
  await page.evaluate(() => setSelection([{ type: 'deckstair', item: drawing.deckStairs[0] }]));
  const more = page.locator('[data-deck-stair-risers="more"]');
  await more.evaluate(b => b.click());
  const second = (await says(page))[0];
  if (first.riseIn / (first.risers + 1) >= 6) {
    expect(second.risers).toBe(first.risers + 1);
    expect(second.riserIn).toBeGreaterThanOrEqual(6);
  } else {
    expect(second.risers).toBe(first.risers);
  }
  // Down past the fewest is refused: each would be over 7 1/2".
  await page.locator('[data-deck-stair-risers="auto"]').evaluate(b => b.click());
  await page.locator('[data-deck-stair-risers="less"]').evaluate(b => b.click());
  expect((await says(page))[0].risers).toBe(first.risers);
  // The ground at the pad 18" lower: more risers, a longer run, the pad further out.
  const g = page.locator('[data-deck-stair-field="grade"] input');
  await g.evaluate(input => { input.value = '-18'; input.dispatchEvent(new Event('change')); });
  const lower = (await says(page))[0];
  expect(lower.gradeIn).toBe(-18);
  expect(lower.riseIn).toBeCloseTo(first.riseIn + 18, 4);
  expect(lower.risers).toBe(Math.ceil(lower.riseIn / 7.5));
  expect(lower.runFt).toBeGreaterThan(first.runFt);
  // FROM GROUND puts it back on the GROUND (flat at house grade here).
  await page.locator('[data-deck-stair-grade-auto]').evaluate(b => b.click());
  expect((await says(page))[0].gradeIn).toBe(0);
  // CLOSED risers, and a wider stair.
  await page.locator('[data-deck-stair-riser-boards="closed"]').evaluate(b => b.click());
  const w = page.locator('[data-deck-stair-field="width"] input');
  await w.evaluate(input => { input.value = '48'; input.dispatchEvent(new Event('change')); });
  expect(await page.evaluate(() => ({ r: drawing.deckStairs[0].risers, w: drawing.deckStairs[0].widthIn })))
    .toEqual({ r: 'closed', w: 48 });
});

test('DECK STAIR: the ground\'s ELEVATION POINTS set the pad; a picked stair drags along the deck and round its corner', async ({ page }) => {
  // The ground 2 ft down out past the stair's pad.
  const file = { ...WITH_STAIR, ground: {
    points: [P(-45, -35), P(30, -35), P(30, 15), P(-45, 15)],
    elevationPoints: [{ id: 'gp1', x: 16, z: -10, heightIn: -24 }] } };
  await open(page, 'floor', file);
  const [said] = await says(page);
  expect(said.gradeIn).toBeLessThan(-1);
  await page.evaluate(() => setSelection([{ type: 'deckstair', item: drawing.deckStairs[0] }]));
  await page.evaluate(() => paint());
  const f = await h.planFrame(page);
  // Pressed on the treads and slid 3 ft along the edge.
  await page.mouse.move(...f.at(8.5, -10));
  await page.mouse.down();
  await page.mouse.move(...f.at(8.5, -8.5), { steps: 4 });
  await page.mouse.move(...f.at(8.5, -7), { steps: 4 });
  await page.mouse.up();
  let st = await page.evaluate(() => drawing.deckStairs[0]);
  expect(st.start.x).toBeCloseTo(8, 3);
  expect(st.start.z).toBeCloseTo(-7, 2);
  // On round the corner onto the deck's south edge: it turns to run out of it.
  await page.mouse.move(...f.at(8.5, -7));
  await page.mouse.down();
  await page.mouse.move(...f.at(6, -3), { steps: 6 });
  await page.mouse.move(...f.at(5, -2.5), { steps: 4 });
  await page.mouse.up();
  st = await page.evaluate(() => drawing.deckStairs[0]);
  expect(st.start.z).toBeCloseTo(-4, 3);
  expect(st.dir.z).toBeCloseTo(1, 6);
  await shot(page, '3-dragged-round-the-corner');
  // One UNDO puts it back where the last drag took it from.
  await page.evaluate(() => { undoOnce(); paint(); });
  st = await page.evaluate(() => drawing.deckStairs[0]);
  expect(st.start.z).toBeCloseTo(-7, 2);
});

test('DECK STAIR: it saves and opens again key for key; a file without any writes none', async ({ page }) => {
  await open(page, 'floor', WITH_STAIR);
  const saved = await page.evaluate(() => JSON.parse(JSON.stringify(serializeDrawing()))).catch(() => null);
  expect(saved.deckStairs).toHaveLength(1);
  expect(saved.deckStairs[0]).toMatchObject({ id: 'deckstair-1', levelId: 3, deckId: 'deck-e', widthIn: 42 });
  await open(page, 'floor');
  const bare = await page.evaluate(() => serializeDrawing());
  expect('deckStairs' in bare).toBe(false);
});

test('DECK STAIR on the elevations: the flight and the pad, in front of the house wall on its side', async ({ page }) => {
  const seen = {};
  const overDeck = {};
  for (const id of ['E1', 'E2', 'E3', 'E4']) {
    await open(page, `cut:${id}`, WITH_STAIR);
    await expect.poll(() => attr(page, 'data-deck-stairs-elev')).not.toBeNull();
    seen[id] = await attr(page, 'data-deck-stairs-elev');
    overDeck[id] = await attr(page, 'data-deck-stairs-over-deck');
    await shot(page, `4-elevation-${id}`);
  }
  for (const id of ['E1', 'E2', 'E3', 'E4']) {
    expect(seen[id], id).toHaveLength(1);
    const [s] = seen[id];
    // From the deck's top (2" under MAIN FL) down to the pad, 1" over grade.
    expect(s.top, id).toBeLessThanOrEqual(-2 / 12 - 0.0001 + 1e-3);
    expect(s.top - s.bottom, id).toBeGreaterThan(1.5);
  }
  // Round the back (E2 here, the house between) every piece is behind the
  // foundation wall and clipped off by it (jb, 1 Dec 2026); in front (E4)
  // none is.
  expect(seen.E2[0].behindFoundation).toBeGreaterThan(0);
  expect(seen.E4[0].behindFoundation).toBe(0);
  // Coming toward you (E4), the stair's top -- its nosing board, backer
  // and the stringers' heads -- stands in front of the deck's band and is
  // laid back over it after the deck pass (jb, 1 Dec 2026, TIMBER E3);
  // round the back nothing of it is in front of the deck.
  expect(overDeck.E4).toBeGreaterThan(0);
  expect(overDeck.E2 ?? 0).toBe(0);
  // From the side the flight and pad run out from the deck; end on, 4' across.
  const widths = Object.values(seen).map(([s]) => Math.round((s.hi - s.lo) * 12) / 12).sort((a, b) => a - b);
  expect(widths[0]).toBeCloseTo(4, 3);
  expect(widths[1]).toBeCloseTo(4, 3);
  expect(widths[2]).toBeGreaterThan(4);
});

test('DECK STAIR on a section: treads, a stringer and the pad cut where the line crosses them', async ({ page }) => {
  const S1 = { id: 'S1', name: 'S1', elev: 0, levelId: null,
    startPt: { x: -36, z: -10.5625 }, endPt: { x: 20, z: -10.5625 }, dirVec: { x: 0, z: 1 } };
  await open(page, 'cut:S1', { ...WITH_STAIR, cuts: [S1] });
  await expect.poll(() => attr(page, 'data-section-deck-stairs')).not.toBeNull();
  const [cut] = await attr(page, 'data-section-deck-stairs');
  expect(cut.id).toBe('deckstair-1');
  expect(cut.cut).toContain('tread');
  expect(cut.cut).toContain('stringer');
  expect(cut.cut).toContain('pad');
  await shot(page, '5-section-through-stringer');
});

test('DECK STAIR in 3D: deck-wood treads and stringers, a concrete pad, and WALK goes down it to the grass', async ({ page }, info) => {
  const fs = require('fs');
  const file = info.outputPath('deck-stair.draft');
  fs.writeFileSync(file, JSON.stringify(WITH_STAIR));
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  await page.setInputFiles('#file', file);
  await page.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  const got = await page.evaluate(() => {
    const faces = DraftViewer.state.faces;
    const near = f => f.pts.every(p => p.x > 7.9);
    const pick = kind => faces.filter(f => f.kind === kind && near(f));
    return {
      count: DraftViewer.state.counts.deckStairs,
      treads: pick('stair').length,
      stringers: pick('stringer').length,
      pads: pick('slab').length,
      wood: [...new Set(pick('stair').concat(pick('stringer')).map(f => String(f.colour)))],
    };
  });
  expect(got.count).toBe(1);
  expect(got.treads).toBeGreaterThan(0);
  expect(got.stringers).toBeGreaterThan(0);
  expect(got.pads).toBe(6);
  // The deck's own wood colour (viewer/house-mesh.js COLOURS.deck).
  expect(got.wood).toEqual(['176,150,116']);
  await page.evaluate(() => { DraftViewer.state.camera && DraftViewer.redraw && DraftViewer.redraw(); });
  await shot(page, '6-viewer-3d');
  // Walk off the deck straight down the flight onto the pad and the grass.
  const walked = await page.evaluate(() => {
    const W = DraftViewerWalk;
    W.start();
    const top = W.floorAt(6, -10, 5, 3);
    W.standAt(6, top.y, -10, top.kind, top.group);
    // Facing +x: yaw 270 looks along +x (forward is (-sin, -cos)).
    W.walker.yaw = 270;
    const trail = [];
    W.keys.clear(); W.keys.add('fwd');
    for (let t = 0; t < 6; t += 0.05) { W.step(0.05); trail.push({ x: W.walker.x, y: W.walker.ground, kind: W.walker.kind }); }
    W.keys.clear();
    for (let t = 0; t < 1; t += 0.05) W.step(0.05);
    return { start: top, end: { x: W.walker.x, y: W.walker.ground, kind: W.walker.kind }, kinds: [...new Set(trail.map(s => s.kind))] };
  });
  expect(walked.start.kind).toBe('deck');
  expect(walked.kinds).toContain('stair');
  expect(walked.end.x).toBeGreaterThan(12);
  expect(walked.end.y).toBeLessThan(walked.start.y - 1.5);
  expect(errors).toEqual([]);
});

test('DECK STAIR and railings: no guard wanted across its top; RAIL BOTH SIDES slopes 3\'-0" over the nosings', async ({ page }) => {
  await open(page, 'floor', WITH_STAIR);
  // The deck's open edges: the stair's 42" cut out of its east edge.
  const edges = await page.evaluate(() => {
    const deck = drawing.floors.find(f => f.id === 'deck-e');
    return window.ModelRailings.openEdges(3, deck).map(([a, b]) => [a.x, a.z, b.x, b.z]);
  });
  const east = edges.filter(([ax, , bx]) => Math.abs(ax - 8) < 1e-6 && Math.abs(bx - 8) < 1e-6);
  expect(east.length).toBe(2);
  const zs = east.flatMap(([, az, , bz]) => [az, bz]).sort((p, q) => p - q);
  expect(zs[1]).toBeCloseTo(-11.75, 4);
  expect(zs[2]).toBeCloseTo(-8.25, 4);

  // RAIL BOTH SIDES: two wood guards from the deck edge to the last nosing.
  await page.evaluate(() => setSelection([{ type: 'deckstair', item: drawing.deckStairs[0] }]));
  await page.locator('[data-deck-stair-rail-sides]').evaluate(b => b.click());
  const lay = (await says(page))[0];
  const rails = await page.evaluate(() => drawing.railings.map(r => ({ ...r })));
  expect(rails.length).toBe(2);
  rails.forEach(r => {
    expect(r.kind).toBe('guard');
    expect(r.style).toBe('wood');
    expect(r.start.x).toBeCloseTo(8, 4);
    expect(r.end.x - r.start.x).toBeCloseTo(lay.runFt + 1.5 / 12, 4);   // from the deck edge
  });
  expect(rails.map(r => r.start.z).sort((p, q) => p - q)).toEqual([expect.closeTo(-11.75, 4), expect.closeTo(-8.25, 4)]);
  // Their top rail falls with the stair, 3'-0" over the deck at the top.
  const prof = await page.evaluate(() => {
    const env = cutEnv();
    const stack = window.DraftCutView.sectionLevelStack(env);
    return window.DraftCutView.railingProfiles(env, stack)
      .map(rp => rp.profile.topRail.map(p => p.ft));
  });
  expect(prof.length).toBe(2);
  prof.forEach(top => {
    const hi = Math.max(...top), lo = Math.min(...top);
    expect(hi - lo).toBeCloseTo((lay.treads * lay.riserIn) / 12 + (1.5 / 12) * (lay.riserIn / 12) / (lay.runFt / lay.treads), 2);
  });
  // One UNDO takes both off.
  await page.evaluate(() => { undoOnce(); paint(); });
  expect(await page.evaluate(() => drawing.railings.length)).toBe(0);
});

test('DECK STAIR top: a 1 1/2" backer on the deck face, the top riser 1 1/2" out and the top board\'s edge 2" out', async ({ page }) => {
  await open(page, 'floor', WITH_STAIR);
  const top = await page.evaluate(() => {
    const DS = window.DraftDeckStairs;
    const stair = drawing.deckStairs[0];
    const lay = window.ModelDeckStairs.layoutOf(stair);
    const sol = DS.solids(stair, lay);
    const xs = part => sol.filter(x => x.part === part && x.type === 'box').map(x => {
      const v = x.ring.map(p => p.x);
      return { x0: Math.min(...v), x1: Math.max(...v), y0: x.y0, y1: x.y1 };
    });
    const stringer = sol.find(x => x.part === 'stringer');
    return { lay, backer: xs('backer'), nose: xs('nose'), treads: xs('tread'),
      stringerTopU: Math.min(...stringer.prof.map(p => p[0])), outline: DS.planParts(stair, lay).outline.map(p => p.x) };
  });
  // Deck edge at x 8, the stair going +x.
  expect(top.backer.length).toBe(1);
  expect(top.backer[0].x0).toBeCloseTo(8, 4);
  expect(top.backer[0].x1).toBeCloseTo(8 + 1.5 / 12, 4);
  expect(top.backer[0].y1).toBeCloseTo(top.lay.deckTopFt - 1 / 12, 4);
  expect(top.nose[0].x0).toBeCloseTo(8, 4);
  expect(top.nose[0].x1).toBeCloseTo(8 + 2 / 12, 4);
  expect(top.nose[0].y1).toBeCloseTo(top.lay.deckTopFt, 4);
  // The first tread starts at the top riser, the backer's face.
  expect(Math.min(...top.treads.map(t => t.x0))).toBeCloseTo(8 + 1.5 / 12, 4);
  expect(top.stringerTopU).toBeCloseTo(0, 6);
  expect(Math.min(...top.outline)).toBeCloseTo(8, 4);
});

test('DECK STAIR grab and snaps: a click on it beats a LINE across it; its points are nodes; the centre tab carries it onto a deck edge middle', async ({ page }) => {
  // jb, 1 Dec 2026: "can we have a centered 'grab' piece for the ext.
  // stairs so i can position it easily. also make sure the snaps will
  // work ... the snapping to pick the stairs doesn't seem to work".
  const file = { ...FIXTURE, deckStairs: [{ ...PLACED, start: { x: 8, z: -7 } }],
    lines: [{ id: 'line-x', start: { x: 6, y: 0, z: -7 }, end: { x: 16, y: 0, z: -7 }, levelId: 3, view: 'floor' }] };
  await open(page, 'floor', file);
  const f = await h.planFrame(page);
  // A click on the treads, right on the LINE drawn across them, picks the stair.
  await page.mouse.click(...f.at(9.2, -7));
  expect(await page.evaluate(() => selection.map(e => e.type))).toEqual(['deckstair']);
  // Its points are nodes for every tool: the top's middle on the deck edge.
  const node = await page.evaluate(() => snapNodeAt({ x: 8.04, z: -7.03 }));
  expect(node.x).toBeCloseTo(8, 6);
  expect(node.z).toBeCloseTo(-7, 6);
  // The centre tab: pressed, it carries the stair by its middle; let go a
  // hair off the deck edge's middle (8, -10), the middle catches it exactly.
  await page.mouse.move(...f.at(8, -7));
  await page.mouse.down();
  await page.mouse.move(...f.at(8.3, -8.5), { steps: 4 });
  await page.mouse.move(...f.at(8.1, -10.08), { steps: 4 });
  await page.mouse.up();
  const st = await page.evaluate(() => drawing.deckStairs[0]);
  expect(st.start.x).toBeCloseTo(8, 6);
  expect(st.start.z).toBeCloseTo(-10, 6);
  // One UNDO puts it back.
  await page.evaluate(() => { undoOnce(); paint(); });
  expect((await page.evaluate(() => drawing.deckStairs[0])).start.z).toBeCloseTo(-7, 6);
});

test('DECK STAIR with MOVE and the arrows: a 10 ft stair slides along its 12 ft edge and stops at its ends', async ({ page }) => {
  // jb, 1 Dec 2026, a 120" stair: "i don't think i can move these stairs
  // back and forth even" -- MOVE said "Moved." and it stood still.
  const file = { ...FIXTURE, deckStairs: [{ ...PLACED, widthIn: 120 }] };
  await open(page, 'floor', file);
  const f = await h.planFrame(page);
  const st = () => page.evaluate(() => drawing.deckStairs[0].start);
  await page.evaluate(() => { setSelection([{ type: 'deckstair', item: drawing.deckStairs[0] }]); paint(); });
  await page.locator('#model-move').click();
  // Pressed off the stair, carried 0.7 ft up the sheet: it goes 0.7 ft along the edge.
  await page.mouse.move(...f.at(12, -12));
  await page.mouse.down();
  await page.mouse.move(...f.at(12, -11.6), { steps: 4 });
  await page.mouse.move(...f.at(12, -11.3), { steps: 4 });
  await page.mouse.up();
  let s = await st();
  expect(s.x).toBeCloseTo(8, 6);
  expect(s.z).toBeCloseTo(-9.3, 1);
  // Carried far past the edge's end, it stops with its side at the end (z -4).
  await page.mouse.move(...f.at(12, -12));
  await page.mouse.down();
  await page.mouse.move(...f.at(12, -9), { steps: 6 });
  await page.mouse.up();
  s = await st();
  expect(s.z).toBeCloseTo(-9, 6);
  // One UNDO puts the last move back.
  await page.evaluate(() => { undoOnce(); paint(); });
  expect((await st()).z).toBeCloseTo(-9.3, 1);
  // The arrows nudge it an inch along the edge.
  await page.keyboard.press('Escape');
  await page.evaluate(() => { setSelection([{ type: 'deckstair', item: drawing.deckStairs[0] }]); paint(); });
  const was = (await st()).z;
  await page.keyboard.press('ArrowUp');
  expect((await st()).z).toBeCloseTo(was - 1 / 12, 6);
  expect((await st()).x).toBeCloseTo(8, 6);
});

// jb, 2 Dec 2026, TIMBER E1: "turn on the front 'riser board' to cover the
// stringers from front view". Seen head on, CLOSED riser boards paint over
// the stringers behind them; OPEN shows the stringers between the treads.
// From the side the near stringer still laps the tread ends.
test('DECK STAIR: CLOSED riser boards hide the stringers seen head on, OPEN shows them', async ({ page }) => {
  await open(page, 'floor', WITH_STAIR);
  const got = await page.evaluate(() => {
    const DS = window.DraftDeckStairs;
    const run = (risers, look) => {
      const stair = { id: 'x', levelId: 3, deckId: 'deck-e', start: { x: 8, z: -10 }, dir: { x: 1, z: 0 }, widthIn: 120 };
      if (risers) stair.risers = risers;
      const lay = DS.layout(stair, { deckTopFt: 0, houseGradeFt: -2.4 });
      // Head on: looking back toward the deck from +x (d grows with x).
      // From the side: looking from +z (d grows with z).
      const proj = look === 'front' ? p => ({ u: -p.z, d: p.x }) : p => ({ u: p.x, d: p.z });
      const parts = DS.seen(stair, DS.solids(stair, lay), proj).map(p => p.part);
      const lastStringer = parts.lastIndexOf('stringer');
      const firstRiser = parts.indexOf('riser');
      const lastTread = parts.lastIndexOf('tread');
      return { parts: parts.length, risers: parts.filter(p => p === 'riser').length, lastStringer, firstRiser, lastTread };
    };
    return { closed: run('closed', 'front'), open: run(null, 'front'), side: run('closed', 'side') };
  });
  expect(got.closed.risers).toBeGreaterThan(0);
  expect(got.open.risers).toBe(0);
  // Every stringer under every riser board (and tread) seen head on.
  expect(got.closed.lastStringer).toBeLessThan(got.closed.firstRiser);
  expect(got.closed.lastStringer).toBeLessThan(got.open.lastTread);
  // From the side the near stringer is painted last, over the tread ends.
  expect(got.side.lastStringer).toBeGreaterThan(got.side.lastTread);
});

test('DECK STAIR rail drawn on past its foot, over the pad: the end post stands 3\'-0" over the last nosing, not 3\'-6" over the house floor', async ({ page }) => {
  // jb, 4 Dec 2026: the post at the stair's foot drawn "too high up for some
  // reason" -- past the last nosing the rail lost the stair and stood 3'-6"
  // over the house floor, well over the deck's own guard.
  await open(page, 'floor', WITH_STAIR);
  const lay = (await says(page))[0];
  const B0 = 1.5 / 12;
  await page.evaluate(({ to }) => {
    drawing.railings = [{ id: 'railing-past', levelId: 3, view: 'floor', start: { x: 8, z: -11.75 },
      end: { x: 8 + to, z: -11.75 }, kind: 'guard', style: 'wood' }];
    paint();
  }, { to: lay.runFt + B0 + 3 });
  const rp = await page.evaluate(() => {
    const env = cutEnv();
    const stack = window.DraftCutView.sectionLevelStack(env);
    const p = window.DraftCutView.railingProfiles(env, stack)[0].profile;
    return { top: p.topRail.map(q => ({ t: q.t, ft: q.ft })), posts: p.posts.map(q => ({ t: q.t, topFt: q.topFt, bottomFt: q.bottomFt })) };
  });
  const tops = rp.top.map(q => q.ft);
  const head = tops[0];
  // Never higher anywhere down the run than at its head, and level past the foot.
  expect(Math.max(...tops)).toBeCloseTo(head, 4);
  const foot = rp.top.filter(q => q.t >= lay.runFt + B0 - 1e-6);
  foot.forEach(q => expect(q.ft).toBeCloseTo(foot[0].ft, 4));
  const end = rp.posts[rp.posts.length - 1];
  expect(end.topFt - end.bottomFt).toBeCloseTo(3, 4);
  expect(end.topFt).toBeLessThan(head - 1);
});

// THE PAD'S HATCH (jb, 20 Dec 2026: "make the conc pad for the deck stairs
// to ahve the conc hatch" -- "transparent with the hatch marks light grey" --
// "make it so i can also adjust that hatch myself").
test('DECK STAIR pad: CONC in light grey on no fill; PAD HATCH and PAD HATCH COLOUR change it, save, and UNDO', async ({ page }) => {
  await open(page, 'floor', WITH_STAIR);
  await page.evaluate(() => { selection = []; paint(); });
  // The pad's box, 4 ft square from the stair's foot: read its pixels.
  const padInk = () => page.evaluate(() => {
    const st = drawing.deckStairs[0];
    const DS = window.DraftDeckStairs;
    const lay = DS.layout(st, { deckTopFt: -2 / 12, houseGradeFt: -1 });
    const pad = DS.padSpan(st, lay);
    const c = document.getElementById('plan');
    const [cx, cz, scale] = c.getAttribute('data-view').trim().split(/\s+/).map(Number);
    const r = c.getBoundingClientRect(), dpr = c.width / r.width;
    // Middle of the pad, in from its edges.
    const u = (pad.u0 + pad.u1) / 2, x = st.start.x + st.dir.x * u, z = st.start.z + st.dir.z * u;
    const px = Math.round(((x - cx) * scale + r.width / 2) * dpr), py = Math.round(((z - cz) * scale + r.height / 2) * dpr);
    const size = Math.round(scale * 1.2 * dpr);
    const d = c.getContext('2d').getImageData(px - size, py - size, size * 2, size * 2).data;
    let grey = 0, red = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      n += 1;
      const [R, G, B] = [d[i], d[i + 1], d[i + 2]];
      if (Math.abs(R - G) < 12 && Math.abs(G - B) < 12 && R > 110 && R < 200) grey += 1;
      if (R > 150 && G < 90 && B < 90) red += 1;
    }
    return { grey: grey / n, red: red / n };
  });
  const conc = await padInk();
  // PAD HATCH NONE: nothing inside.
  await page.evaluate(() => { setSelection([{ type: 'deckstair', item: drawing.deckStairs[0] }]); showSelectionProps(); });
  await expect(page.locator('[data-deck-stair-pad-hatch="conc"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-deck-stair-pad-hatch="none"]').click();
  expect(await page.evaluate(() => drawing.deckStairs[0].padHatch)).toBe('none');
  await page.evaluate(() => { selection = []; paint(); });
  const bare = await padInk();
  expect(conc.grey, 'CONC puts light grey marks in the pad, NONE leaves it bare').toBeGreaterThan(bare.grey + 0.002);
  // Back to CONC takes the key off; a red colour inks the marks red.
  await page.evaluate(() => { setSelection([{ type: 'deckstair', item: drawing.deckStairs[0] }]); showSelectionProps(); });
  await page.locator('[data-deck-stair-pad-hatch="conc"]').click();
  expect(await page.evaluate(() => 'padHatch' in drawing.deckStairs[0])).toBe(false);
  await page.locator('[data-deck-stair-pad-hatch-color]').evaluate(el => {
    el.value = '#dd0000';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(await page.evaluate(() => drawing.deckStairs[0].padHatchColor)).toBe('#dd0000');
  await page.evaluate(() => { selection = []; paint(); });
  expect((await padInk()).red, 'PAD HATCH COLOUR inks the marks').toBeGreaterThan(bare.red + 0.002);
  // The file keeps them and reads them back.
  const DS = await page.evaluate(() => window.DraftDeckStairs.clean({ ...drawing.deckStairs[0], padHatch: 'grass' }));
  expect([DS.padHatch, DS.padHatchColor]).toEqual(['grass', '#dd0000']);
  // One UNDO takes the colour back off.
  await page.evaluate(() => { undoOnce(); paint(); });
  expect(await page.evaluate(() => 'padHatchColor' in drawing.deckStairs[0])).toBe(false);
});

// PAD HATCH SCALE (jb, 20 Dec 2026: "lock the hatch scale (and allow that
// scale to be changed in the OBJ PROP please)").
test('DECK STAIR pad: PAD HATCH SCALE writes the stair, reads back, and UNDO takes it off', async ({ page }) => {
  await open(page, 'floor', WITH_STAIR);
  await page.evaluate(() => { setSelection([{ type: 'deckstair', item: drawing.deckStairs[0] }]); showSelectionProps(); });
  const field = page.locator('[data-deck-stair-field="padHatchScale"] input');
  await expect(field).toHaveValue('1');
  await field.fill('2');
  await field.press('Enter');
  expect(await page.evaluate(() => drawing.deckStairs[0].padHatchScale)).toBe(2);
  const back = await page.evaluate(() => window.DraftDeckStairs.clean({ ...drawing.deckStairs[0] }).padHatchScale);
  expect(back).toBe(2);
  await page.evaluate(() => { undoOnce(); paint(); });
  expect(await page.evaluate(() => 'padHatchScale' in drawing.deckStairs[0])).toBe(false);
});
