// THE BUILDING AREA TAG (jb, 3 Dec 2026).
//
// "instead of 3 seperate stamps make one stamp with 3 items so when the
// scale changes they stay positioned properly". MAIN FL, 2ND FL and TOTAL
// were three ROOM TAGs; on a sheet their lettering keeps its printed size
// while the gaps shrink with the scale, so they piled up. One room tag
// carrying `stamp` draws its rows inside one block: a COLUMN, a ROW or a
// GRID two wide, held to its point by one of nine JUSTIFY points. Each row
// measures a level's FLOOR, a PICKed room tag or shape, or only what was
// TYPED; TOTAL adds the rows above, and a typed figure wins over any of it.
// It pops out of the ROOM TAG key; a room tag's panel turns one into the
// other; and the same tag prints on the sheets (layout-plan.js).
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const MAIN = 3, SECOND = 5;
const rect = (x0, z0, x1, z1) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
const drawing = () => ({
  version: 1, board: 'drafting',
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
    { id: SECOND, name: '2ND FL', elev: 9 }, { id: MAIN, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 50, nextRoomTagId: 3,
  walls: [],
  // MAIN FL 30 x 20 = 600; 2ND FL 20 x 20 = 400.
  floors: [{ id: 'f1', levelId: MAIN, view: 'plan', points: rect(0, 0, 30, 20).map(p => ({ ...p, y: 0 })) },
    { id: 'f2', levelId: SECOND, view: 'plan', points: rect(0, 0, 20, 20).map(p => ({ ...p, y: 0 })) }],
  roomTags: [{ id: 1, at: { x: 5, z: 5 }, levelId: MAIN, view: 'plan', name: 'KITCHEN', areaSqFt: 0, stamped: true,
    points: rect(0, 0, 10, 12) }],
  fixtures: [], lines: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});

async function open(page, saved = drawing()) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: saved, bucket: BUCKET, url: `/MODEL.html?level=${MAIN}&lpane=drafting&left=1`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(300);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

const cellsOf = (page, id) => page.evaluate(tagId => {
  const tag = drawing.roomTags.find(t => Number(t.id) === tagId);
  return roomTagEnv().stampCells(tag).map(c => `${c.label} ${c.value}`);
}, id);
const placeAt = (page, x, z) => page.evaluate(([px, pz]) => placeAreaTag({ x: px, z: pz }), [x, z]);

test('hovering ROOM TAG pops out BUILDING AREA TAG; a click places MAIN FL, 2ND FL and TOTAL AREA in one tag', async ({ page }) => {
  await open(page);
  await page.locator('[data-tool-key="roomtag"]').hover();
  await expect(page.locator('#roomtag-pop')).toBeVisible();
  await expect(page.locator('#roomtag-pop [data-roomtag-pop-choice]')).toHaveText(['ROOM TAG', 'BUILDING AREA TAG']);
  await page.locator('[data-roomtag-pop-choice="areatag"]').click();
  expect(await page.evaluate(() => activeTool)).toBe('areatag');
  await expect(page.locator('[data-tool-key="roomtag"]'), 'the ROOM TAG key stays lit').toHaveAttribute('aria-pressed', 'true');
  const at = await page.evaluate(() => {
    const r = document.getElementById('plan').getBoundingClientRect();
    return { x: r.left + r.width * 0.75, y: r.top + r.height * 0.5 };
  });
  await page.mouse.click(at.x, at.y);
  const tag = await page.evaluate(() => drawing.roomTags.find(t => t.stamp));
  expect(tag, 'a tag carrying a stamp').toBeTruthy();
  expect(tag.points, 'no area shape: it measures no room').toBeUndefined();
  expect(tag.stamp).toEqual({ arrange: 'column', rows: [
    { label: 'MAIN FL', src: 'floor', levelId: MAIN },
    { label: '2ND FL', src: 'floor', levelId: SECOND },
    { label: 'TOTAL AREA', src: 'total' }] });
  expect(await cellsOf(page, tag.id)).toEqual(['MAIN FL 600 SQ FT', '2ND FL 400 SQ FT', 'TOTAL AREA 1,000 SQ FT']);
  await expect(page.locator('#selection-props, body')).toContainText('BUILDING AREA TAG');
});

test('a row can PICK a room tag area or be TYPED; TOTAL adds them, and a typed TOTAL wins until cleared', async ({ page }) => {
  await open(page);
  const tag = await placeAt(page, 40, 10);
  const id = tag.id;
  // Row 1 picks the KITCHEN's outline (10 x 12 = 120).
  await page.locator('[data-area-tag-source="0"]').selectOption('pick:roomtag:1');
  // Row 2 typed 712.
  const typed = page.locator('[data-area-tag-text="1"]');
  await typed.fill('712');
  await typed.press('Enter');
  expect(await cellsOf(page, id)).toEqual(['MAIN FL 120 SQ FT', '2ND FL 712 SQ FT', 'TOTAL AREA 832 SQ FT']);
  // TOTAL typed over, then cleared back to the sum.
  const total = page.locator('[data-area-tag-text="2"]');
  await total.fill('1515 SQFT');
  await total.press('Enter');
  expect((await cellsOf(page, id))[2]).toBe('TOTAL AREA 1,515 SQ FT');
  await page.locator('[data-area-tag-text="2"]').fill('');
  await page.locator('[data-area-tag-text="2"]').press('Enter');
  expect((await cellsOf(page, id))[2]).toBe('TOTAL AREA 832 SQ FT');
  // + ROW goes in above the TOTAL; REMOVE takes it out.
  await page.locator('[data-area-tag-add]').click();
  expect(await page.evaluate(i => drawing.roomTags.find(t => t.id === i).stamp.rows.map(r => r.label), id))
    .toEqual(['MAIN FL', '2ND FL', '3RD FL', 'TOTAL AREA']);
  await page.locator('[data-area-tag-remove="2"]').click();
  expect(await page.evaluate(i => drawing.roomTags.find(t => t.id === i).stamp.rows.length, id)).toBe(3);
  // UNDO walks it back a step.
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await page.waitForTimeout(150);
  expect(await page.evaluate(i => drawing.roomTags.find(t => t.id === i).stamp.rows.length, id)).toBe(4);
});

test('ARRANGE and JUSTIFY lay the rows out: a column is tall, a row is wide, a grid is two wide; the picked point holds still', async ({ page }) => {
  await open(page);
  const tag = await placeAt(page, 40, 10);
  const box = () => page.evaluate(i => {
    const t = drawing.roomTags.find(x => x.id === i);
    const b = window.DraftRender2D.roomTagBox2D(ctx, toS, t, roomTagEnv(), view.scale);
    const s = toS(t.at);
    return { w: b.right - b.left, h: b.bottom - b.top, left: b.left - s.x, top: b.top - s.y, right: b.right - s.x, bottom: b.bottom - s.y };
  }, tag.id);
  const column = await box();
  expect(column.h).toBeGreaterThan(column.w * 0.9);
  await page.locator('[data-area-tag-arrange="row"]').click();
  const row = await box();
  expect(row.w).toBeGreaterThan(column.w * 2);
  expect(row.h).toBeLessThan(column.h / 2);
  await page.locator('[data-area-tag-arrange="grid"]').click();
  const grid = await box();
  expect(grid.w).toBeGreaterThan(column.w * 1.5);
  expect(grid.w).toBeLessThan(row.w);
  // JUSTIFY TOP LEFT: the block hangs right and down from the point.
  await page.locator('[data-room-tag-anchor="tl"]').click();
  const tl = await box();
  expect(Math.abs(tl.left)).toBeLessThan(6);
  expect(Math.abs(tl.top)).toBeLessThan(6);
  await page.locator('[data-room-tag-anchor="br"]').click();
  const br = await box();
  expect(Math.abs(br.right)).toBeLessThan(6);
  expect(Math.abs(br.bottom)).toBeLessThan(6);
});

test('a plain ROOM TAG takes JUSTIFY too, and its panel turns it into a BUILDING AREA TAG and back', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { setSelection([{ type: 'roomtag', item: drawing.roomTags[0] }]); paint(); });
  await page.locator('[data-room-tag-anchor="tl"]').click();
  expect(await page.evaluate(() => drawing.roomTags[0].anchor)).toBe('tl');
  await page.locator('[data-room-tag-kind="area"]').click();
  const now = await page.evaluate(() => ({ stamp: !!drawing.roomTags[0].stamp, points: drawing.roomTags[0].points }));
  expect(now).toEqual({ stamp: true, points: undefined });
  await page.locator('[data-room-tag-kind="room"]').click();
  const back = await page.evaluate(() => ({ stamp: drawing.roomTags[0].stamp, n: (drawing.roomTags[0].points || []).length }));
  expect(back).toEqual({ stamp: undefined, n: 4 });
});

