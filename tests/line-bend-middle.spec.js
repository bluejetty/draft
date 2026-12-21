// A PLACED LINE BENT BY ITS MIDDLE (jb, 21 Dec 2026: "draw the 2nd line from
// point to point on the ends of the arch points im copying and then pull the
// middle over once the full line is drawn so i can match all the rounded
// parts later once the full line chain is drawn"). model/19-line-arcs.js
// lineBendGripAt / lineBendDragTo; the arc is the same `bulge` an ARC drawn
// in the LINE run writes (geometry-2d.js lineArc).
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const V = (x, z) => ({ x, y: 0, z });
const FIXTURE = () => ({
  version: 1, board: 'drafting',
  levels: [{ id: 3, name: 'MAIN FL', elev: 0 }],
  activeLevelIdx: 0, nextDrawingItemId: 50,
  lines: [
    { id: 'la', start: V(-20, -15), end: V(-14, -15), levelId: 3, view: 'plan', layer: 'draft', bulge: 0 },
    { id: 'lb', start: V(14, 15), end: V(20, 15), levelId: 3, view: 'plan', layer: 'draft', bulge: 0 },
  ],
  walls: [], shapes: [], outlines: [], floors: [], roofs: [], fenestrations: [], dimensions: [],
  surfaceOpenings: [], stairs: [], notes: [], roomTags: [],
  columns: [], beams: [], boneyardOutlines: [], boneyardShelves: [],
  groups: [], levelLocks: [], underlays: [],
});

