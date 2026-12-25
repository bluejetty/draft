// ELEVATORS (jb, 17 Dec 2026), on North Point: "we need a special BUILD
// button for it, and allow the users to change properties ... we can start
// with how the Sask Shines one is sizewise"; "most of how we design the
// elevator should be within the OBJ PROP"; "similar to how the stairs are
// designed (nobody actually draws anything its just based on its
// properties)".
//
// elevators.js is the record and how a plan draws it; model/37-elevators.js
// the tool, the plan on MODEL's canvas, the pick, the drag and the panel.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const SHOTS = process.env.ELEVATOR_SHOTS || '';
const M = (id, a, b, levelId = 3) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId, view: 'plan', wallType: 'stud_2x6', baseHeight: 0, topHeight: 9 });
const RING = [[0, 0], [30, 0], [30, 20], [0, 20]];
const FIXTURE = (extra = {}) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 40,
  walls: [3, 5].flatMap(lv => RING.map((a, i) => M(`w${lv}${i}`, a, RING[(i + 1) % 4], lv))),
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [], fenestrations: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  ...extra,
});

async function open(page, file, level = 3) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing');
  }, file);
  await page.goto(`/MODEL.html?left=1&right=1&level=${level}&view=plan&mode=day`);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.evaluate(() => { view.cx = 15; view.cz = 10; view.scale = 26; paint(); });
}
const onPlan = page => page.evaluate(() => JSON.parse(document.getElementById('plan').getAttribute('data-elevators') || 'null'));
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
// UNDO as the drafter presses it, with nothing typed-in holding the keys.
const undo = async page => {
  await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await page.keyboard.press('Control+z');
};

test('ELEVATOR: one click places the Sask Shines shaft, lean, serving this floor and the one above', async ({ page }) => {
  await open(page, FIXTURE());
  await page.evaluate(() => setTool('elevator'));
  const { at } = await h.planFrame(page);
  const [x, y] = at(10, 8);
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
  await expect.poll(() => page.evaluate(() => (drawing.elevators || []).length)).toBe(1);
  const placed = await page.evaluate(() => drawing.elevators[0]);
  // Kept lean: the Sask Shines sizes are elevators.js DEFAULTS, not written.
  expect(Object.keys(placed).sort()).toEqual(['at', 'id', 'levelId']);
  expect(placed.levelId).toBe(3);
  expect(placed.at.x).toBeCloseTo(10, 1);
  expect(placed.at.z).toBeCloseTo(8, 1);
  const [e] = await onPlan(page);
  expect(e.role).toBe('shaft');
  expect(e.floors).toEqual([3, 5]);
  // 6'-2" + 2 x 3 1/2" = 6'-9" across; 7'-5" + 7" = 8'-0" deep.
  const xs = e.outside.map(p => p.x), zs = e.outside.map(p => p.z);
  expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(6.75, 4);
  expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(8, 4);
  // Picked, with its panel up.
  await expect(page.locator('[data-elevator-panel]')).toBeVisible();
  await expect(page.locator('[data-elevator-says]')).toContainText('6\'-2" X 7\'-5" INSIDE');
  await expect(page.locator('[data-elevator-says]')).toContainText('SERVES MAIN FL, 2ND FL');
  await shot(page, 'elevator-placed');
});

test('ELEVATOR: OBJ / PROP sets its sizes, door and floors; each change one UNDO; only what differs is kept', async ({ page }) => {
  await open(page, FIXTURE({ elevators: [{ id: 'elevator-1', levelId: 3, at: { x: 10, z: 8 } }] }));
  await page.evaluate(() => { setSelection([{ type: 'elevator', item: drawing.elevators[0] }]); paint(); });
  await expect(page.locator('[data-elevator-panel]')).toBeVisible();
  const field = async (name, v) => {
    const f = page.locator(`[data-elevator-field="${name}"] input`);
    await f.fill(String(v));
    await f.press('Enter');
  };
  await field('width', 80);
  await field('depth', 96);
  await expect.poll(() => page.evaluate(() => drawing.elevators[0])).toMatchObject({ insideWIn: 80, insideDIn: 96 });
  await page.locator('[data-elevator-chip="right"]').click();
  expect(await page.evaluate(() => drawing.elevators[0].doorSide)).toBe('right');
  await page.locator('[data-elevator-turn]').click();
  expect(await page.evaluate(() => drawing.elevators[0].turn)).toBe(1);
  await field('floors', 1);
  expect(await page.evaluate(() => drawing.elevators[0].floors)).toBe(1);
  // Back to the default: the key goes, the record stays lean.
  await page.locator('[data-elevator-chip="front"]').click();
  expect(await page.evaluate(() => 'doorSide' in drawing.elevators[0])).toBe(false);
  // UNDO, one step at a time.
  await undo(page);
  await expect.poll(() => page.evaluate(() => drawing.elevators[0].doorSide)).toBe('right');
  await undo(page);
  await expect.poll(() => page.evaluate(() => drawing.elevators[0].floors)).toBe(undefined);
});