test('the file keeps the stamp and JUSTIFY, and the sheet painter prints the same rows', async ({ page }) => {
  await open(page);
  const out = await page.evaluate(() => {
    const F = window.DraftDrawingFormat;
    const raw = [{ id: 9, at: { x: 1, z: 1 }, levelId: 3, name: 'BUILDING AREAS', anchor: 'br', points: [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 1 }],
      stamp: { arrange: 'grid', rows: [{ label: 'main fl', src: 'floor', levelId: 3 }, { label: 'TOTAL', src: 'total', text: '1515' }, { src: 'nope' }] } }];
    const tag = F.roomTags(raw, new Set([3]))[0];
    return { tag, cells: window.DraftAreaStamp.cells(tag, drawing, {}).map(c => `${c.label}|${c.value}`) };
  });
  expect(out.tag.anchor).toBe('br');
  expect(out.tag.points, 'a stamp keeps no area shape').toBeUndefined();
  expect(out.tag.stamp).toEqual({ arrange: 'grid', rows: [
    { label: 'MAIN FL', src: 'floor', levelId: 3 }, { label: 'TOTAL', src: 'total', text: '1515' }, { label: '', src: 'typed' }] });
  expect(out.cells).toEqual(['MAIN FL|600 SQ FT', 'TOTAL|1,515 SQ FT', '|—']);
});