async function open(page) {
  await h.openEditor(page, { drawing: FIXTURE(), bucket: BUCKET, url: '/MODEL.html?left=1', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  return h.planFrame(page);
}
const click = async (page, at, x, z) => { await page.mouse.click(...at(x, z)); await page.waitForTimeout(120); };
const drag = async (page, at, from, to) => {
  await page.mouse.move(...at(...from));
  await page.mouse.down();
  for (let i = 1; i <= 8; i += 1) {
    await page.mouse.move(...at(from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8));
  }
  await page.mouse.up();
  await page.waitForTimeout(120);
};
// ZOOMED IN TILL A 10 FT PIECE IS WELL PAST THE 100 PX A DIAMOND NEEDS, on
// the middle of the drawing, and the frame read again.
async function zoomIn(page) {
  const { at } = await h.planFrame(page);
  await page.mouse.move(...at(0, 3));
  for (let i = 0; i < 20 && await page.evaluate(() => view.scale) < 16; i += 1) {
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(60);
  }
  return (await h.planFrame(page)).at;
}
const drawn = page => page.evaluate(() => drawing.lines.slice(2).map(l =>
  [l.start.x, l.start.z, l.end.x, l.end.z, l.bulge || 0].map(v => Math.round(v * 100) / 100 + 0)));
const arcOf = (page, index) => page.evaluate(i => {
  const a = window.DraftGeometry2D.lineArc(drawing.lines[2 + i]);
  return a ? [a.cx, a.cz, a.r].map(v => Math.round(v * 100) / 100 + 0) : null;
}, index);

test('a string of lines drawn point to point: each piece pulled by its middle becomes an arc, the ends stay joined', async ({ page }) => {
  let { at } = await open(page);
  // Three straight pieces, a chain: (-10,0) -> (0,0) -> (10,0) -> (10,8).
  await page.keyboard.press('l');
  await click(page, at, -10, 0);
  await click(page, at, 0, 0);
  await click(page, at, 10, 0);
  await click(page, at, 10, 8);
  await page.keyboard.press('Enter');
  expect(await drawn(page)).toEqual([[-10, 0, 0, 0, 0], [0, 0, 10, 0, 0], [10, 0, 10, 8, 0]]);
  // The string picks whole; every piece wears its middle diamond.
  await page.keyboard.press('s');
  at = await zoomIn(page);
  await click(page, at, -7, 0);
  expect((await page.evaluate(() => selection.length))).toBe(3);
  expect(await page.evaluate(() => lineBendPieces().length)).toBe(3);
  // Zoomed out till a piece is under 100 px, no diamonds: the ends' grabs
  // and the body are all there is room for.
  expect(await page.evaluate(() => { const s0 = view.scale; view.scale = 5; const n = lineBendPieces().length; view.scale = s0; return n; })).toBe(0);
  // The first piece's middle (-5, 0) pulled 5 ft up: a half circle on its
  // own ends, centred on (-5, 0), radius 5.
  await drag(page, at, [-5, 0], [-5, 5]);
  const [first, second, third] = await drawn(page);
  expect(first.slice(0, 4)).toEqual([-10, 0, 0, 0]);
  expect(Math.abs(first[4])).toBe(10);
  expect(await arcOf(page, 0)).toEqual([-5, 0, 5]);
  expect(second).toEqual([0, 0, 10, 0, 0]);
  expect(third).toEqual([10, 0, 10, 8, 0]);
  // Still joined: the bent piece's end is the next piece's start, one corner.
  expect(await page.evaluate(() => drawing.lines[2].end === drawing.lines[3].start)).toBe(true);
  // The pick stands, and the second piece is pulled 2 ft down: a flat arch.
  expect((await page.evaluate(() => selection.length))).toBe(3);
  await drag(page, at, [5, 0], [5, -2]);
  const bent = (await drawn(page))[1];
  expect(bent.slice(0, 4)).toEqual([0, 0, 10, 0]);
  expect(Math.abs(bent[4])).toBe(4);
  // Its middle sits under the hand: 2 ft below the chord.
  expect(await page.evaluate(() => {
    const a = window.DraftGeometry2D.lineArc(drawing.lines[3]);
    return [a.mid.x, a.mid.z].map(v => Math.round(v * 100) / 100 + 0);
  })).toEqual([5, -2]);
  // One UNDO a pull.
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(120);
  expect((await drawn(page))[1]).toEqual([0, 0, 10, 0, 0]);
  expect(Math.abs((await drawn(page))[0][4])).toBe(10);
});

test('the diamond rides the arc and pulls again; dragged back onto the line it is straight; STRAIGHTEN in OBJ / PROP', async ({ page }) => {
  let { at } = await open(page);
  await page.keyboard.press('l');
  await click(page, at, -10, 0);
  await click(page, at, 10, 0);
  await page.keyboard.press('Enter');
  await page.keyboard.press('s');
  at = await zoomIn(page);
  await click(page, at, -6, 0);
  expect(await page.evaluate(() => selection.map(s => s.item.id))).toEqual(['line-50']);
  await expect(page.locator('[data-line-straighten]')).toHaveCount(0);
  await drag(page, at, [0, 0], [0, 4]);
  expect(Math.abs((await drawn(page))[0][4])).toBe(8);
  expect(await page.evaluate(() => stripNotice)).toContain('bent into an arc');
  // The diamond sits on the arc's middle now, (0, 4): pulled from there.
  expect(await page.evaluate(() => { const m = lineBendMid(drawing.lines[2]); return [m.x, m.z].map(v => Math.round(v * 100) / 100 + 0); })).toEqual([0, 4]);
  await drag(page, at, [0, 4], [0, 6]);
  expect(Math.abs((await drawn(page))[0][4])).toBe(12);
  // Back onto the line: straight.
  await drag(page, at, [0, 6], [0, 0.02]);
  expect((await drawn(page))[0]).toEqual([-10, 0, 10, 0, 0]);
  // Bend it again, then STRAIGHTEN in OBJ / PROP; UNDO bends it back.
  await drag(page, at, [0, 0], [0, -3]);
  expect(Math.abs((await drawn(page))[0][4])).toBe(6);
  await expect(page.locator('[data-line-straighten]')).toBeVisible();
  await page.locator('[data-line-straighten]').click();
  expect((await drawn(page))[0]).toEqual([-10, 0, 10, 0, 0]);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(120);
  expect(Math.abs((await drawn(page))[0][4])).toBe(6);
});

test('a press on a picked line off its middle still moves the line, as it always did', async ({ page }) => {
  let { at } = await open(page);
  await page.keyboard.press('l');
  await click(page, at, -10, 0);
  await click(page, at, 10, 0);
  await page.keyboard.press('Enter');
  await page.keyboard.press('s');
  at = await zoomIn(page);
  await click(page, at, -6, 0);
  await drag(page, at, [-6, 0], [-6, 3]);
  const [l] = await drawn(page);
  expect(l[4]).toBe(0);
  expect(l[1]).toBe(l[3]);
  expect(l[1]).not.toBe(0);
});
