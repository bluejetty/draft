// A SWITCH ROUND THE CORNER OF A FIREPLACE BOX (jb, 12 Dec 2026: "i want to
// move this around the corner on the left side of the fireplace but it isn't
// placing it for some reason"). The fireplace sits in its wall with a box
// framed behind it in 2x4 walls; the box's side walls are about 1'-5" long.
// The nearest-face search behind + ELECTRIC and the drag skipped every wall
// under 1'-6", so the switch stayed on the front wall. A hand item now goes on
// any wall 6" or longer; AUTO ELECTRIC still keeps to walls 1'-6" and up.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const SHOTS = process.env.ELECTRIC_SHOTS || '';
const M = (id, a, b, type = 'stud_2x4') => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: type, baseHeight: 0, topHeight: 8 });
const RING = [[0, 0], [24, 0], [24, 16], [0, 16]];
const SIDE = 17.5 / 12; // the box's side walls, 1'-5 1/2"
const FILE = (extra = {}) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 60,
  walls: [...RING.map((a, i) => M(`m${i}`, a, RING[(i + 1) % 4], 'stud_2x6')),
    M('front', [6, 8], [14, 8]), M('left', [6, 8], [6, 8 + SIDE]),
    M('back', [6, 8 + SIDE], [14, 8 + SIDE]), M('right', [14, 8 + SIDE], [14, 8])],
  lines: [], floors: [], roofs: [], dimensions: [],
  fixtures: [{ id: 'fp', wallId: 'front', levelId: 3, view: 'plan', kind: 'fireplace', layer: 'A-FIXT',
    offset: 4, width: 5, depth: 19 / 12, side: -1 }],
  fenestrations: [], outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  electricDevices: [{ id: 's1', levelId: 3, kind: 'switch', wallId: 'front', offset: 0.5, side: -1 }],
  ...extra,
});

async function open(page, file = FILE()) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: file, url: '/MODEL.html?left=1&right=1&level=3&view=e-power&mode=day', webgl: false });
  await page.evaluate(() => { localStorage.removeItem('model.electricHidden'); view.cx = 8; view.cz = 8.5; view.scale = 90; paint(); });
}
const devices = page => page.evaluate(() => JSON.parse(JSON.stringify(drawing.electricDevices || [])));
const marks = page => page.evaluate(() => JSON.parse(document.getElementById('plan').getAttribute('data-electric-devices')));

test('a picked switch drags round the corner onto the short side wall of a fireplace box', async ({ page }) => {
  await open(page);
  const { at } = await h.planFrame(page);
  const s = (await marks(page)).find(m => m.id === 's1').ft;
  const [x0, y0] = at(s.x, s.z);
  await page.mouse.click(x0, y0);
  await expect.poll(() => page.evaluate(() => selection.map(en => en.type))).toEqual(['electric']);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/1-before.png` });
  // Down to just outside the box's left side, part way along it.
  const [x1, y1] = at(5.85, 8.8);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 5 });
  await page.mouse.move(x1, y1, { steps: 5 });
  await page.mouse.up();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-after.png` });
  const sw = (await devices(page)).find(d => d.id === 's1');
  expect(sw.wallId).toBe('left');
  expect(sw.side).toBe(1); // the face away from the box, out in the room
  expect(sw.offset).toBeGreaterThan(0.5);
  expect(sw.offset).toBeLessThan(SIDE - 0.4);
  // Drawn on that face: out to the left of the wall, between its ends.
  const m = (await marks(page)).find(x => x.id === 's1').ft;
  expect(m.x).toBeLessThan(6);
  expect(m.x).toBeGreaterThan(5.5);
  expect(m.z).toBeGreaterThan(8.4);
  expect(m.z).toBeLessThan(8 + SIDE - 0.4);
});

test('+ ELECTRIC places a switch on the short side wall; a wall under 6" still takes nothing', async ({ page }) => {
  await open(page, FILE({ electricDevices: [] }));
  await page.locator('[data-electric-place]').selectOption('switch');
  const { at } = await h.planFrame(page);
  const [x, y] = at(5.85, 8.9);
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
  await page.keyboard.press('Escape');
  const all = await devices(page);
  expect(all).toHaveLength(1);
  expect(all[0]).toMatchObject({ kind: 'switch', wallId: 'left', side: 1 });
  // The helper itself: a 4" stub is still passed over for the wall beside it.
  const spot = await page.evaluate(() => {
    const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] }, wallType: 'stud_2x4' });
    const walls = [W('stub', [0, 0], [0, 4 / 12]), W('long', [0.3, 0], [0.3, 6])];
    return window.DraftAutoElectric.nearestFace(walls, [], { x: -0.2, z: 0.15 }, 2, { minLen: 0.5 }).wall.id;
  });
  expect(spot).toBe('long');
});

test('AUTO ELECTRIC still keeps off walls under 1\'-6"', async ({ page }) => {
  await open(page, FILE({ electricDevices: [] }));
  const ids = await page.evaluate(() => {
    const W = (id, a, b) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] }, wallType: 'stud_2x4' });
    const walls = [W('short', [0, 0], [0, 1.4]), W('long', [0.6, 0], [0.6, 6])];
    const f = window.DraftAutoElectric.nearestFace(walls, [], { x: -0.1, z: 0.7 }, 3);
    return f && f.wall.id;
  });
  expect(ids).toBe('long');
});
