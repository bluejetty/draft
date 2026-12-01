// RAILING (jb, 30 Nov 2026): a guard around any deck more than 2 ft above
// grade -- bottom rail 6" over the surface, top rail 3'-6", 1 1/2" balusters
// at 4" on centre, posts the drafter sizes -- and on a stair the rail slopes
// 3'-0" over the nosings. Inside the house the same rule in black steel: 1"
// round balusters, flat 2" rails, 2 1/2" posts. A stair with a wall on each
// side gets just a HANDRAIL, no balusters.
//
// Drawn like a wall with the RAILING key on a walls plan or a floor layout;
// GUARD NEEDED marks a high deck's open edges in red; RAIL OPEN EDGES on the
// deck's panel runs a guard along all of them at once.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const BUCKET = 'model-drawing';
const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
// The front deck (floor-109) on MAIN FL runs x 2..6, z 0..-13.
const DECK_EDGE = [[2, -0.003816], [6, -0.003816], [6, -13.003816], [2, -13.003816]];

async function open(page, saved, url = '/MODEL.html?left=1&right=1&level=3&view=floor') {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: saved, bucket: BUCKET, url, webgl: false });
  return errors;
}
const guardNeeded = page => page.evaluate(() => Number(document.querySelector('#plan').getAttribute('data-guard-needed')));
// Screen point of a plan point, through the page's own toS.
const W = (page, x, z) => page.evaluate(([x, z]) => {
  const s = toS({ x, z });
  const r = document.querySelector('#plan').getBoundingClientRect();
  return [r.left + s.x, r.top + s.y];
}, [x, z]);
const clickAt = async (page, x, z) => { await page.mouse.click(...await W(page, x, z)); await page.waitForTimeout(150); };
const save = async page => { await page.locator('#save').click(); await h.waitForSaved(page); return h.savedDrawing(page); };
const rails = page => page.evaluate(() => ((typeof drawing !== 'undefined' && drawing && drawing.railings) || []).map(r => ({ ...r })));
const pick = (page, ids) => page.evaluate(ids => {
  setSelection(drawing.railings.filter(r => ids.includes(r.id)).map(item => ({ type: 'railing', item })));
  showSelectionProps();
  paint();
}, ids);

test('the RAILING key draws a wood guard along the deck, the red GUARD NEEDED goes, and it saves', async ({ page }) => {
  const errors = await open(page, HOUSE, '/MODEL.html?left=1&right=0&level=3&view=floor');
  const before = await guardNeeded(page);
  expect(before).toBeGreaterThan(0);
  await h.armFromRail(page, 'railing');
  for (const [x, z] of DECK_EDGE) await clickAt(page, x, z);
  await page.keyboard.press('Enter');
  const drawn = await rails(page);
  expect(drawn.length).toBe(3);
  drawn.forEach(r => expect(r).toMatchObject({ levelId: 3, view: 'floor', kind: 'guard', style: 'wood' }));
  // The deck's three open edges are railed; the house side never needed one.
  expect(await guardNeeded(page)).toBeLessThan(before);
  const plan = await page.evaluate(() => JSON.parse(document.querySelector('#plan').getAttribute('data-railings-plan')));
  expect(plan.length).toBe(3);
  // The 13 ft side: a post at each end and one evenly between (6'-0" max),
  // balusters at 4" on centre.
  const side = await page.evaluate(() => {
    const r = drawing.railings.find(r => Math.abs(r.start.z - r.end.z) > 12);
    const p = window.DraftRailings.profile(r, { surfaceFt: () => 0 });
    return { posts: p.posts.length, balusters: p.balusters.length, top: p.topRail[0].ft, bottom: p.bottomRail[0].ft };
  });
  expect(side.posts).toBe(4);
  expect(side.balusters).toBeGreaterThan(30);
  expect(side.top).toBeCloseTo(3.5, 3);
  expect(side.bottom).toBeCloseTo(0.5, 3);

  const saved = await save(page);
  expect(saved.railings.length).toBe(3);
  await page.reload();
  await expect.poll(() => rails(page).then(r => r.length)).toBe(3);
  expect(errors).toEqual([]);
});

test('a file with no railings saves with no railings key', async ({ page }) => {
  const errors = await open(page, HOUSE);
  const saved = await save(page);
  expect('railings' in saved).toBe(false);
  expect(errors).toEqual([]);
});

