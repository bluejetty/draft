// THE BUILT-INS (jb, 28-29 Nov 2026): "i guess i need a ability to make
// 'shelf' and will need side of shelf too sometimes but not often. and i
// guess will need a bar for cloths hanging", "for a pantry i will want to
// have multiple shelves and for a clothes closet have the shelf at 6ft".
//
// A BUILT-INS row on the BUILD pane: PANTRY SHELF (two clicks along a wall,
// 1'-0" deep (1'-10" until 2 Dec 2026), both 3/4" sides on, shelves at 3'-0", 4'-6" and 6'-0"), CLOSET SHELF (two clicks,
// one 1'-6" shelf at 6'-0" and a rod 1'-0" off the wall at 5'-6"), SIDE
// PANEL (one click, a 3/4" board 1'-10" out and 6'-0" tall) and ROD (two
// clicks, 1'-0" off the wall at 5'-6"). Tight to the wall, no half inch.
// OBJ / PROP lists a shelf piece's shelves to add, remove, raise and make
// shallower; sections draw them at their heights.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const W = (id, a, b, wallType) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType, refLine: 'center', baseHeight: 0, topHeight: 8 });
const drawing = (fixtures, walls) => ({
  version: 1, board: 'drafting', planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 20,
  walls: walls || [W('back', [-10, 0], [10, 0], 'stud_2x4'), W('front', [-10, -12], [10, -12], 'stud_2x4')],
  fixtures,
  lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});
const PANTRY = (extra = {}) => ({ id: 'pan', wallId: 'back', levelId: 3, view: 'plan', kind: 'pantryshelf', layer: 'A-FIXT',
  offset: 4, width: 4, depth: 22 / 12, side: 1, ...extra });
const CLOSET = (extra = {}) => ({ id: 'clo', wallId: 'back', levelId: 3, view: 'plan', kind: 'closetshelf', layer: 'A-FIXT',
  offset: 14, width: 5, depth: 1.5, side: 1, ...extra });

async function open(page, fixtures, pane = 'drafting', walls) {
  await page.addInitScript(() => {
    window.__texts = [];
    window.__dashes = [];
    const proto = CanvasRenderingContext2D.prototype;
    const orig = proto.fillText;
    proto.fillText = function (text, ...rest) { window.__texts.push(String(text)); return orig.call(this, text, ...rest); };
    const dash = proto.setLineDash;
    proto.setLineDash = function (d) { window.__dashes.push(JSON.stringify(d)); return dash.call(this, d); };
  });
  await h.openEditor(page, { drawing: drawing(fixtures, walls), bucket: BUCKET, url: `/MODEL.html?left=1&lpane=${pane}&level=3`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(200);
  return h.planFrame(page);
}
async function saved(page) {
  await page.locator('#save').click();
  await h.waitForSaved(page);
  return h.savedDrawing(page);
}
const r3 = n => Math.round(n * 1000) / 1000;
// Press the middle of a placed piece with SELECT.
async function pick(page, at, id) {
  const selectKey = page.locator('[data-tool-key="select"]');
  if (await selectKey.getAttribute('aria-pressed') !== 'true') await h.armFromRail(page, 'select');
  const c = await page.evaluate(i => {
    const f = drawing.fixtures.find(fx => fx.id === i);
    return window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, f).center;
  }, id);
  await page.mouse.click(...at(c.x, c.z));
  await expect(page.locator('#delete')).toBeVisible();
}
const parts = (page, id) => page.evaluate(i => {
  const f = drawing.fixtures.find(fx => fx.id === i || fx.kind === i);
  const p = window.DraftFixtureGeometry.builtInParts(f);
  const g = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, f);
  return { ...p, backOff: g.backOff, faceOff: g.faceOff, gap: window.DraftFixtureGeometry.wallGapOf(f) };
}, id);

