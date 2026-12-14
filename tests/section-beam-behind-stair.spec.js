// A BEAM AND POST SEEN BEYOND A STAIR ARE BEHIND IT (jb, 14 Dec 2026, TIMBER
// S4: "the beam and column look like they are in front of the stairs, it
// should be behind").
//
// S4 looks across the U stair to the basement's dropped ENGD LVL and its
// teleposts on the far side. The framing was painted last, over everything,
// so the posts ran down through the flights and the beam covered the
// landing. Now (cut-view.js sectionStairShadows) a beam stretch or post
// beyond the cut that is farther back than a stair in its stretch is painted
// BEFORE the stair, whose paper fill hides it.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-s4-beam-behind-stair.draft'), 'utf8'));

async function s4(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: JB(), url: '/MODEL.html?left=0&right=0&level=3&view=cut:5', webgl: false });
  const framing = await page.evaluate(() => JSON.parse(document.querySelector('#plan').getAttribute('data-section-framing') || 'null'));
  return { framing, errors };
}

test('S4: the posts and the beam stretch behind the U stair are drawn behind it', async ({ page }) => {
  const { framing, errors } = await s4(page);
  expect(errors).toEqual([]);
  expect(framing).toBeTruthy();
  // The telepost and the main floor post at x = -29'-11" stand behind the stair.
  const behind = framing.posts.filter(p => Math.abs(p.u + 29.917) < 0.01);
  expect(behind.length).toBeGreaterThanOrEqual(2);
  behind.forEach(p => expect(p.behindStair, `${p.kind} at ${p.u}`).toBe(true));
  // The dropped LVL: the stretch the stair stands in front of is behind it,
  // the rest is not, and the two meet with no gap.
  const lvl = framing.beams.filter(b => b.mode === 'dropped').sort((a, b) => a.u0 - b.u0);
  expect(lvl.some(b => b.behindStair)).toBe(true);
  expect(lvl.some(b => !b.behindStair)).toBe(true);
  for (let i = 1; i < lvl.length; i += 1) {
    if (lvl[i].u0 < -34 && lvl[i - 1].u1 < -34) expect(lvl[i].u0).toBeCloseTo(lvl[i - 1].u1, 3);
  }
});

test('S4: a post beyond the cut clear of any stair is not marked behind one', async ({ page }) => {
  const { framing } = await s4(page);
  const clear = framing.posts.filter(p => Math.abs(p.u + 22.25) < 0.01 && p.kind === 'telepost');
  expect(clear.length).toBeGreaterThan(0);
  clear.forEach(p => expect(p.behindStair).toBeUndefined());
});
