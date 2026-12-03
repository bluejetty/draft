// PONY WALL (jb, 2 Dec 2026): "see that wall beside the stairs. i'm trying to
// think of a way i could cut it so that the height if the wall is determined
// based on the stair slope (like the railing with 3' above the nosings at the
// end and then at top flat at 3'6 for the OPENING" -- "call it PONY WALL" --
// "it could be a 2nd button when you scroll over WALL" -- the GUARDRAIL part
// flat at 3'-6", beside the stair "copy the slope and go to 3ft", a
// "non-auto" top the drafter sets, "a more gray line slightly grey and maybe
// thinner" on the plan, changing colour where it "passes the 'FLOOR LEVEL'",
// and the stair part "on both levels".
//
// TIMBERHOUSE's 2ND FL stair goes down to MAIN FL along x -13.75 .. -5.42;
// its opening's long edge runs along z = -15.29, from x -13.96 (2 1/2" past
// the top nosing) to x -5.42.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const ROOT = path.join(__dirname, '..');
const HOUSE = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
// Two sections: S1 looking along the wall from the stair's middle, S3 across it.
const CUT = { ...HOUSE, cuts: [...HOUSE.cuts,
  { id: 3, name: 'S1', startPt: { x: -22, z: -17 }, endPt: { x: 6, z: -17 }, dirVec: { x: 0, z: -1 }, elev: 9, levelId: 5 },
  { id: 4, name: 'S3', startPt: { x: -9, z: -30 }, endPt: { x: -9, z: 8 }, dirVec: { x: 1, z: 0 }, elev: 9, levelId: 5 }] };
// The pony wall along the opening, as the WALL tool lays it (left face on the line).
const PONY = { id: 'wall-pony', start: { x: -13.958, z: -15.0833 }, end: { x: -5.4167, z: -15.0833 }, levelId: 5, view: 'plan',
  wallType: 'stud_2x4', baseHeight: 0, topHeight: 3.5, refLine: 'left', pony: {}, own: ['topHeight', 'wallType'] };
const WITH_PONY = (pony = {}) => ({ ...CUT, walls: [...CUT.walls, { ...PONY, pony }] });

async function open(page, saved, url) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: saved, bucket: BUCKET, url, webgl: false });
  return errors;
}
const W = (page, x, z) => page.evaluate(([x, z]) => {
  const s = toS({ x, z });
  const r = document.querySelector('#plan').getBoundingClientRect();
  return [r.left + s.x, r.top + s.y];
}, [x, z]);
const save = async page => { await page.locator('#save').click(); await h.waitForSaved(page); return h.savedDrawing(page); };
const ponies = page => page.evaluate(() => ((typeof drawing !== 'undefined' && drawing && drawing.walls) || []).filter(w => w.pony).map(w => JSON.parse(JSON.stringify(w))));
const planPieces = page => page.evaluate(() => { paint(); return JSON.parse(document.querySelector('#plan').getAttribute('data-pony-plan')); });
// The profile cut-view stands it up with: [t, top, base] in section feet.
const profileOf = page => page.evaluate(() => {
  const pw = window.ModelPonyWalls.profiles().list[0];
  return { floor: pw.level.floorTop, pts: pw.profile.points.map(p => [p.t, p.top, p.base]) };
});
const pick = page => page.evaluate(() => {
  setSelection(drawing.walls.filter(w => w.pony).map(item => ({ type: 'wall', item })));
  showSelectionProps();
  paint();
});

