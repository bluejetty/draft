// SIGNS (jb, 17 Dec 2026), looking at an old drive-thru's renderings with
// its name raised on the front: "oh ya the 3D lettering... i should create
// those for ROUGH DRAFTER too". Asked whether more fonts could be added
// later: built so a font is a file and one line (signs.js FONTS); "pick
// some fairly standard basic looking ones that would be good for signage"
// -- OSWALD, MONTSERRAT, ROBOTO and ROBOTO SLAB, all Bold.
//
// signs.js is the record, the fonts and the letters' outlines;
// model/36-signs.js the tool, the plan and the panel; viewer/house-mesh.js
// buildSigns stands the letters up in ROUGH 3D.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const SHOTS = process.env.SIGN_SHOTS || '';
const M = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x6', baseHeight: 0, topHeight: 9 });
const RING = [[0, 0], [20, 0], [20, 16], [0, 16]];
const FIXTURE = (extra = {}) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 40,
  walls: RING.map((a, i) => M(['mn', 'me', 'ms', 'mw'][i], a, RING[(i + 1) % 4])),
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [], fenestrations: [],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  ...extra,
});

async function open(page, file) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openModel(page, { webgl: false });
  await page.evaluate(async f => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(f)], 'drawing.json', { type: 'application/json' }), 'model-drawing');
  }, file);
  await page.goto('/MODEL.html?left=1&right=1&level=3&view=plan&mode=day');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.evaluate(() => { view.cx = 14; view.cz = 8; view.scale = 34; paint(); });
}
const signsOnPlan = page => page.evaluate(() => JSON.parse(document.getElementById('plan').getAttribute('data-signs') || 'null'));
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

test('SIGN: one click outside a wall hangs it on that face, its middle at the click; OBJ / PROP types the words and picks the font', async ({ page }) => {
  await open(page, FIXTURE());
  await page.evaluate(() => setTool('sign'));
  const { at } = await h.planFrame(page);
  // Outside the east wall (x = 20), 8 ft along it.
  const [x, y] = at(20.8, 8);
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
  await expect.poll(() => page.evaluate(() => (drawing.signs || []).length)).toBe(1);
  const placed = await page.evaluate(() => drawing.signs[0]);
  expect(placed.wallId).toBe('me');
  expect(placed.alongFt).toBeCloseTo(8, 3);
  // Kept lean: what a new sign is (SIGN, OSWALD, 18", 2" deep, 8'-0" up) is
  // signs.js DEFAULTS, not written into every record.
  expect(Object.keys(placed).sort()).toEqual(['alongFt', 'id', 'levelId', 'side', 'wallId']);
  // ITS FOOTPRINT is on the clicked (outside) face: x from the face out.
  await expect.poll(async () => (await signsOnPlan(page))?.[0]?.footprint?.length).toBe(4);
  const [s] = await signsOnPlan(page);
  const xs = s.footprint.map(p => p.x);
  expect(Math.min(...xs)).toBeGreaterThan(20);
  expect(Math.max(...xs)).toBeLessThan(21);
  // OBJ / PROP: the words.
  await expect(page.locator('[data-sign-panel]')).toBeVisible();
  const words = page.locator('[data-sign-field="text"]');
  await words.fill("BOB'S DRIVE-THRU");
  await words.press('Enter');
  await expect.poll(async () => (await signsOnPlan(page))[0].text).toBe("BOB'S DRIVE-THRU");
  // THE FONT IS READ FROM ITS FILE: once in, the width is the font's own,
  // and a wider face is wider.
  await expect.poll(() => page.evaluate(() => !!window.DraftSigns.fontIfReady('oswald')), { timeout: 10000 }).toBe(true);
  const oswald = (await signsOnPlan(page))[0].widthFt;
  await page.locator('[data-sign-font="montserrat"]').click();
  await expect.poll(() => page.evaluate(() => !!window.DraftSigns.fontIfReady('montserrat')), { timeout: 10000 }).toBe(true);
  await expect.poll(async () => (await signsOnPlan(page))[0].widthFt).toBeGreaterThan(oswald * 1.2);
  expect(await page.evaluate(() => drawing.signs[0].font)).toBe('montserrat');
  // Its height: 24" capitals, typed.
  const height = page.locator('[data-sign-field="height"] input');
  await height.fill('24');
  await height.press('Enter');
  await expect.poll(() => page.evaluate(() => drawing.signs[0].heightIn)).toBe(24);
  await shot(page, '1-plan');
  // UNDO takes the edits back one at a time; DELETE takes it off.
  await page.evaluate(() => { setSelection([{ type: 'sign', item: drawing.signs[0] }]); });
  await page.keyboard.press('Delete');
  await expect.poll(() => page.evaluate(() => (drawing.signs || []).length)).toBe(0);
});

