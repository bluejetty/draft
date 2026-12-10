// A BUSTED PIECE'S PEAK, PULLED BACK LEVEL (jb, 10 Dec 2026).
//
// "i busted this roof and want to move the inner part of the roof so it
// doesn't cover the deck area , want to change the roof so it is just at
// the edge" -- "i want to be able to pick the corners up at the peak so i
// can seperate the roof parts and manipulate them".
//
// His sun room: a hip on three eaves, its fourth side against the house,
// with the 2nd floor's balcony sitting right over the walls. BUST makes
// three pieces that meet at the peak. MOVE, then ALT on a piece's peak and
// drag down the slope: that piece comes away from the others and its top
// is cut level, catching its own wall line (the deck's edge). Three drags
// leave a skirt round the edge and the deck open.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');

const BUCKET = 'model-drawing';
// Wall line x -14..0, z -10..0 (the house side at z = 0); 2' overhang on
// the three eaves, none on the side against the house.
const EAVE = [[2, -12], [2, 0], [-16, 0], [-16, -12]];
const KINDS = ['eave', 'gable', 'eave', 'eave'];
const DECK = [[-14, 0], [-14, -10], [0, -10], [0, 0]];
const drawing = () => ({
  version: 1, planTurn: 0,
  levels: [{ id: 8, name: 'SITE', elev: 0 }, { id: 7, name: 'ROOF', elev: 0 },
    { id: 5, name: '2ND FL', elev: 9 }, { id: 3, name: 'MAIN FL', elev: 0 }, { id: 1, name: 'FOUNDATION', elev: -8 }],
  activeLevelIdx: 1,
  walls: [], lines: [], fenestrations: [], dimensions: [],
  outlines: [], shapes: [], surfaceOpenings: [], stairs: [], notes: [],
  roomTags: [], columns: [], beams: [], boneyardOutlines: [],
  groups: [], levelLocks: [], underlays: [],
  floors: [{ id: 'floor-1', levelId: 5, view: 'floor', structure: 'floor', deck: true, thickness: 1,
    points: DECK.map(([x, z]) => ({ x, y: 0, z })) }],
  roofs: [{ id: 'roof-1', levelId: 7, follows: 'none', pitch: 4, overhang: 2,
    points: EAVE.map(([x, z]) => ({ x, y: 0, z })), edges: KINDS.slice(),
    edgeOverhang: KINDS.map(k => (k === 'eave' ? 2 : 0)) }],
});

async function open(page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: drawing(), bucket: BUCKET, url: '/MODEL.html?level=7&left=1&lpane=drafting', webgl: false });
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
  await page.keyboard.press('0');
  await page.waitForTimeout(200);
  return h.planFrame(page);
}
const pieces = page => page.evaluate(() => (drawing.roofs || []).map(r => ({
  id: r.id, edges: r.edges.slice(),
  pts: r.points.map(p => [Math.round(p.x * 1000) / 1000, Math.round(p.z * 1000) / 1000]),
})));
const picked = page => page.evaluate(() => ({ sel: selection.map(e => `${e.type}:${e.item.id}`),
  node: moveState?.node ? { roof: moveState.node.roof.id, list: moveState.node.list.slice() } : null }));
