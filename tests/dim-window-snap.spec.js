// THE DIMENSION CATCHES A WINDOW'S DOT AND ITS JAMBS, ON EVERY PLAN THAT
// DRAWS THE WINDOW (jb, 3 Dec 2026: "trying to SNAP the dim point to the
// window but no snap showing up"). On the BASEMENT plan the windows are in
// the foundation walls it shows, and only the level's own walls were asked,
// so nothing lit and nothing caught. The four jamb corners (each side of the
// opening on each face of the wall) catch too now, on every plan, and an
// end put on one holds the window: slid along its wall, the dimension
// follows. model/15 dimOpenings / openingJambAt.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const STOCK = 'wt_stock_conc8_bsmt';
const F = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 1, view: 'foundation', wallType: STOCK, widthIn: 14, refLine: 'left', baseHeight: 0, topHeight: 8 });
const M = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left' });
const BOX = [[[0, 0], [20, 0]], [[20, 0], [20, 16]], [[20, 16], [0, 16]], [[0, 16], [0, 0]]];
const drawing = () => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 4, nextDrawingItemId: 40,
  walls: [...BOX.map(([a, b], i) => F(`f${i}`, a, b)), ...BOX.map(([a, b], i) => M(`m${i}`, a, b))],
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [],
  fenestrations: [
    { id: 'bw', wallId: 'f1', levelId: 1, view: 'foundation', type: 'window', offset: 8, width: 3, sillHeight: 3, headHeight: 7.667 },
    { id: 'mw', wallId: 'm1', levelId: 3, view: 'plan', type: 'window', offset: 8, width: 4, sillHeight: 3, headHeight: 7 },
  ],
  outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
});

async function arm(page) {
  await page.evaluate(() => document.activeElement?.blur?.());
  const key = page.locator('[data-tool-key="dimension"]');
  if (await key.getAttribute('aria-pressed') !== 'true') await page.keyboard.press('d');
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  // VERT, as jb had it: the window runs up the sheet.
  await page.locator('#dim-pop [data-dim-mode="v"]').click();
}
// The four jamb corners of a window, as the page works them out.
const jambsOf = (page, id) => page.evaluate(id => {
  const o = drawing.fenestrations.find(f => f.id === id);
  const w = drawing.walls.find(x => x.id === o.wallId);
  return openingJambCorners(o, w).map(c => [c.x, c.z]);
}, id);
async function dimAt(page, at, a, b, stand) {
  await arm(page);
  for (const pt of [a, b]) {
    await page.mouse.move(...at(...pt));
    await page.waitForTimeout(60);
    await page.mouse.click(...at(...pt));
    await page.waitForTimeout(60);
  }
  await page.keyboard.press('Enter');
  await page.mouse.click(...at(...stand));
  await page.waitForTimeout(60);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  return page.evaluate(() => drawing.dimensions.filter(d => d.layer === 'A-DIMS-HAND').map(d => ({
    s: [d.start.x, d.start.z], e: [d.end.x, d.end.z], refs: [d.startRef, d.endRef] })));
}