test('BUILT-INS chip on the BEDROOM row (the old CLOSET chip gone, jb 1 Dec 2026): a press arms the CLOSET SHELF, hover offers all four; shelves and rod take two clicks along a wall, SIDE PANEL one; all tight to the wall', async ({ page }) => {
  const { at } = await open(page, [], 'build');
  const row = page.locator('[data-tool-group="fixture-bedroom"]');
  const chip = row.locator('[data-fixture-pop="built-ins"]');
  await expect(chip).toHaveText('BUILT-INS');
  await expect(row.locator('[data-fixture-kind="closet"]')).toHaveCount(0);
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => fixtureKindId)).toBe('closetshelf');
  const pop = page.locator('#built-in-pop');
  await chip.hover();
  await expect(pop).toBeVisible();
  for (const [id, label] of [['closetshelf', 'CLOSET SHELF'], ['pantryshelf', 'PANTRY SHELF'], ['sidepanel', 'SIDE PANEL'], ['rod', 'ROD']]) {
    await expect(pop.locator(`[data-fixture-kind="${id}"]`)).toHaveText(label);
  }
  const arm = async id => {
    await chip.hover();
    await pop.locator(`[data-fixture-kind="${id}"]`).click();
    await expect(pop).toBeHidden();
  };
  const twoClicks = async (id, a, b) => {
    await arm(id);
    for (const x of [a, b]) {
      const [px, py] = at(x, 1);
      await page.mouse.move(px, py);
      await page.mouse.click(px, py);
    }
  };
  await twoClicks('pantryshelf', -9, -5);
  await twoClicks('closetshelf', -4, 1);
  await twoClicks('rod', 2, 5);
  await arm('sidepanel');
  const [px, py] = at(7, 1);
  await page.mouse.move(px, py);
  await page.mouse.click(px, py);

  const d = await saved(page);
  const byKind = k => d.fixtures.find(f => f.kind === k);
  expect(d.fixtures.map(f => f.kind).sort()).toEqual(['closetshelf', 'pantryshelf', 'rod', 'sidepanel']);
  expect([r3(byKind('pantryshelf').width), r3(byKind('pantryshelf').depth)]).toEqual([4, 1]);
  // A NEW PANTRY STANDS ON BOTH ITS SIDES (jb, 2 Dec 2026); a closet shelf does not.
  expect([byKind('pantryshelf').panelL, byKind('pantryshelf').panelR]).toEqual([true, true]);
  expect([byKind('closetshelf').panelL, byKind('closetshelf').panelR]).toEqual([undefined, undefined]);
  expect([r3(byKind('closetshelf').width), r3(byKind('closetshelf').depth)]).toEqual([5, 1.5]);
  expect([r3(byKind('rod').width), r3(byKind('rod').depth)]).toEqual([3, 1]);
  expect([r3(byKind('sidepanel').width * 12), r3(byKind('sidepanel').depth)]).toEqual([0.75, r3(22 / 12)]);

  // jb's defaults: pantry 3'-0" / 4'-6" / 6'-0"; closet 6'-0" with the rod
  // 1'-0" off the wall at 5'-6"; side panel 6'-0"; a ROD 5'-6".
  const pan = await parts(page, 'pantryshelf');
  expect(pan.shelves.map(s => s.h)).toEqual([3, 4.5, 6]);
  expect(r3(pan.thick * 12)).toBe(0.75);
  expect(pan.gap, 'no half inch off the wall').toBe(0);
  expect(r3(pan.backOff)).toBe(r3(pan.faceOff));
  const clo = await parts(page, 'closetshelf');
  expect([clo.shelves.map(s => s.h), clo.rod]).toEqual([[6], { h: 5.5, off: 1 }]);
  expect((await parts(page, 'sidepanel')).panelH).toBe(6);
  // DRAWN its own 3/4", not held to the half foot other pieces are.
  const panelAlong = await page.evaluate(() => {
    const g = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, drawing.fixtures.find(f => f.kind === 'sidepanel'));
    return g.alongEnd - g.alongStart;
  });
  expect(r3(panelAlong * 12)).toBe(0.75);
  expect((await parts(page, 'rod')).rod).toEqual({ h: 5.5, off: 1 });
});

test('on plan: wood fill, the rod a light dashed line, the pantry says how many shelves', async ({ page }) => {
  await open(page, [PANTRY(), CLOSET()]);
  const texts = await page.evaluate(() => window.__texts);
  expect(texts).toContain('3 SHELVES');
  expect(texts.filter(t => /SHELF & ROD|^SHELF$/.test(t)), 'a closet shelf carries no words (jb, 1 Dec 2026)').toEqual([]);
  const dashes = await page.evaluate(() => window.__dashes);
  expect(dashes).toContain('[6,4]');
});

