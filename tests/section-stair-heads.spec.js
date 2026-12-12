// SECTION STAIR LANDINGS AND NOSINGS (jb, 11 Dec 2026, TIMBER S2 on LAYOUT
// sheet 10, his markup: "blue is where to put the nosings and extra lines
// that were missing, red delete those lines"; and "also can you fill in the
// bottom of the wall where the 'floor' would be located (but this is a tall
// wall location)").
//
// - The top step of a flight drawn in profile wears the STAIR SECTION page's
//   head: 1 1/2" backing down the floor's depth (a landing's 8") and the
//   1/2" nosing over it, not a riser standing up the floor's face.
// - The basement flight's backing runs back to the beam the cut slices at
//   the opening's edge, rather than leaving a slot of air.
// - A landing starts under the last riser of the flight onto it (the
//   stringer's plumb cut is its end) and stops at the backing of the flight
//   off it.
// - A tall wall's foot, down through its floor package, hides what is seen
//   beyond it: the back deck no longer paints a gap into it.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-s2-stair-heads.draft'), 'utf8'));

async function s2(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: JB(), url: '/MODEL.html?left=0&right=0&level=3&view=cut:2', webgl: false });
  const read = await page.evaluate(() => {
    const c = document.querySelector('#plan');
    const o = {};
    ['tall-wall-feet', 'stair-heads', 'landings', 'flight-feet', 'framing'].forEach(k => {
      o[k] = JSON.parse(c.getAttribute(`data-section-${k}`) || 'null');
    });
    return o;
  });
  return { read, errors };
}

test('S2: the tall wall beside the stair hides the deck beyond down to its floor bottom', async ({ page }) => {
  const { read, errors } = await s2(page);
  const main = read['tall-wall-feet'].find(w => w.id === 'wall-16');
  expect(main).toBeTruthy();
  expect(main.hides).toBeCloseTo(main.floorBottom, 3);
  expect(errors).toEqual([]);
});

test('S2: each flight off a landing or floor gets backing + nosing; the basement one runs to the cut beam', async ({ page }) => {
  const { read } = await s2(page);
  const heads = read['stair-heads'];
  // The flight down off the 2nd floor stair's lower landing, sliced: an 8" landing head, 2" deep.
  const landingHead = heads.find(x => x.level === 5 && x.cut);
  expect(landingHead.depth).toBeCloseTo(8 / 12, 3);
  expect(landingHead.hi - landingHead.lo).toBeCloseTo(2 / 12, 2);
  // The basement flight's head at the main floor, out to the floor the cut
  // slices. The LVL the cut slices is MAIN FL's floor-view beam, which holds
  // up the 2ND FL (jb, 12 Dec 2026: "looks like the 2nd floor beam is in the
  // main floor on section"), so it is up in that floor, not in this one.
  const beam = read.framing.beams.find(b => b.cut);
  const fdnHead = heads.find(x => x.level === 3 && Math.abs(x.e) < 0.01);
  expect(fdnHead.depth).toBeGreaterThan(1);
  expect(fdnHead.hi - fdnHead.lo).toBeGreaterThan(2 / 12);
  expect(beam.bottom, 'the LVL sits in the 2nd floor, over the main floor head')
    .toBeGreaterThan(fdnHead.e + 4);
});

test('S2: a landing starts under the last riser above and stops at the backing below', async ({ page }) => {
  const { read } = await s2(page);
  // Onto: the stringer's foot is the landing's end.
  read['flight-feet'].forEach(foot => {
    const land = read.landings.find(l => l.level === foot.level && Math.abs(l.e - foot.e) < 0.01);
    expect(land).toBeTruthy();
    expect(Math.min(Math.abs(land.lo - foot.u), Math.abs(land.hi - foot.u))).toBeLessThan(0.002);
  });
  // Off: the sliced landing stops where the backing starts.
  const head = read['stair-heads'].find(x => x.level === 5 && x.cut);
  const land = read.landings.find(l => l.level === 5 && l.cut);
  expect(Math.min(Math.abs(land.lo - head.lo), Math.abs(land.lo - head.hi), Math.abs(land.hi - head.lo), Math.abs(land.hi - head.hi))).toBeLessThan(0.002);
});