for (const [level, roles] of [[3, ['shaft']], [5, ['shaft']], [1, ['pit']], [7, []]]) {
  test(`ELEVATOR: on level ${level} it is ${roles.length ? roles[0] : 'not drawn'} -- every floor it serves, its pit dashed under them, nowhere else`, async ({ page }) => {
    await open(page, FIXTURE({ elevators: [{ id: 'elevator-1', levelId: 3, at: { x: 10, z: 8 } }] }), level);
    await expect.poll(async () => ((await onPlan(page)) || []).map(e => e.role)).toEqual(roles);
    if (level === 1) await shot(page, 'elevator-pit');
  });
}
test('ELEVATOR: serving one floor, it is not drawn upstairs', async ({ page }) => {
  await open(page, FIXTURE({ elevators: [{ id: 'elevator-1', levelId: 3, at: { x: 10, z: 8 }, floors: 1 }] }), 5);
  await expect.poll(async () => (await onPlan(page)) || []).toEqual([]);
});

test('ELEVATOR: picked, a press on it drags it; the arrows and DELETE work as on anything picked; UNDO puts it back', async ({ page }) => {
  await open(page, FIXTURE({ elevators: [{ id: 'elevator-1', levelId: 3, at: { x: 10, z: 8 } }] }));
  const { at } = await h.planFrame(page);
  const [x, y] = at(10, 8);
  await page.mouse.click(x, y);
  await expect(page.locator('[data-elevator-panel]')).toBeVisible();
  const [x2, y2] = at(14, 10);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x2, y2, { steps: 8 });
  await page.mouse.up();
  const moved = await page.evaluate(() => drawing.elevators[0].at);
  expect(moved.x).toBeCloseTo(14, 1);
  expect(moved.z).toBeCloseTo(10, 1);
  await undo(page);
  await expect.poll(() => page.evaluate(() => drawing.elevators[0].at)).toEqual({ x: 10, z: 8 });
  await page.keyboard.press('Delete');
  await expect.poll(() => page.evaluate(() => drawing.elevators.length)).toBe(0);
  await undo(page);
  await expect.poll(() => page.evaluate(() => drawing.elevators.length)).toBe(1);
});

test('ELEVATOR: saved and opened again, it comes back as it was', async ({ page }) => {
  const elev = { id: 'elevator-1', levelId: 3, at: { x: 10, z: 8 }, turn: 1, insideWIn: 80, doorSide: 'left', floors: 2, pitIn: 18 };
  await open(page, FIXTURE({ elevators: [elev, { id: 'junk', levelId: 99, at: { x: 0, z: 0 } }] }));
  // The one on a level the drawing has not got is dropped on the way in.
  const kept = { ...elev };
  delete kept.floors;   // 2 is the default: not kept
  expect(await page.evaluate(() => drawing.elevators)).toEqual([kept]);
  const out = await page.evaluate(() => {
    const s = serializeDrawing({ trim: false });
    return (typeof s === 'string' ? JSON.parse(s) : s).elevators;
  });
  expect(out).toEqual([{ id: 'elevator-1', levelId: 3, at: { x: 10, z: 8 }, turn: 1, insideWIn: 80, doorSide: 'left', pitIn: 18 }]);
});

// ── ON THE SHEETS AND IN HOLOGRAMS ──────────────────────────────────────

