// AUTO ELECTRIC (jb, 6 Dec 2026): "there should be a button or somthing to
// produce the 'electric plan' and maybe have a 2nd hand drawn like the dims so
// the user can delete autoelectric stuff he doesn't like" -- "yes go for auto
// electric". Step 2 of the AUTO ELECTRIC PLAN.
//
// auto-electric.js lays a floor from its rooms; model/32-auto-electric.js is
// the AUTO ELECTRIC / HAND ELECTRIC / REGENERATE chips on the ELECTRIC card.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const SHOTS = process.env.ELECTRIC_SHOTS || '';
const M = (id, a, b, type = 'stud_2x6') => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId: 3, view: 'plan', wallType: type, baseHeight: 0, topHeight: 8 });
// A 30' x 24' house: BEDROOM (tagged) top left, an untagged bath below it
// with a toilet and vanity, a HALL (tagged) beside the bath, and one big
// untagged room on the right with a range, sink and fridge.
const RING = [[0, 0], [30, 0], [30, 24], [0, 24]];
const WALLS = [
  ...RING.map((a, i) => M(['mn', 'me', 'ms', 'mw'][i], a, RING[(i + 1) % 4])),
  M('p1', [14, 0], [14, 24], 'stud_2x4'),
  M('p2', [0, 12], [14, 12], 'stud_2x4'),
  M('p3', [8, 12], [8, 24], 'stud_2x4'),
];
const DOOR = (id, wallId, offset, width, extra = {}) => ({ id, wallId, levelId: 3, view: 'plan', type: 'door',
  offset, width, sillHeight: 0, headHeight: 6.67, ...extra });
const OPENINGS = [
  DOOR('d-bed', 'p2', 11, 2.67, { doorType: 'int' }),
  DOOR('d-bath', 'p3', 4, 2.5, { doorType: 'int' }),
  DOOR('d-hall', 'p1', 18, 3, { doorType: 'int' }),
  DOOR('d-front', 'ms', 8, 3, { doorType: 'ext' }),
  { id: 'w-bed', wallId: 'mn', levelId: 3, view: 'plan', type: 'window', offset: 7, width: 4, sillHeight: 3, headHeight: 7 },
];
const FX = (id, kind, wallId, offset, width, depth) => ({ id, kind, wallId, levelId: 3, view: 'plan', offset, width, depth, side: 1 });
const FIXTURES = [
  FX('wc', 'toilet', 'mw', 4, 1.7, 2.4),
  FX('van', 'vanity', 'ms', 26, 3, 1.75),
  FX('range', 'stove', 'mn', 18, 2.5, 2.1),
  FX('sink', 'sink', 'mn', 24, 3, 2),
  FX('fridge', 'fridge', 'me', 3, 3, 2.5),
];
const TAGS = [
  { id: 't-bed', levelId: 3, name: 'BEDROOM', at: { x: 7, y: 0, z: 6 } },
  { id: 't-hall', levelId: 3, name: 'HALL', at: { x: 11, y: 0, z: 20 } },
];
const FILE = (extra = {}) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 60,
  walls: WALLS, lines: [], floors: [], roofs: [], dimensions: [], fixtures: FIXTURES,
  fenestrations: OPENINGS, outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: TAGS, columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  electricDevices: [],
  ...extra,
});

async function open(page, file = FILE()) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: file, url: '/MODEL.html?left=1&right=1&level=3&view=e-power&mode=day', webgl: false });
  await page.evaluate(() => { localStorage.removeItem('model.electricHidden'); view.cx = 15; view.cz = 12; view.scale = 26; paint(); });
}
const devices = page => page.evaluate(() => JSON.parse(JSON.stringify(drawing.electricDevices || [])));
const drawn = page => page.evaluate(() => JSON.parse(document.getElementById('plan').getAttribute('data-electric-devices') || '[]'));
const inBox = (p, x0, z0, x1, z1) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1;

