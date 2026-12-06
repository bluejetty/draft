// HAND ELECTRIC (jb, 6 Dec 2026): "the user can delete autoelectric stuff he
// doesn't like and then hand draw' the other ones in" -- step 3 of the AUTO
// ELECTRIC PLAN: + ELECTRIC places a symbol, SELECT picks / drags / deletes,
// WIRE runs a switch to its lights, and a light worked from two switches (the
// three-way pair AUTO ELECTRIC lays at every stair) wires to both.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const SHOTS = process.env.ELECTRIC_SHOTS || '';
const M = (id, a, b, levelId = 3, type = 'stud_2x6') => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId, view: 'plan', wallType: type, baseHeight: 0, topHeight: 8 });
const RING = [[0, 0], [24, 0], [24, 16], [0, 16]];
const ring = (levelId, p) => RING.map((a, i) => M(`${p}${['n', 'e', 's', 'w'][i]}`, a, RING[(i + 1) % 4], levelId));
const FILE = (extra = {}) => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 18 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 },
    { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 3, nextDrawingItemId: 60,
  walls: ring(3, 'm'), lines: [], floors: [], roofs: [], dimensions: [], fixtures: [],
  fenestrations: [], outlines: [], shapes: [], surfaceOpenings: [], notes: [], stairs: [],
  roomTags: [{ id: 't1', levelId: 3, name: 'GREAT ROOM', at: { x: 12, y: 0, z: 8 } }],
  columns: [], beams: [], boneyardOutlines: [], levelLocks: [], underlays: [],
  electricDevices: [],
  ...extra,
});

async function open(page, file = FILE(), level = 3) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await h.openEditor(page, { drawing: file, url: `/MODEL.html?left=1&right=1&level=${level}&view=e-power&mode=day`, webgl: false });
  await page.evaluate(() => { localStorage.removeItem('model.electricHidden'); view.cx = 12; view.cz = 8; view.scale = 34; paint(); });
}
const devices = page => page.evaluate(() => JSON.parse(JSON.stringify(drawing.electricDevices || [])));
const clickAt = async (page, x, z) => {
  const { at } = await h.planFrame(page);
  const [sx, sy] = at(x, z);
  await page.mouse.move(sx, sy);
  await page.mouse.click(sx, sy);
};

test('+ ELECTRIC places a wall symbol on the nearest face and a ceiling one where clicked; Esc stops', async ({ page }) => {
  await open(page);
  const pick = page.locator('[data-electric-place]');
  await expect(pick).toBeVisible();
  await pick.selectOption('outlet');
  // Just inside the north wall, 6 ft along.
  await clickAt(page, 6, 0.9);
  await clickAt(page, 18, 15.1); // and inside the south wall
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.ModelElectricHand.placing())).toBe(null);
  await clickAt(page, 12, 8); // placing is off: nothing more
  let all = await devices(page);
  expect(all).toHaveLength(2);
  expect(all[0]).toMatchObject({ kind: 'outlet', wallId: 'mn', side: 1 });
  expect(all[0].offset).toBeCloseTo(6, 1);
  expect(all[0].auto).toBeUndefined();
  expect(all[1]).toMatchObject({ kind: 'outlet', wallId: 'ms', side: 1 });
  expect(all[1].offset).toBeCloseTo(6, 1); // 24 - 18 along a wall drawn east to west

  await pick.selectOption('light');
  await clickAt(page, 12, 8);
  await page.keyboard.press('Escape');
  all = await devices(page);
  expect(all).toHaveLength(3);
  expect(all[2].kind).toBe('light');
  expect(all[2].at.x).toBeCloseTo(12, 0);
  expect(all[2].at.z).toBeCloseTo(8, 0);
  // ONE UNDO a placement.
  await page.keyboard.press('Control+z');
  expect(await devices(page)).toHaveLength(2);
});

test('SELECT picks an item, DELETE takes it off; a dragged AUTO item becomes HAND and REGENERATE keeps it', async ({ page }) => {
  await open(page);
  await page.locator('[data-electric-chip="auto"]').click();
  const laid = await devices(page);
  const light = laid.find(d => d.kind === 'pot' || d.kind === 'light');
  expect(light.auto).toBe(true);
  // Pick it, and OBJ / PROP names it.
  await clickAt(page, light.at.x, light.at.z);
  await expect.poll(() => page.evaluate(() => selection.map(en => en.type))).toEqual(['electric']);
  await expect(page.locator('[data-electric-panel]')).toBeVisible();
  // Drag it 3 ft east.
  const { at } = await h.planFrame(page);
  const [x0, y0] = at(light.at.x, light.at.z), [x1, y1] = at(light.at.x + 3, light.at.z);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move((x0 + x1) / 2, y0, { steps: 4 });
  await page.mouse.move(x1, y1, { steps: 4 });
  await page.mouse.up();
  let moved = (await devices(page)).find(d => d.id === light.id);
  expect(moved.at.x).toBeCloseTo(light.at.x + 3, 0);
  expect(moved.auto).toBeUndefined();
  // REGENERATE: the moved one stays, the rest laid again.
  await page.locator('[data-electric-chip="regen"]').click();
  moved = (await devices(page)).find(d => d.id === light.id);
  expect(moved).toBeTruthy();
  // DELETE takes the picked one off; UNDO puts it back.
  await clickAt(page, moved.at.x, moved.at.z);
  await page.keyboard.press('Delete');
  expect((await devices(page)).some(d => d.id === light.id)).toBe(false);
  await page.keyboard.press('Control+z');
  expect((await devices(page)).some(d => d.id === light.id)).toBe(true);
});