for (const [label, level, view, id, half] of [
  ['BASEMENT plan, a window in the foundation wall', 1, 'plan', 'bw', 1.5],
  ['MAIN FL plan, a window in the level\'s own wall', 3, 'plan', 'mw', 2],
]) {
  test(`${label}: the dot and both jambs catch the dimension and hold the window`, async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await h.openEditor(page, { drawing: drawing(), url: `/MODEL.html?left=1&right=1&level=${level}&view=${view}&mode=day`, webgl: false });
    await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
    await page.keyboard.press('0');
    await page.waitForTimeout(200);
    const f = await h.planFrame(page);
    const jambs = await jambsOf(page, id);
    expect(jambs.length).toBe(4);
    // The outside face is the one further from the house (x > 20 side or the larger x).
    const outer = jambs.filter(([x]) => x === Math.max(...jambs.map(j => j[0])));
    expect(outer.length).toBe(2);
    outer.sort((p, q) => p[1] - q[1]);
    // The two outside jamb corners, pressed half an inch off, outside the wall.
    const nudge = 0.04;
    const dims = await dimAt(page, f.at, [outer[0][0] + nudge, outer[0][1] - nudge],
      [outer[1][0] + nudge, outer[1][1] + nudge], [outer[0][0] - 5, 3]);
    expect(dims.length, JSON.stringify(dims)).toBe(1);
    const d = dims[0];
    expect(Math.abs(Math.abs(d.e[1] - d.s[1]) - 2 * half)).toBeLessThan(1e-6);
    expect(d.refs.map(r => r && r.openingId)).toEqual([id, id]);
    expect(d.refs.every(r => Number.isInteger(r.jamb))).toBe(true);
    // The file keeps the jamb it holds.
    const read = await page.evaluate(() => window.DraftDrawingFormat.dimensions(
      drawing.dimensions.filter(x => x.layer === 'A-DIMS-HAND'), new Set([1, 3]))
      .map(x => [x.startRef.jamb, x.endRef.jamb]));
    expect(read[0].every(Number.isInteger)).toBe(true);
    // Slid 2 ft along its wall, the dimension goes with it.
    await page.evaluate(id => {
      drawing.fenestrations.find(o => o.id === id).offset += 2;
      paint();
    }, id);
    await page.waitForTimeout(100);
    const after = await page.evaluate(() => drawing.dimensions.filter(x => x.layer === 'A-DIMS-HAND')
      .map(x => [x.start.z, x.end.z].sort((a, b) => a - b)));
    expect(after[0][0]).toBeCloseTo(outer[0][1] + 2, 6);
    expect(after[0][1]).toBeCloseTo(outer[1][1] + 2, 6);
  });
}

test('BASEMENT plan: the foundation window\'s dot catches the dimension (it lit nothing before)', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: drawing(), url: '/MODEL.html?left=1&right=1&level=1&view=plan&mode=day', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  await arm(page);
  const hit = await page.evaluate(() => {
    const c = openingCentre(drawing.fenestrations.find(o => o.id === 'bw'));
    const dot = openingCentreAt({ x: c.x + 0.02, z: c.z + 0.02 });
    return dot && String(dot.opening.id);
  });
  expect(hit).toBe('bw');
});

// AND THE SAME WINDOW IS PICKED AND SLID ON THE BASEMENT PLAN (jb, 3 Dec
// 2026: "i can't select or move the windows in the BASEMENT plan ... only
// can do that in FOUNDATION PLAN, can you make it possible on both").
test('BASEMENT plan: the foundation window picks, slides along its wall, and is the one window FOUNDATION shows', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: drawing(), url: '/MODEL.html?left=1&right=1&level=1&view=plan&mode=day', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press('s');
  const f = await h.planFrame(page);
  const c = await page.evaluate(() => openingCentre(drawing.fenestrations.find(o => o.id === 'bw')));
  // A press a little off the glass line, inside the opening.
  const on = f.at(c.x - 0.2, c.z + 0.4);
  await page.mouse.click(...on);
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => selection.map(e => `${e.type}:${e.item.id}`))).toEqual(['fenestration:bw']);
  // Pressed again and dragged 2 ft down the wall (z grows).
  const to = f.at(c.x - 0.2, c.z + 2.4);
  await page.mouse.move(...on);
  await page.mouse.down();
  for (let i = 1; i <= 8; i += 1) {
    await page.mouse.move(on[0] + (to[0] - on[0]) * i / 8, on[1] + (to[1] - on[1]) * i / 8);
    await page.waitForTimeout(20);
  }
  await page.mouse.up();
  await page.waitForTimeout(100);
  const off = await page.evaluate(() => drawing.fenestrations.find(o => o.id === 'bw').offset);
  expect(off).toBeGreaterThan(9.5);
  expect(off).toBeLessThan(10.5);
  // One window, on its foundation wall: no copy made for the basement plan.
  expect(await page.evaluate(() => drawing.fenestrations.filter(o => o.type === 'window').length)).toBe(2);
  expect(await page.evaluate(() => drawing.fenestrations.find(o => o.id === 'bw').wallId)).toBe('f1');
  // UNDO puts it back.
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => drawing.fenestrations.find(o => o.id === 'bw').offset)).toBeCloseTo(8, 6);
});
