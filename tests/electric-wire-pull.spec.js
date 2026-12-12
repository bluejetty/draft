// A WIRE PULLED INTO SHAPE (jb, 12 Dec 2026): "i'd like to be able to grab
// the 'wire' and pull it over change its shape a bit". With SELECT, a press
// on the dashed switch/light wire and a drag pulls its curve through the
// pointer; the ends stay on the switch and the light, the shape rides along
// when the light moves, it is one UNDO, saved on the light, drawn the same
// on the LAYOUT sheet, and STRAIGHTEN puts it back.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const M = (id, a, b, levelId = 3) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId, view: 'plan', wallType: 'stud_2x6', baseHeight: 0, topHeight: 8 });
const RING = [[0, 0], [24, 0], [24, 16], [0, 16]];
const FILE = () => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 60,
  walls: RING.map((a, i) => M(`m${'nesw'[i]}`, a, RING[(i + 1) % 4])),
  lines: [], floors: [], roofs: [], dimensions: [], fixtures: [],
  fenestrations: [], outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  electricDevices: [
    // A switch on the north wall 4 ft along, its light out in the room.
    { id: 's1', levelId: 3, kind: 'switch', wallId: 'mn', offset: 4, side: 1, auto: true },
    { id: 'l1', levelId: 3, kind: 'light', at: { x: 14, y: 0, z: 8 }, switchId: 's1', auto: true },
  ],
});

async function open(page) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: FILE(), url: '/MODEL.html?left=1&right=1&level=3&view=e-power&mode=day', webgl: false });
  await page.evaluate(() => { localStorage.removeItem('model.electricHidden'); view.cx = 12; view.cz = 8; view.scale = 34; paint(); });
}
const light = page => page.evaluate(() => JSON.parse(JSON.stringify(drawing.electricDevices.find(d => d.id === 'l1'))));
// The wire's middle (u = 0.5) in plan feet, as part 31 finds it.
const wireMid = page => page.evaluate(() => {
  const w = window.ModelElectric.wires()[0];
  return window.DraftElectricSymbols.wireAt(w.a, w.c, w.b, 0.5);
});

test('a press on the wire and a drag pulls its curve through the pointer; the ends stay put', async ({ page }) => {
  await open(page);
  const { at } = await h.planFrame(page);
  const mid = await wireMid(page);
  const [sx, sy] = at(mid.x, mid.z);
  const to = { x: mid.x + 2, z: mid.z + 2 };
  const [tx, ty] = at(to.x, to.z);
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move((sx + tx) / 2, (sy + ty) / 2, { steps: 4 });
  await page.mouse.move(tx, ty, { steps: 4 });
  await page.mouse.up();

  const l = await light(page);
  expect(l.wireBends && l.wireBends.s1).toBeTruthy();
  // Nothing moved, and the light stays AUTO (REGENERATE lays its wire again).
  expect(l.at).toEqual({ x: 14, y: 0, z: 8 });
  expect(l.auto).toBe(true);
  const after = await wireMid(page);
  expect(after.x).toBeCloseTo(to.x, 1);
  expect(after.z).toBeCloseTo(to.z, 1);
  const drawn = await page.evaluate(() => JSON.parse(document.querySelector('canvas[data-electric-wires]').getAttribute('data-electric-wires')));
  expect(drawn).toEqual([expect.objectContaining({ switchId: 's1', lightId: 'l1', bend: l.wireBends.s1 })]);

  // THE SHAPE RIDES ALONG: the light moved, the pull point keeps its place
  // relative to the wire.
  const moved = await page.evaluate(() => {
    const d = drawing.electricDevices.find(x => x.id === 'l1');
    d.at = { x: 18, y: 0, z: 10 };
    paint();
    const w = window.ModelElectric.wires()[0];
    return { b: w.b, bend: w.bend };
  });
  expect(moved.b).toEqual({ x: 18, z: 10 });
  expect(moved.bend).toEqual(l.wireBends.s1);
  await page.evaluate(() => { drawing.electricDevices.find(x => x.id === 'l1').at = { x: 14, y: 0, z: 8 }; paint(); });

  // ONE UNDO puts the plain curve back.
  await page.keyboard.press('Control+z');
  expect((await light(page)).wireBends).toBeUndefined();
});

test('a press on a symbol still moves the symbol, not the wire; STRAIGHTEN takes a pulled shape off', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    drawing.electricDevices.find(x => x.id === 'l1').wireBends = { s1: { t: 0.5, s: 0.8 } };
    paint();
  });
  // The light's own spot is not a wire grab.
  const onLight = await page.evaluate(() => !!window.ModelElectricHand.wireGrab({ x: 14, z: 8 }));
  expect(onLight).toBe(false);
  // Pick the light and STRAIGHTEN it.
  const { at } = await h.planFrame(page);
  const [lx, ly] = at(14, 8);
  await page.mouse.click(lx, ly);
  const chip = page.locator('[data-electric-straighten]');
  await expect(chip).toBeVisible();
  await chip.click();
  expect((await light(page)).wireBends).toBeUndefined();
});

test('the pulled shape is kept by the file reader and copied with a pasted switch and light', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const raw = [{ id: 'l9', levelId: 3, kind: 'light', at: { x: 1, y: 0, z: 1 }, switchId: 's9',
      wireBends: { s9: { t: 0.4, s: -0.6 }, bad: { t: 'x', s: 1 } } }];
    const read = window.DraftDrawingFormat.electricDevices(raw, new Set([3]))[0];
    const pairs = [
      { raw: { id: 's1' }, copy: { id: 'eh7', kind: 'switch' } },
      { raw: { id: 'l1' }, copy: { id: 'eh8', kind: 'light', switchId: 's1', wireBends: { s1: { t: 0.5, s: 0.9 } } } },
    ];
    window.ModelElectricHand.pastedWires(pairs);
    return { read: read.wireBends, pasted: pairs[1].copy };
  });
  expect(r.read).toEqual({ s9: { t: 0.4, s: -0.6 } });
  expect(r.pasted).toMatchObject({ switchId: 'eh7', wireBends: { eh7: { t: 0.5, s: 0.9 } } });
});