test('AUTO ELECTRIC lists the untagged rooms, then lays the house by jb\'s rules', async ({ page }) => {
  await open(page);
  const auto = page.locator('[data-electric-chip="auto"]');
  await expect(auto).toBeVisible();
  await expect(page.locator('[data-electric-chip="regen"]')).toBeHidden();
  await auto.click();
  // THE CARD: the bath and the kitchen were guessed from their fixtures.
  const card = page.locator('#electric-ask');
  await expect(card).toBeVisible();
  await expect(card.locator('li')).toHaveCount(2);
  await expect(card).toContainText('taken for BATH');
  await expect(card).toContainText('taken for KITCHEN');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/1-untagged-rooms-card.png` });
  // TAG ROOMS FIRST lays nothing.
  await card.locator('[data-electric-tag]').click();
  await expect(card).toBeHidden();
  expect(await devices(page)).toEqual([]);
  await auto.click();
  await card.locator('[data-electric-lay]').click();
  await expect(card).toBeHidden();

  const all = await devices(page);
  expect(all.length).toBeGreaterThan(15);
  expect(all.every(d => d.auto === true)).toBe(true);
  const placed = await drawn(page);
  const at = id => placed.find(m => m.id === id).ft;
  const of = kind => all.filter(d => d.kind === kind);

  // BEDROOM: a light mid-room on the switch inside its door, latch side; an
  // SD on the ceiling near the door; outlets round it.
  const bedLights = of('light').filter(d => inBox(d.at, 0, 0, 14, 12));
  expect(bedLights).toHaveLength(1);
  expect(bedLights[0].at.x).toBeCloseTo(7, 0);
  expect(bedLights[0].at.z).toBeCloseTo(6, 0);
  const bedSwitch = all.find(d => d.id === bedLights[0].switchId);
  expect(bedSwitch.kind).toBe('switch');
  expect(bedSwitch.wallId).toBe('p2');
  expect(bedSwitch.side).toBe(-1); // the bedroom's face of p2
  expect(bedSwitch.offset).toBeGreaterThan(11 + 1.3); // past the latch jamb
  const sd = of('smoke');
  expect(sd).toHaveLength(1);
  expect(inBox(sd[0].at, 9, 8, 13, 12)).toBe(true);
  expect(of('outlet').filter(d => inBox(at(d.id), 0, 0, 14, 12)).length).toBeGreaterThanOrEqual(4);

  // ONE SD/CO, in the hall outside the bedroom door.
  const co = of('co-smoke');
  expect(co).toHaveLength(1);
  expect(inBox(co[0].at, 8, 12, 14, 24)).toBe(true);

  // BATH: a fan at the toilet, a vanity light over the basin, each on its
  // own switch, the two ganged beside the bath door (jb, 7 Dec 2026).
  const fan = of('vent-fan');
  expect(fan).toHaveLength(1);
  expect(inBox(fan[0].at, 0, 18, 3, 22)).toBe(true);
  const bar = of('vanity');
  expect(bar).toHaveLength(1);
  expect(bar[0].wallId).toBe('ms');
  expect(fan[0].switchId).toBeTruthy();
  expect(bar[0].switchId).toBeTruthy();
  expect(bar[0].switchId).not.toBe(fan[0].switchId);
  const bathSw = [bar[0].switchId, fan[0].switchId].map(id => all.find(d => d.id === id));
  bathSw.forEach(sw => { expect(sw.wallId).toBe('p3'); expect(Math.abs(sw.offset - 4)).toBeLessThan(3); });

  // KITCHEN: a light over the sink and over the range, 220V at the range,
  // outlets either side of the sink and at the fridge.
  const kLights = of('light').filter(d => inBox(d.at, 14, 0, 30, 24));
  expect(kLights).toHaveLength(2);
  // ... out past the counter's front in the walking part of the kitchen, on
  // the range's and the sink's centrelines (jb, 7 Dec 2026), and no
  // undercabinet lights.
  kLights.forEach(l => expect(l.at.z).toBeGreaterThan(3.4));
  kLights.forEach(l => expect(l.at.z).toBeLessThan(4.4));
  expect(kLights.map(l => Math.round(l.at.x)).sort()).toEqual([18, 24]);
  expect(of('undercab')).toEqual([]);
  // ... and, the room being kitchen and living both, recessed lights over the
  // rest of it, none on top of those two.
  const pots = of('pot').filter(d => inBox(d.at, 14, 0, 30, 24));
  expect(pots.length).toBeGreaterThanOrEqual(2);
  pots.forEach(p => kLights.forEach(l => expect(Math.hypot(p.at.x - l.at.x, p.at.z - l.at.z)).toBeGreaterThan(5)));
  expect(new Set([...kLights, ...pots].map(d => d.switchId)).size).toBe(1);
  expect(of('stove-outlet')).toHaveLength(1);
  expect(of('stove-outlet')[0].wallId).toBe('mn');
  expect(of('outlet').filter(d => d.wallId === 'me' && Math.abs(d.offset - 3) < 0.01)).toHaveLength(1);

  // A LIGHT OUTSIDE THE FRONT DOOR, on the outside face, switched inside.
  const lamp = of('wall-light');
  expect(lamp).toHaveLength(1);
  expect(lamp[0].wallId).toBe('ms');
  expect(lamp[0].side).toBe(-1);
  const lampSwitch = all.find(d => d.id === lamp[0].switchId);
  expect(lampSwitch.wallId).toBe('ms');
  expect(lampSwitch.side).toBe(1);

  // Every switch drawn, red, with the wires.
  expect(placed.length).toBe(all.length);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-auto-electric-laid.png` });

  // ONE UNDO takes the whole lay off.
  await page.evaluate(() => { const step = undoStack.pop(); step.undo(); paint(); });
  expect(await devices(page)).toEqual([]);
});

