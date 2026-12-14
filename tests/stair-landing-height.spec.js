// A LANDING AT ITS OWN HEIGHT (jb, 13 Dec 2026, TIMBER S2, the U stair down
// from MAIN FL by the side door).
//
// - "can we draw the sheating (3/4")": a landing is 2x8s under 3/4"
//   sheathing, drawn as two.
// - "for this landing i need the top of the 2x8 ... to be flush with the top
//   of the sill plate so that the sheathing can be installed over the 1.5"
//   sill plate": "need in the stair ob prop to change the landing heights up
//   and down slightly" -- LANDINGS has a HEIGHT row per landing, inches down
//   from the floor, with up / down 1/8" and EVEN to put it back.
// - The risers: "the risers will need to change, and one flight might have
//   different heights, try to keep 2 flights the same if you can, but top
//   one will need to be different" -- a set landing holds; the risers
//   between each two fixed heights share their rise evenly. "an extra stair
//   if the change is significant" -- a share over 7 7/8" takes one riser more.
// - "when the sheathing of a landing lines up the the top of the foundation
//   can we extend it to the outside edge": on the section the sheathing runs
//   on over the sill plate and the foundation wall to its outside face.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-s2-stair-heads.draft'), 'utf8'));
const nudged = () => {
  const d = JB();
  const st = d.stairs.find(s => s.levelId === 3);
  Object.assign(st, { landDropIn: { upper: 14 }, riserCount: 15, splitTreads: 1 });
  return d;
};

const risersOf = (page, level = 3) => page.evaluate(level => {
  const SG = window.DraftStairGeometry;
  const st = drawing.stairs.find(s => Number(s.levelId) === level);
  const lay = SG.stairCurrentLayout(st, stairLevels());
  const per = SG.stairFlightRisers(SG.stairShapeSplit(st, lay), lay);
  return { risers: per.risers, riserIn: per.riserIn.map(v => Math.round(v * 1000) / 1000), fixed: per.fixed,
    stair: { landDropIn: st.landDropIn || null, riserCount: st.riserCount ?? null } };
}, level);

async function openPlan(page, drawing = JB(), level = 3) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing, url: `/MODEL.html?left=1&right=1&level=${level}`, webgl: false });
  await page.waitForTimeout(300);
  await page.evaluate(level => {
    const st = drawing.stairs.find(s => Number(s.levelId) === level);
    setSelection([{ type: 'stair', item: st }]);
    showSelectionProps();
    if (typeof renderObjProp === 'function') renderObjProp();
  }, level);
  return errors;
}

test('pure: a landing set 14" down holds; the risers below share the rest evenly', async ({ page }) => {
  await openPlan(page);
  const r = await page.evaluate(() => {
    const SG = window.DraftStairGeometry;
    const st = drawing.stairs.find(s => Number(s.levelId) === 3);
    const lay = SG.stairCurrentLayout(st, stairLevels());
    const even = SG.stairFlightRisers(SG.stairShapeSplit(st, lay), lay);
    const set = { ...st, landDropIn: { upper: 14 } };
    const per = SG.stairFlightRisers(SG.stairShapeSplit(set, lay), lay);
    // Set where its top flight's risers would come out under the least: not held.
    const low = { ...st, landDropIn: { upper: 10 } };
    const lowPer = SG.stairFlightRisers(SG.stairShapeSplit(low, lay), lay);
    return { even: even.riserIn, per: per.riserIn, fixed: per.fixed, lowFixed: lowPer.fixed, riseIn: lay.riseFt * 12 };
  });
  // The basement stair drops 9'-2 3/4" to the slab, sill plate counted
  // (14 Dec 2026): 15 risers.
  expect(r.riseIn).toBeCloseTo(110.75, 3);
  r.even.forEach(v => expect(v).toBeCloseTo(r.riseIn / 15, 6));
  expect(r.per[0]).toBeCloseTo(7, 6);
  expect(r.per[1]).toBeCloseTo((r.riseIn - 14) / 13, 6);
  expect(r.per[2]).toBeCloseTo(r.per[1], 6);
  expect(r.fixed).toEqual(['upper', null, null]);
  expect(r.lowFixed).toEqual([null, null, null]);
});

