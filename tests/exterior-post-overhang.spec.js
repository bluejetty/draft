// AN EXTERIOR POST AND THE SOFFIT OF AN OVERHANGING ROOM (jb, 8 Dec 2026).
//
// "i'm trying to place this exterior post, but its not showing on the
// elevations. also the 'underside' of that overhanging 2nd floor room over
// the entry should have a line underneath to show there is a soffit /
// ceiling there". The house is jb's 142 MAZUREK text build: the 2ND FL runs
// 5'-2" out past the front over the entry porch, and a 6x6 on a 30" pad is
// placed on the MAIN FL PLAN under that room's outside corner.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const MAZ = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-maz-entry-post.draft'), 'utf8'));
const GRADE = -2.34375;          // -2'-4 1/8"
const UNDER_2ND = 9.09375;       // the 2nd floor's underside, MAIN FL plate

async function open(page, view, file = MAZ) {
  await h.openEditor(page, { drawing: file, bucket: 'model-drawing', url: '/MODEL.html?left=1', webgl: false });
  await page.goto(`/MODEL.html?left=1&level=3&view=${encodeURIComponent(view)}`);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
const attr = (page, name) => page.evaluate(n => JSON.parse(document.getElementById('plan').getAttribute(n) || 'null'), name);

test('a pad post placed outside on the MAIN FL PLAN stands on E1 and E4, pier to pad, up under the 2nd floor', async ({ page }) => {
  for (const id of ['E1', 'E4']) {
    await open(page, `cut:${id}`);
    const posts = await attr(page, 'data-posts');
    expect(posts.length, id).toBe(1);
    const [p] = posts;
    expect(p.sizeIn, id).toBe(5.5);
    expect(p.top, `${id}: up to the room over the entry`).toBeCloseTo(UNDER_2ND, 3);
    expect(p.foot, `${id}: on the pier, 8" over grade`).toBeCloseTo(GRADE + 8 / 12, 3);
    expect(p.lowest, `${id}: the pad 4'-0" down, 8" thick`).toBeCloseTo(GRADE - 4 - 8 / 12, 3);
  }
});

test('the post comes off the elevations with the column, and a pad inside the house stays off them', async ({ page }) => {
  await open(page, 'cut:E1', { ...MAZ, columns: [] });
  expect(await attr(page, 'data-posts')).toEqual([]);
  const inside = { ...MAZ, columns: [{ ...MAZ.columns[0], point: { x: 10, y: 0, z: -10 } }] };
  await open(page, 'cut:E1', inside);
  expect(await attr(page, 'data-posts')).toEqual([]);
});

test('the room overhanging the entry gets its underside line on E1 (face on) and E4 (side on)', async ({ page }) => {
  await open(page, 'cut:E1');
  const e1 = await attr(page, 'data-overhang-soffits');
  expect(e1.length).toBe(1);
  expect(e1[0].e).toBeCloseTo(UNDER_2ND, 3);
  expect(e1[0].hi - e1[0].lo, 'across the whole 5\'-10" front of the room').toBeCloseTo(5.833, 1);
  await open(page, 'cut:E4');
  const e4 = await attr(page, 'data-overhang-soffits');
  const run = e4.find(r => r.hi - r.lo > 1);
  expect(run.e).toBeCloseTo(UNDER_2ND, 3);
  expect(run.hi - run.lo, 'from the main wall out 5\'-2"').toBeCloseTo(5.167, 1);
});

test('a 2nd floor that stands on the walls below draws no soffit line', async ({ page }) => {
  // The 2ND FL pulled back in line with the main floor's front.
  const flush = JSON.parse(JSON.stringify(MAZ));
  const pull = p => { if (p.x < 0 && p.x > -6 && p.z > -6) p.x = 0; };
  flush.walls.filter(w => Number(w.levelId) === 5).forEach(w => { pull(w.start); pull(w.end); });
  flush.floors.filter(f => Number(f.levelId) === 5).forEach(f => f.points.forEach(pull));
  await open(page, 'cut:E1', flush);
  expect(await attr(page, 'data-overhang-soffits')).toEqual([]);
});

test('the 3D framing builds the post on its pier and pad, once', async ({ page }) => {
  await open(page, 'cut:E1');
  const posts = await page.evaluate(() => {
    const CV = window.DraftCutView;
    const env = cutEnv();
    return CV.framingPieces(env, CV.sectionLevelStack(env)).posts
      .map(p => ({ kind: p.kind, foot: p.foot, top: p.top, pier: p.pier, pad: p.pad }));
  });
  expect(posts.length).toBe(1);
  expect(posts[0].kind).toBe('pier');
  expect(posts[0].pier.sizeIn).toBe(12);
  expect(posts[0].pad.sizeIn).toBe(30);
  expect(posts[0].top).toBeCloseTo(UNDER_2ND, 3);
});
