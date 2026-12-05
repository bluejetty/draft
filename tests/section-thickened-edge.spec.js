// A DETACHED THICKENED EDGE GARAGE IN SECTION (jb, 4 Dec 2026: "looks like
// the FLOOR is confused with the slab"). The section painted the grade beam's
// and the frost wall's slabs and nothing for a thickened edge, so the walls
// stood on the slab top over nothing; a garage-only drawing also listed the
// house's -9' slab and footing levels; and the walls seen beyond painted over
// the cut walls' feet below the floor line ("bottom of walls ... where the
// floor would be they are missing"). Then (jb, 5 Dec 2026: "yes adjust the
// garage for the proper wall heights") its walls stand 8'-1 1/8" off the
// slab, not up to the house plate, so the garage rides on grade.
//
// Fixture: proto/repro-thickened-garage.draft, a fresh 24x26 DETACHED GARAGE /
// THICKENED EDGE ordered off the drive-thru on main, with two cuts added.
const { test, expect } = require('@playwright/test');
const h = require('./helpers');
const fs = require('fs');
const path = require('path');

const saved = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-thickened-garage.draft'), 'utf8'));
saved.cuts = [
  { id: 'S1', name: 'S1', elev: 0, levelId: null, startPt: { x: -20, z: 2 }, endPt: { x: 20, z: 2 }, dirVec: { x: 0, z: -1 } },
  { id: 'S2', name: 'S2', elev: 0, levelId: null, startPt: { x: 2, z: -20 }, endPt: { x: 2, z: 20 }, dirVec: { x: 1, z: 0 } },
];
const attr = (page, name) => page.evaluate(n => JSON.parse(document.getElementById('plan').getAttribute(n) || 'null'), name);

for (const [cut, lo, hi] of [['S1', -12, 12], ['S2', -13, 13]]) {
  test(`${cut}: the thickened edge is the floor, the walls stand on it, no basement levels`, async ({ page }) => {
    await h.openEditor(page, { drawing: saved, bucket: 'model-drawing', url: `/MODEL.html?view=${encodeURIComponent('cut:' + cut)}`, webgl: false });
    await expect.poll(() => attr(page, 'data-section-thickened-edge')).not.toBeNull();
    const runs = await attr(page, 'data-section-thickened-edge');
    expect(runs.length).toBe(1);
    const [run] = runs;
    expect(run.lo).toBeCloseTo(lo, 3);
    expect(run.hi).toBeCloseTo(hi, 3);
    expect(run.loEdge && run.hiEdge, 'both ends are the perimeter edge').toBe(true);
    expect(run.top - run.edge, "1'-0\" deep at the edge").toBeCloseTo(1, 4);
    expect(run.top - run.field, '4" in the field').toBeCloseTo(4 / 12, 4);

    // No house under it: no -9' slab or footing reading. It reads off its own
    // slab (jb, 5 Dec 2026): the slab 0'-0", the plate its 8'-1 1/8" wall
    // height over it, and grade.
    const readings = await attr(page, 'data-section-readings');
    expect(readings.some(t => /^-[89]'/.test(t)), readings.join(' ')).toBe(false);
    expect(readings.slice().sort(), readings.join(' ')).toEqual(["+8'-1 1/8\"", "0'-0\"", 'GRADE'].sort());

    // The cut walls are inked all the way down to the slab: the band just
    // inside the outer face, from a little under 0'-0" to just over the slab.
    const fill = await page.evaluate(({ lo, top }) => {
      const c = document.getElementById('plan');
      const f = JSON.parse(c.getAttribute('data-section-frame'));
      const X = u => f.x0 + (u - f.uMin) * f.pxPerFt;
      const Y = e => f.y0 + (f.yTop - e) * f.pxPerFt;
      const ctx = c.getContext('2d');
      const dpr = c.width / c.clientWidth || 1;
      const x = Math.round(X(lo + 0.25) * dpr);
      const y0 = Math.round(Y(top + 1) * dpr), y1 = Math.round(Y(top + 0.1) * dpr);
      const col = ctx.getImageData(x, y0, 1, y1 - y0).data;
      const at = Math.round(Y(top + 4) * dpr);
      const ref = ctx.getImageData(x, at, 1, 1).data;
      let same = 0;
      for (let i = 0; i < col.length; i += 4) {
        if (Math.abs(col[i] - ref[0]) + Math.abs(col[i + 1] - ref[1]) + Math.abs(col[i + 2] - ref[2]) < 12) same += 1;
      }
      return { same, rows: col.length / 4 };
    }, { lo, top: run.top });
    expect(fill.rows).toBeGreaterThan(5);
    expect(fill.same / fill.rows, 'the wall at its foot looks like the wall higher up').toBeGreaterThan(0.9);
  });
}

test('the garage rides on its slab: its roof bears 8\'-1 1/8" over the slab, wherever grade is', async ({ page }) => {
  await h.openEditor(page, { drawing: saved, bucket: 'model-drawing', url: '/MODEL.html?view=cut%3AE1', webgl: false });
  const r = await page.evaluate(() => {
    const CV = window.DraftCutView;
    const env = cutEnv();
    const stack = CV.sectionLevelStack(env);
    const roof = env.roofs().find(x => x.garage);
    return { base: CV.roofBaseElev(roof, stack, env), slab: stack.foundation.grade + 10 / 12, plate: roof.plateHeightFt };
  });
  expect(r.base - r.slab, 'the plate is the wall height over the slab').toBeCloseTo(r.plate, 4);
});
