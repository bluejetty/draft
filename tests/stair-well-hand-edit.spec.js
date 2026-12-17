// A STAIR'S OPENING SHAPED BY HAND, AND THE TALL WALL IT MAKES (jb, 1 Dec 2026).
//
// "i am going to need to remove the floor between the ext and the floor
// opening in some areas (will be a tall wall). i can't grab and manually
// adjust the stair opening but will need to be able too. so i can remove the
// 'edge peice'", and "will you be able to fill in the missing floor with a
// wall that will extend through the floor space even when a floor isn't
// there?".
//
// - FLOOR LAYOUT: a click inside a stair's well picks it (it used to fall
//   through to the OUTLINE under it); its corners and edges drag like a hole
//   drawn by hand, and it is then `handShaped`, so a change to the stair no
//   longer cuts it fresh over the drafter's edges.
// - An opening carried right out through an exterior wall to the floor's
//   edge leaves no floor under that wall (geometry-2d tallWallSpans): the
//   section draws the wall on down through the floor package, the elevation
//   carries the wall above's skin across the band there, the 3D has no floor.
//   An opening stopping at the wall's INSIDE face keeps the strip the wall
//   stands on (jb, 26 Nov), and is no tall wall.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const H = require('../proto/harness-env.js');

const P = (x, z) => ({ x, y: 0, z });
const BOX = [P(0, 0), P(-30, 0), P(-30, -20), P(0, -20)];
const wall = (id, a, b, levelId, view) => ({ id, start: a, end: b, levelId, view,
  wallType: view === 'foundation' ? 'concrete_8' : 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' });
const ring = (prefix, levelId, view) => BOX.map((a, i) => wall(`${prefix}-${i}`, a, BOX[(i + 1) % 4], levelId, view));
// The front wall (m-0 / s-0) runs (0,0) -> (-30,0); refLine left puts its
// body on the house side, z 0 .. -t. Its floor runs out to z = 0.
const WELL = [P(-5, -1), P(-5, -12), P(-9, -12), P(-9, -1)];
const STAIR = { id: 1, levelId: 5, view: 'plan', start: P(-7, -1.5), end: P(-7, -12), widthFt: 3,
  riseFt: 9, risers: 14, treadRunIn: 10, rail: 'left', shape: 'straight' };
const FILE = ({ well = WELL, handShaped = false } = {}) => ({
  version: 1, board: 'drafting',
  levels: [
    { id: 8, name: 'SITE', elev: 0, visible: true }, { id: 7, name: 'ROOF', elev: 18, visible: true },
    { id: 5, name: '2ND FL', elev: 9, visible: true }, { id: 3, name: 'MAIN FL', elev: 0, visible: true },
    { id: 1, name: 'FOUNDATION', elev: -10, visible: true },
  ],
  activeLevelIdx: 2,
  walls: [...ring('s', 5, 'plan'), ...ring('m', 3, 'plan'), ...ring('f', 1, 'foundation')],
  fenestrations: [], lines: [], outlines: [], groups: [], roofs: [], dimensions: [], cuts: [],
  shapes: [], stairs: [STAIR], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [], levelLocks: [], underlays: [],
  floors: [
    { id: 'main', levelId: 3, view: 'floor', structure: 'floor', thickness: 1.0521, points: BOX },
    { id: 'second', levelId: 5, view: 'floor', structure: 'floor', thickness: 1.0521, points: BOX },
  ],
  surfaceOpenings: [{ id: 'well', hostType: 'floor', hostId: 'second', levelId: 5, stairId: 1,
    points: well, ...(handShaped ? { handShaped: true } : {}) }],
});
// The well carried out through the front wall to the floor's edge.
const OUT = [P(-5, 0), P(-5, -12), P(-9, -12), P(-9, 0)];
// ... and only to the wall's inside face (2x6: 5 1/2").
const TO_FACE = [P(-5, -5.5 / 12), P(-5, -12), P(-9, -12), P(-9, -5.5 / 12)];

test('tallWallSpans: an opening out through the wall makes a tall stretch; one to the inside face does not', async ({ page }) => {
  await h.openEditor(page, { drawing: FILE(), url: '/MODEL.html?left=1&right=1', webgl: false });
  const got = await page.evaluate(([out, toFace]) => {
    const G = window.DraftGeometry2D;
    const w = { start: { x: 0, z: 0 }, end: { x: -30, z: 0 }, refLine: 'left', levelId: 5, view: 'plan', wallType: 'stud_2x6' };
    const r = s => s.map(sp => [Math.round(sp.a * 1000) / 1000, Math.round(sp.b * 1000) / 1000]);
    const floors = [{ id: 'second', levelId: 5, view: 'floor', points: [{ x: 0, z: 0 }, { x: -30, z: 0 }, { x: -30, z: -20 }, { x: 0, z: -20 }] }];
    return {
      out: r(G.tallWallSpans(w, 5.5 / 12, [out])),
      toFace: r(G.tallWallSpans(w, 5.5 / 12, [toFace])),
      // Read off the drawing's own lists: the opening must be in a floor of
      // the wall's storey.
      on: r(G.tallWallSpansOn(w, () => 5.5 / 12, floors, [{ hostType: 'floor', hostId: 'second', points: out }])),
      otherStorey: r(G.tallWallSpansOn({ ...w, levelId: 3 }, () => 5.5 / 12, floors, [{ hostType: 'floor', hostId: 'second', points: out }])),
      // A partition standing across the well has floor beyond both faces:
      // it is no exterior wall, and stands on its own floor as before.
      partition: r(G.tallWallSpansOn({ ...w, start: { x: -3, z: -6 }, end: { x: -11, z: -6 } }, () => 3.5 / 12, floors,
        [{ hostType: 'floor', hostId: 'second', points: out }])),
    };
  }, [OUT, TO_FACE]);
  expect(got.out).toEqual([[5, 9]]);
  expect(got.toFace).toEqual([]);
  expect(got.on).toEqual([[5, 9]]);
  expect(got.otherStorey).toEqual([]);
  expect(got.partition).toEqual([]);
});

test('FLOOR LAYOUT: a click in the stair\'s well picks it; its edge drags out to the floor edge, the strip says tall, UNDO puts it back', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: FILE(), url: '/MODEL.html?right=1&level=5&view=floor', webgl: false });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  const f = await h.planFrame(page);
  // Inside the well, clear of the flight (which runs x -8.5 .. -5.5).
  await page.mouse.click(...f.at(-8.8, -6));
  await page.waitForTimeout(150);
  const picked = await page.evaluate(() => selection.map(s => `${s.type}:${s.item.id}`));
  expect(picked).toEqual(['hole:well']);
  // Its front edge (z = -1), pressed off its middle grip, out to z = 0.
  const [x0, y0] = f.at(-6, -1);
  const [x1, y1] = f.at(-6, -0.03);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move(x0, (y0 + y1) / 2, { steps: 4 });
  await page.mouse.move(x1, y1, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  const after = await page.evaluate(() => drawing.surfaceOpenings.find(o => o.id === 'well'));
  expect(after.handShaped).toBe(true);
  expect(after.stairId, 'still its stair\'s well').toBe(1);
  const front = after.points.filter(p => p.z > -2).map(p => p.z);
  expect(front.length).toBe(2);
  front.forEach(z => expect(Math.abs(z), 'snapped to the floor\'s edge').toBeLessThan(0.01));
  await expect(page.locator('#strip-message')).toContainText('stands tall through the floor');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  const undone = await page.evaluate(() => drawing.surfaceOpenings.find(o => o.id === 'well'));
  expect(undone.handShaped).toBeUndefined();
  expect(undone.points.map(p => p.z).filter(z => z > -2)).toEqual([-1, -1]);
});

