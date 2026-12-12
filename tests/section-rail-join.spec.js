// SECTION STAIR RAIL JOINS THROUGH THE TURN (jb, 12 Dec 2026, TIMBER S3:
// "can you make the top rail join, and make cut that extra peice at
// bottom"). On a U stair seen in profile:
// - the landing's level rail ran only to the backing, 2" short of the next
//   flight's sloped rail over its top nosing (a gap);
// - the flight onto a landing dropped plumb a riser at its last nosing to
//   meet the landing's rail (the extra piece).
// Now the slope runs on at the nosings' pitch till it meets the landing's
// rail, and the landing's rail runs to the next flight's top nosing.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-s2-stair-heads.draft'), 'utf8'));

test('S3: flight rails meet the landing rails at one point, no plumb step', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: JB(), url: '/MODEL.html?left=0&right=0&level=3&view=cut:4', webgl: false });
  const read = await page.evaluate(() => {
    const c = document.querySelector('#plan');
    return {
      flights: JSON.parse(c.getAttribute('data-section-flight-rails') || '[]'),
      landings: JSON.parse(c.getAttribute('data-section-landing-rails') || '[]'),
    };
  });
  expect(read.flights.length).toBeGreaterThan(1);
  expect(read.landings.length).toBeGreaterThan(0);
  // A sloped rail is one straight line: no plumb drop.
  read.flights.forEach(f => {
    for (let i = 1; i < f.pts.length; i += 1) {
      expect(Math.abs(f.pts[i].u - f.pts[i - 1].u), 'no plumb piece').toBeGreaterThan(0.1);
    }
  });
  // Each landing rail starts or stops on a flight rail's end, at the same
  // height (its other end may run to a wall); on S3 one flight runs onto
  // the landing in front (bottom join) and one off it (top join).
  let joins = 0;
  read.landings.forEach(l => {
    const ends = read.flights.filter(f => f.level === l.level)
      .flatMap(f => [f.pts[0], f.pts[f.pts.length - 1]])
      .filter(p => Math.abs(p.e - l.e) < 0.002);
    const meets = u => ends.some(p => Math.abs(p.u - u) < 0.002);
    expect(meets(l.lo) || meets(l.hi), `landing rail at ${l.e} meets a flight rail`).toBe(true);
    joins += (meets(l.lo) ? 1 : 0) + (meets(l.hi) ? 1 : 0);
  });
  expect(joins).toBeGreaterThanOrEqual(2);
  expect(errors).toEqual([]);
});

// jb, 12 Dec 2026, TIMBER S2 (across the U): "left doesnt meet and
// overlapped on right, maybe shift over the horiz line". The landing's
// level rail meets the sloped rail on one end and stops on the end-on
// flight's rail (3" in from the stair side) on the other, not the wall face.
test('S2: level landing rails meet the slope and stop on the end-on rail', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: JB(), url: '/MODEL.html?left=0&right=0&level=3&view=cut:2', webgl: false });
  const read = await page.evaluate(() => {
    const c = document.querySelector('#plan');
    return {
      flights: JSON.parse(c.getAttribute('data-section-flight-rails') || '[]'),
      landings: JSON.parse(c.getAttribute('data-section-landing-rails') || '[]'),
      endOn: JSON.parse(c.getAttribute('data-section-end-on-rails') || '[]'),
    };
  });
  const near = (a, b) => Math.abs(a - b) < 0.002;
  let checked = 0;
  read.landings.forEach(l => {
    const posts = read.endOn.filter(r => r.level === l.level
      && (near(r.top, l.e + 3) || near(r.bottom, l.e + 3)));
    if (!posts.length) return;
    checked += 1;
    expect(posts.some(r => near(r.u, l.lo) || near(r.u, l.hi)), `landing rail at ${l.e} stops on the end-on rail`).toBe(true);
    const ends = read.flights.filter(f => f.level === l.level)
      .flatMap(f => [f.pts[0], f.pts[f.pts.length - 1]])
      .filter(p => near(p.e, l.e));
    expect(ends.some(p => near(p.u, l.lo) || near(p.u, l.hi)), `landing rail at ${l.e} meets the slope`).toBe(true);
  });
  expect(checked).toBeGreaterThanOrEqual(2);
  expect(errors).toEqual([]);
});
