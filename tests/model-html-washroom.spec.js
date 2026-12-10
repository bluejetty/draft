// WC 1 AND WC 2 INTO A ROOM ALREADY DRAWN (jb, 5 Dec 2026): "can we change
// the WC1 so the outside 2x4 wall and door are not there, so i can position
// it in an existing room with walls already" -- "will need the 2x6 behind
// the bathtub" -- "always allow 3ft space for toilet between edge of sink and
// tub but increase sink size to max 60" at 6" increments" -- "1st option as
// most narrow option (24" sink)" -- "tab to increase width of bathroom 6""
// -- WC 2 "yes please" -- "we can keep the tag". The press goes near the
// inside corner of two walls; the pieces go on those walls.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const MAIN_FL = 3;
const IN = 1 / 12;

// A refused corner under the cursor once threw in the preview painter.
test.afterEach(async ({ page }) => { expect(page.__errors || [], 'no page errors').toEqual([]); });

async function houseOnLivePage(page) {
  page.__errors = [];
  page.on('pageerror', e => page.__errors.push(String(e)));
  await h.openModel(page, { webgl: false, rails: false, entryCoach: true });
  await expect(page.locator('[data-entry-coach]')).toBeVisible({ timeout: 4000 });
  await page.locator('[data-first-bone-press]').click();
  await h.waitForSaved(page);
  await page.goto('/MODEL.html?left=1&lpane=build');
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}

async function house(page) {
  const drawing = await h.savedDrawing(page);
  const plan = (drawing.walls || [])
    .filter(w => Number(w.levelId) === MAIN_FL && (w.view || 'plan') === 'plan');
  const xs = plan.flatMap(w => [w.start.x, w.end.x]);
  const zs = plan.flatMap(w => [w.start.z, w.end.z]);
  return { drawing, plan, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

async function hoverWorld(page, pt) {
  const frame = await h.planFrame(page);
  const [x, y] = frame.at(pt.x, pt.z);
  await page.mouse.move(x, y);
  return [x, y];
}
async function pressWorld(page, pt) {
  const [x, y] = await hoverWorld(page, pt);
  await page.mouse.click(x, y);
}
async function saveNow(page) {
  await page.locator('[data-model-save]').click();
  await h.waitForSaved(page);
}
async function arm(page, id) {
  const chip = page.locator(`[data-washroom="${id}"]`);
  await expect(chip).toBeEnabled();
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
}
async function shot(page, name, pt) {
  if (!process.env.SHOT) return;
  const [sx, sy] = await hoverWorld(page, pt);
  for (let i = 0; i < 5; i += 1) { await page.mouse.wheel(0, -200); await page.waitForTimeout(60); }
  await page.mouse.move(sx + 1, sy + 1);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${process.env.SHOT}/${name}.png` });
}

test('WC 1 into a corner: no walls of its own but the 2x6, tub / 36" toilet / 24" vanity, TAB grows the vanity', async ({ page }) => {
  await houseOnLivePage(page);
  const before = await house(page);
  await arm(page, 'A');
  await expect(page.locator('#strip-message')).toContainText('24" vanity');
  // TAB twice: 36". SHIFT+TAB once more then TAB: still 36".
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(page.locator('#strip-message')).toContainText('36" vanity');
  const near = { x: before.x1 - 1, z: before.z0 + 1 };
  await hoverWorld(page, near);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/wc1-in-hand.png` });
  await pressWorld(page, near);
  await expect(page.locator('#strip-message')).toContainText('WC 1 placed with a 36" vanity');
  await page.keyboard.press('Escape');
  await shot(page, 'wc1-placed', { x: before.x1 - 3, z: before.z0 + 4 });
  await saveNow(page);
  const after = await h.savedDrawing(page);
  const added = after.walls.filter(w => !before.drawing.walls.some(o => o.id === w.id));
  expect(added).toHaveLength(1);
  expect(added[0].wallType).toBe('stud_2x6');
  expect(Math.hypot(added[0].end.x - added[0].start.x, added[0].end.z - added[0].start.z) * 12).toBeCloseTo(30.5, 1);
  expect((after.fenestrations || []).filter(f => f.type === 'door' && added.some(w => w.id === f.wallId))).toHaveLength(0);
  const byKind = Object.fromEntries(after.fixtures.map(f => [f.kind, f]));
  expect(Object.keys(byKind).sort()).toEqual(['toilet', 'tub', 'vanity']);
  expect(byKind.toilet.width * 12).toBeCloseTo(36, 3);
  expect(byKind.vanity.width * 12).toBeCloseTo(36, 3);
  expect(byKind.tub.endWallId).toBe(added[0].id);
  // Toilet and vanity on one of the house's walls, the tub on the other.
  expect(before.drawing.walls.some(w => w.id === byKind.toilet.wallId)).toBe(true);
  expect(byKind.vanity.wallId).toBe(byKind.toilet.wallId);
  expect(byKind.tub.wallId).not.toBe(byKind.toilet.wallId);
  // 3 ft between the tub's front and the vanity: toilet and vanity meet.
  expect(Math.abs(byKind.vanity.offset - byKind.toilet.offset) * 12).toBeCloseTo(36, 1);
  const tag = (after.roomTags || []).find(t => t.name === 'WC 1');
  expect(tag).toBeTruthy();
  expect(tag.flooring.type).toBe('tile');
  const group = (after.groups || []).find(g => g.name === 'WC 1');
  expect(group.members.map(m => m.type).sort()).toEqual(['fixture', 'fixture', 'fixture', 'wall']);

  // ONE UNDO TAKES IT ALL.
  await page.keyboard.press('Control+z');
  await saveNow(page);
  const undone = await h.savedDrawing(page);
  expect(undone.walls).toHaveLength(before.drawing.walls.length);
  expect(undone.fixtures || []).toHaveLength(0);
  expect((undone.roomTags || []).some(t => t.name === 'WC 1')).toBe(false);
});