async function bust(page, at) {
  await page.mouse.click(...at(-7, -11));
  await page.waitForTimeout(120);
  await page.locator('#props-slot [data-roof-bust]').click();
  await page.waitForTimeout(150);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  return pieces(page);
}
// The peak of the three pieces: where the hips from the two back corners
// meet, 9' in from each (half the 18' back eave).
const PEAK = [-7, -3];
const pieceWith = (list, test) => list.find(r => test(r.pts));
async function pullBack(page, at, inside, to) {
  await page.mouse.click(...at(...inside));
  await page.waitForTimeout(120);
  await page.getByRole('button', { name: 'MOVE', exact: true }).click();
  await page.waitForTimeout(120);
  await page.keyboard.down('Alt');
  await page.mouse.move(...at(...PEAK));
  await page.mouse.down();
  await page.mouse.move(...at((PEAK[0] + to[0]) / 2, (PEAK[1] + to[1]) / 2), { steps: 5 });
  await page.mouse.move(...at(...to), { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await page.waitForTimeout(150);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
}

test('ALT on a busted piece\'s peak pulls that piece back level; three pulls leave a skirt to the wall line, one UNDO each', async ({ page }) => {
  const { at } = await open(page);
  const before = await bust(page, at);
  expect(before.length).toBe(3);
  // Each piece has the peak.
  before.forEach(r => expect(r.pts.some(([x, z]) => Math.abs(x - PEAK[0]) < 1e-3 && Math.abs(z - PEAK[1]) < 1e-3)).toBe(true));

  // The back piece (eave along z = -12), dropped a hair short of the wall
  // line: it catches it.
  await pullBack(page, at, [-7, -11.5], [-7, -9.85]);
  let now = await pieces(page);
  const back = pieceWith(now, pts => pts.some(([, z]) => z === -12) && pts.every(([, z]) => z <= -9.999));
  expect(back, JSON.stringify(now)).toBeTruthy();
  expect(back.pts.sort()).toEqual([[-14, -10], [-16, -12], [0, -10], [2, -12]].sort());
  expect(back.edges.filter(k => k === 'gable')).toHaveLength(1);
  // The pieces next door kept the peak.
  expect(now.filter(r => r.pts.some(([x, z]) => x === PEAK[0] && z === PEAK[1]))).toHaveLength(2);

  // The right side (eave x = 2) and the left (eave x = -16).
  await pullBack(page, at, [1.5, -4], [0.15, -3]);
  await pullBack(page, at, [-15.5, -4], [-14.1, -3]);
  now = await pieces(page);
  expect(now).toHaveLength(3);
  // Nothing of the roof stands over the deck any more: every corner on or
  // outside the wall line.
  now.forEach(r => r.pts.forEach(([x, z]) => expect(x >= -1e-3 || x <= -14 + 1e-3 || z <= -10 + 1e-3).toBe(true)));
  const right = pieceWith(now, pts => pts.some(([x]) => x === 2));
  expect(right.pts.sort()).toEqual([[0, -10], [0, 0], [2, -12], [2, 0]].sort());
  const left = pieceWith(now, pts => pts.some(([x]) => x === -16));
  expect(left.pts.sort()).toEqual([[-14, -10], [-14, 0], [-16, -12], [-16, 0]].sort());

  // One UNDO puts the last piece's top back.
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  now = await pieces(page);
  expect(pieceWith(now, pts => pts.some(([x]) => x === -16)).pts.some(([x, z]) => x === PEAK[0] && z === PEAK[1])).toBe(true);
});

test('a click on a shared corner picks the picked piece\'s own node; after BREAK the new node is picked, not the gable band on it', async ({ page }) => {
  const { at } = await open(page);
  const list = await bust(page, at);
  // Pick the LAST piece in the list, then click the peak: its node.
  const last = list[list.length - 1];
  const inside = last.pts.reduce((s, [x, z]) => [s[0] + x / last.pts.length, s[1] + z / last.pts.length], [0, 0]);
  await page.mouse.click(...at(...inside));
  await page.waitForTimeout(120);
  expect((await picked(page)).sel).toEqual([`roof:${last.id}`]);
  await page.mouse.click(...at(...PEAK));
  await page.waitForTimeout(120);
  expect((await picked(page)).node?.roof).toBe(last.id);

  // Pull the back piece to the wall line; its cut is a GABLE of no
  // overhang, whose band stands right on its two new corners.
  await page.keyboard.press('Escape');
  await pullBack(page, at, [-7, -11.5], [-7, -9.85]);
  // A click on one of those corners picks the node (for BREAK ROOF), not
  // the gable wall.
  const now = await pieces(page);
  const back = pieceWith(now, pts => pts.some(([, z]) => z === -12) && pts.every(([, z]) => z <= -9.999));
  await page.mouse.click(...at(-7, -11.5));
  await page.waitForTimeout(120);
  await page.mouse.click(...at(0, -10));
  await page.waitForTimeout(120);
  const p = await picked(page);
  expect(p.node?.roof, JSON.stringify(p)).toBe(back.id);
});