test('OBJ/PROP: typing the 2ND FL landing 13 1/2" down adds a riser where it is over 7 7/8"; EVEN puts it back', async ({ page }) => {
  // The 2ND FL stair (10'-3 7/8", 16 risers at 7 3/4"): its basement
  // neighbour has 15 risers since the sill plate counts (14 Dec 2026), and
  // no landing it can hold pushes those over the most.
  const errors = await openPlan(page, JB(), 5);
  const box = page.locator('[data-stair-landing-drop="upper"]').first();
  expect(Number(await box.inputValue())).toBeCloseTo(123.875 / 16 * 2, 1);
  await box.fill('13.5');
  await box.press('Enter');
  await page.waitForTimeout(200);
  const r = await risersOf(page, 5);
  // The riser is the layout's own (stairCurrentLayout adds it under a set
  // landing, 14 Dec 2026), so nothing is written to riserCount.
  expect(r.stair).toEqual({ landDropIn: { upper: 13.5 }, riserCount: null });
  expect(r.risers[0]).toBe(2);
  expect(r.risers.reduce((a, b) => a + b, 0)).toBe(17);
  expect(r.riserIn[0]).toBeCloseTo(6.75, 3);
  expect(r.riserIn[1]).toBeCloseTo(110.375 / 15, 3);
  expect(r.riserIn[2]).toBeCloseTo(110.375 / 15, 3);
  await expect(page.locator('[data-prop-row="flight risers"]').first()).toContainText('TOP 2 @ 6 3/4"');
  await expect(page.locator('[data-stair-landing-held="yes"]').first()).toBeVisible();
  // Up 1/8": 13 3/8".
  await page.locator('[data-stair-landing-height="upper-up"]').first().click();
  await page.waitForTimeout(150);
  expect((await risersOf(page, 5)).stair.landDropIn).toEqual({ upper: 13.375 });
  // EVEN: back to even risers (the riser added stays, RISERS - takes it off).
  await page.locator('[data-stair-landing-height="upper-even"]').first().click();
  await page.waitForTimeout(150);
  const back = await risersOf(page, 5);
  expect(back.stair.landDropIn).toBeNull();
  expect(back.fixed).toEqual([null, null, null]);
  // UNDO walks it back to the stair as jb drew it.
  for (let i = 0; i < 3; i += 1) await page.locator('#model-undo').click();
  const orig = await risersOf(page, 5);
  expect(orig.stair).toEqual({ landDropIn: null, riserCount: null });
  expect(errors).toEqual([]);
});

test('the file keeps a landing\'s own height', async ({ page }) => {
  await openPlan(page);
  const kept = await page.evaluate(() => {
    const ids = new Set((drawing.levels || []).map(l => Number(l.id)));
    const raw = drawing.stairs.map(s => ({ ...s, landDropIn: Number(s.levelId) === 3 ? { upper: 14, lower: 'x' } : undefined }));
    return window.DraftDrawingFormat.stairs(raw, ids).map(s => s.landDropIn ?? null);
  });
  expect(kept).toContain(null);
  expect(kept.find(Boolean)).toEqual({ upper: 14 });
});

async function s2(page, drawing) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing, url: '/MODEL.html?left=0&right=0&level=3&view=cut:2', webgl: false });
  const read = await page.evaluate(() => {
    const c = document.querySelector('#plan');
    return { landings: JSON.parse(c.getAttribute('data-section-landings') || 'null'),
      sheathing: JSON.parse(c.getAttribute('data-section-landing-sheathing') || 'null') };
  });
  return { read, errors };
}

test('S2: the landing set flush with the sill runs its sheathing out to the foundation\'s outside face', async ({ page }) => {
  const { read, errors } = await s2(page, nudged());
  const upper = read.landings.find(l => l.level === 3 && !l.cut);
  expect(upper.e).toBeCloseTo(-14 / 12, 3);
  expect(read.sheathing).toHaveLength(1);
  const run = read.sheathing[0];
  expect(run.e).toBeCloseTo(-14 / 12, 3);
  // The foundation wall cut beside the landing: its inside face to its outside.
  expect(run.lo).toBeCloseTo(-14 / 12, 2);
  expect(run.hi).toBeCloseTo(0, 3);
  expect(errors).toEqual([]);
});

test('S2: a landing not on the sill keeps its sheathing to itself', async ({ page }) => {
  const { read, errors } = await s2(page, JB());
  expect(read.sheathing).toEqual([]);
  expect(errors).toEqual([]);
});
