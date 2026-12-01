// THE INSIDE OF AN ENTRY'S WING WALL IS PICKED BY ITS LINE.
//
// jb, 1 Dec 2026, TIMBER's covered entry between two 1 FT wing walls: "the
// exterior on the inside walls i can't grab ... on the front i can grab the
// 'line' where that inner wall". A wing's inside face looks sideways at the
// other wing, so no elevation shows it; the front shows it only as the line
// along the inside edge of the wing's 1 ft end. jb chose (card, 1 Dec) to
// give that face its OWN finish: `sideFinishes` on the wall (left / right of
// its stored line, wall-types.js), picked on EXT. FINISH by clicking the line,
// worn over the whole face in 3D and on any elevation that sees it face on.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const H = require('../proto/harness-env.js');

const BUCKET = 'model-drawing';
const W = (id, levelId, a, b, extra = {}) => ({ id, start: { x: a[0], y: 0, z: a[1] }, end: { x: b[0], y: 0, z: b[1] },
  levelId, view: 'plan', wallType: 'stud_2x6', baseHeight: 0, topHeight: 8, refLine: 'left', ...extra });
// A 30 x 20 box, the front (z 0, E1) set back 2 ft between x 10 and 20,
// with two 2 ft wings standing out of the front at x 10 and x 20.
//   wing-a runs (10,2) -> (10,0): its left normal is +x, toward the recess.
//   wing-b runs (20,0) -> (20,2): its left normal is -x, also toward it.
const house = extra => ({
  version: 1, board: 'drafting', planTurn: 0, buildType: 'bungalow', autoRoof: false,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 9 },
    { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -10 }],
  activeLevelIdx: 2, nextDrawingItemId: 50,
  walls: [
    W('w1', 3, [0, 0], [0, -20]), W('w2', 3, [0, -20], [30, -20]), W('w3', 3, [30, -20], [30, 0]),
    W('w4', 3, [30, 0], [20, 0]), W('w5', 3, [20, 0], [20, -2]), W('w6', 3, [20, -2], [10, -2]),
    W('w7', 3, [10, -2], [10, 0]), W('w8', 3, [10, 0], [0, 0]),
    W('wing-a', 3, [10, 2], [10, 0], extra), W('wing-b', 3, [20, 0], [20, 2]),
  ],
  lines: [], floors: [], fenestrations: [], dimensions: [], outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [], groups: [], levelLocks: [], underlays: [], roofs: [],
});

const facesOn = (saved, id) => {
  const win = H.loadDraftModules();
  const env = H.buildEnv(win, saved);
  const CV = win.DraftCutView;
  const cut = H.standardElevationCuts(env).find(c => c.id === id);
  const axis = { x: cut.dirVec.z, z: -cut.dirVec.x };
  return CV.elevationFaces(env, cut, CV.sectionLevelStack(env), axis).faces;
};

test('E1: a wing seen end on hands out its two edges by side; a face-on side wears its own finish', () => {
  const caps = facesOn(house(), 'E1').filter(f => f.wall.id === 'wing-a');
  expect(caps.length).toBe(1);
  expect(caps[0].capEdges.map(c => c.side).sort()).toEqual(['left', 'right']);
  // The left edge (toward the recess, +x) is the one nearer x 10 + thickness.
  const left = caps[0].capEdges.find(c => c.side === 'left');
  const right = caps[0].capEdges.find(c => c.side === 'right');
  expect(left.u).toBeGreaterThan(right.u);
  // Seen face on: from E2 (from -x) wing-a shows its RIGHT face, which wears
  // the side finish; from E4 (from +x) its LEFT face, which keeps the wall's.
  const e2 = facesOn(house({ sideFinishes: { right: 'brick' } }), 'E2').find(f => f.wall.id === 'wing-a');
  expect(e2.side).toBe('right');
  expect(e2.wall.finish).toBe('brick');
  const e4 = facesOn(house({ sideFinishes: { right: 'brick' } }), 'E4').find(f => f.wall.id === 'wing-a');
  expect(e4.side).toBe('left');
  expect(e4.wall.finish).toBeUndefined();
});