test('a change to the stair cuts a plain well fresh, but keeps a hand-shaped one; the file keeps handShaped', async ({ page }) => {
  for (const handShaped of [false, true]) {
    await h.openEditor(page, { drawing: FILE({ well: OUT, handShaped }), url: '/MODEL.html?left=1&right=1&level=5', webgl: false });
    const got = await page.evaluate(() => {
      const stair = drawing.stairs[0];
      editStair(stair, s => { s.widthFt = 3.5; });
      const hole = drawing.surfaceOpenings.find(o => o.id === 'well');
      const read = window.DraftDrawingFormat.surfaceOpenings([hole], new Set([5]))[0];
      return { zs: hole.points.map(p => p.z), read: read.handShaped };
    });
    if (handShaped) {
      expect(got.zs).toEqual(OUT.map(p => p.z));
      expect(got.read).toBe(true);
    } else {
      expect(got.zs, 'cut again from the stair').not.toEqual(OUT.map(p => p.z));
      expect(got.read).toBeUndefined();
    }
  }
});

// THE SECTION: the 2ND FL front wall crossed in the tall stretch (x = -7)
// stands on down to the floor's underside; crossed beside it (x = -20) it
// stands on the floor as before.
test('section: the wall runs down through the floor package only where the opening runs out through it', () => {
  const win = H.loadDraftModules();
  const CV = win.DraftCutView;
  const bottomAt = (file, along) => {
    const env = H.buildEnv(win, file);
    const stack = CV.sectionLevelStack(env);
    const level = stack.floors.find(l => l.id === 5);
    const w = env.walls().find(x => x.id === 's-0');
    const { ctx, fills } = H.recordingCtx();
    const PX = 10;
    const X = u => u * PX, Y = e => -e * PX;
    CV.drawSectionWall(env, ctx, X, Y, PX, { wall: w, u: 0, width: 5.5 / 12, alongWall: along, garage: null, sliceSign: 1 },
      level, {}, null, stack.foundation);
    const rects = fills.filter(f => f.rect && Math.abs(f.rect.x - X(-5.5 / 24)) < 0.01);
    return { bottom: Math.min(...rects.map(f => -(f.rect.y + f.rect.h) / PX)), level };
  };
  const tall = bottomAt(FILE({ well: OUT }), 7);
  expect(tall.bottom).toBeCloseTo(tall.level.floorBottom, 3);
  const beside = bottomAt(FILE({ well: OUT }), 20);
  expect(beside.bottom).toBeCloseTo(beside.level.floorTop, 3);
  const toFace = bottomAt(FILE({ well: TO_FACE }), 7);
  expect(toFace.bottom, 'the strip under the wall is kept').toBeCloseTo(toFace.level.floorTop, 3);
});