test('REGENERATE redoes this floor\'s auto items and keeps the hand ones; the chips hide each', async ({ page }) => {
  const TAGGED = [...TAGS, { id: 't-bath', levelId: 3, name: 'BATH', at: { x: 4, y: 0, z: 18 } },
    { id: 't-k', levelId: 3, name: 'KITCHEN / LIVING', at: { x: 22, y: 0, z: 12 } }];
  const HAND = { id: 'mine', levelId: 3, kind: 'tel', wallId: 'mw', offset: 8, side: 1 };
  await open(page, FILE({ roomTags: TAGGED, electricDevices: [HAND] }));
  // Every room tagged: no card, laid straight off.
  await page.locator('[data-electric-chip="auto"]').click();
  await expect(page.locator('#electric-ask')).toBeHidden();
  const first = await devices(page);
  const autoCount = first.filter(d => d.auto).length;
  expect(autoCount).toBeGreaterThan(15);
  expect(first.find(d => d.id === 'mine')).toBeTruthy();

  // The drafter deletes two auto items; REGENERATE lays them again.
  await page.evaluate(() => { drawing.electricDevices = drawing.electricDevices.filter((d, i) => !(d.auto && i < 3)); paint(); });
  const regen = page.locator('[data-electric-chip="regen"]');
  await expect(regen).toBeVisible();
  await regen.click();
  const again = await devices(page);
  expect(again.filter(d => d.auto).length).toBe(autoCount);
  expect(again.find(d => d.id === 'mine')).toEqual(HAND);

  // AUTO ELECTRIC now hides the auto items; HAND ELECTRIC the hand one.
  await page.locator('[data-electric-chip="auto"]').click();
  expect((await drawn(page)).map(m => m.id)).toEqual(['mine']);
  await page.locator('[data-electric-chip="auto"]').click();
  await page.locator('[data-electric-chip="hand"]').click();
  const shown = await drawn(page);
  expect(shown.length).toBe(autoCount);
  expect(shown.some(m => m.id === 'mine')).toBe(false);
});

test('rules: names on tags, and a floor with no closed rooms lays nothing', async ({ page }) => {
  await open(page, FILE({ walls: [M('lone', [0, 0], [10, 0])], fixtures: [], fenestrations: [], roomTags: [] }));
  const r = await page.evaluate(() => ({
    names: ['MASTER BATH', 'ENS.', 'W.I.C.', 'BEDROOM 2', 'GREAT ROOM', 'MECH.', 'FOYER', 'KITCHEN', 'WC', 'DEN']
      .map(n => DraftAutoElectric.typeOfName(n)),
    laid: DraftAutoElectric.layLevel(drawing, 3),
    levels: DraftAutoElectric.electricLevels(drawing),
  }));
  expect(r.names).toEqual(['bath', 'bath', 'closet', 'bed', 'open', 'mech', 'hall', 'kitchen', 'bath', 'open']);
  expect(r.laid.devices).toEqual([]);
  expect(r.levels).toEqual(expect.arrayContaining([3, 5, 1]));
  expect(r.levels).not.toContain(8);
});

