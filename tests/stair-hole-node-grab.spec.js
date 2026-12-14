// A PICKED STAIR HOLE'S NODES CATCH EVERY TIME (jb, 14 Dec 2026: "i have a
// real hard time (sometime works sometime doesnt) to click on the interior
// stair hole nodes can you make them easier to grab and light up to move").
//
// On jb's TIMBER the main floor well sits under the ENGD LVL BEAM with its
// FLUSH / DROPPED tags, beam ends and dims, and those were asked before the
// picked hole's grips: 46 of these 120 presses flipped a span or took
// nothing. The picked loop's grips are asked first now (model/16
// loopHandlePress), a corner reaches 11 px (model/01 ROOM_CORNER_REACH_PX),
// and the hover shows the move cursor and says CORNER.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const D = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-stair-headroom.draft'), 'utf8'));
const HOLE = D.surfaceOpenings.find(o => o.stairId && o.levelId === 3);
const pick = page => page.evaluate(id => { setSelection([{ type: 'hole', item: drawing.surfaceOpenings.find(o => o.id === id) }]); paint(); }, HOLE.id);

test('every corner of the picked main floor well catches the press, near and 8 px off, at three zooms', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: D, url: '/MODEL.html?left=1&right=1&level=3&view=floor', webgl: false });
  await page.keyboard.press('0');
  await page.waitForTimeout(300);
  const spans = await page.evaluate(() => JSON.stringify(drawing.beams));
  const misses = [];
  for (const scale of [null, 20, 40]) {
    if (scale) await page.evaluate(s => { view.cx = -30; view.cz = -3; view.scale = s; paint(); }, scale);
    const f = await h.planFrame(page);
    for (const [i, p] of HOLE.points.entries()) {
      for (const [dx, dy] of [[0, 0], [6, 6], [-6, -6], [9, 0], [0, -9]]) {
        await pick(page);
        const [x, y] = f.at(p.x, p.z);
        await page.mouse.move(x + dx, y + dy);
        const cursor = await page.evaluate(() => getComputedStyle(canvas).cursor);
        await page.mouse.down();
        const md = await page.evaluate(() => (moveDrag ? `${moveDrag.kind}/${moveDrag.loopKind}/${moveDrag.index}` : 'none'));
        await page.mouse.up();
        // The NEAREST corner takes it (two corners of the jog sit 10" apart).
        const near = HOLE.points.map((q, k) => { const [qx, qy] = f.at(q.x, q.z); return [Math.hypot(qx - x - dx, qy - y - dy), k]; })
          .sort((a, b) => a[0] - b[0])[0][1];
        if (md !== `roomcorner/hole/${near}` || cursor !== 'move') misses.push(`${scale}:${i}:${dx},${dy} ${md} ${cursor}`);
      }
    }
  }
  expect(misses).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(drawing.beams)), 'no beam span flipped').toBe(spans);
});

test('the corner under the hand says CORNER, and a drag moves it', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openEditor(page, { drawing: D, url: '/MODEL.html?left=1&right=1&level=3&view=floor', webgl: false });
  await page.evaluate(() => { view.cx = -28; view.cz = -3; view.scale = 40; paint(); });
  await pick(page);
  const f = await h.planFrame(page);
  const p = HOLE.points[6];
  const [x, y] = f.at(p.x, p.z);
  await page.mouse.move(x + 7, y + 7);
  await expect(page.locator('#hover-name')).toContainText('CORNER');
  await page.mouse.down();
  await page.mouse.move(x + 20, y + 30, { steps: 5 });
  await page.mouse.move(x + 40, y + 40, { steps: 5 });
  await page.mouse.up();
  const after = await page.evaluate(id => drawing.surfaceOpenings.find(o => o.id === id).points, HOLE.id);
  expect(Math.hypot(after[6].x - p.x, after[6].z - p.z)).toBeGreaterThan(0.3);
});
