// ONE WALL THROUGH THE FLOOR (jb, 12 Dec 2026, TIMBER S3: "can you take out
// the dark line at 2nd floor where the 'tall wall' goes through the floor").
//
// Where the stair opening runs out through the outside wall, the 2nd floor
// wall goes on down through its floor package (a tall wall) and lands on the
// top of the main floor wall under it. The two used to be painted as two
// boxes, so their shared edge read as a dark joint across the wall. Now the
// joint is painted out where a tall wall's foot meets the cut wall below.
// An ordinary wall standing on its floor band keeps its edges.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-s2-stair-heads.draft'), 'utf8'));

async function cutAt(page, n) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: JB(), url: `/MODEL.html?left=0&right=0&level=3&view=cut:${n}`, webgl: false });
  const read = await page.evaluate(() => {
    const c = document.querySelector('#plan');
    return {
      joints: JSON.parse(c.getAttribute('data-section-tall-wall-joints') || 'null'),
      feet: JSON.parse(c.getAttribute('data-section-tall-wall-feet') || 'null'),
    };
  });
  return { read, errors };
}

for (const [n, upper, lower] of [[4, 'wall-30', 'wall-17'], [2, 'wall-29', 'wall-16']]) {
  test(`cut ${n}: the 2nd floor tall wall runs on into the main floor wall with no joint`, async ({ page }) => {
    const { read, errors } = await cutAt(page, n);
    const foot = read.feet.find(f => f.id === upper);
    expect(foot).toBeTruthy();
    const joint = read.joints.find(j => j.id === upper);
    expect(joint, 'the joint over the wall below is painted out').toBeTruthy();
    expect(joint.below).toBe(lower);
    expect(joint.e).toBeCloseTo(foot.floorBottom, 3);
    expect(joint.hi - joint.lo).toBeGreaterThan(0.3);
    // Only tall walls: every joint listed is a tall wall's foot.
    read.joints.forEach(j => expect(read.feet.some(f => f.id === j.id)).toBe(true));
    expect(errors).toEqual([]);
  });
}
