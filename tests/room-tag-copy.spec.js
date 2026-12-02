// A ROOM TAG COPIES AND PASTES (jb, 2 Dec 2026).
//
// "CAN I MAKE room tags so i can COPY .. and then move to 2nd floor for
// example and PASTE the room tag in the same location with the area thing
// that i can adjust as i need to on the next floor and then i will change
// the room tag title". COPY used to say NOTHING COPIED for a room tag. Now
// the paste is a new tag of its own -- a whole-number id, the plan it is
// pasted on, where the first one stood, name / size / area shape / tag
// spot / pointer / flooring as copied. Its corners on the new floor: tied
// to a wall end standing where the first one's was, else left free.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const MAIN = 3, SECOND = 5;
const W = (id, levelId, a, b) => ({ id, levelId, view: 'plan', wallType: 'stud_2x4', refLine: 'center',
  baseHeight: 0, topHeight: 9, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] } });
// MAIN FL: a 12 x 10 room. 2ND FL: only the north wall and the east wall
// stand over MAIN FL's -- the west wall is not built up there.
const drawing = () => ({
  version: 1, board: 'drafting',
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
    { id: SECOND, name: '2ND FL', elev: 9 }, { id: MAIN, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 50, nextRoomTagId: 3,
  walls: [W('n', MAIN, [0, 0], [12, 0]), W('e', MAIN, [12, 0], [12, 10]), W('s', MAIN, [12, 10], [0, 10]), W('w', MAIN, [0, 10], [0, 0]),
    W('n2', SECOND, [0, 0], [12, 0]), W('e2', SECOND, [12, 0], [12, 10])],
  roomTags: [{ id: 1, at: { x: 20, z: 5 }, levelId: MAIN, view: 'plan', name: 'MAIN FL', size: '12X10',
    areaSqFt: 0, stamped: true, flooring: { type: 'tile' }, end: 'arrow', companionOf: 9,
    points: [{ x: 0.15, z: 0.15, link: { wallId: 'n', end: 'start', dx: 0.15, dz: 0.15 } },
      { x: 11.85, z: 0.15, link: { wallId: 'n', end: 'end', dx: -0.15, dz: 0.15 } },
      { x: 12, z: 10 },
      { x: 0.15, z: 9.85, link: { wallId: 'w', end: 'start', dx: 0.15, dz: -0.15 } }] }],
  fixtures: [], lines: [], floors: [], roofs: [], fenestrations: [], dimensions: [], outlines: [], shapes: [],
  surfaceOpenings: [], stairs: [], notes: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [],
});

async function open(page) {
  page.__errors = [];
  page.on('pageerror', err => page.__errors.push(String(err)));
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: drawing(), bucket: BUCKET, url: `/MODEL.html?level=${MAIN}&lpane=drafting&left=1`, webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.waitForTimeout(300);
}
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });
const pickTag = page => page.evaluate(() => {
  setSelection([{ type: 'roomtag', item: drawing.roomTags.find(t => Number(t.id) === 1) }]);
  paint();
});
// Each corner: x, z, and what holds it -- a wall's id by link, 'node' when
// it is a wall's own end, null when free.
const corners = (page, id) => page.evaluate(tagId => {
  const tag = drawing.roomTags.find(t => Number(t.id) === tagId);
  const r = n => Math.round(n * 100) / 100 + 0;
  return tag.points.map(p => [r(p.x), r(p.z),
    p.link ? p.link.wallId : (drawing.walls.some(w => w.start === p || w.end === p) ? 'node' : null)]);
}, id);

test('COPY on MAIN FL, PASTE on 2ND FL: a new tag where the first stood, corners tied to the walls up there, free where none', async ({ page }) => {
  await open(page);
  await pickTag(page);
  await page.locator('#copy').click();
  await expect(page.locator('#paste'), 'PASTE shows once a room tag is held').toBeVisible();
  expect(String(await page.evaluate(() => stripNotice))).not.toContain('NOTHING COPIED');
  await h.pickModelLayer(page, SECOND, 'plan');
  await page.locator('#paste').click();
  await page.waitForTimeout(150);
  const tags = await page.evaluate(() => drawing.roomTags.map(t => ({ id: t.id, levelId: Number(t.levelId), view: t.view,
    name: t.name, size: t.size, at: t.at, flooring: t.flooring, end: t.end, companionOf: t.companionOf })));
  expect(tags).toHaveLength(2);
  const copy = tags.find(t => t.id !== 1);
  expect(copy.id, 'a whole-number id past every one used').toBe(3);
  expect(copy).toMatchObject({ levelId: SECOND, view: 'plan', name: 'MAIN FL', size: '12X10',
    at: { x: 20, z: 5 }, flooring: { type: 'tile' }, end: 'arrow' });
  expect(copy.companionOf, 'no tie to what the first was a companion of').toBeUndefined();
  expect(await page.evaluate(() => selection.map(s => [s.type, s.item.id])), 'picked where it landed').toEqual([['roomtag', 3]]);
  expect(await corners(page, 3)).toEqual([[0.15, 0.15, 'n2'], [11.85, 0.15, 'n2'], [12, 10, 'node'], [0.15, 9.85, null]]);
  // The first one is as it was, on MAIN FL, tied to MAIN FL's walls.
  expect(await corners(page, 1)).toEqual([[0.15, 0.15, 'n'], [11.85, 0.15, 'n'], [12, 10, 'node'], [0.15, 9.85, 'w']]);
  if (process.env.TAG_SHOTS) await page.screenshot({ path: `${process.env.TAG_SHOTS}/2-pasted-on-2nd-fl.png` });

  // The copy is its own: its free corner dragged out on 2ND FL leaves the
  // first one alone, and the area is the new shape's.
  await page.evaluate(() => { const t = drawing.roomTags.find(r => Number(r.id) === 3); t.points[3].x = 4; paint(); });
  expect((await corners(page, 1))[3]).toEqual([0.15, 9.85, 'w']);
  // And it saves and reopens on 2ND FL with its own id.
  await page.locator('#save').click();
  await h.waitForSaved(page);
  const d = await h.savedDrawing(page);
  const kept = d.roomTags.find(t => Number(t.id) === 3);
  expect(Number(kept.levelId)).toBe(SECOND);
  expect(kept.name).toBe('MAIN FL');

  // One UNDO takes the paste back... (the corner edit above was by hand,
  // not on the undo stack).
  await page.locator('#model-undo').click();
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => drawing.roomTags.map(t => t.id))).toEqual([1]);
});

test('Ctrl+C / Ctrl+V on its own floor lands a copy on the same walls', async ({ page }) => {
  await open(page);
  await pickTag(page);
  await page.mouse.move(683, 400);
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => drawing.roomTags.map(t => [t.id, Number(t.levelId)]))).toEqual([[1, MAIN], [3, MAIN]]);
  expect(await corners(page, 3)).toEqual([[0.15, 0.15, 'n'], [11.85, 0.15, 'n'], [12, 10, 'node'], [0.15, 9.85, 'w']]);
  // Its corners are its own objects, not the first tag's.
  expect(await page.evaluate(() => drawing.roomTags[1].points.some(p => drawing.roomTags[0].points.includes(p)
    && !drawing.walls.some(w => w.start === p || w.end === p)))).toBe(false);
});