test('a picked sign slides along its wall', async ({ page }) => {
  // A broken record beside it (no wall) is dropped as the file opens.
  await open(page, FIXTURE({ signs: [{ id: 'sign-1', levelId: 3, wallId: 'me', alongFt: 4, side: -1 }, { id: 'sign-bad', levelId: 3, alongFt: 2 }] }));
  expect(await page.evaluate(() => drawing.signs.map(s => s.id))).toEqual(['sign-1']);
  const side = await page.evaluate(() => {
    const w = drawing.walls.find(x => x.id === 'me');
    return window.DraftSigns.frame(drawing.signs[0], w).out.x;
  });
  // The east wall runs +z, so its left normal points -x: side -1 is its
  // outside (+x), where the drag below is made.
  expect(side).toBeGreaterThan(0);
  await page.evaluate(() => setSelection([{ type: 'sign', item: drawing.signs[0] }]));
  const { at } = await h.planFrame(page);
  const [x0, y0] = at(20.3, 4);
  const [x1, y1] = at(20.3, 11);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 });
  await page.mouse.move(x1, y1, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => drawing.signs[0].alongFt)).toBeCloseTo(11, 1);
  expect(await page.evaluate(() => drawing.signs[0].wallId)).toBe('me');
});

test('ROUGH 3D stands the letters out from the wall, at their height, reading left to right from in front', async ({ page }, info) => {
  const fs = require('fs');
  const file = info.outputPath('sign.draft');
  // "L": its foot runs to the RIGHT of its stem, as read standing in front.
  // Outside the east wall the reader looks west, so right is -z.
  fs.writeFileSync(file, JSON.stringify(FIXTURE({ signs: [{ id: 'sign-1', levelId: 3, wallId: 'me', alongFt: 8, side: -1,
    text: 'L', heightIn: 24, depthIn: 3, baseIn: 84, offIn: 1, colour: '#cc2200' }] })));
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  await page.setInputFiles('#file', file);
  await page.waitForFunction(() => Number(document.body.dataset.signsLoaded) > 0, null, { timeout: 15000 });
  const got = await page.evaluate(() => {
    const faces = DraftViewer.state.faces.filter(f => f.kind === 'sign');
    const pts = faces.flatMap(f => f.pts);
    const floor = DraftViewer.state.stack.floors.find(l => l.id === 3).floorTop;
    const ys = pts.map(p => p.y), zs = pts.map(p => p.z), xs = pts.map(p => p.x);
    const top = Math.max(...ys);
    // The top of the stem: points within 2" of the letter's top.
    const stemZ = pts.filter(p => p.y > top - 2 / 12).map(p => p.z);
    return {
      n: faces.length, colours: [...new Set(faces.map(f => String(f.colour)))],
      minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys) - floor, maxY: top - floor,
      minZ: Math.min(...zs), maxZ: Math.max(...zs), stemMid: (Math.min(...stemZ) + Math.max(...stemZ)) / 2,
      count: DraftViewer.state.counts.signs,
    };
  });
  expect(errors).toEqual([]);
  expect(got.count).toBe(1);
  expect(got.n).toBeGreaterThan(6);
  expect(got.colours).toEqual(['204,34,0']);
  // Out from the face: the 2x6 wall's outside face is at x = 20 + something;
  // its back 1" off that face, its front 3" further.
  const face = await page.evaluate(() => {
    const w = DraftViewer.state.saved.walls.find(x => x.id === 'me');
    return window.DraftSigns.frame(DraftViewer.state.saved.signs[0], w).face.x;
  });
  expect(got.minX).toBeCloseTo(face + 1 / 12, 3);
  expect(got.maxX).toBeCloseTo(face + 4 / 12, 3);
  // Its foot 7'-0" over the floor; capitals 2'-0" tall.
  expect(got.minY).toBeCloseTo(7, 1);
  expect(got.maxY).toBeCloseTo(9, 1);
  // Centred on 8 ft along the wall (z = 8), and NOT MIRRORED: the stem is on
  // the reader's left (+z), the foot runs off to the right (-z).
  expect((got.minZ + got.maxZ) / 2).toBeCloseTo(8, 0);
  expect(got.stemMid).toBeGreaterThan(8);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-viewer.png` });
});

test('the record keeps only what differs from a new sign, and a bad one is dropped', async ({ page }) => {
  await page.goto('/MODEL.html');
  const got = await page.evaluate(async () => {
    const S = window.DraftSigns;
    // THE HOLES: B has two, O one, 8 two -- each its own hole through its
    // letter, so the middle of an O is open in 3D, not filled.
    await S.load([{ font: 'roboto' }]);
    const bob = S.shapes({ text: 'BOB 8', font: 'roboto', heightIn: 18 });
    return {
      letters: bob.shapes.length,
      holes: bob.shapes.map(sh => sh.holes.length),
      capFt: Math.max(...bob.shapes[0].outer.map(p => p.v)),
      lean: S.clean({ id: 's', levelId: 3, wallId: 'w', alongFt: 2, side: -1, text: 'SIGN', font: 'oswald', heightIn: 18, colour: '#1A1A1A' }),
      kept: S.clean({ id: 's', levelId: 3, wallId: 'w', alongFt: 2, text: 'A\nB', font: 'robotoslab', heightIn: 500, colour: '#ABCDEF' }),
      noWall: S.clean({ id: 's', levelId: 3, alongFt: 2 }),
      badFont: S.clean({ id: 's', levelId: 3, wallId: 'w', alongFt: 2, font: 'comic' }),
      fonts: S.FONTS.map(f => f.key),
    };
  });
  expect(got.lean).toEqual({ id: 's', levelId: 3, wallId: 'w', alongFt: 2, side: -1 });
  expect(got.kept).toEqual({ id: 's', levelId: 3, wallId: 'w', alongFt: 2, side: 1, text: 'A B', font: 'robotoslab', heightIn: 120, colour: '#abcdef' });
  expect(got.noWall).toBe(null);
  expect(got.badFont).toEqual({ id: 's', levelId: 3, wallId: 'w', alongFt: 2, side: 1 });
  expect(got.fonts).toEqual(['oswald', 'montserrat', 'roboto', 'robotoslab']);
  expect(got.letters).toBe(4);
  expect(got.holes).toEqual([2, 1, 2, 2]);
  // An 18" capital B stands 1'-6" (its height is the capitals' height).
  expect(got.capFt).toBeCloseTo(1.5, 2);
});

test('SIGN on an elevation: a press on the wall face hangs it there, the letters centred on the press, and the elevation draws them', async ({ page }) => {
  await open(page, FIXTURE());
  await page.goto('/MODEL.html?left=1&right=1&level=3&view=cut%3AE1&mode=day');
  await expect.poll(() => page.evaluate(() => !!window.__elevFrame)).toBe(true);
  await page.evaluate(() => setTool('sign'));
  // E1 looks at the south wall (z = 16, drawn from x 20 to x 0): press
  // where x = 12, 8 ft along it from its start, 4'-0" up.
  const at = await page.evaluate(() => {
    const f = window.__elevFrame, c = document.getElementById('plan').getBoundingClientRect();
    const cut = activeCut(), ax = window.DraftCutView.cutAxis(cut);
    const u = 12 * ax.x + 16 * ax.z;
    return { x: c.left + f.x0 + (u - f.uMin) * f.pxPerFt, y: c.top + f.y0 + (f.yTop - 4) * f.pxPerFt };
  });
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => page.evaluate(() => (drawing.signs || []).length)).toBe(1);
  const s = await page.evaluate(() => drawing.signs[0]);
  expect(s.wallId).toBe('ms');
  expect(s.alongFt).toBeCloseTo(8, 1);
  // The press is the letters' middle: an 18" sign's foot 9" under it.
  expect(s.baseIn).toBeCloseTo(48 - 9, 0);
  // Its face is the one turned to E1's viewer, outside (+z).
  const outZ = await page.evaluate(() => window.DraftSigns.frame(drawing.signs[0], drawing.walls.find(w => w.id === 'ms')).out.z);
  expect(outZ).toBeGreaterThan(0);
  // The elevation draws its letters once the font is in.
  await expect.poll(async () => page.evaluate(() => {
    paint();
    const got = JSON.parse(document.getElementById('plan').getAttribute('data-signs-elev') || '[]');
    return got.length ? got[0].letters : -1;
  }), { timeout: 10000 }).toBe(4);
  const drawn = await page.evaluate(() => JSON.parse(document.getElementById('plan').getAttribute('data-signs-elev'))[0]);
  expect(drawn.foot).toBeCloseTo(39 / 12, 2);
  expect(drawn.top).toBeCloseTo(39 / 12 + 1.5, 2);
  await shot(page, '3-elevation');
});

test('on an elevation a sign is picked by a press on its letters and dragged along its wall and up', async ({ page }) => {
  await open(page, FIXTURE({ signs: [{ id: 'sign-1', levelId: 3, wallId: 'ms', alongFt: 8, side: -1, baseIn: 36 }] }));
  await page.goto('/MODEL.html?left=1&right=1&level=3&view=cut%3AE1&mode=day');
  await expect.poll(() => page.evaluate(() => !!window.__elevFrame)).toBe(true);
  // The middle of its box, and a spot 3 ft further along the view and 2 ft up.
  const px = await page.evaluate(() => {
    const f = window.__elevFrame, c = document.getElementById('plan').getBoundingClientRect();
    const b = window.ModelSigns.elevBox(drawing.signs[0], activeCut());
    const at = (u, e) => ({ x: c.left + f.x0 + (u - f.uMin) * f.pxPerFt, y: c.top + f.y0 + (f.yTop - e) * f.pxPerFt });
    const mid = { u: (b.lo + b.hi) / 2, e: (b.foot + b.top) / 2 };
    return { from: at(mid.u, mid.e), to: at(mid.u + 3, mid.e + 2), du: b.du };
  });
  const undoBefore = await page.evaluate(() => undoStack.length);
  await page.mouse.move(px.from.x, px.from.y);
  await page.mouse.down();
  expect(await page.evaluate(() => selection.map(s => s.type))).toEqual(['sign']);
  await page.mouse.move((px.from.x + px.to.x) / 2, (px.from.y + px.to.y) / 2, { steps: 4 });
  await page.mouse.move(px.to.x, px.to.y, { steps: 4 });
  await page.mouse.up();
  const s = await page.evaluate(() => drawing.signs[0]);
  // 3 ft across the view is 3 ft along the wall, whichever way it runs.
  expect(Math.abs(s.alongFt - 8)).toBeCloseTo(3, 1);
  expect(s.alongFt - 8).toBeCloseTo(3 / px.du, 1);
  expect(s.baseIn).toBeCloseTo(36 + 24, 0);
  // ONE UNDO STEP for the whole drag (Ctrl+Z on an empty history reloads
  // the file, which would also put it back -- so the step is counted).
  expect(await page.evaluate(() => undoStack.length)).toBe(undoBefore + 1);
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => [drawing.signs[0].alongFt, drawing.signs[0].baseIn])).toEqual([8, 36]);
});

// THE FULL AUDIT, 25 Dec 2026: LAYOUT and EXT. FINISH never loaded signs.js,
// so a sign stood on MODEL's elevation and on no sheet.
test('the ELEVATION sheet and EXT. FINISH draw the letters', async ({ page }) => {
  await open(page, FIXTURE({ signs: [{ id: 'sign-1', levelId: 3, wallId: 'me', alongFt: 8, side: -1, text: 'SHOP' }],
    layout: { paperKey: '11x17', orientation: 'landscape', auto: false, sheets: [{ title: 'E' }],
      viewports: [{ id: 1, kind: 'elevation', elevId: 'E4', pif: 0.125, xIn: 8, yIn: 5, sheet: 1 }] } }));
  const letters = () => page.evaluate(() => [...document.querySelectorAll('canvas[data-signs-elev]')]
    .flatMap(c => JSON.parse(c.getAttribute('data-signs-elev'))).reduce((most, s) => Math.max(most, s.letters), 0));
  await page.goto('/LAYOUT.html');
  await expect.poll(letters, { timeout: 10000 }).toBe(4);
  await page.goto('/EXTFINISH.html');
  await page.locator('[data-elev="E4"]').click();
  await expect.poll(letters, { timeout: 10000 }).toBe(4);
});
