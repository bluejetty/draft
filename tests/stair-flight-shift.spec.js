// EACH FLIGHT SLID SIDEWAYS, AND THE STACK LINKED / UNLINKED (jb, 29 Nov 2026).
//
// "the inside corner / inside edge of these stairs aren't lining up they are
// few inches off allignement and i can't find anywhere to adjust it" ...
// "maybe have an adjustment for each stair to right and to left and i can
// adjust on site as needed" ... "might need it for each flight". One inch box
// per flight in OBJ / PROP, plus to the right looking up it; only that flight
// moves and the landing stretches to keep it.
//
// And "is it possible to UNLOCK them position wise so i can move one set and
// adjust everything and then re-LOCK them together": STACK LINKED /
// UNLINKED.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const MAIN_FL = 3, SECOND = 5;
const STAIR_ID = 8901;

const rect = (wide = 40, deep = 32) => [
  { x: -wide / 2, y: 0, z: -deep / 2 }, { x: wide / 2, y: 0, z: -deep / 2 },
  { x: wide / 2, y: 0, z: deep / 2 }, { x: -wide / 2, y: 0, z: deep / 2 },
];
const stair = (extra = {}) => ({
  id: STAIR_ID, levelId: SECOND, view: 'plan', layer: 'A-STR',
  start: { x: -4, y: 0, z: -10 }, end: { x: 1, y: 0, z: -10 },
  widthFt: 3, riseFt: 9, rail: 'left', shape: 'U', turn: 'right', winders: 0, auto: false, ...extra,
});
const house = (stairs = [stair()]) => ({
  version: 1,
  levels: [
    { id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: SECOND, name: '2ND FL', elev: 9 }, { id: MAIN_FL, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 },
  ],
  activeLevelIdx: 2,
  walls: [], lines: [], roofs: [], fenestrations: [], dimensions: [], shapes: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [],
  groups: [], levelLocks: [], underlays: [], surfaceOpenings: [],
  outlines: [
    { id: 'o-main', levelId: MAIN_FL, garage: false, points: rect() },
    { id: 'o-2nd', levelId: SECOND, garage: false, points: rect() },
  ],
  floors: [MAIN_FL, SECOND].map(levelId => ({
    id: `f-${levelId}`, levelId, view: 'plan', structure: 'floor', garage: false,
    slopeInPerFt: 0, thickness: 0.9583333333333334, thickenedEdge: false, points: rect(),
  })),
  stairs,
});

async function open(page, file, level = SECOND) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: file, bucket: BUCKET, url: `/MODEL.html?left=1&lpane=build&right=1&level=${level}`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    drawing.stairs.forEach(st => {
      const ring = stairOpeningFootprint(st);
      drawing.surfaceOpenings.push({ id: `well-${st.id}`, levelId: st.levelId, view: 'plan', mode: 'flush', auto: false,
        stairId: st.id, points: ring.map(p => ({ x: p.x, z: p.z })) });
    });
    paint();
  });
}
async function pickAt(page, x, z) {
  const { at } = await h.planFrame(page);
  const [sx, sy] = at(x, z);
  await page.mouse.move(sx, sy);
  await expect(page.locator('#hover-name')).toHaveText('STAIR', { timeout: 4000 });
  await page.mouse.click(sx, sy);
  await page.waitForTimeout(100);
  return [sx, sy];
}
// Each run's middle line, each landing's ring, the top, the well.
const parts = (page, id = STAIR_ID) => page.evaluate(sid => {
  const SG = window.DraftStairGeometry;
  const st = drawing.stairs.find(s => Number(s.id) === sid);
  const p = SG.stairPlanParts(st, SG.stairCurrentLayout(st, stairLevels()));
  const well = drawing.surfaceOpenings.find(o => Number(o.stairId) === sid);
  const ring = stairOpeningFootprint(st);
  return {
    top: { x: st.start.x, z: st.start.z },
    runs: [...p.runs, ...(p.middle ? [p.middle] : [])].map(r => ({ start: r.start, dir: r.dir, lenFt: r.lenFt, widthFt: r.widthFt })),
    lands: p.landings.map(l => l.poly),
    flightShift: st.flightShift ?? null,
    wellMatches: !!well && ring.length === well.points.length
      && ring.every((q, i) => Math.hypot(q.x - well.points[i].x, q.z - well.points[i].z) < 1e-6),
  };
}, id);
// The boxes stand in the FLIGHTS grid on an L or U (jb, 12 Dec 2026), each
// cell keeping its full name as data-prop-name; a straight flight's row
// keeps its title.
const shiftNames = page => page.locator('[data-prop-row^="shift "]').evaluateAll(rows => [...new Set(rows.map(r =>
  r.dataset.propName || r.querySelector('.props-title')?.textContent || ''))]);