test('EXT. FINISH E1: a click on the inside line of a wing picks its side face and gives it its own finish', async ({ page }) => {
  await h.suppressEntryCoach(page);
  await page.goto('/EXTFINISH.html');
  await page.waitForFunction(() => !!window.SharedFileStore, null, { timeout: 15000 });
  await page.evaluate(async ({ bucket, file }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(file)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: BUCKET, file: house() });
  await page.goto('/EXTFINISH.html');
  await page.waitForSelector('#elev-list [data-elev]', { timeout: 15000 });
  await page.locator('[data-elev="E1"]').click();
  await page.waitForTimeout(300);
  // Zoom in so a 1 ft wing is wide enough to aim at its middle and edges.
  const box = await page.locator('#elev').boundingBox();
  const toPx = async (u, e) => page.evaluate(([u, e]) => {
    const f = window.__extFinishFrame;
    const c = document.getElementById('elev');
    const r = c.getBoundingClientRect();
    return [(f.x0 + (u - f.uMin) * f.pxPerFt) * r.width / c.width,
      (f.y0 + (f.yTop - e) * f.pxPerFt) * r.height / c.height];
  }, [u, e]);
  const [zx, zy] = await toPx(10, 4);
  await page.mouse.move(box.x + zx, box.y + zy);
  for (let i = 0; i < 6; i += 1) { await page.mouse.wheel(0, -200); await page.waitForTimeout(80); }
  await page.waitForTimeout(200);
  const click = async (u, e) => {
    const [px, py] = await toPx(u, e);
    await page.mouse.click(box.x + px, box.y + py);
    await page.waitForTimeout(200);
    return page.locator('#status').textContent();
  };
  // E1 looks from +z, so u is x. wing-a, refLine left, runs (10,2)->(10,0):
  // its body lies on its left normal (+x), so the strip is x 10 .. 10 + 5 5/8".
  const t = 5.625 / 12;
  expect(await click(10 + t, 4)).toMatch(/Side face of the wall \(left/);
  await expect(page.locator('#side-props')).toBeVisible();
  await expect(page.locator('#side-note')).toContainText('until you pick one');
  await page.locator('#side-finish').selectOption('brick');
  await page.waitForTimeout(300);
  await expect(page.locator('#side-note')).toContainText('Its own finish');
  // The middle of the strip still picks the wall itself, which keeps its own.
  expect(await click(10 + t / 2, 4)).not.toMatch(/Side face/);
  await expect(page.locator('#wall-props')).toBeVisible();
  // The outside edge picks the other side.
  expect(await click(10, 4)).toMatch(/Side face of the wall \(right/);
  await expect(page.locator('#side-finish')).toHaveValue('');
  // And the stored wall carries the side finish.
  const stored = await page.evaluate(async bucket => {
    const f = await window.SharedFileStore.loadSharedFile(bucket);
    return f ? JSON.parse(await f.text()).walls.find(w => w.id === 'wing-a') : null;
  }, BUCKET);
  expect(stored && stored.sideFinishes).toEqual({ left: 'brick' });
});

// jb's TIMBER: wall-69 is the 2ND FL wing at z -6.5, run from x -39.5 out to
// -41.5, 12" thick on its left (the -z side, toward the recess, which lies
// between z -6.5 and -19.5). Its inside face is its LEFT.
test('3D: the wing\'s inside face wears its own finish; its other faces keep the wall\'s', async ({ page }) => {
  const fs = require('fs');
  const path = require('path');
  const base = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-main-end-out.draft'), 'utf8'));
  const wing = base.walls.find(w => w.id === 'wall-69');
  wing.sideFinishes = { left: 'brick' };
  await page.goto('/viewer/index.html?painter=plain');
  await page.waitForSelector('body[data-ready="1"]');
  const faces = await page.evaluate(saved => window.DraftHouseMesh.build(saved).faces
    .filter(f => f.kind === 'finish' && f.pts.every(p => p.x < -39.4 && p.x > -41.6 && p.y > 9))
    .map(f => ({ finish: f.finish, z0: Math.min(...f.pts.map(p => p.z)), z1: Math.max(...f.pts.map(p => p.z)) })), base);
  const brick = faces.filter(f => f.finish === 'brick');
  expect(brick.length, 'brick on the inside face').toBeGreaterThan(0);
  // All of it on the recess side of the wing (z under -6.5 - 1 ft + a skin).
  brick.forEach(f => expect(f.z1).toBeLessThan(-7.4));
  // The outer side (z about -6.5) keeps the wall's own dark stucco.
  expect(faces.some(f => f.finish !== 'brick' && f.z0 > -6.6)).toBe(true);
});
