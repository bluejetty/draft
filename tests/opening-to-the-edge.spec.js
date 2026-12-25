// A DOOR OR WINDOW SLIDES RIGHT TO THE EDGE (jb, 1 Dec 2026): "lets allow
// the doors to slide right to the edge", windows "same", "the user can
// adjust". At a corner its jamb goes right up to the face of the wall it
// meets -- no lintel bearing held back.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const P = (x, z) => ({ x, y: 0, z });
const W = (id, a, b, wallType) => ({ id, start: P(...a), end: P(...b), levelId: 3, view: 'plan',
  wallType, refLine: 'center', baseHeight: 0, topHeight: 8 });
const drawing = type => ({
  version: 1, board: 'drafting', levels: [{ id: 3, name: 'MAIN FL', elev: 0 }], activeLevelIdx: 0,
  nextDrawingItemId: 50,
  // A 2x6 wall across the top, a 2x4 coming down from its end: an L corner.
  walls: [W('top', [0, 0], [8, 0], 'stud_2x6'), W('v', [0, 10], [0, 0], 'stud_2x4')],
  lines: [], floors: [], roofs: [], dimensions: [], outlines: [], shapes: [], surfaceOpenings: [], notes: [],
  stairs: [], roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
  fenestrations: [{ id: 'o', wallId: 'v', levelId: 3, view: 'plan', type, offset: 5, width: 32 / 12,
    headHeight: 6 + 8 / 12, ...(type === 'window' ? { sillHeight: 3 } : {}) }],
});
// The 2x6's room face is 2 3/4" off its line (z = 0), so the far jamb stops
// at z = 2.75": centre 10' - 2.75" - 1'-4" along the 2x4.
const AT_FACE = 10 - 2.75 / 12 - 16 / 12;

for (const type of ['door', 'window']) {
  test(`a ${type} slides right up to the face of the wall at the corner`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', err => errors.push(String(err)));
    await h.openEditor(page, { drawing: drawing(type), bucket: 'model-drawing', url: '/MODEL.html', webgl: false });
    await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
    await page.keyboard.press('0');
    await page.waitForTimeout(200);
    await page.keyboard.press('s');
    const { at } = await h.planFrame(page);
    await page.waitForTimeout(150);
    await page.mouse.click(...at(0, 5));
    await expect.poll(() => page.evaluate(() => selection.map(s => s.type).join())).toBe('fenestration');
    await page.mouse.move(...at(0, 5));
    await page.mouse.down();
    await page.mouse.move(...at(0, 4.9), { steps: 2 });
    await page.mouse.move(...at(0.02, -1), { steps: 20 });
    await page.mouse.up();
    const offset = await page.evaluate(() => drawing.fenestrations[0].offset);
    expect(offset).toBeCloseTo(AT_FACE, 6);
    expect(errors).toEqual([]);
  });
}

// THE WALL IS BUTTED INTO THE SIDE OF THE OTHER, sharing no corner (jb, 24
// Dec 2026: "this door i'd like to push closer to the top / seperation wall.
// but something is blocking it"): drawn to its near face, to its line, or a
// half inch short of it, the door still goes right up to that face.
for (const [how, end] of [['on its face', 2.75 / 12], ['on its line', 0], ['a half inch short of it', 3.25 / 12]]) {
  test(`into the middle of a wall, drawn ${how}: the door slides right up to the face`, async ({ page }) => {
    const f = drawing('door');
    f.walls = [W('top', [-8, 0], [8, 0], 'stud_2x6'), W('v', [0, 10], [0, end], 'stud_2x4')];
    await h.openEditor(page, { drawing: f, bucket: 'model-drawing', url: '/MODEL.html', webgl: false });
    await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
    await page.keyboard.press('0');
    await page.waitForTimeout(200);
    await page.keyboard.press('s');
    const { at } = await h.planFrame(page);
    await page.waitForTimeout(150);
    await page.mouse.click(...at(0, 5));
    await expect.poll(() => page.evaluate(() => selection.map(s => s.type).join())).toBe('fenestration');
    await page.mouse.move(...at(0, 5));
    await page.mouse.down();
    await page.mouse.move(...at(0, 4.9), { steps: 2 });
    await page.mouse.move(...at(0.02, -1), { steps: 20 });
    await page.mouse.up();
    // The jamb nearest the wall across the top, up the page.
    const jamb = 10 - await page.evaluate(() => drawing.fenestrations[0].offset) - 16 / 12;
    expect(jamb).toBeCloseTo(Math.max(2.75 / 12, end), 6);
  });
}

// BUTTED IN AT A CORNER, past where the other wall's own line ends (jb, 24 Dec
// 2026: "can't move it too close to the upper wall but it will go all the way
// down to the lower wall"): a closet's 2x4 front under the corner two 2x6
// walls make, its line beyond their shared point but inside their thickness.
for (const flipped of [false, true]) {
  test(`butted into the outside of a corner${flipped ? ', the wall drawn the other way' : ''}: right up to the face`, async ({ page }) => {
    const f = drawing('door');
    const top = flipped ? W('top', [0, 0], [-8, 0], 'stud_2x6') : W('top', [-8, 0], [0, 0], 'stud_2x6');
    f.walls = [top, W('up', [0, 0], [0, -8], 'stud_2x6'), W('v', [1 / 12, 10], [1 / 12, 2.75 / 12], 'stud_2x4')];
    await h.openEditor(page, { drawing: f, bucket: 'model-drawing', url: '/MODEL.html', webgl: false });
    await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
    await page.keyboard.press('0');
    await page.waitForTimeout(200);
    await page.keyboard.press('s');
    const { at } = await h.planFrame(page);
    await page.waitForTimeout(150);
    await page.mouse.click(...at(1 / 12, 5));
    await expect.poll(() => page.evaluate(() => selection.map(s => s.type).join())).toBe('fenestration');
    await page.mouse.move(...at(1 / 12, 5));
    await page.mouse.down();
    await page.mouse.move(...at(1 / 12, 4.9), { steps: 2 });
    await page.mouse.move(...at(1 / 12, -1), { steps: 20 });
    await page.mouse.up();
    const jamb = 10 - await page.evaluate(() => drawing.fenestrations[0].offset) - 16 / 12;
    expect(jamb).toBeCloseTo(2.75 / 12, 6);
  });
}