// Dark ink in the middle of each wall block of the shaft, and the shaft's
// inside left white but for the dashed X: what LAYOUT's plan painter prints.
async function layoutInk(page, drawing, levelId) {
  return page.evaluate(([saved, lv]) => {
    const canvas = document.createElement('canvas');
    canvas.width = 800; canvas.height = 600;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 800, 600);
    const toS = p => ({ x: 100 + p.x * 20, y: 100 + p.z * 20 });
    window.DraftLayoutPlan.drawPlan(ctx, toS, saved, lv, { levelMarks: false, inkScale: 1 });
    const EL = window.DraftElevators;
    const dark = (x, z) => {
      const s = toS({ x, z });
      const d = ctx.getImageData(Math.round(s.x) - 1, Math.round(s.y) - 1, 3, 3).data;
      let min = 255;
      for (let k = 0; k < d.length; k += 4) min = Math.min(min, d[k], d[k + 1], d[k + 2]);
      return min < 120;
    };
    const e = saved.elevators[0];
    const walls = EL.wallBodies(e).map(r => dark((r[0].x + r[2].x) / 2, (r[0].z + r[2].z) / 2));
    // The pad's edge is dashed: some of a run of samples along it are ink.
    const pad = EL.pitRings(e).pad;
    let padInk = 0;
    for (let k = 1; k < 20; k++) if (dark(pad[0].x + (pad[1].x - pad[0].x) * k / 20, pad[0].z)) padInk += 1;
    return { walls, padEdge: padInk >= 5 };
  }, [drawing, levelId]);
}

test('ELEVATOR on the CONSTRUCTION LAYOUT: its walls print on MAIN FL and 2ND FL, its pit on the FOUNDATION sheet', async ({ page }) => {
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  const d = FIXTURE({ elevators: [{ id: 'elevator-1', levelId: 3, at: { x: 10, z: 8 } }] });
  const main = await layoutInk(page, d, 3);
  expect(main.walls).toEqual([true, true, true, true, true]);
  const up = await layoutInk(page, d, 5);
  expect(up.walls).toEqual([true, true, true, true, true]);
  const fdn = await layoutInk(page, d, 1);
  expect(fdn.walls.every(v => !v)).toBe(true);
  expect(fdn.padEdge).toBe(true);
});

test('ELEVATOR in a hologram: an ELEVATOR.draft brought into a building shows on its floors in MODEL', async ({ page }) => {
  const lift = { ...FIXTURE({ elevators: [{ id: 'elevator-1', levelId: 3, at: { x: 0, z: 0 } }] }), walls: [], suiteKind: 'commercial' };
  const holo = { id: 'hologram-1', name: 'ELEVATOR', x: 20, z: 6, angleDeg: 90, pivotX: 0, pivotZ: 0, hidden: false, flip: false,
    mode: 'suite', source: lift, layer: 'HOLOGRAM' };
  await open(page, FIXTURE({ holograms: [holo] }), 5);
  // Turned 90: 8'-0" across x, 6'-9" along z, around 20,6.
  const ink = await page.evaluate(() => {
    const c = document.getElementById('plan');
    const ctx = c.getContext('2d');
    const dpr = c.width / c.getBoundingClientRect().width;
    const at = p => { const s = toS({ x: p.x, y: 0, z: p.z }); return [Math.round(s.x * dpr), Math.round(s.y * dpr)]; };
    const dark = (x, z) => {
      const [px, py] = at({ x, z });
      const d = ctx.getImageData(px - 1, py - 1, 3, 3).data;
      let min = 255;
      for (let k = 0; k < d.length; k += 4) min = Math.min(min, d[k], d[k + 1], d[k + 2]);
      return min < 140;
    };
    // The back wall of the turned shaft is on the -x side (its front was -z, turned 90 to +x... read both sides).
    return { west: dark(20 - 4 + 0.15, 6), east: dark(20 + 4 - 0.15, 6), middle: dark(20, 6.6) };
  });
  await shot(page, 'elevator-hologram');
  // A solid wall on one side (the back), the door gap's jambs on the other.
  expect(ink.west || ink.east).toBe(true);
});