test('3D: no floor left under the wall where the opening runs out through it', async ({ page }) => {
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const covered = await page.evaluate(([outFile, faceFile]) => {
    const inPoly = (p, pts) => {
      let c = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
        const a = pts[i], b = pts[j];
        if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) c = !c;
      }
      return c;
    };
    // A floor top face over the spot under the wall's body (x -7, z -0.2),
    // at the 2ND FL's floor.
    const at = saved => window.DraftHouseMesh.build(saved).faces
      .filter(f => f.kind === 'floor' && f.pts.every(p => Math.abs(p.y - f.pts[0].y) < 1e-6) && f.pts[0].y > 5)
      .some(f => inPoly({ x: -7, z: -0.2 }, f.pts));
    return { out: at(outFile), face: at(faceFile) };
  }, [FILE({ well: OUT }), FILE({ well: TO_FACE })]);
  expect(covered.out).toBe(false);
  expect(covered.face).toBe(true);
});

// jb, 2 Dec 2026, TIMBER E4: "there is lines at floor level where that new
// node is". The band is cut where the tall stretch starts, and a
// partition's end standing just behind that cut came through the floor
// strip as a short tick. The pieces meet: to what stands behind, they are
// one strip.
test('elevation: no tick through the floor strip where the tall stretch ends beside a partition', () => {
  const win = H.loadDraftModules();
  const file = FILE({ well: OUT });
  // A 2ND FL partition running along the house, deep inside it, ending a
  // quarter inch past the opening's edge (x = -9): TIMBER's wall-613
  // against its opening's end.
  file.walls.push({ id: 'p-1', start: P(-15, -6), end: P(-9.02, -6), levelId: 5, view: 'plan',
    wallType: 'stud_2x4', baseHeight: 0, topHeight: 8, refLine: 'left' });
  const env = H.buildEnv(win, file);
  const level = win.DraftCutView.sectionLevelStack(env).floors.find(l => l.id === 5);
  const cut = H.standardElevationCuts(env).find(c => Math.abs(c.dirVec.x) < 1e-6 && c.startPt.z > 0);
  const r = H.paintElevation(win, env, cut, { pxPerFt: 40, finishes: true });
  const ticks = [];
  r.strokes.forEach(s => s.pts.forEach((b, i) => {
    const a = s.pts[i - 1];
    if (!a || b.move || Math.abs(a.u - b.u) > 0.02 || Math.abs(Math.abs(a.u) - 9.02) > 0.1) return;
    if (Math.max(a.e, b.e) <= level.floorTop + 0.1 && Math.min(a.e, b.e) >= level.floorBottom - 0.1) ticks.push([a.u, a.e, b.e]);
  }));
  expect(ticks).toEqual([]);
});