test('OBJ / PROP: edit a shelf height, add one, take one out, give one its own depth; UNDO; the file keeps them', async ({ page }) => {
  const { at } = await open(page, [PANTRY()]);
  await pick(page, at, 'pan');
  const slot = page.locator('#props-slot');
  await expect(slot.locator('[data-built-in-shelves-head]')).toHaveText('SHELVES (3)');
  await expect(slot.locator('[data-prop-field="thickness"]')).toHaveValue('0\'-0 3/4"');
  const height = i => slot.locator(`[data-built-in-shelf-height="${i}"]`);
  const depth = i => slot.locator(`[data-built-in-shelf-depth="${i}"]`);
  await expect(height(0)).toHaveValue('3\'-0"');
  await expect(height(2)).toHaveValue('6\'-0"');

  // The bottom shelf down to 1'-6", and 1'-0" deep of its own.
  await height(0).fill('1-6');
  await height(0).press('Enter');
  await depth(0).fill('1');
  await depth(0).press('Enter');
  let d = await saved(page);
  expect(d.fixtures[0].shelves).toEqual([{ h: 1.5, d: 1 }, { h: 4.5 }, { h: 6 }]);

  // + ADD SHELF: 1'-6" over the top one.
  await slot.locator('[data-built-in-shelf-add]').click();
  await expect(slot.locator('[data-built-in-shelves-head]')).toHaveText('SHELVES (4)');
  d = await saved(page);
  expect(d.fixtures[0].shelves.map(s => s.h)).toEqual([1.5, 4.5, 6, 7.5]);

  // x takes the 4'-6" one out; UNDO puts it back.
  await slot.locator('[data-built-in-shelf-remove="1"]').click();
  d = await saved(page);
  expect(d.fixtures[0].shelves.map(s => s.h)).toEqual([1.5, 6, 7.5]);
  await page.locator('#model-undo').click();
  d = await saved(page);
  expect(d.fixtures[0].shelves.map(s => s.h)).toEqual([1.5, 4.5, 6, 7.5]);

  // A shelf deeper than the piece is refused; DEPTH shallower than a
  // shelf's own brings that shelf back to it.
  await depth(2).fill('3');
  await depth(2).press('Enter');
  await expect(page.locator('#strip-message')).toContainText(/deeper than the piece/i);
  await slot.locator('[data-prop-field="depth"]').fill('0-9');
  await slot.locator('[data-prop-field="depth"]').press('Enter');
  d = await saved(page);
  expect([r3(d.fixtures[0].depth), d.fixtures[0].shelves[0]]).toEqual([0.75, { h: 1.5 }]);

  // A RELOAD KEEPS THEM.
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  d = await saved(page);
  expect(d.fixtures[0].shelves.map(s => s.h)).toEqual([1.5, 4.5, 6, 7.5]);
});

test('OBJ / PROP: a CLOSET SHELF\'s ROD goes off and on, its height and distance off the wall change', async ({ page }) => {
  const { at } = await open(page, [CLOSET()]);
  await pick(page, at, 'clo');
  const slot = page.locator('#props-slot');
  await expect(slot.locator('[data-prop-field="rod height"]')).toHaveValue('5\'-6"');
  await expect(slot.locator('[data-prop-field="rod off wall"]')).toHaveValue('1\'-0"');
  await slot.locator('[data-prop-field="rod height"]').fill('5-8');
  await slot.locator('[data-prop-field="rod height"]').press('Enter');
  await slot.locator('[data-prop-field="rod off wall"]').fill('0-11');
  await slot.locator('[data-prop-field="rod off wall"]').press('Enter');
  let d = await saved(page);
  expect([r3(d.fixtures[0].rodH), r3(d.fixtures[0].rodOff)]).toEqual([r3(68 / 12), r3(11 / 12)]);
  await slot.locator('[data-prop-row="rod"] [data-prop-value="off"]').click();
  await expect(slot.locator('[data-prop-field="rod height"]')).toHaveCount(0);
  d = await saved(page);
  expect(d.fixtures[0].rodOn).toBe(false);
  expect(await page.evaluate(() => window.DraftFixtureGeometry.builtInParts(drawing.fixtures[0]).rod)).toBeNull();
});