// jb, 24 Dec 2026, on North Point: it "doesn't appear to allow NODES to
// appear on the corners of the" elevator.
const inHand = async (page, at = { x: 12, z: 9 }, extra = {}) => {
  await open(page, FIXTURE({ elevators: [{ id: 'e1', levelId: 3, at }], ...extra }));
  await page.evaluate(() => {
    footOn = false; tsquareOn = false; snapOn = true;
    setSelection([{ type: 'elevator', item: drawing.elevators[0] }]);
    paint();
  });
  return (await h.planFrame(page)).at;
};
const ringOf = page => page.evaluate(() => window.DraftElevators.outside(drawing.elevators[0]).map(p => [p.x, p.z]));

test('ELEVATOR: its corners, outside and in, are nodes for any tool, and its own are out while it moves', async ({ page }) => {
  await inHand(page);
  const got = await page.evaluate(() => {
    const EL = window.DraftElevators, e = drawing.elevators[0];
    const caught = p => { const s = drawSnap({ x: p.x + 0.05, z: p.z + 0.04 }); return !!s.node && Math.hypot(s.pt.x - p.x, s.pt.z - p.z) < 1e-9; };
    return { out: EL.outside(e).map(caught), in: EL.inside(e).map(caught),
      own: magnetExcluding([e.at]).nodes.some(v => v.elevatorAt) };
  });
  expect(got).toEqual({ out: [true, true, true, true], in: [true, true, true, true], own: false });
});

test('ELEVATOR: M takes it by a corner and puts that corner exactly on a wall corner; UNDO puts it back', async ({ page }) => {
  const at = await inHand(page);
  const ring = await ringOf(page);
  const corner = [...ring].sort((a, b) => a[0] + a[1] - b[0] - b[1])[0];   // top left
  const goal = await page.evaluate(() => {   // the room's inside top left corner
    const c = window.DraftGeometry2D.wallFaceCorners(drawing.walls.filter(w => w.levelId === 3), () => 5.5 / 12);
    return c.map(p => [p.x, p.z]).filter(p => p[0] > 0 && p[1] > 0).sort((a, b) => a[0] + a[1] - b[0] - b[1])[0];
  });
  await page.keyboard.press('m');
  await page.mouse.move(...at(corner[0] + 0.05, corner[1] + 0.05));
  await page.mouse.down();
  await page.mouse.move(...at(4, 4), { steps: 4 });
  await page.mouse.move(...at(goal[0] + 0.06, goal[1] + 0.05), { steps: 4 });
  await page.mouse.up();
  const now = [...await ringOf(page)].sort((a, b) => a[0] + a[1] - b[0] - b[1])[0];
  expect(Math.hypot(now[0] - goal[0], now[1] - goal[1]), `${now} on ${goal}`).toBeLessThan(1e-4);
  await undo(page);
  expect(await page.evaluate(() => drawing.elevators[0].at)).toEqual({ x: 12, z: 9 });
});

test('ELEVATOR: dragged near a wall, its side goes flat against the face', async ({ page }) => {
  const at = await inHand(page);
  const ring = await ringOf(page);
  const left = Math.min(...ring.map(p => p[0]));
  const face = await page.evaluate(() => Math.max(...magnetSegs().filter(s => Math.abs(s.a.x - s.b.x) < 1e-6 && s.a.x < 2).map(s => s.a.x)));
  await page.mouse.move(...at(12, 9));
  await page.mouse.down();
  await page.mouse.move(...at(9, 9), { steps: 3 });
  await page.mouse.move(...at(12 - (left - face) + 0.12, 9), { steps: 5 });
  await page.mouse.up();
  const now = Math.min(...(await ringOf(page)).map(p => p[0]));
  expect(Math.abs(now - face), `${now} on ${face}`).toBeLessThan(1e-4);
});

test('ELEVATOR: the CEILING plan is not a floor it stops at', async ({ page }) => {
  await open(page, FIXTURE({ elevators: [{ id: 'e1', levelId: 5, at: { x: 12, z: 9 } }] }), 5);
  expect(await page.evaluate(() => [drawing.levels.some(l => l.id === 6), window.DraftElevators.floorsOf(drawing.elevators[0], drawing.levels)]))
    .toEqual([true, [5]]);
});