// jb, 16 Dec 2026: "the floor plan the stair hole moved down previously, and
// i moved it back and then i moved down again into this position" -- and "if
// it moves the dims should also move too". A corner or edge dragged marked
// the well handShaped; MOVE of the whole well did not, so the next change to
// the stair cut it fresh around the flight and it jumped back. Moved whole
// now marks it too, in the move's own UNDO step, and a hand dimension held
// on its corner rides with it.
test('MOVE of a stair\'s well keeps it where it was put; a dimension on its corner rides; UNDO takes both back', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  const file = FILE();
  // A hand dimension from the floor's corner to the well's first corner (-5, -1).
  file.dimensions = [{ id: 1, levelId: 5, view: 'floor', start: P(0, -1), end: P(-5, -1),
    endRef: { kind: 'hole', id: 'well', end: 0, x: -5, z: -1 } }];
  await h.openEditor(page, { drawing: file, url: '/MODEL.html?right=1&level=5&view=floor', webgl: false });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  const f = await h.planFrame(page);
  await page.mouse.click(...f.at(-8.8, -6));
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => selection.map(s => `${s.type}:${s.item.id}`))).toEqual(['hole:well']);
  await page.keyboard.press('m');
  await page.waitForTimeout(150);
  const [x0, y0] = f.at(-8.8, -6);
  const [x1, y1] = f.at(-8.8, -8);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move(x0, (y0 + y1) / 2, { steps: 4 });
  await page.mouse.move(x1, y1, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  const read = () => page.evaluate(() => {
    const o = drawing.surfaceOpenings.find(x => x.id === 'well');
    return { hand: o.handShaped, zs: o.points.map(p => Math.round(p.z * 1000) / 1000),
      dim: Math.round(drawing.dimensions[0].end.x * 1000) / 1000 };
  });
  const moved = await read();
  expect(moved.hand).toBe(true);
  const dz = moved.zs[0] + 1;
  expect(dz, 'the well went down the plan').toBeLessThan(-0.5);
  expect(moved.zs).toEqual(WELL.map(p => Math.round((p.z + dz) * 1000) / 1000));
  // The dimension runs along x: its end keeps its row and takes the corner's x.
  expect(moved.dim).toBe(-5);
  // A change to the stair no longer cuts it back round the flight.
  await page.keyboard.press('Escape');
  const after = await page.evaluate(() => {
    editStair(drawing.stairs[0], s => { s.widthFt = 3.25; });
    return drawing.surfaceOpenings.find(o => o.id === 'well').points.map(p => Math.round(p.z * 1000) / 1000);
  });
  expect(after).toEqual(moved.zs);
  // UNDO the stair change, then the move: the well and its mark go back.
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  const undone = await read();
  expect(undone.hand).toBeUndefined();
  expect(undone.zs).toEqual(WELL.map(p => p.z));
});

// jb, 16 Dec 2026: "sometimes the dims don't stick to the floor hole nodes".
// A dimension's end takes hold of a hole's corner only when it is ON it: a
// press that caught an edge or a cross line two inches off used to take the
// corner a foot away, and rode the hole two inches short of it.
test('a dimension end holds a hole corner only when it is on the corner', async ({ page }) => {
  await h.openEditor(page, { drawing: FILE({ handShaped: true }), url: '/MODEL.html?left=1&right=1&level=5&view=floor', webgl: false });
  const got = await page.evaluate(() => {
    setTool('dimension');
    return { on: dimLinkAt({ x: -5, z: -1 }).ref || null, off: dimLinkAt({ x: -5, z: -1 - 2 / 12 }).ref || null };
  });
  expect(got.on).toMatchObject({ kind: 'hole', id: 'well', end: 0 });
  expect(got.off).toBeNull();
});