// NO DECKS (jb, 4 Dec 2026: "it doesn't count the decks right" -- "make sure
// they don't get counted"). A floor typed DECK, and an untyped floor standing
// out past the walls (which every page draws as a deck), add nothing to a
// floor row, the TOTAL, or the REAL ESTATE FLOOR AREAS box.
test('decks are left out of the floor rows and the TOTAL, typed DECK or drawn out past the walls', async ({ page }) => {
  const saved = drawing();
  const W = (id, a, b) => ({ id, levelId: MAIN, view: 'plan', wallType: 'stud_2x6', refLine: 'center', baseHeight: 0, topHeight: 9,
    start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
  saved.walls = [W('n', [0, 0], [30, 0]), W('e', [30, 0], [30, 20]), W('s', [30, 20], [0, 20]), W('w', [0, 20], [0, 0])];
  const y0 = p => ({ ...p, y: 0 });
  // A typed DECK across the back, and an untyped porch floor off the side.
  saved.floors.push({ id: 'deck1', levelId: MAIN, view: 'plan', deck: true, points: rect(0, 20, 12, 30).map(y0) });
  saved.floors.push({ id: 'porch', levelId: MAIN, view: 'plan', points: rect(30, 4, 38, 12).map(y0) });
  await open(page, saved);
  const tag = await placeAt(page, 40, 10);
  expect(await cellsOf(page, tag.id)).toEqual(['MAIN FL 600 SQ FT', '2ND FL 400 SQ FT', 'TOTAL AREA 1,000 SQ FT']);
});

// THE L (jb, 4 Dec 2026): "1st row 1st colum : 2nd FL, 2nd row 1st colum,
// MAIN FL, 2nd col. TOTAL AREA".
test('L SHAPE: 2ND FL over MAIN FL on the left, TOTAL AREA beside MAIN FL', async ({ page }) => {
  await open(page);
  const tag = await placeAt(page, 40, 10);
  await page.locator('[data-area-tag-arrange="l"]').click();
  const at = await page.evaluate(i => {
    const t = drawing.roomTags.find(x => x.id === i);
    const m = window.DraftRender2D.roomTagBox2D && (() => {
      const R = window.DraftRender2D;
      // The painted cells, read back by drawing into a stand-in.
      const seen = [];
      const fake = new Proxy(ctx, { get: (o, k) => (k === 'fillText' ? (s, x, y) => seen.push([s, Math.round(x), Math.round(y)])
        : (typeof o[k] === 'function' ? o[k].bind(o) : o[k])), set: (o, k, v) => { o[k] = v; return true; } });
      R.drawRoomTag2D(fake, toS, t, { pxPerFt: view.scale }, roomTagEnv());
      return seen;
    })();
    return m;
  }, tag.id);
  const pos = name => at.find(([s]) => s === name);
  const [, x2, y2] = pos('2ND FL'), [, xm, ym] = pos('MAIN FL'), [, xt, yt] = pos('TOTAL AREA');
  expect(Math.abs(x2 - xm), '2ND FL and MAIN FL share the left column').toBeLessThan(2);
  expect(y2, '2ND FL above MAIN FL').toBeLessThan(ym);
  expect(Math.abs(yt - ym), 'TOTAL on MAIN FL\'s line').toBeLessThan(2);
  expect(xt, 'TOTAL to the right').toBeGreaterThan(xm + 20);
});