// jb, 24 Dec 2026, on North Point: "the elevator is resistance to FLIP, or
// ROTATE". Its middle went round and the shaft and its door stood still.
const doorNow = page => page.evaluate(() => {
  const e = drawing.elevators[0], EL = window.DraftElevators;
  const ends = EL.doorAt ? EL.doorAt(e) : null, r = v => Math.round(v * 100) / 100 + 0;
  return ends ? { x: r((ends[0].x + ends[1].x) / 2 - e.at.x), z: r((ends[0].z + ends[1].z) / 2 - e.at.z) } : null;
});
const openPicked = async (page, elev) => {
  await open(page, FIXTURE({ elevators: [{ id: 'e1', levelId: 3, at: { x: 12, z: 9 }, ...elev }] }));
  await page.evaluate(() => { setSelection([{ type: 'elevator', item: drawing.elevators[0] }]); paint(); });
};

test('ELEVATOR: ROTATE turns the shaft and its door where it stands; UNDO turns it back', async ({ page }) => {
  await openPicked(page, {});
  const lean = await page.evaluate(() => JSON.stringify(drawing.elevators));
  const door = await doorNow(page), out = (await onPlan(page))[0].outside;
  const size = ring => [Math.max(...ring.map(p => p.x)) - Math.min(...ring.map(p => p.x)), Math.max(...ring.map(p => p.z)) - Math.min(...ring.map(p => p.z))];
  expect([door.x, door.z < 0], 'the door is at the top to start').toEqual([0, true]);

  await page.locator('#model-rotate').click();
  await page.locator('[data-rotate-by="90"]').click();
  expect(await doorNow(page), 'a quarter clockwise: the door is on the right').toEqual({ x: -door.z, z: 0 });
  const turned = (await onPlan(page))[0];
  expect(turned.at).toEqual({ x: 12, z: 9 });
  expect(size(turned.outside).map(v => v.toFixed(2)), 'width and depth change over').toEqual(size(out).reverse().map(v => v.toFixed(2)));
  await page.locator('[data-rotate-by="90"]').click();
  expect(await doorNow(page), 'and again: at the bottom').toEqual({ x: 0, z: -door.z });
  await undo(page);
  await undo(page);
  expect(await page.evaluate(() => JSON.stringify(drawing.elevators))).toBe(lean);
});

test('ELEVATOR: FLIP and MIRROR carry the door across, on any side and any turn', async ({ page }) => {
  await openPicked(page, {});
  for (const turn of [0, 1, 2, 3]) {
    for (const doorSide of ['front', 'back', 'left', 'right']) {
      await page.evaluate(([t, d]) => Object.assign(drawing.elevators[0], { turn: t, doorSide: d }), [turn, doorSide]);
      const was = await doorNow(page), says = `turn ${turn}, door ${doorSide}`;
      await page.evaluate(() => flipSelection('x'));
      expect(await doorNow(page), `left for right, ${says}`).toEqual({ x: -was.x + 0, z: was.z });
      await page.evaluate(() => flipSelection('z'));
      expect(await doorNow(page), `then top for bottom, ${says}`).toEqual({ x: -was.x + 0, z: -was.z + 0 });
      await undo(page);
      await undo(page);
      expect(await doorNow(page), `UNDO, ${says}`).toEqual(was);
      // Across a 45 through its middle, x and z change over.
      await page.evaluate(() => {
        const { x, z } = drawing.elevators[0].at;
        transformSelection(reflectAcross({ x, z }, { x: x + 1, z: z + 1 }));
      });
      expect(await doorNow(page), `across a 45, ${says}`).toEqual({ x: was.z, z: was.x });
      await undo(page);
      expect(await doorNow(page), `UNDO of the 45, ${says}`).toEqual(was);
    }
  }
});

test('ELEVATOR: turned with the walls round it, it goes round with them', async ({ page }) => {
  await openPicked(page, {});
  const door = await doorNow(page);
  await page.evaluate(() => {
    setSelection([{ type: 'elevator', item: drawing.elevators[0] },
      ...drawing.walls.filter(w => w.levelId === 3).map(item => ({ type: 'wall', item }))]);
    rotateSelection(90);
  });
  expect(await doorNow(page)).toEqual({ x: -door.z, z: 0 });
  // The building's middle is 15, 10: 3 left and 1 up of it goes to 1 right and 3 up.
  const at = await page.evaluate(() => drawing.elevators[0].at);
  expect([at.x, at.z].map(v => Math.round(v * 100) / 100)).toEqual([16, 7]);
});
