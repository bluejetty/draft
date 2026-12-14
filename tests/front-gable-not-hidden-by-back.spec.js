// THE MAIN FRONT GABLE IS DRAWN, NOT HIDDEN BY THE BACK ONE (jb, 14 Dec 2026).
//
// jb's TIMBERHOUSE (proto/repro-jb-timber-front-gable.draft), E1, "turned
// the gable on and this happened". cut-view.js gableInfills asked whether
// some wall's top reached the rake at each station, with no thought for how
// far back that wall stood. The back wall (wall-28, 41 ft behind, its own
// gable in SHAKE) reached the rake, so the main front gable over the bay
// roof was "covered" and never drawn: what showed there was the BACK wall's
// shake. A wall now covers a gable only near its own wall line (in front,
// or back by no more than half the roof's depth), and the gable wears the
// finish of the wall in its own plane that it runs on from (wall-30's SHAKE
// gable), so the picture he knows stays the same.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const FILE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-front-gable.draft');
const wall = (saved, id) => saved.walls.find(w => w.id === id);

async function e1(page, mod) {
  const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  mod(saved);
  await page.setViewportSize({ width: 1366, height: 900 });
  await h.openEditor(page, { drawing: saved, url: '/MODEL.html?level=7&view=cut%3AE1&left=1' });
  await page.keyboard.press('0');
  await page.waitForTimeout(500);
  // The drawing only: the strip's words at the top change from file to file.
  return page.screenshot({ clip: { x: 260, y: 120, width: 860, height: 700 } });
}

test('E1: the back wall\'s gable finish no longer shows over the bay, the front wall\'s does', async ({ page }) => {
  const base = await e1(page, () => {});
  const back = await e1(page, s => { wall(s, 'wall-28').gableFinish = 'stucco'; });
  expect(back.equals(base), 'the back wall 41 ft behind changes nothing on E1').toBe(true);
  const own = await e1(page, s => { wall(s, 'wall-30').gableFinish = 'stucco'; });
  expect(own.equals(base), 'the front wall\'s own gable finish runs on over the bay').toBe(false);
});