// jb, 7 Dec 2026: "above each vanity should be a wall mounted light ... 3
// bulbs and a line against the wall and 3 lines from that wall mount line to
// each bulb" and "also need a VENT above each toilet". The fixture says it,
// whatever the room's tag: here the bath is tagged LIVING and holds a double
// vanity (two basins) and a toilet.
test('every toilet gets a vent fan and every basin a vanity light, centred, on the room switch, whatever the tag', async ({ page }) => {
  const fixtures = [
    FX('wc', 'toilet', 'mw', 4, 1.7, 2.4),
    FX('van', 'vanity', 'ms', 26, 3, 1.75),
    FX('van2', 'vanity', 'ms', 23.25, 2.5, 1.75),
    FX('drw', 'vanitydrawers', 'mw', 9, 1, 1.75),
  ];
  const tags = [...TAGS, { id: 't-odd', levelId: 3, name: 'LIVING', at: { x: 4, y: 0, z: 16 } }];
  await open(page, FILE({ fixtures, roomTags: tags }));
  const laid = await page.evaluate(() => DraftAutoElectric.layLevel(drawing, 3).devices);
  const inBath = d => d.at ? inBox(d.at, 0, 12, 8, 24) : d.wallId === 'ms' || d.wallId === 'mw';
  const fans = laid.filter(d => d.kind === 'vent-fan');
  expect(fans).toHaveLength(1);
  expect(inBox(fans[0].at, 0, 18, 3, 22)).toBe(true);
  const bars = laid.filter(d => d.kind === 'vanity');
  // One a basin, none for VANITY DRAWERS; each centred on its basin.
  const sorted = bars.slice().sort((a, b) => a.offset - b.offset);
  expect(sorted.map(d => d.wallId)).toEqual(['ms', 'ms']);
  expect(sorted[0].offset).toBeCloseTo(23.25, 0);
  expect(sorted[1].offset).toBeCloseTo(26, 0);
  expect(bars.every(d => d.side === 1)).toBe(true);
  // An outlet beside each basin.
  expect(laid.filter(d => d.kind === 'outlet' && d.wallId === 'ms' && d.offset > 21 && d.offset < 28.5).length)
    .toBeGreaterThanOrEqual(1);
  // All on the room's one switch.
  const ids = new Set([...fans, ...bars].map(d => d.switchId));
  expect(ids.size).toBe(1);
  expect([...ids][0]).toBeTruthy();
  expect(laid.filter(inBath).length).toBeGreaterThan(3);
  if (SHOTS) {
    await page.evaluate(() => { ModelAutoElectric.lay([3]); view.cx = 4; view.cz = 19; view.scale = 90; paint(); });
    await page.screenshot({ path: `${SHOTS}/3-vanity-lights-vent.png` });
  }
});

// jb, 7 Dec 2026: "3 if 2 sinks 1 for each light and one for the vent fan";
// "for Bedroom i place one switch on the opening side of the swing"; and
// "sometimes on the side wall if it is tight (side of closet usually or the
// seperation wall if swing is other direction".
test('a two-sink bath gangs three switches at its door; a bedroom door tight to a corner puts its switch round on the side wall', async ({ page }) => {
  const fixtures = [
    FX('wc', 'toilet', 'mw', 4, 1.7, 2.4),
    FX('van', 'vanity', 'ms', 26, 2.5, 1.75),
    FX('van2', 'vanity', 'ms', 23.25, 2.5, 1.75),
  ];
  // The bedroom door slid up against the partition p1: no room on its latch
  // side, so the switch goes round the corner onto p1's bedroom face.
  const fen = OPENINGS.map(o => (o.id === 'd-bed' ? { ...o, offset: 12.3, width: 2.5 } : o));
  await open(page, FILE({ fixtures, fenestrations: fen }));
  const laid = await page.evaluate(() => DraftAutoElectric.layLevel(drawing, 3).devices);
  const byId = id => laid.find(d => d.id === id);
  const bars = laid.filter(d => d.kind === 'vanity');
  const fans = laid.filter(d => d.kind === 'vent-fan');
  expect(bars).toHaveLength(2);
  expect(fans).toHaveLength(1);
  const sws = new Set([...bars, ...fans].map(d => d.switchId));
  expect(sws.size).toBe(3);
  [...sws].forEach(id => expect(byId(id).kind).toBe('switch'));
  // No ceiling light in the bath, only the vanity lights and the fan (jb).
  expect(laid.filter(d => (d.kind === 'light' || d.kind === 'pot') && inBox(d.at, 0, 12, 8, 24))).toHaveLength(0);

  const bedLight = laid.find(d => d.kind === 'light' && inBox(d.at, 0, 0, 14, 12));
  const bedSw = byId(bedLight.switchId);
  expect(bedSw.wallId).toBe('p1');
  expect(bedSw.offset).toBeGreaterThan(10.5);
  expect(bedSw.offset).toBeLessThan(12);
  // p1 runs south from (14, 0): its bedroom face is the -x side.
  const p = await page.evaluate(sw => { const w = drawing.walls.find(x => x.id === sw.wallId); const f = DraftFixtureGeometry.wallFrame(w);
    const q = f.at(sw.offset, sw.side === -1 ? f.startOff : f.endOff); return { x: q.x, z: q.z }; }, bedSw);
  expect(p.x).toBeLessThan(14);
  if (SHOTS) {
    await page.evaluate(() => { ModelAutoElectric.lay([3]); view.cx = 8; view.cz = 13; view.scale = 52; paint(); });
    await page.screenshot({ path: `${SHOTS}/4-bath-gang-bedroom-side-wall.png` });
  }
});