test('the file keeps a built-in\'s sizes and drops what is not one', async ({ page }) => {
  await open(page, []);
  const out = await page.evaluate(() => {
    const F = window.DraftDrawingFormat;
    const ids = new Set([3]);
    const base = { wallId: 'w', levelId: 3, offset: 2, width: 4, depth: 1.5, side: 1 };
    return F.fixtures([
      { ...base, id: 'a', kind: 'pantryshelf', shelves: [{ h: 6 }, { h: 'x' }, { h: 3, d: 1 }, { h: -1 }], thick: 1 / 12, rodH: 5 },
      { ...base, id: 'b', kind: 'closetshelf', rodH: 5.5, rodOff: 1, rodOn: false, height: 9 },
      { ...base, id: 'c', kind: 'sidepanel', height: 7, shelves: [{ h: 2 }] },
      { ...base, id: 'd', kind: 'rod', rodH: 5, rodOff: 3 },
    ], ids).map(({ id, shelves, thick, rodH, rodOff, rodOn, height }) => ({ id, shelves, thick, rodH, rodOff, rodOn, height }));
  });
  const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  expect(out.map(clean)).toEqual([
    { id: 'a', shelves: [{ h: 3, d: 1 }, { h: 6 }], thick: 1 / 12 },
    { id: 'b', rodH: 5.5, rodOff: 1, rodOn: false },
    { id: 'c', height: 7 },
    { id: 'd', rodH: 5 },
  ]);
});

test('in a section: each shelf at its height, the rod, the side panel; the cut fills them wood', async ({ page }) => {
  await open(page, []);
  const faces = await page.evaluate(() => {
    const FG = window.DraftFixtureGeometry;
    const tops = face => face.polys.map(p => Math.max(p[1], p[3], p[5], p[7]));
    const pan = FG.builtInFace({ kind: 'pantryshelf', width: 4, depth: 22 / 12 }, 'front');
    const side = FG.builtInFace({ kind: 'pantryshelf', width: 4, depth: 22 / 12, shelves: [{ h: 3, d: 1 }, { h: 6 }] }, 'side');
    const clo = FG.builtInFace({ kind: 'closetshelf', width: 4, depth: 1.5 }, 'side');
    const panel = FG.builtInFace({ kind: 'sidepanel', width: 0.75 / 12, depth: 22 / 12 }, 'side');
    return {
      pan: [pan.w, pan.wood, tops(pan)],
      side: side.polys.map(p => Math.max(p[0], p[2], p[4])),
      rodRing: clo.polys.length,
      panel: [panel.w, Math.max(...panel.polys[0].filter((v, i) => i % 2 === 1))],
      none: FG.builtInFace({ kind: 'toilet', width: 1.5, depth: 2 }, 'front'),
    };
  });
  expect(faces.pan).toEqual([48, true, [36, 54, 72]]);
  expect(faces.side, 'the 3\' shelf its own 1\'-0", the 6\' one the piece\'s 1\'-10"').toEqual([12, 22]);
  expect(faces.rodRing, 'the shelf and the rod').toBe(2);
  expect(faces.panel).toEqual([22, 72]);
  expect(faces.none).toBeNull();
});

// WALL TO WALL (jb, 29 Nov 2026: "the shelf should go to both sidewalls or
// the 3/4" vertical 6ft peice would be used at the end for no wall
// attachement"): an end pressed within a foot of a side wall runs to its
// face; an end with no wall near stays where it was pressed.
test('a shelf run goes to the side walls; an open end stays where it was pressed', async ({ page }) => {
  // A 2x4 back wall along z = 0 from x = 0 to 12, a side wall at x = 0 and
  // a short one at x = 6 standing out 3' (its faces at 5'-10 1/4" and 6'-1 3/4").
  const walls = [W('back', [0, 0], [12, 0], 'stud_2x4'), W('left', [0, 0], [0, -6], 'stud_2x4'),
    W('mid', [6, 0], [6, -3], 'stud_2x4')];
  const { at } = await open(page, [], 'build', walls);
  const chip = page.locator('[data-fixture-pop="built-ins"]');
  const pop = page.locator('#built-in-pop');
  const run = async (id, a, b) => {
    await chip.hover();
    await pop.locator(`[data-fixture-kind="${id}"]`).click();
    for (const x of [a, b]) {
      const [px, py] = at(x, -0.5);
      await page.mouse.move(px, py);
      await page.mouse.click(px, py);
    }
  };
  // Pressed 8" off the left wall and 7" short of the middle one.
  await run('closetshelf', 0.8, 5.25);
  // Pressed 7" past the middle wall, and 3' short of the back wall's end.
  await run('pantryshelf', 6.7, 9);
  const d = await saved(page);
  const ends = f => [r3(f.offset - f.width / 2), r3(f.offset + f.width / 2)];
  const face = 1.75 / 12;
  expect(ends(d.fixtures.find(f => f.kind === 'closetshelf')), 'wall to wall').toEqual([r3(face), r3(6 - face)]);
  const pan = ends(d.fixtures.find(f => f.kind === 'pantryshelf'));
  expect(pan[0], 'to the middle wall').toBe(r3(6 + face));
  expect(Math.abs(pan[1] - 9), 'the open end where it was pressed').toBeLessThan(0.1);
});