const shiftBox = (page, leg) => page.locator(`[data-prop-row="shift ${leg}"] input[data-stair-shift]`).first();
async function typeShift(page, leg, inches) {
  const box = shiftBox(page, leg);
  await box.fill(String(inches));
  await box.press('Enter');
  await page.waitForTimeout(100);
}
// Right looking UP a run that walks down `dir`: minus its right hand walking down.
const upRight = dir => ({ x: dir.z, z: -dir.x });
const movedBy = (a, b) => ({ x: b.x - a.x, z: b.z - a.z });
// Every corner of the run's foot lies on (or in) one of the landings.
const onLanding = (lands, pt) => lands.some(poly => {
  const xs = poly.map(q => q.x), zs = poly.map(q => q.z);
  return pt.x >= Math.min(...xs) - 1e-6 && pt.x <= Math.max(...xs) + 1e-6
    && pt.z >= Math.min(...zs) - 1e-6 && pt.z <= Math.max(...zs) + 1e-6;
});
const headCorners = run => {
  const n = { x: -run.dir.z, z: run.dir.x }, w = run.widthFt / 2;
  return [-1, 1].map(k => ({ x: run.start.x + n.x * w * k, z: run.start.z + n.z * w * k }));
};

test('a U with steps between: SHIFT TOP / MIDDLE / BOTTOM FLIGHT; the bottom flight slides 3" right looking up it, the landing stretches, the top and the rest stay, the well is cut again, UNDO puts it back', async ({ page }) => {
  await open(page, house([stair({ midRisers: 3 })]));
  await pickAt(page, -2, -10);
  await expect.poll(() => shiftNames(page)).toEqual(['SHIFT TOP FLIGHT', 'SHIFT MIDDLE FLIGHT', 'SHIFT BOTTOM FLIGHT']);
  await expect(page.locator('[data-prop-row="shift 3"]').first()).toContainText(/\+ [NSEW]/);
  const was = await parts(page);
  await typeShift(page, 3, 3);
  await expect(page.locator('#strip-message')).toContainText('FLIGHT SHIFTED 3"');
  const now = await parts(page);
  expect(now.flightShift).toEqual([0, 0, 3]);
  expect(now.top).toEqual(was.top);
  const by = movedBy(was.runs[1].start, now.runs[1].start), want = upRight(was.runs[1].dir);
  expect(by.x, 'the return flight slid').toBeCloseTo(want.x * 0.25, 4);
  expect(by.z).toBeCloseTo(want.z * 0.25, 4);
  expect(now.runs[0]).toEqual(was.runs[0]);
  expect(now.runs[2], 'the middle flight stays').toEqual(was.runs[2]);
  headCorners(now.runs[1]).forEach(pt => expect(onLanding(now.lands, pt), `return flight head ${JSON.stringify(pt)} on the landing`).toBe(true));
  expect(now.wellMatches, 'the well cut again').toBe(true);

  // The middle flight goes out from the flights.
  await typeShift(page, 2, 3);
  const mid = await parts(page);
  const byMid = movedBy(was.runs[2].start, mid.runs[2].start);
  expect(Math.hypot(byMid.x, byMid.z), 'the middle flight slid 3"').toBeCloseTo(0.25, 4);
  headCorners(mid.runs[2]).forEach(pt => expect(onLanding(mid.lands, pt)).toBe(true));

  await page.keyboard.press('Escape');
  await page.locator('#model-undo').click();
  await page.locator('#model-undo').click();
  const back = await parts(page);
  expect(back.flightShift).toBeNull();
  expect(back.runs).toEqual(was.runs);
  expect(back.wellMatches).toBe(true);

});