// jb, 7 Dec 2026: "minimize the outlets on the ext wall so i will place plugs
// on the interior wall close to the exterior walls ... if there is a longspan
// of exterior wall sometimes we need one or maybe 2" and "don't place the
// outlet under the window go on whichever side is better".
test('outlets keep to the inside walls by the outside corners, as few on the outside walls as the spacing allows, none under a window', async ({ page }) => {
  await open(page);
  const laid = await page.evaluate(() => DraftAutoElectric.layLevel(drawing, 3).devices);
  // THE BEDROOM, 14' x 12': outside walls mn (window at 5'-9') and mw, inside
  // walls p1 and p2 (its door at 9'-8" to 12'-4"). Its side of p1 is +1, of p2 -1.
  const mine = laid.filter(d => d.kind === 'outlet' && (
    (d.wallId === 'mn' && d.offset < 14) || (d.wallId === 'mw' && d.offset > 12)
    || (d.wallId === 'p1' && d.side === 1 && d.offset < 12) || (d.wallId === 'p2' && d.side === -1)));
  const outside = mine.filter(d => d.wallId === 'mn' || d.wallId === 'mw');
  const inside = mine.filter(d => d.wallId === 'p1' || d.wallId === 'p2');
  // 26 ft of outside wall corner to corner: two is the least that covers it.
  expect(outside.length).toBeLessThanOrEqual(2);
  expect(inside.length).toBeGreaterThanOrEqual(2);
  // One on p1 by the outside corner with mn ...
  // ... though not jammed in it: a foot clear of the corner, at least.
  expect(inside.some(d => d.wallId === 'p1' && d.offset < 3)).toBe(true);
  expect(mine.every(d => d.offset > 0.9)).toBe(true);
  // None under the window (with a 3" margin).
  expect(laid.filter(d => d.kind === 'outlet' && d.wallId === 'mn' && d.offset > 4.75 && d.offset < 9.25)).toEqual([]);
  // No spot on the room's wall more than 6 ft from one: four or more round 47 ft of wall.
  expect(mine.length).toBeGreaterThanOrEqual(4);
  // BACK TO BACK: where the rooms either side of an inside wall both have
  // one near the same spot, they sit a stud apart (1 1/2").
  const inner = laid.filter(d => d.kind === 'outlet' && ['p1', 'p2', 'p3'].includes(d.wallId));
  const pairs = inner.filter(d => inner.some(m => m !== d && m.wallId === d.wallId && m.side !== d.side
    && Math.abs(Math.abs(m.offset - d.offset) - 0.125) < 0.002));
  expect(pairs.length).toBeGreaterThanOrEqual(2);
  if (SHOTS) {
    await page.evaluate(() => { ModelAutoElectric.lay([3]); view.cx = 13; view.cz = 9; view.scale = 34; paint(); });
    await page.screenshot({ path: `${SHOTS}/5-outlets-inside-walls.png` });
  }
});

// jb, 7 Dec 2026: "if the toilet and tub are next together ... position the
// vent so it is centered on the toilet and also the tub so it would move
// forward on the toilet centerline until the 2-6 halfway on the tub".
test('a toilet beside a tub: the fan on the toilet\'s centreline, out level with the middle of the tub', async ({ page }) => {
  const fixtures = [
    FX('wc', 'toilet', 'mw', 4, 1.7, 2.4),      // on the west wall, its centreline at z = 20
    FX('tub', 'tub', 'ms', 27.5, 5, 2.5),       // along the south wall, x 0 to 5: its middle x = 2.5
  ];
  await open(page, FILE({ fixtures }));
  const laid = await page.evaluate(() => DraftAutoElectric.layLevel(drawing, 3).devices);
  const fans = laid.filter(d => d.kind === 'vent-fan');
  expect(fans).toHaveLength(1);
  expect(fans[0].at.z).toBeCloseTo(20, 0);
  expect(Math.abs(fans[0].at.x - 2.5)).toBeLessThan(0.35);
});

// jb, 7 Dec 2026: "the wire should attach to the $switch on the outside line,
// (the one that doesn't touch the wall" -- "the bottom of the $ that isn't
// touching the wall".
test('a switch\'s wire leaves the $ at its end away from the wall', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const ES = DraftElectricSymbols;
    return { wall: ES.wireStart({ pt: { x: 2, z: 5 }, n: { x: 0, z: -1 } }), free: ES.wireStart({ pt: { x: 1, z: 1 }, n: null }) };
  });
  expect(r.wall.x).toBeCloseTo(2, 5);
  expect(r.wall.z).toBeCloseTo(5 - 0.42, 5);
  expect(r.free).toEqual({ x: 1, z: 1 });
});
