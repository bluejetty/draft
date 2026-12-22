// SECTION AND ELEVATION WORDS GROW WITH THE DRAWING, NOT FASTER (jb, 22 Dec
// 2026: "can we lock scale of the dimension text / dimension and anything else
// in the sections / elevations so when i zoom in and out it won't effect the
// sizes"). His S2: zoomed in, the dimension figures and the stair notes came
// up two and three times bigger against the drawing than zoomed out -- the
// view's note size followed the zoom (pxPerFt) AND was multiplied by the
// TEXT LOCKED ink, which follows the zoom too, so every word grew as the
// square of it. Now a word is a fixed size against the building at any
// zoom: its size over the view's px a foot does not change.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const REPRO = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-modbilevel-roof-hood.draft'), 'utf8'));
const URL = '/MODEL.html?theme=rough&mode=day&pane=previews&right=1&level=7&lpane=drafting&left=1&view=cut%3AE2';
const MARKS = [
  { id: 'd3', cut: 'E2', kind: 'dim', a: { u: 28, e: 0 }, b: { u: 28, e: 1 }, la: { u: 30, e: 0 }, lb: { u: 30, e: 1 } },
  { id: 'n1', cut: 'E2', kind: 'note', at: { u: 10, e: 4 }, text: 'PLAIN WORDS' },
];

async function openE2(page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await h.openModel(page, { webgl: false });
  const saved = JSON.parse(JSON.stringify(REPRO));
  saved.elevationMarks = MARKS;
  await page.evaluate(async ({ bucket, saved }) => {
    const f = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(f, bucket);
  }, { bucket: h.STORAGE_BUCKET, saved });
  await page.goto(URL);
  await expect(page.locator('#readout')).toContainText('walls', { timeout: 10000 });
}
// Each string's font px over the view's px a foot.
const perFoot = page => page.evaluate(() => {
  const out = {};
  const was = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (t, ...rest) {
    const m = /([\d.]+)px/.exec(String(this.font));
    if (m) out[String(t)] = Number(m[1]);
    return was.call(this, t, ...rest);
  };
  try { paint(); } finally { CanvasRenderingContext2D.prototype.fillText = was; }
  const px = window.__elevFrame.pxPerFt;
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v / px]));
});
async function zoom(page, steps) {
  const box = await page.locator('#plan').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < Math.abs(steps); i += 1) {
    await page.mouse.wheel(0, steps < 0 ? -120 : 120);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(150);
}

test('E2: a dimension figure and a note keep their size against the building at any zoom', async ({ page }) => {
  await openE2(page);
  const near = (a, b) => Math.abs(a / b - 1) < 0.03;
  const out = await perFoot(page);
  const pxOut = await page.evaluate(() => window.__elevFrame.pxPerFt);
  await zoom(page, -6);
  const inn = await perFoot(page);
  const pxIn = await page.evaluate(() => window.__elevFrame.pxPerFt);
  expect(pxIn / pxOut).toBeGreaterThan(1.8);
  for (const word of ['1\'-0"', 'PLAIN WORDS']) {
    expect(out[word], word).toBeGreaterThan(0);
    expect(near(inn[word], out[word]), `${word}: ${inn[word]} vs ${out[word]}`).toBe(true);
  }
});