test('WC 2 into a corner: no walls at all, the tub tap end on the toilet wall; in open floor it drops free as one unit', async ({ page }) => {
  await houseOnLivePage(page);
  const before = await house(page);
  await arm(page, 'B');
  // OPEN FLOOR (jb, 9 Dec 2026: "don't put the walls in just let me place the
  // WC1 /WC2 as a UNIT and then o will move it to the are with walls"): the
  // pieces free on the floor, one group, no walls, no door, no tag.
  await pressWorld(page, { x: (before.x0 + before.x1) / 2 + 0.3, z: (before.z0 + before.z1) / 2 + 0.3 });
  await expect(page.locator('#strip-message')).toContainText('free on the floor');
  await saveNow(page);
  let after = await h.savedDrawing(page);
  expect(after.walls).toHaveLength(before.drawing.walls.length);
  expect((after.fenestrations || []).length).toBe((before.drawing.fenestrations || []).length);
  expect((after.roomTags || []).some(t => t.name === 'WC 2')).toBe(false);
  expect(after.fixtures.map(f => f.kind).sort()).toEqual(['toilet', 'tub', 'vanity']);
  for (const f of after.fixtures) expect(f.wallId || null).toBeNull();
  const freeGroup = (after.groups || []).find(g => g.name === 'WC 2');
  expect(freeGroup.members.map(m => m.type).sort()).toEqual(['fixture', 'fixture', 'fixture']);
  // Nothing refused on reopen: all three still there.
  const freeIds = after.fixtures.map(f => f.id);
  await page.reload();
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  expect(await page.evaluate(() => drawing.fixtures.length)).toBe(3);
  await arm(page, 'B');
  // IN A CORNER: the pieces only.
  await pressWorld(page, { x: before.x0 + 1, z: before.z0 + 1 });
  await expect(page.locator('#strip-message')).toContainText('WC 2 placed with a 24" vanity');
  await page.keyboard.press('Escape');
  await shot(page, 'wc2-placed', { x: before.x0 + 3, z: before.z0 + 4 });
  await saveNow(page);
  after = await h.savedDrawing(page);
  expect(after.walls).toHaveLength(before.drawing.walls.length);
  const byKind = Object.fromEntries(after.fixtures.filter(f => !freeIds.includes(f.id)).map(f => [f.kind, f]));
  expect(byKind.tub.endWallId).toBe(byKind.toilet.wallId);
  expect(byKind.vanity.width * 12).toBeCloseTo(24, 3);
});