test('hovering WALL offers HANDRAIL; it draws a handrail wall whose top follows the stair', async ({ page }) => {
  const errors = await open(page, HOUSE, '/MODEL.html?left=1&right=0&level=5&view=plan');
  await h.showLeftPane(page, 'build');
  await page.locator('[data-tool-key="wall"]').hover();
  await expect(page.locator('#wall-pop')).toBeVisible();
  await expect(page.locator('#wall-pop [data-wall-pop-choice]')).toHaveText(['WALL', 'PONY WALL', 'GUARDRAIL', 'HANDRAIL']);
  await page.locator('[data-wall-pop-choice="handrail"]').click();
  await expect(page.locator('[data-tool-key="wall"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-tool-key="wall"]')).toHaveAttribute('data-wall-choice', 'handrail');
  await page.evaluate(() => { view.scale = 40; view.cx = -9.5; view.cz = -16; paint(); });
  await page.mouse.click(...await W(page, -13.958, -15.15));
  await page.mouse.click(...await W(page, -5.4167, -15.15));
  await page.keyboard.press('Enter');
  const drawn = await ponies(page);
  expect(drawn.length).toBe(1);
  expect(drawn[0]).toMatchObject({ levelId: 5, wallType: 'stud_2x4', topHeight: 3.5, pony: {} });
  // AUTO: 3'-6" level over the 2nd floor at the opening past the top nosing,
  // then 3'-0" over the nosings down the flight, standing on MAIN FL there.
  const { floor, pts } = await profileOf(page);
  const first = pts[0], last = pts[pts.length - 1];
  expect(first[1] - floor).toBeCloseTo(3.5, 3);
  expect(first[2]).toBeCloseTo(floor, 3);
  const stepAt = pts.findIndex(p => p[1] - floor < 3.25);
  expect(pts[stepAt][0]).toBeCloseTo(0.208, 2);                // the top nosing
  expect(pts[stepAt][1] - floor).toBeCloseTo(3, 3);            // 3'-0" over it
  expect(pts[stepAt][2]).toBeCloseTo(0, 3);                    // on MAIN FL
  expect(last[1]).toBeLessThan(floor);                         // well down the flight
  // A plain WALL press after it draws a plain wall again.
  await page.locator('[data-tool-key="wall"]').hover();
  await page.locator('[data-wall-pop-choice="wall"]').click();
  expect(await page.evaluate(() => window.ModelPonyWalls.armed())).toBe(null);
  await expect(page.locator('[data-tool-key="wall"]')).not.toHaveAttribute('data-wall-choice', /./);
  const saved = await save(page);
  expect(saved.walls.filter(w => w.pony).length).toBe(1);
  expect(errors).toEqual([]);
});