// jb, 30 Nov 2026: "the stair on the end of the u should align on the
// outside edge of the u not inside" -- the landing's edge on a flight's
// outer side stays flush with that flight, whichever way it is slid.
const outerFlush = (run, poly) => {
  // Run 1's outer side is its LEFT walking down for a right-turning stair.
  const n = { x: run.dir.z, z: -run.dir.x }, w = run.widthFt / 2;
  const edge = run.start.x * n.x + run.start.z * n.z + w;
  return Math.max(...poly.map(q => q.x * n.x + q.z * n.z)) - edge;
};
for (const inches of [4, -4]) {
  test(`a U: SHIFT TOP FLIGHT ${inches}" -- the U's outside edge stays flush with the top flight`, async ({ page }) => {
    await open(page, house([stair({ midRisers: 3 })]));
    await pickAt(page, -2, -10);
    const was = await parts(page);
    expect(outerFlush(was.runs[0], was.lands[0]), 'flush as drawn').toBeCloseTo(0, 6);
    await typeShift(page, 1, inches);
    const now = await parts(page);
    const by = movedBy(was.runs[0].start, now.runs[0].start), want = upRight(was.runs[0].dir);
    expect(by.x).toBeCloseTo(want.x * inches / 12, 4);
    expect(by.z).toBeCloseTo(want.z * inches / 12, 4);
    expect(outerFlush(now.runs[0], now.lands[0]), 'the upper landing\'s outside edge went with it').toBeCloseTo(0, 6);
    const r0 = now.runs[0], foot = { ...r0, start: { x: r0.start.x + r0.dir.x * r0.lenFt, z: r0.start.z + r0.dir.z * r0.lenFt } };
    headCorners(foot).forEach(pt => expect(onLanding(now.lands, pt), 'its foot on the landing').toBe(true));
    expect(now.wellMatches).toBe(true);
  });
}

test('a U: SHIFT BOTTOM FLIGHT in or out -- the lower landing\'s outside edge stays flush with it', async ({ page }) => {
  await open(page, house([stair({ uGapIn: 12 })]));
  await pickAt(page, -2, -10);
  const was = await parts(page);
  for (const inches of [3, -3]) {
    await typeShift(page, 3, inches);
    const now = await parts(page);
    const r = now.runs[1];
    // The return flight's outer side is its LEFT walking down (it runs back).
    const n = { x: r.dir.z, z: -r.dir.x };
    const edge = r.start.x * n.x + r.start.z * n.z + r.widthFt / 2;
    const far = Math.max(...now.lands[1].map(q => q.x * n.x + q.z * n.z));
    expect(far - edge, `${inches}": flush`).toBeCloseTo(0, 6);
    expect(now.runs[0]).toEqual(was.runs[0]);
  }
});

test('an L: SHIFT BOTTOM FLIGHT both ways keeps it on the landing; SHIFT TOP FLIGHT slides only the top flight; a held BOTTOM does not slide the stair back', async ({ page }) => {
  await open(page, house([stair({ shape: 'L', holdEnd: 'bottom' })]));
  await pickAt(page, -2, -10);
  await expect.poll(() => shiftNames(page)).toEqual(['SHIFT TOP FLIGHT', 'SHIFT BOTTOM FLIGHT']);
  const was = await parts(page);
  for (const inches of [4, -4]) {
    await typeShift(page, 2, inches);
    const now = await parts(page);
    const by = movedBy(was.runs[1].start, now.runs[1].start), want = upRight(was.runs[1].dir);
    expect(by.x, `${inches}"`).toBeCloseTo(want.x * inches / 12, 4);
    expect(by.z).toBeCloseTo(want.z * inches / 12, 4);
    expect(now.top, 'the top stays though BOTTOM is the LOCK').toEqual(was.top);
    headCorners(now.runs[1]).forEach(pt => expect(onLanding(now.lands, pt), `${inches}": head on the landing`).toBe(true));
    expect(now.wellMatches).toBe(true);
  }
  await typeShift(page, 2, 0);
  await typeShift(page, 1, 2);
  const top = await parts(page);
  const by = movedBy(was.runs[0].start, top.runs[0].start), want = upRight(was.runs[0].dir);
  expect(by.x).toBeCloseTo(want.x * 2 / 12, 4);
  expect(by.z).toBeCloseTo(want.z * 2 / 12, 4);
  expect(top.runs[1], 'the bottom flight stays').toEqual(was.runs[1]);
});