test('WC 1 in open floor: free as one unit, only its 2x6 comes with it; one press takes the unit and MOVE carries it whole', async ({ page }) => {
  await houseOnLivePage(page);
  const before = await house(page);
  await arm(page, 'A');
  const mid = { x: (before.x0 + before.x1) / 2 + 0.3, z: (before.z0 + before.z1) / 2 + 0.3 };
  await hoverWorld(page, mid);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/wc1-free-in-hand.png` });
  await pressWorld(page, mid);
  await expect(page.locator('#strip-message')).toContainText('free on the floor');
  await page.keyboard.press('Escape');
  await shot(page, 'wc1-free-placed', mid);
  await saveNow(page);
  const after = await h.savedDrawing(page);
  const added = after.walls.filter(w => !before.drawing.walls.some(o => o.id === w.id));
  expect(added).toHaveLength(1);
  expect(added[0].wallType).toBe('stud_2x6');
  expect(after.fixtures.map(f => f.kind).sort()).toEqual(['toilet', 'tub', 'vanity']);
  for (const f of after.fixtures) expect(f.wallId || null).toBeNull();
  expect((after.roomTags || []).some(t => t.name === 'WC 1')).toBe(false);
  const group = (after.groups || []).find(g => g.name === 'WC 1');
  expect(group.members.map(m => m.type).sort()).toEqual(['fixture', 'fixture', 'fixture', 'wall']);

  // ONE PRESS ON THE TOILET TAKES THE WHOLE UNIT, AND MOVE CARRIES IT WHOLE.
  const toilet = after.fixtures.find(f => f.kind === 'toilet');
  const tc = await page.evaluate(id => {
    const f = drawing.fixtures.find(x => x.id === id);
    const c = window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, f).corners;
    return { x: c.reduce((a, p) => a + p.x, 0) / c.length, z: c.reduce((a, p) => a + p.z, 0) / c.length };
  }, toilet.id);
  await page.keyboard.press('s');
  const [px, py] = await hoverWorld(page, tc);
  await page.mouse.click(px, py);
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => selection.length)).toBe(4);
  const centres = () => page.evaluate(() => drawing.fixtures.map(f =>
    window.DraftFixtureGeometry.fixtureGeometry(drawing.walls, f).center));
  const was = await centres();
  await page.keyboard.press('m');
  await page.mouse.move(px, py);
  await page.mouse.down();
  await page.mouse.move(px + 4, py + 4, { steps: 2 });
  await page.mouse.move(px + 48, py + 36, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  await expect(page.locator('#strip-message')).toContainText('Moved');
  const now = await centres();
  const chaseNow = await page.evaluate(id => drawing.walls.find(w => w.id === id).start, added[0].id);
  const dx = now[0].x - was[0].x, dz = now[0].z - was[0].z;
  expect(Math.hypot(dx, dz)).toBeGreaterThan(2);
  for (let i = 1; i < now.length; i += 1) {
    expect(now[i].x - was[i].x).toBeCloseTo(dx, 4);
    expect(now[i].z - was[i].z).toBeCloseTo(dz, 4);
  }
  expect(chaseNow.x - added[0].start.x).toBeCloseTo(dx, 4);
  expect(chaseNow.z - added[0].start.z).toBeCloseTo(dz, 4);
});

test('a toilet already drawn 20" wide grows to 36" on open where it has room, and no further than its neighbours allow', async ({ page }) => {
  await houseOnLivePage(page);
  const before = await house(page);
  // The north wall: a lone toilet in its middle, and a second one with a
  // vanity 4" off its side.
  const north = before.plan.find(w => Math.abs(w.start.z - before.z0) < 0.01 && Math.abs(w.end.z - before.z0) < 0.01);
  const len = Math.hypot(north.end.x - north.start.x, north.end.z - north.start.z);
  const side = await page.evaluate(id => {
    const w = drawing.walls.find(x => x.id === id);
    const f = window.DraftFixtureGeometry.wallFrame(w);
    const housePt = drawing.walls.filter(x => x.levelId === w.levelId).map(x => x.start)
      .reduce((a, p) => ({ x: a.x + p.x, z: a.z + p.z }), { x: 0, z: 0 });
    const n = drawing.walls.filter(x => x.levelId === w.levelId).length;
    const c = { x: housePt.x / n, z: housePt.z / n };
    return ((c.x - w.start.x) * f.nx + (c.z - w.start.z) * f.nz) >= (f.startOff + f.endOff) / 2 ? 1 : -1;
  }, north.id);
  const fx = [
    { id: 'fixture-901', wallId: north.id, levelId: north.levelId, view: 'plan', kind: 'toilet', layer: 'A-FURN',
      offset: len / 2 - 3, width: 5 / 3, depth: 7 / 3, side },
    { id: 'fixture-902', wallId: north.id, levelId: north.levelId, view: 'plan', kind: 'toilet', layer: 'A-FURN',
      offset: len / 2 + 3, width: 5 / 3, depth: 7 / 3, side },
    { id: 'fixture-903', wallId: north.id, levelId: north.levelId, view: 'plan', kind: 'vanity', layer: 'A-FURN',
      offset: len / 2 + 3 + 14 * IN + 1.25, width: 2.5, depth: 2, side },
  ];
  const seeded = { ...before.drawing, fixtures: fx };
  await h.openEditor(page, { drawing: seeded, url: '/MODEL.html?left=1' });
  const widths = await page.evaluate(() => Object.fromEntries(drawing.fixtures.map(f => [f.id, f.width * 12])));
  expect(widths['fixture-901']).toBeCloseTo(36, 3);
  // 14" from its middle to the vanity: 28" box.
  expect(widths['fixture-902']).toBeCloseTo(28, 1);
  expect(widths['fixture-903']).toBeCloseTo(30, 3);
});