// ITS ENDS DRAG LIKE A WALL (jb, 30 Nov 2026: "CAN WE MAKE THE ENDs of the
// closet shelf/rod so i can click on it like a wall and extend or reduce the
// shelf to meet the wall (or where user chooses)" -- "like click on the edge
// than move it paralell like moving a wall" -- "the length will increase of
// decrease of both the rod and the shelf"). The held end goes with the hand,
// the other stays; a rod whose end stood there too goes with it; dragged
// past a side wall it stops at the face; one UNDO each.
test('a picked shelf: drag an end edge, the other end stays, the rod rides, it stops at a side wall; UNDO', async ({ page }) => {
  const walls = [W('back', [0, 0], [12, 0], 'stud_2x4'), W('left', [0, 3], [0, -3], 'stud_2x4'),
    W('mid', [8, 3], [8, -3], 'stud_2x4')];
  const shelf = { ...CLOSET({ offset: 2.25, width: 3.5 }), rodOn: false };
  const rod = { id: 'rod1', wallId: 'back', levelId: 3, view: 'plan', kind: 'rod', layer: 'A-FIXT',
    offset: 2.25, width: 3.5, depth: 1, side: 1 };
  const { at } = await open(page, [shelf, rod], 'drafting', walls);
  await pick(page, at, 'clo');
  const grip = end => page.evaluate(([i, e]) => {
    const f = drawing.fixtures.find(fx => fx.id === i);
    const g = window.DraftFixtureGeometry.builtInEndGrips(drawing.walls, f).find(x => x.end === e);
    return { x: (g.a.x + g.b.x) / 2, z: (g.a.z + g.b.z) / 2 };
  }, ['clo', end]);
  const drag = async (from, x) => {
    const [px, py] = at(from.x, from.z);
    await page.mouse.move(px, py);
    await page.mouse.down();
    for (const k of [0.25, 0.5, 0.75, 1]) {
      const [qx, qy] = at(from.x + (x - from.x) * k, from.z);
      await page.mouse.move(qx, qy);
    }
    await page.mouse.up();
  };
  const ends = f => [r3(f.offset - f.width / 2), r3(f.offset + f.width / 2)];
  const face = 1.75 / 12;
  // The right end dragged well past the middle wall: it stops at its face.
  await drag(await grip('hi'), 10);
  let d = await saved(page);
  expect(ends(d.fixtures.find(f => f.id === 'clo')), 'left end stays, right end at the wall').toEqual([0.5, r3(8 - face)]);
  expect(ends(d.fixtures.find(f => f.id === 'rod1')), 'the rod rides').toEqual([0.5, r3(8 - face)]);
  // The left end dragged in a foot and a half: the shelf is shorter.
  await drag(await grip('lo'), 2);
  d = await saved(page);
  const lo = ends(d.fixtures.find(f => f.id === 'clo'));
  expect(Math.abs(lo[0] - 2), 'where the hand let go').toBeLessThan(0.1);
  expect(lo[1]).toBe(r3(8 - face));
  expect(ends(d.fixtures.find(f => f.id === 'rod1'))).toEqual(lo);
  // And out past the left wall: stops at its face.
  await drag(await grip('lo'), -2);
  d = await saved(page);
  expect(ends(d.fixtures.find(f => f.id === 'clo'))).toEqual([r3(face), r3(8 - face)]);
  // One UNDO puts the last drag back, rod and all.
  await page.locator('#model-undo').click();
  d = await saved(page);
  expect(ends(d.fixtures.find(f => f.id === 'clo'))).toEqual(lo);
  expect(ends(d.fixtures.find(f => f.id === 'rod1'))).toEqual(lo);
});

