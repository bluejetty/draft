// THE REAL ESTATE SHEET'S LETTERING AT PRINT SIZE (jb, 5 Dec 2026: "when i
// zoom in and out on real estate the tags are rescaling, can you lock them at
// print size"). Room tags, a BUILDING AREA TAG, fixture words, stair UP/DN,
// the viewport captions and the FLOOR AREAS box held a screen pixel size, so
// zooming the sheet grew the plan under them and not the words. Each is now
// lettered at its print size times the sheet's zoom: twice the zoom, twice
// the letters, the same share of the plan.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
HOUSE.roomTags = [
  { id: 1, at: { x: -20, z: -10 }, levelId: 3, view: 'plan', name: 'KITCHEN', size: '12X10', areaSqFt: 0, stamped: true },
  { id: 2, at: { x: -30, z: -10 }, levelId: 3, view: 'plan', name: 'BUILDING AREAS', areaSqFt: 0, stamped: true,
    stamp: { arrange: 'column', rows: [{ label: 'MAIN FL', src: 'floor', levelId: 3 }, { label: 'TOTAL AREA', src: 'total' }] } },
];
HOUSE.nextRoomTagId = 3;
// A FRIDGE and a FULL HT cabinet on MAIN FL's front wall (jb, 5 Dec 2026:
// "the FULL HEIGHT mark and i think REF mark change with the zoom").
HOUSE.fixtures = [
  { id: 'fx1', wallId: 'wall-14', levelId: 3, view: 'plan', kind: 'fridge', layer: 'A-FIXT', offset: 10, width: 3, depth: 2.5, side: 1 },
  { id: 'fx2', wallId: 'wall-14', levelId: 3, view: 'plan', kind: 'tallcab', layer: 'A-FIXT', offset: 14, width: 2, depth: 2, side: 1 },
];
HOUSE.realEstatePlan = { v: 2, paper: 'letter-land', nextId: 9, items: [
  { id: 'plan-3', kind: 'plan', levelId: 3, pif: 0.125, label: 'MAIN FL', on: true, x: 0.5, y: 0.5, w: 7, h: 5, look: { x: -20, z: -10 } },
  { id: 'areas', kind: 'areas', label: 'FLOOR AREAS', on: true, x: 7.7, y: 0.5, w: 2.8, h: 2 },
  // The BUILDING AREA TAG prints as the sheet's own item now (jb, 5 Dec
  // 2026), not in the plan window.
  { id: 'stamp', kind: 'areatag', label: 'BUILDING AREAS', on: true, x: 7.7, y: 3, w: 1.2, h: 1 },
] };

async function openSheet(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/viewer/**', route => route.fulfill({ status: 404, body: 'not here' }));
  await h.suppressEntryCoach(page);
  await page.setViewportSize({ width: 1360, height: 820 });
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => !!window.SharedFileStore, null, { timeout: 15000 });
  await page.evaluate(async ({ bucket, saved }) => {
    localStorage.removeItem('draft-realestate-3d');
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: h.STORAGE_BUCKET, saved: HOUSE });
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => typeof window.__rpSheet === 'function' && window.__rpSheet().geom);
  return errors;
}

// Every word the sheet's canvas letters on the next paint, with its px size.
const lettering = page => page.evaluate(() => new Promise(resolve => {
  const cv = document.getElementById('sheet');
  const proto = CanvasRenderingContext2D.prototype;
  const was = proto.fillText;
  const seen = {};
  proto.fillText = function (text, ...rest) {
    if (this.canvas === cv) {
      const px = Number((/(\d+(?:\.\d+)?)px/.exec(this.font) || [])[1]);
      const t = String(text).trim();
      if (t && !(t in seen)) seen[t] = px;
    }
    return was.call(this, text, ...rest);
  };
  window.dispatchEvent(new Event('resize'));
  setTimeout(() => { proto.fillText = was; resolve({ seen, k: window.__rpSheet().geom.k }); }, 400);
}));

test('zooming the sheet grows every word with the paper: room tags, the area tag, captions, the FLOOR AREAS box', async ({ page }) => {
  const errors = await openSheet(page);
  await page.waitForTimeout(500);
  const a = await lettering(page);
  const box = await page.locator('#sheet').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 8; i += 1) await page.mouse.wheel(0, -100);
  await page.waitForTimeout(300);
  const b = await lettering(page);
  const zoom = b.k / a.k;
  expect(zoom).toBeGreaterThan(1.5);
  const words = ['KITCHEN', 'MAIN FL', 'TOTAL AREA', 'TOTAL HOUSE', 'MAIN FL  ·  1/8" = 1\'-0"', 'REF', 'FULL HT.', 'UP'];
  words.forEach(w => {
    expect(a.seen[w], `${w} drawn`).toBeGreaterThan(0);
    expect(b.seen[w] / a.seen[w], `${w} zooms with the sheet`).toBeCloseTo(zoom, 1);
  });
  expect(errors).toEqual([]);
  if (process.env.RP_SHOT) {
    await page.locator('#sheet').screenshot({ path: process.env.RP_SHOT + '-in.png' });
    for (let i = 0; i < 8; i += 1) await page.mouse.wheel(0, 100);
    await page.waitForTimeout(300);
    await page.locator('#sheet').screenshot({ path: process.env.RP_SHOT + '-out.png' });
  }
});