test('OBJ/PROP: METAL, TOP RAIL, HANDRAIL, posts by hand, and UNDO', async ({ page }) => {
  const SAVED = { ...HOUSE, railings: [
    { id: 'railing-1', levelId: 3, view: 'floor', start: { x: -20, z: -2 }, end: { x: -20, z: -14 }, kind: 'guard', style: 'wood' }] };
  const errors = await open(page, SAVED);
  await pick(page, ['railing-1']);
  const panel = page.locator('[data-railing-panel]');
  await expect(panel).toBeVisible();
  await expect(panel.locator('[data-railing-style="wood"]')).toHaveAttribute('aria-pressed', 'true');

  await panel.locator('[data-railing-style="metal"]').click();
  let spec = await page.evaluate(() => window.DraftRailings.spec(drawing.railings[0]));
  expect(spec).toMatchObject({ style: 'metal', balusterIn: 1, balusterShape: 'round', postIn: 2.5, railWIn: 2, railTIn: 0.75 });

  const top = panel.locator('[data-railing-field="height"] input');
  await top.fill('38');
  await top.press('Enter');
  expect(await page.evaluate(() => window.DraftRailings.spec(drawing.railings[0]).heightIn)).toBe(38);

  // Posts by hand: + POST then a click on the railing.
  expect(await page.evaluate(() => window.ModelRailings.postsOf(drawing.railings[0]).length)).toBe(3);
  await panel.locator('[data-railing-post-add]').click();
  await clickAt(page, -20, -5);
  expect(await page.evaluate(() => window.ModelRailings.postsOf(drawing.railings[0]).length)).toBe(4);
  expect(await page.evaluate(() => Array.isArray(drawing.railings[0].posts))).toBe(true);
  await page.locator('[data-railing-panel] [data-railing-posts-auto]').click();
  expect(await page.evaluate(() => drawing.railings[0].posts)).toBeUndefined();

  // HANDRAIL: no posts, no balusters.
  await page.locator('[data-railing-panel] [data-railing-kind="handrail"]').click();
  const p = await page.evaluate(() => {
    const prof = window.DraftRailings.profile(drawing.railings[0], { surfaceFt: () => 0 });
    return { posts: prof.posts.length, balusters: prof.balusters.length, top: prof.topRail[0].ft };
  });
  expect(p).toEqual({ posts: 0, balusters: 0, top: 3 });
  await expect(page.locator('[data-railing-panel] [data-railing-field="balusterOc"]')).toHaveCount(0);

  // UNDO walks it back: HANDRAIL, AUTO posts, the hand post, 38", METAL.
  for (let i = 0; i < 5; i++) await page.evaluate(() => undoOnce());
  expect(await page.evaluate(() => {
    const r = drawing.railings[0];
    return { kind: r.kind, style: r.style, height: r.heightIn ?? null, posts: r.posts ?? null };
  })).toEqual({ kind: 'guard', style: 'wood', height: null, posts: null });
  expect(errors).toEqual([]);
});

test('RAIL OPEN EDGES on the deck panel guards every open edge in one go', async ({ page }) => {
  const errors = await open(page, HOUSE);
  const before = await guardNeeded(page);
  await page.evaluate(() => {
    const deck = drawing.floors.find(f => f.id === 'floor-109');
    setSelection([{ type: 'floor', item: deck }]);
    showSelectionProps();
    paint();
  });
  const chip = page.locator('[data-rail-open-edges]');
  await expect(chip).toBeVisible();
  await chip.click();
  const made = await rails(page);
  expect(made.length).toBeGreaterThan(0);
  made.forEach(r => expect(r).toMatchObject({ kind: 'guard', style: 'wood', levelId: 3 }));
  const after = await guardNeeded(page);
  expect(after).toBe(before - made.length);
  // One UNDO takes them all back.
  await page.evaluate(() => undoOnce());
  expect((await rails(page)).length).toBe(0);
  expect(await guardNeeded(page)).toBe(before);
  expect(errors).toEqual([]);
});

test('elevations draw the deck guard; a stair guard slopes 3\'-0" over the nosings; the well guard stays level', async ({ page }) => {
  const SAVED = { ...HOUSE, railings: [
    { id: 'railing-1', levelId: 3, view: 'floor', start: { x: 6, z: 0 }, end: { x: 6, z: -13 }, kind: 'guard', style: 'wood' },
    // Along the side of stair 2 on MAIN FL (lands here from 2ND FL).
    { id: 'railing-2', levelId: 3, view: 'plan', start: { x: -13.75, z: -15.333 }, end: { x: -5.4167, z: -15.333 }, kind: 'guard', style: 'metal' },
    // The same line on 2ND FL: the guard round the stairwell.
    { id: 'railing-3', levelId: 5, view: 'plan', start: { x: -13.75, z: -15.333 }, end: { x: -5.4167, z: -15.333 }, kind: 'guard', style: 'metal' },
  ] };
  const errors = await open(page, SAVED, '/MODEL.html?level=3&view=cut:E1&right=0');
  const elev = await page.evaluate(() => JSON.parse(document.querySelector('#plan').getAttribute('data-railings') || '[]'));
  const deck = elev.find(e => e.id === 'railing-1');
  expect(deck).toBeTruthy();
  expect(deck.balusters).toBeGreaterThan(30);

  const prof = await page.evaluate(() => {
    const env = cutEnv();
    const all = window.DraftCutView.railingProfiles(env, window.DraftCutView.sectionLevelStack(env));
    const of = id => all.find(rp => rp.railing.id === id).profile.topRail.map(p => p.ft);
    return { stair: of('railing-2'), well: of('railing-3') };
  });
  const lo = Math.min(...prof.stair), hi = Math.max(...prof.stair);
  expect(hi - lo).toBeGreaterThan(4);
  expect(Math.max(...prof.well) - Math.min(...prof.well)).toBeLessThan(0.01);
  expect(errors).toEqual([]);
});