test('SHIFT goes in the saved file and comes back on open', async ({ page }) => {
  await open(page, house([stair({ shape: 'L', flightShift: [1.5, -2, 0] })]));
  const now = await parts(page);
  expect(now.flightShift).toEqual([1.5, -2, 0]);
  await page.evaluate(() => { drawing.stairs[0].flightShift = [0, 0, 0]; });
  const plain = await parts(page);
  expect(plain.runs[1]).not.toEqual(now.runs[1]);
  const file = await page.evaluate(() => {
    const st = drawing.stairs[0];
    st.flightShift = [1.5, -2, 0];
    st.stackFree = true;
    return window.DraftDrawingFormat.stairs(drawing.stairs, new Set((drawing.levels || []).map(l => Number(l.id)))).filter(Boolean);
  });
  const out = file[0];
  expect(out.flightShift).toEqual([1.5, -2, 0]);
  expect(out.stackFree).toBe(true);
});

// THE STACK: MAIN FL's flight with the 2ND FL flight over it.
const flight = (id, levelId, x, z) => ({
  id, levelId, view: 'plan', layer: 'A-STR', start: { x, z }, end: { x: x + 10, z },
  widthFt: 3, riseFt: 9, rail: 'left', shape: 'straight', turn: 'right', winders: 0, auto: false,
});
const MAIN_ID = 8911, UPPER_ID = 8912;
const stairAt = (page, id) => page.evaluate(sid => { const st = drawing.stairs.find(s => Number(s.id) === sid);
  return { x: st.start.x, z: st.start.z, free: st.stackFree ?? null, match: st.matchStack ?? null }; }, id);
async function dragBy(page, [x, y], dxFt, dzFt) {
  const { scale } = await h.planFrame(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dxFt * scale, y + dzFt * scale, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(100);
}

test('STACK UNLINKED: the picked flight moves alone and CHANGE BOTH FLIGHTS goes off; LINKED again they move together from where they stand', async ({ page }) => {
  const f = house([{ ...flight(MAIN_ID, MAIN_FL, -2, -4), matchStack: true }, { ...flight(UPPER_ID, SECOND, -1.5, -4.5), matchStack: true }]);
  await open(page, f, MAIN_FL);
  let at = await pickAt(page, -0.5, -4);
  const row = page.locator('[data-prop-row="stack"]').first();
  await expect(row.locator('[data-prop-value]')).toHaveText(['LINKED', 'UNLINKED']);
  await expect(row.locator('[data-prop-value="linked"]')).toHaveAttribute('aria-pressed', 'true');
  await row.locator('[data-prop-value="free"]').click();
  await expect(page.locator('#strip-message')).toContainText('STACK UNLINKED');
  expect(await stairAt(page, UPPER_ID)).toMatchObject({ free: true, match: false });
  const up0 = await stairAt(page, UPPER_ID), main0 = await stairAt(page, MAIN_ID);
  expect(main0).toMatchObject({ free: true, match: false });
  at = await pickAt(page, -0.5, -4);
  await dragBy(page, at, 1, 0);
  const main1 = await stairAt(page, MAIN_ID);
  expect(main1.x - main0.x, 'MAIN moved').toBeCloseTo(1, 2);
  expect(await stairAt(page, UPPER_ID), 'the 2ND FL flight stayed').toEqual(up0);

  at = await pickAt(page, 0.5, -4);
  await page.locator('[data-prop-row="stack"] [data-prop-value="linked"]').first().click();
  await expect(page.locator('#strip-message')).toContainText('STACK LINKED');
  const up1 = await stairAt(page, UPPER_ID);
  expect(up1, 'nothing lined up on LINK').toMatchObject({ x: up0.x, z: up0.z, free: null });
  at = await pickAt(page, 0.5, -4);
  await dragBy(page, at, 0, 1);
  const main2 = await stairAt(page, MAIN_ID), up2 = await stairAt(page, UPPER_ID);
  expect(main2.z - main1.z).toBeCloseTo(1, 2);
  expect(up2.z - up1.z, 'the 2ND FL flight rode along again').toBeCloseTo(1, 2);
  expect(up2.x - up1.x).toBeCloseTo(0, 4);
});