test('WIRE: a switch, then its lights; a second switch on a wired light makes a two-way pair, both wires drawn', async ({ page }) => {
  const W = (id, kind, wallId, offset) => ({ id, levelId: 3, kind, wallId, offset, side: 1 });
  await open(page, FILE({ electricDevices: [
    W('s1', 'switch', 'mw', 3), W('s2', 'switch3', 'me', 3),
    { id: 'l1', levelId: 3, kind: 'light', at: { x: 6, y: 0, z: 8 } },
    { id: 'l2', levelId: 3, kind: 'light', at: { x: 18, y: 0, z: 8 } },
  ] }));
  await page.locator('[data-electric-wire]').click();
  await expect(page.locator('[data-electric-wire]')).toHaveAttribute('aria-pressed', 'true');
  const marks = await page.evaluate(() => JSON.parse(document.getElementById('plan').getAttribute('data-electric-devices')));
  const s1 = marks.find(m => m.id === 's1').ft, s2 = marks.find(m => m.id === 's2').ft;
  await clickAt(page, s1.x + 0.2, s1.z);
  await clickAt(page, 6, 8);
  await clickAt(page, 18, 8);
  // The second switch, then the far light: wired to both.
  await clickAt(page, s2.x - 0.2, s2.z);
  await clickAt(page, 18, 8);
  let all = await devices(page);
  expect(all.find(d => d.id === 'l1').switchId).toBe('s1');
  expect(all.find(d => d.id === 'l2')).toMatchObject({ switchId: 's1', switchIds: ['s2'] });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/3-wire-two-way.png` });
  // A second click unwires.
  await clickAt(page, 18, 8);
  all = await devices(page);
  expect(all.find(d => d.id === 'l2').switchIds).toBeUndefined();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-electric-wire]')).toHaveAttribute('aria-pressed', 'false');
});

test('AUTO ELECTRIC lays a three-way pair at a stair: a switch and a light at its top and at its foot, each light on both', async ({ page }) => {
  const stair = { id: 41, levelId: 5, view: 'plan', start: { x: 4, y: 0, z: 3.5 }, end: { x: 16, y: 0, z: 3.5 },
    widthFt: 3, riseFt: 9, risers: 14, treadRunIn: 10 };
  const file = FILE({ walls: [...ring(3, 'm'), ...ring(5, 'u')], stairs: [stair],
    roomTags: [{ id: 't1', levelId: 3, name: 'GREAT ROOM', at: { x: 12, y: 0, z: 8 } },
      { id: 't2', levelId: 5, name: 'HALL', at: { x: 12, y: 0, z: 8 } }] });
  await open(page, file);
  const r = await page.evaluate(() => {
    const top = DraftAutoElectric.layLevel(drawing, 5).devices.filter(d => d.id.startsWith('ae-st41'));
    const foot = DraftAutoElectric.layLevel(drawing, 3).devices.filter(d => d.id.startsWith('ae-st41'));
    return { top, foot };
  });
  const sw = (list, end) => list.find(d => d.id === `ae-st41-${end}-sw`);
  const lt = (list, end) => list.find(d => d.id === `ae-st41-${end}-lt`);
  expect(sw(r.top, 'top')).toMatchObject({ kind: 'switch3', levelId: 5 });
  expect(sw(r.foot, 'foot')).toMatchObject({ kind: 'switch3', levelId: 3 });
  expect(lt(r.top, 'top')).toMatchObject({ kind: 'light', switchId: 'ae-st41-top-sw', switchIds: ['ae-st41-foot-sw'] });
  expect(lt(r.foot, 'foot')).toMatchObject({ kind: 'light', switchId: 'ae-st41-foot-sw', switchIds: ['ae-st41-top-sw'] });
  // The top switch by the flight's top, the foot one by its foot.
  const place = (d) => page.evaluate(dev => { const p = window.ModelElectric.place(DraftDrawingFormat.electricDevices([dev], new Set([1, 3, 5, 7, 8]))[0]); return p && p.pt; }, d);
  const pt = await place(sw(r.top, 'top'));
  expect(Math.hypot(pt.x - 4, pt.z - 3.5)).toBeLessThan(4.5);
  const pf = await place(sw(r.foot, 'foot'));
  expect(Math.hypot(pf.x - 16, pf.z - 3.5)).toBeLessThan(5);
});