// ITS CORNERS CATCH WHEN IT SLIDES (jb, 30 Nov 2026: "i think i need
// snapnodes to work on the closer corners and the wall corners once i try
// to move it to line up"): slid along its wall to within the snap reach of
// a side wall, its end goes to the wall's face, the orange ring on it.
test('a shelf slid along its wall: its end catches a side wall\'s face', async ({ page }) => {
  const walls = [W('back', [0, 0], [12, 0], 'stud_2x4'), W('mid', [8, 3], [8, -3], 'stud_2x4')];
  const face = 1.75 / 12;
  // Its right end an inch short of the middle wall's face.
  const { at } = await open(page, [CLOSET({ offset: 6 - (face + 1 / 12) / 2, width: 4 - face - 1 / 12 })], 'drafting', walls);
  await pick(page, at, 'clo');
  const c = await page.evaluate(() => window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, drawing.fixtures[0]).center);
  await page.mouse.move(...at(c.x, c.z));
  await page.mouse.down();
  await page.mouse.move(...at(c.x + 0.5, c.z), { steps: 3 });
  await page.mouse.move(...at(c.x + 0.06, c.z), { steps: 3 });
  const lit = await page.evaluate(() => !!moveDrag?.lit);
  await page.mouse.up();
  expect(lit, 'the ring shows what caught').toBe(true);
  const d = await saved(page);
  const f = d.fixtures[0];
  expect(r3(f.offset + f.width / 2), 'its end on the face').toBe(r3(8 - face));
  expect(r3(f.width), 'a slide keeps its length').toBe(r3(4 - face - 1 / 12));
});