test('the RAILING key refuses an elevation', async ({ page }) => {
  const errors = await open(page, HOUSE, '/MODEL.html?level=3&view=cut:E1&right=0');
  expect(await page.evaluate(() => window.ModelRailings.viewOk())).toBe(false);
  expect(errors).toEqual([]);
});

// jb, 1 Dec 2026: "can we place the corners in the middle of the post (and
// at corner only need 1 post not 2. Also don't reduce the height a rail if
// it isn't the sloped stair handrail."
test('two guards meeting at a deck corner share one post, centred on the corner', async ({ page }) => {
  const corner = { x: 6, z: -0.003816 };
  const SAVED = { ...HOUSE, railings: [
    { id: 'railing-1', levelId: 3, view: 'floor', start: { x: 2.4, z: corner.z }, end: corner, kind: 'guard', style: 'wood' },
    { id: 'railing-2', levelId: 3, view: 'floor', start: corner, end: { x: 6, z: -13.003816 }, kind: 'guard', style: 'wood' },
  ] };
  const errors = await open(page, SAVED, '/MODEL.html?left=1&right=0&level=3&view=floor');
  const got = await page.evaluate(() => {
    const env = cutEnv();
    const rps = window.DraftCutView.railingProfiles(env, window.DraftCutView.sectionLevelStack(env));
    const posts = rps.flatMap(rp => rp.profile.posts.map(p => ({ id: rp.railing.id, x: p.x, z: p.z })));
    const plan = JSON.parse(document.querySelector('#plan').getAttribute('data-railings-plan'));
    return { posts, plan: plan.map(r => [r.id, r.posts.length]), balusters: rps.map(rp => rp.profile.balusters.length) };
  });
  const atCorner = got.posts.filter(p => Math.hypot(p.x - corner.x, p.z - corner.z) < 0.01);
  expect(atCorner.length).toBe(1);   // one post, its middle on the corner
  expect(atCorner[0].id).toBe('railing-1');
  // railing-1 starts against the house wall (no post there) and stands the
  // corner's; railing-2 (13 ft) leaves the corner to it: 3 of its own.
  expect(got.plan).toEqual([['railing-1', 1], ['railing-2', 3]]);
  expect(got.posts.length).toBe(4);   // the elevations stand the same four
  // The balusters still stop at the shared post's face.
  expect(got.balusters.every(n => n > 0)).toBe(true);
  expect(errors).toEqual([]);
});

test('a guard across the stair, not along it, keeps its full 3\'-6"; the one down the stair drops to 3\'-0"', async ({ page }) => {
  const SAVED = { ...HOUSE, railings: [
    // Stair 2 comes down to MAIN FL along +x (z -15.33 to -19). This guard crosses it.
    { id: 'railing-1', levelId: 3, view: 'plan', start: { x: -9, z: -14 }, end: { x: -9, z: -20.5 }, kind: 'guard', style: 'metal' },
    { id: 'railing-2', levelId: 3, view: 'plan', start: { x: -13.75, z: -15.333 }, end: { x: -5.4167, z: -15.333 }, kind: 'guard', style: 'metal' },
  ] };
  const errors = await open(page, SAVED, '/MODEL.html?left=1&right=0&level=3&view=floor');
  const got = await page.evaluate(() => {
    const env = cutEnv();
    const stack = window.DraftCutView.sectionLevelStack(env);
    const floor = stack.floors.find(l => Number(l.id) === 3).floorTop;
    const rps = window.DraftCutView.railingProfiles(env, stack);
    const tops = id => rps.find(rp => rp.railing.id === id).profile.topRail.map(p => p.ft - floor);
    return { across: tops('railing-1'), along: tops('railing-2') };
  });
  got.across.forEach(ft => expect(ft).toBeCloseTo(3.5, 3));
  expect(Math.max(...got.along) - Math.min(...got.along)).toBeGreaterThan(4);
  expect(errors).toEqual([]);
});
