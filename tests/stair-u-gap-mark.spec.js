// THE U GAP MARK ONLY BETWEEN SIDE-BY-SIDE FLIGHTS (jb, 11 Dec 2026): "what
// is that short purple line about center of the stairs but on top" -- on
// TIMBER's 2ND FL U, whose flights stand 8 ft apart with a middle flight
// between, the mark for the rail/wall between the flights floated alone.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timberhouse-5dec.draft'), 'utf8'));
const gapOf = page => page.evaluate(() => {
  const SG = window.DraftStairGeometry;
  const st = drawing.stairs.find(s => s.id === 2);
  return SG.stairPlanParts(st, SG.stairCurrentLayout(st, stairLevels())).gap;
});

test('a U with a middle flight draws no gap mark', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: JB(), url: '/MODEL.html?left=0&right=0&level=5', webgl: false });
  expect(await gapOf(page)).toBeNull();
});

test('a U with its flights side by side keeps the mark', async ({ page }) => {
  const file = JB();
  const st = file.stairs.find(s => s.id === 2);
  st.midRisers = 0; st.uGapIn = 4.5; delete st.flightShift; delete st.flightWidthIn; delete st.legWiden;
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: file, url: '/MODEL.html?left=0&right=0&level=5', webgl: false });
  const gap = await gapOf(page);
  expect(gap).toBeTruthy();
  expect(Math.hypot(gap[1].x - gap[0].x, gap[1].z - gap[0].z)).toBeGreaterThan(0.5);
});