// ITS OWN SIDE PANELS (jb, 30 Nov 2026: "on the closet shelf/rod can we
// allow the user to change in OBJ PROP. so it can have a 3/4" ply side self
// supporting 'wall' edge of cabinet from floor to 6' shelf 1'6 from wall.
// allow user to turn on or off the side panels for each side" -- "Left &
// right"). Off by default; each on or off; floor to the top shelf, the
// piece's depth, the shelf's 3/4"; on plan at its end, in the views.
test('OBJ / PROP: a CLOSET SHELF\'s LEFT and RIGHT PANEL go on and off; floor to the top shelf, its depth; UNDO; the file keeps them', async ({ page }) => {
  const { at } = await open(page, [CLOSET(), { ...PANTRY({ id: 'pan2', offset: 4, side: -1 }) }]);
  await pick(page, at, 'clo');
  const slot = page.locator('#props-slot');
  const left = slot.locator('[data-built-in-panel="left"]');
  const right = slot.locator('[data-built-in-panel="right"]');
  await expect(left.locator('[data-prop-value="off"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(right.locator('[data-prop-value="off"]')).toHaveAttribute('aria-pressed', 'true');
  await left.locator('[data-prop-value="on"]').click();
  let d = await saved(page);
  expect([d.fixtures[0].panelL, d.fixtures[0].panelR]).toEqual([true, undefined]);
  await slot.locator('[data-built-in-panel="right"] [data-prop-value="on"]').click();
  d = await saved(page);
  expect([d.fixtures[0].panelL, d.fixtures[0].panelR]).toEqual([true, true]);
  const faces = await page.evaluate(() => {
    const FG = window.DraftFixtureGeometry;
    const f = drawing.fixtures.find(x => x.id === 'clo');
    const front = FG.builtInFace(f, 'front');
    const side = FG.builtInFace(f, 'side');
    const box = poly => { const xs = poly.filter((_, i) => i % 2 === 0), ys = poly.filter((_, i) => i % 2 === 1);
      return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map(n => Math.round(n * 100) / 100); };
    return { front: front.polys.map(box), side: box(side.polys[0]),
      ends: FG.builtInPanelEnds(f), flipped: FG.builtInPanelEnds({ ...f, side: -1, panelR: false }) };
  });
  // 5' wide: the left board at -30 to -29.25, the right at 29.25 to 30, both
  // floor to 72"; the shelf between them.
  expect(faces.front[0]).toEqual([-30, -29.25, 0, 72]);
  expect(faces.front[1]).toEqual([29.25, 30, 0, 72]);
  expect(faces.front[2]).toEqual([-29.25, 29.25, 71.25, 72]);
  expect(faces.side, '1\'-6" deep, floor to 6\'-0"').toEqual([0, 18, 0, 72]);
  expect(faces.ends).toEqual({ lo: true, hi: true });
  expect(faces.flipped, 'on the wall\'s other side LEFT is its high end').toEqual({ lo: false, hi: true });
  await page.locator('#model-undo').click();
  d = await saved(page);
  expect([d.fixtures[0].panelL, d.fixtures[0].panelR]).toEqual([true, undefined]);
  await pick(page, at, 'clo');
  await slot.locator('[data-built-in-panel="left"] [data-prop-value="off"]').click();
  d = await saved(page);
  expect(d.fixtures[0].panelL).toBeUndefined();
});

// A SHELF IN A SMALL CLOSET (jb, 1 Dec 2026: "i'm having a hard time getting
// the shelf and rods in this closet, can you adjust the rules make it easier
// to place"). jb's TIMBER 2nd floor closet, 2'-3" wide and 5'-4" deep: the
// first press, a foot in, was nearer the closet's front wall than the side
// wall the shelf goes on, so the second press restarted the run. Now the
// second press takes the wall both presses run along, and the ends go to
// the walls' faces.
test('in a small closet: two presses along the side wall put the shelf on it, whichever wall the first press was nearest', async ({ page }) => {
  const walls = [W('ext', [-14, -19.5], [-4, -19.5], 'stud_2x6'), W('a', [-10.08, -10], [-10.08, -19.04], 'stud_2x4'),
    W('b', [-7.79, -13.65], [-7.79, -19.04], 'stud_2x4'), W('top', [-7.79, -13.65], [-12, -13.65], 'stud_2x4')];
  const { at } = await open(page, [], 'build', walls);
  const chip = page.locator('[data-fixture-pop="built-ins"]');
  await chip.hover();
  await page.locator('#built-in-pop [data-fixture-kind="closetshelf"]').click();
  for (const [x, z] of [[-9.5, -14.0], [-9.5, -18.8]]) {
    await page.mouse.move(...at(x, z));
    await page.mouse.click(...at(x, z));
  }
  const d = await saved(page);
  expect(d.fixtures.length).toBe(1);
  const f = d.fixtures[0];
  expect(f.wallId, 'on the side wall it runs along').toBe('a');
  const face = 1.75 / 12;
  expect([r3(f.offset - f.width / 2), r3(f.offset + f.width / 2)], 'from the front wall\'s face to the back wall\'s')
    // ...on past the side wall's own end to the back wall's face (2x6 on its centre).
    .toEqual([r3(3.65 + face), r3(9.5 - 2.75 / 12)]);
});

// ACROSS THE BACK, BETWEEN TWO SHORT SIDE WALLS (jb, 1 Dec 2026): the side
// walls stop at the back wall's face, short of its line; both ends still go
// to their faces.
test('in a small closet: a shelf across the back runs from side wall face to side wall face', async ({ page }) => {
  // As jb's: the side walls stop 5'-4 3/4" down, short of the back wall's line.
  const walls = [W('ext', [-14, -19.5], [-4, -19.5], 'stud_2x6'), W('a', [-10.08, -13.65], [-10.08, -19.04], 'stud_2x4'),
    W('b', [-7.79, -13.65], [-7.79, -19.04], 'stud_2x4'), W('top', [-7.79, -13.65], [-12, -13.65], 'stud_2x4')];
  const { at } = await open(page, [], 'build', walls);
  await page.locator('[data-fixture-pop="built-ins"]').hover();
  await page.locator('#built-in-pop [data-fixture-kind="closetshelf"]').click();
  for (const [x, z] of [[-9.6, -18.6], [-8.2, -18.6]]) {
    await page.mouse.move(...at(x, z));
    await page.mouse.click(...at(x, z));
  }
  const d = await saved(page);
  expect(d.fixtures.length).toBe(1);
  const f = d.fixtures[0];
  expect(f.wallId).toBe('ext');
  const face = 1.75 / 12;
  // Along 'ext' from x = -14: the faces at x = -10.08 + 1 3/4" and -7.79 - 1 3/4".
  expect([r3(f.offset - f.width / 2), r3(f.offset + f.width / 2)]).toEqual([r3(14 - 10.08 + face), r3(14 - 7.79 - face)]);
});

// PANTRY SHELVES "AREN'T PLACING" (jb, 2 Dec 2026, TIMBER MAIN FL): a CORNER
// cabinet picked and slid with MOVE, MOVE still lit, then BUILT-INS > PANTRY
// SHELF armed -- every press on the wall went to MOVE and no shelf went in.
// Arming the tool puts MOVE down. New pantries come 1'-0" deep with a 3/4"
// side at each end down to the floor, even against a wall, and OBJ / PROP
// takes either side off.
test('pantry shelf with a picked cabinet still under MOVE: arming the tool ends MOVE and two presses place it, 1\'-0" deep, both sides on', async ({ page }) => {
  const walls = [W('back', [-10, 0], [10, 0], 'stud_2x4'), W('front', [-10, -12], [10, -12], 'stud_2x4'),
    W('part', [-6, 0], [-6, 6], 'stud_2x4')];
  const cab = { id: 'cab', wallId: 'front', levelId: 3, view: 'plan', kind: 'cabinet', layer: 'A-FIXT', offset: 15, width: 3, depth: 2, side: 1 };
  const { at } = await open(page, [cab], 'build', walls);
  await pick(page, at, 'cab');
  await page.locator('#model-move').click();
  await expect(page.locator('#model-move')).toHaveAttribute('aria-pressed', 'true');
  await h.showLeftPane(page, 'build');
  await page.locator('[data-fixture-pop="built-ins"]').hover();
  await page.locator('#built-in-pop [data-fixture-kind="pantryshelf"]').click();
  await expect(page.locator('#model-move')).not.toHaveAttribute('aria-pressed', 'true');
  // Along the short partition, ending at the back wall's face.
  for (const [x, z] of [[-5.5, 0.5], [-5.5, 5]]) {
    await page.mouse.move(...at(x, z));
    await page.mouse.click(...at(x, z));
  }
  const d = await saved(page);
  const pan = d.fixtures.find(f => f.kind === 'pantryshelf');
  expect(pan, 'the pantry went in').toBeTruthy();
  expect(pan.wallId).toBe('part');
  expect(r3(pan.depth)).toBe(1);
  expect([pan.panelL, pan.panelR]).toEqual([true, true]);
  const cabNow = d.fixtures.find(f => f.id === 'cab');
  expect(r3(cabNow.offset), 'the cabinet did not move').toBe(15);
  const p = await parts(page, 'pantryshelf');
  expect(p.ends).toEqual({ left: true, right: true });
  expect(p.endH, 'the sides stand from the floor to the top shelf').toBe(6);

  // OFF in OBJ / PROP takes one side away, and it stays away through a save.
  await pick(page, at, pan.id);
  await page.locator('[data-built-in-panel="left"] [data-prop-choice="off"], [data-built-in-panel="left"] button:has-text("OFF")').first().click();
  const d2 = await saved(page);
  const pan2 = d2.fixtures.find(f => f.kind === 'pantryshelf');
  expect([pan2.panelL, pan2.panelR]).toEqual([undefined, true]);
});

// MIDDLE SUPPORT (jb, 2 Dec 2026: "allow th user to add "MIDDLE SUPPORT" and
// divide the space evenly based on how many middle peices they ask for allow
// for 0-3 middle peices"). OBJ / PROP 0 to 3; each a 3/4" board floor to the
// top shelf, its depth deep, the space between the sides split evenly; the
// shelves cut into bays between them, on its views and in 3D. UNDO; saved.
test('OBJ / PROP: a PANTRY SHELF\'s MIDDLE SUPPORT 0-3 splits the run evenly; front view and 3D show the boards and the bays; UNDO; the file keeps it', async ({ page }) => {
  const { at } = await open(page, [PANTRY({ width: 5, depth: 1, panelL: true, panelR: true })]);
  await pick(page, at, 'pan');
  const row = page.locator('[data-built-in-mids]').first();
  await expect(row.locator('[data-prop-value="0"]')).toHaveAttribute('aria-pressed', 'true');
  await row.locator('[data-prop-value="2"]').click();
  await expect(row.locator('[data-prop-value="2"]')).toHaveAttribute('aria-pressed', 'true');
  expect((await parts(page, 'pan')).mids).toBe(2);
  // Inside the 3/4" sides, 5'-0" less 2 x 3/4" = 58 1/2"; two more boards
  // leave 57", three bays of 19".
  const spans = await page.evaluate(() => window.DraftFixtureGeometry.builtInMiddleSpans(0, 60, 0.75, 0.75, 0.75, 2));
  expect(spans.map(s => s.map(r3))).toEqual([[19.75, 20.5], [39.5, 40.25]]);
  const front = await page.evaluate(() => window.DraftFixtureGeometry.builtInFace(drawing.fixtures[0], 'front'));
  // 2 sides + 2 middles + 3 shelves x 3 bays.
  expect(front.polys ? front.polys.length : front.length).toBe(2 + 2 + 9);
  // UNDO puts it back to none; REDO-free: pick 3 then 0.
  await page.keyboard.press('Control+z');
  expect((await parts(page, 'pan')).mids).toBe(0);
  await pick(page, at, 'pan');
  await page.locator('[data-built-in-mids] [data-prop-value="3"]').first().click();
  let d = await saved(page);
  expect(d.fixtures[0].mids).toBe(3);
  await page.locator('[data-built-in-mids] [data-prop-value="0"]').first().click();
  d = await saved(page);
  expect(d.fixtures[0].mids).toBeUndefined();
});