test('on the plan: grey above the floor line, blue below it -- and the reverse on the floor below', async ({ page }) => {
  const errors = await open(page, WITH_PONY(), '/MODEL.html?left=1&right=0&level=5&view=plan');
  const upper = await planPieces(page);
  expect(upper.length).toBe(1);
  expect(upper[0]).toMatchObject({ id: 'wall-pony', own: true });
  const [grey, blue] = upper[0].pieces;
  expect(grey).toMatchObject({ t0: 0, blue: false });
  expect(blue.blue).toBe(true);
  expect(blue.t0).toBeCloseTo(grey.t1, 3);
  expect(blue.t1).toBeCloseTo(8.542, 2);
  // MAIN FL: only the stretch standing on it (not the 2 1/2" on the 2nd
  // floor), grey under the 2nd floor, blue where it rises through it.
  await page.goto('/MODEL.html?left=1&right=0&level=3&view=plan');
  await expect(page.locator('#readout')).toContainText(/\S/, { timeout: 10000 });
  const lower = await planPieces(page);
  expect(lower.length).toBe(1);
  expect(lower[0].own).toBe(false);
  const pieces = lower[0].pieces;
  expect(pieces[0]).toMatchObject({ blue: true });
  expect(pieces[0].t0).toBeCloseTo(0.208, 2);
  expect(pieces[0].t1).toBeCloseTo(grey.t1, 3);
  expect(pieces[1]).toMatchObject({ blue: false });
  // FOUNDATION: nothing of it.
  await page.goto('/MODEL.html?left=1&right=0&level=1&view=plan');
  await expect(page.locator('#readout')).toContainText(/\S/, { timeout: 10000 });
  expect(await planPieces(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('a pony wall with no stair beside it is a level 3\'-6" guard, grey all along', async ({ page }) => {
  const away = { ...PONY, id: 'wall-away', start: { x: -30, z: -5 }, end: { x: -24, z: -5 } };
  const errors = await open(page, { ...CUT, walls: [...CUT.walls, away] }, '/MODEL.html?left=1&right=0&level=5&view=plan');
  const { floor, pts } = await profileOf(page);
  pts.forEach(p => { expect(p[1] - floor).toBeCloseTo(3.5, 3); expect(p[2]).toBeCloseTo(floor, 3); });
  const plan = await planPieces(page);
  expect(plan[0].pieces).toEqual([{ t0: 0, t1: 6, blue: false }]);
  expect(errors).toEqual([]);
});

test('sections draw it: seen beyond with its sloped top, and cut as a wall from MAIN FL up', async ({ page }) => {
  const errors = await open(page, WITH_PONY(), '/MODEL.html?left=0&right=1&level=5&view=cut:3');
  const beyond = await page.evaluate(() => JSON.parse(document.querySelector('#plan').getAttribute('data-section-pony-walls')));
  expect(beyond.length).toBe(1);
  expect(beyond[0]).toMatchObject({ id: 'wall-pony', cut: false, base: 0 });
  const tops = beyond[0].top.map(p => p[1]);
  expect(Math.max(...tops) - Math.min(...tops)).toBeGreaterThan(5);   // sloped down the flight
  await page.goto('/MODEL.html?left=0&right=1&level=5&view=cut:4');
  await expect(page.locator('#readout')).toContainText(/\S/, { timeout: 10000 });
  const cut = await page.evaluate(() => JSON.parse(document.querySelector('#plan').getAttribute('data-section-pony-cut')));
  expect(cut.length).toBe(1);
  expect(cut[0].base).toBeCloseTo(0, 3);
  // At x = -9 it is 3'-0" over the nosing there: lower than the 2nd floor.
  expect(cut[0].top).toBeGreaterThan(3);
  expect(cut[0].top).toBeLessThan(9.3);
  // An outside elevation leaves it out: it stands inside the house (jb, 2 Dec
  // 2026: "the handrail is showing through the foundation wall").
  await page.goto('/MODEL.html?left=0&right=1&level=5&view=cut:E2');
  await expect(page.locator('#readout')).toContainText(/\S/, { timeout: 10000 });
  expect(await page.evaluate(() => JSON.parse(document.querySelector('#plan').getAttribute('data-pony-walls')))).toEqual([]);
  expect(errors).toEqual([]);
});

test('OBJ / PROP: TOP MANUAL takes the heights by hand, AUTO puts the stair back, OFF makes a full wall', async ({ page }) => {
  const errors = await open(page, WITH_PONY(), '/MODEL.html?left=1&right=0&level=5&view=plan');
  await pick(page);
  await h.showLeftPane(page, 'properties');
  await expect(page.locator('[data-pony-wall="off"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-pony-top="auto"]')).toHaveAttribute('aria-pressed', 'true');
  // LEVEL (the guard part) to 3'-8".
  await page.locator('[data-pony-field="guard"]').fill('3-8');
  await page.locator('[data-pony-field="guard"]').press('Enter');
  expect((await ponies(page))[0].pony).toEqual({ guardIn: 44 });
  let prof = await profileOf(page);
  expect(prof.pts[0][1] - prof.floor).toBeCloseTo(44 / 12, 3);
  // MANUAL starts where AUTO left it, then a level 3'-6" all along (slope 0).
  await page.locator('[data-pony-top="manual"]').click();
  let p = (await ponies(page))[0].pony;
  expect(p.top).toBe('manual');
  expect(p.startIn).toBeCloseTo(44, 2);
  expect(p.endIn).toBeLessThan(0);
  await page.locator('[data-pony-field="start"]').fill('3-6');
  await page.locator('[data-pony-field="start"]').press('Enter');
  await page.locator('[data-pony-field="slope"]').fill('0');
  await page.locator('[data-pony-field="slope"]').press('Enter');
  p = (await ponies(page))[0].pony;
  expect(p.startIn).toBe(42);
  expect(p.endIn).toBe(42);
  prof = await profileOf(page);
  prof.pts.forEach(q => expect(q[1] - prof.floor).toBeCloseTo(3.5, 3));
  // Beside the flight it still stands on MAIN FL.
  expect(prof.pts[prof.pts.length - 1][2]).toBeCloseTo(0, 3);
  // A minus END: under the floor.
  await page.locator('[data-pony-field="end"]').fill('-2');
  await page.locator('[data-pony-field="end"]').press('Enter');
  expect((await ponies(page))[0].pony.endIn).toBe(-24);
  // Saved and opened again, the manual top comes back.
  const saved = await save(page);
  expect(saved.walls.find(w => w.id === 'wall-pony').pony).toMatchObject({ top: 'manual', startIn: 42, endIn: -24, guardIn: 44 });
  await page.reload();
  await expect.poll(() => ponies(page).then(list => list[0]?.pony?.endIn)).toBe(-24);
  // AUTO again.
  await pick(page);
  await page.locator('[data-pony-top="auto"]').click();
  expect((await ponies(page))[0].pony.top).toBeUndefined();
  // OFF: a full wall at the storey's height; UNDO makes it a pony wall again.
  await page.locator('[data-pony-wall="off"]').click();
  const off = await page.evaluate(() => drawing.walls.find(w => w.id === 'wall-pony'));
  expect(off.pony).toBeUndefined();
  expect(off.topHeight).toBeGreaterThan(7);
  await page.keyboard.press('Control+z');
  expect((await ponies(page)).length).toBe(1);
  expect(errors).toEqual([]);
});

test('the 3D viewer stands it up: one solid, sloped beside the flight, down to MAIN FL', async ({ page: p }) => {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pony-')), 'house.draft');
  fs.writeFileSync(file, JSON.stringify(WITH_PONY()));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', file);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  const faces = await p.evaluate(() => DraftViewer.state.faces
    .filter(f => f.kind === 'wall' && f.pts.every(q => q.x > -14.1 && q.x < -5.3 && q.z > -15.2 && q.z < -14.7))
    .map(f => ({ group: f.group, y0: Math.min(...f.pts.map(q => q.y)), y1: Math.max(...f.pts.map(q => q.y)) })));
  expect(faces.length).toBeGreaterThan(5);
  faces.forEach(f => expect(f.group).toBe('L5'));
  const top = Math.max(...faces.map(f => f.y1)), bottom = Math.min(...faces.map(f => f.y0));
  // 3'-6" over the 2nd floor (9'-3 7/8") at the opening, down to MAIN FL (0).
  expect(top).toBeCloseTo(9.3229 + 3.5, 1);
  expect(bottom).toBeCloseTo(0, 1);
  expect(errors).toEqual([]);
});

// jb, 2 Dec 2026 (after PR 1303), on his TIMBER with the U stair: the pony wall
// beside the U's MIDDLE flight stood flat at 3'-6" on 2ND FL -- the middle
// flight had no nosing line, so nothing was found beside it. It follows the
// flight now, 3'-0" over its nosings, down to MAIN FL.
test('beside a U stair\'s middle flight it follows the nosings too', async ({ page }) => {
  const U = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-main-end-out.draft'), 'utf8'));
  // The 2ND FL U: middle flight down -x from x -26.33 to -33.83, its far side at z -0.46.
  const wall = { id: 'wall-pony-u', start: { x: -26.4, z: -0.35 }, end: { x: -33.8, z: -0.35 }, levelId: 5, view: 'plan',
    wallType: 'stud_2x4', baseHeight: 0, topHeight: 3.5, refLine: 'center', pony: {}, own: ['topHeight', 'wallType'] };
  const errors = await open(page, { ...U, walls: [...U.walls, wall] }, '/MODEL.html?left=1&right=0&level=5&view=plan');
  const prof = await profileOf(page);
  const at = t => {
    const i = prof.pts.findIndex((q, k) => k + 1 < prof.pts.length && q[0] <= t && prof.pts[k + 1][0] >= t);
    const a = prof.pts[i], b = prof.pts[i + 1];
    return [t, a[1] + ((b[1] - a[1]) * (t - a[0])) / ((b[0] - a[0]) || 1)];
  };
  // Riser 7.74" over a 10" tread; the head nosing at the upper landing, 9.03 ft.
  const slope = (10.322917 / 16) / (10 / 12);
  const head = 10.322917 - 2 * (10.322917 / 16);
  [1, 3.7, 7].forEach(t => {
    const q = at(t);
    expect(q[1]).toBeCloseTo(head - (t + 0.0667) * slope + 3, 0);
  });
  // Sloped, not flat, and standing on MAIN FL.
  expect(prof.pts[0][1] - prof.pts[prof.pts.length - 1][1]).toBeGreaterThan(4);
  expect(Math.max(...prof.pts.map(q => q[2]))).toBeCloseTo(0, 3);
  expect(errors).toEqual([]);
});

// jb, 2 Dec 2026: "should we have GUARDRAIL and HANDRAIL options for walls (as
// well as PONY WALLS which could be just a short wall they can place anywhere".
test('PONY WALL and GUARDRAIL stand level on their floor, even beside the stair', async ({ page }) => {
  const errors = await open(page, HOUSE, '/MODEL.html?left=1&right=0&level=5&view=plan');
  await h.showLeftPane(page, 'build');
  await page.evaluate(() => { view.scale = 40; view.cx = -9.5; view.cz = -16; paint(); });
  const draw = async choice => {
    await page.locator('[data-tool-key="wall"]').hover();
    await page.locator(`[data-wall-pop-choice="${choice}"]`).click();
    await page.mouse.click(...await W(page, -13.958, -15.15));
    await page.mouse.click(...await W(page, -5.4167, -15.15));
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
  };
  await draw('pony');
  let drawn = await ponies(page);
  expect(drawn[0]).toMatchObject({ topHeight: 3, pony: { top: 'pony' } });
  let prof = await profileOf(page);
  prof.pts.forEach(q => { expect(q[1] - prof.floor).toBeCloseTo(3, 3); expect(q[2]).toBeCloseTo(prof.floor, 3); });
  await page.evaluate(() => { drawing.walls = drawing.walls.filter(w => !w.pony); markDirty(); });
  await draw('guard');
  drawn = await ponies(page);
  expect(drawn[0]).toMatchObject({ topHeight: 3.5, pony: { top: 'guard' } });
  prof = await profileOf(page);
  prof.pts.forEach(q => { expect(q[1] - prof.floor).toBeCloseTo(3.5, 3); expect(q[2]).toBeCloseTo(prof.floor, 3); });
  // OBJ / PROP: the KIND row switches it, and HEIGHT sets a PONY WALL's top.
  await pick(page);
  await h.showLeftPane(page, 'properties');
  await expect(page.locator('[data-pony-top="guard"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-pony-top="pony"]').click();
  await page.locator('[data-pony-field="pony"]').fill('2-6');
  await page.locator('[data-pony-field="pony"]').press('Enter');
  drawn = await ponies(page);
  expect(drawn[0]).toMatchObject({ topHeight: 2.5, pony: { top: 'pony', ponyIn: 30 } });
  // HANDRAIL puts the stair back.
  await page.locator('[data-pony-top="auto"]').click();
  drawn = await ponies(page);
  expect(drawn[0].pony.top).toBeUndefined();
  prof = await profileOf(page);
  expect(Math.min(...prof.pts.map(q => q[2]))).toBeCloseTo(0, 3);
  // A FULL WALL turned into a GUARDRAIL in one press.
  await page.locator('[data-pony-wall="off"]').click();
  expect((await ponies(page)).length).toBe(0);
  await page.locator('[data-pony-top="guard"]').click();
  expect((await ponies(page))[0]).toMatchObject({ topHeight: 3.5, pony: { top: 'guard' } });
  // Saved and read back.
  const saved = await save(page);
  expect(saved.walls.filter(w => w.pony).map(w => w.pony)).toEqual([{ top: 'guard' }]);
  expect(errors).toEqual([]);
});

// jb, 2 Dec 2026, on his TIMBERHOUSE S4: "how come the HANDRAIL angle and the
// RAIL angle are different? both should be 3' above the nosing line" -- "at
// the corner the handrail can adjust height up or down" -- "the angle along
// the main sections should go by the straight stair nosing". The stair's RAIL
// ran from the top nosing to 3'-0" over the landing at the last riser's face,
// steeper than the nosings; it now follows them and steps at the landing, and
// the HANDRAIL wall beside the landing sits 3'-0" over the landing.
test('the stair RAIL and the HANDRAIL wall are one line, 3\'-0" over the nosings, stepping at the landing', async ({ page }) => {
  const JB = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-handrail-u.draft'), 'utf8'));
  const errors = await open(page, JB, '/MODEL.html?left=0&right=1&level=5&view=cut:5');
  const got = await page.evaluate(() => {
    const SG = window.DraftStairGeometry, SS = window.DraftStairSection;
    const st = cutEnv().stairs().find(x => x.levelId === 5);
    const lay = SG.stairLayout(10.322917);
    const parts = SG.stairPlanParts(st, lay);
    const mid = SS.stairFlights(lay, parts.split).flights[1];
    return { rail: SS.flightRailPoints(mid, lay), mid, riser: lay.riserIn / 12, run: SG.STAIR_TREAD_RUN_IN / 12,
      pony: JSON.parse(document.querySelector('#plan').getAttribute('data-section-pony-walls')) };
  });
  // The middle flight's rail: along the nosings, then a step down to 3'-0" over the landing.
  const [a, b, c] = got.rail;
  expect(got.rail.length).toBe(3);
  expect((a.e - b.e) / (b.u - a.u)).toBeCloseTo(got.riser / got.run, 6);
  expect(b.u - a.u).toBeCloseTo((got.mid.risers - 1) * got.run, 6);
  expect(c.u).toBeCloseTo(b.u, 6);
  expect(b.e - c.e).toBeCloseTo(got.riser, 6);
  // The HANDRAIL wall beside it: level 3'-0" over the upper landing (9.03'),
  // then down at the same pitch.
  const wall = got.pony.find(p => p.id === 'wall-691');
  expect(wall.top[0][1]).toBeCloseTo(10.322917 + got.mid.e0 + 3, 2);
  const [p1, p2] = wall.top.slice(-2);
  expect((p1[1] - p2[1]) / (p2[0] - p1[0])).toBeCloseTo(got.riser / got.run, 3);
  expect(errors).toEqual([]);
});

// jb, 2 Dec 2026: "when i draw the HANDRAIL on the MAIN FLOOR can you start it
// on the main floor" -- his U stairs stack: MAIN FL has the flight up to 2ND FL
// and the flight down to the basement beside the same wall. Drawn on MAIN FL it
// follows the flight UP and stands on MAIN FL. And "in OBJ PROP can i change a
// regular wall to a HANDRAIL wall?": two of the MAIN WALLS group's walls picked
// get the KIND row, first in the panel.
test('on MAIN FL a HANDRAIL follows the flight up and stands on MAIN FL; KIND is offered for group walls', async ({ page }) => {
  const JB = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-handrail-u.draft'), 'utf8'));
  const main = { id: 'wall-main-rail', start: { x: -27, z: -4.1667 }, end: { x: -34, z: -4.1667 }, levelId: 3, view: 'plan',
    wallType: 'stud_2x4', baseHeight: 0, topHeight: 3.5, refLine: 'left', pony: {}, own: ['topHeight', 'wallType'] };
  const errors = await open(page, { ...JB, walls: [...JB.walls.filter(w => !w.pony), main] }, '/MODEL.html?left=1&right=0&level=3&view=plan');
  const prof = await profileOf(page);
  expect(prof.floor).toBeCloseTo(0, 3);
  prof.pts.forEach(q => expect(q[2]).toBeCloseTo(0, 3));            // on MAIN FL all along
  const tops = prof.pts.map(q => q[1]);
  expect(Math.max(...tops) - Math.min(...tops)).toBeGreaterThan(4);  // sloped with the flight up
  expect(Math.min(...tops)).toBeGreaterThan(3);                      // over MAIN FL, not down to the basement
  // Two walls of the MAIN WALLS group picked: KIND is the panel's first row.
  const pair = await page.evaluate(() => {
    // jb's MAIN FL walls are not grouped in this copy, so group two the way
    // Y does, then pick both.
    const groupWalls = drawing.walls.filter(w => !w.pony && w.levelId === 3 && (w.view || 'plan') === 'plan').slice(0, 2);
    drawing.groups.push({ id: 'group-test', name: 'WALLS T', members: groupWalls.map(w => ({ type: 'wall', id: w.id })) });
    const two = groupWalls.slice(0, 2);
    setSelection(two.map(item => ({ type: 'wall', item })));
    showSelectionProps();
    paint();
    return two.length;
  });
  expect(pair).toBe(2);
  await h.showLeftPane(page, 'properties');
  await expect(page.locator('[data-pony-top="auto"]').first()).toBeVisible();
  await page.locator('[data-pony-top="auto"]').first().click();
  expect((await ponies(page)).length).toBe(3);
  expect(errors).toEqual([]);
});

test('a door on a landing breaks the stair rail over it (TIMBER S3 side door)', async ({ page }) => {
  // jb, 2 Dec 2026: "the handrail for going downstairs should have a gap in
  // the rail at the landing where the door opening is". TIMBER's side door
  // (fenestration-659, 14" down) stands at the end of the MAIN FL stair's
  // first landing; on S3 the level rail over that landing ran across it.
  const JB = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timber-handrail-u.draft'), 'utf8'));
  const errors = await open(page, JB, '/MODEL.html?left=0&right=0&level=3&view=cut:4');
  const got = await page.evaluate(() => {
    paint();
    const plan = document.querySelector('#plan');
    return { rails: JSON.parse(plan.getAttribute('data-section-landing-rails')),
      door: JSON.parse(plan.getAttribute('data-section-doors-beyond')).find(d => d.id === 'fenestration-659') };
  });
  expect(got.door).toBeTruthy();
  const mainFl = got.rails.filter(r => r.level === 3);
  const atLanding = mainFl.filter(r => r.e > -2 && r.e < -1);
  // Rail both sides of the doorway, none of it across.
  expect(atLanding.length).toBe(2);
  atLanding.forEach(r => expect(r.hi <= got.door.lo + 0.01 || r.lo >= got.door.hi - 0.01).toBe(true));
  expect(atLanding.some(r => Math.abs(r.hi - got.door.lo) < 0.01)).toBe(true);
  expect(atLanding.some(r => Math.abs(r.lo - got.door.hi) < 0.01)).toBe(true);
  // The lower landing has no door on it and keeps its whole rail.
  expect(mainFl.filter(r => r.e < -5).length).toBe(1);
  expect(errors).toEqual([]);
});
