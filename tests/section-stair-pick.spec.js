// PICK A STAIR ON A SECTION (jb, 13 Dec 2026: "can we select the stairs in
// the elevation/sections and then press the OBJ PROP and change stuff").
//
// - SELECT on a flight or landing drawn on a section holds that stair, as a
//   click on the plan does: OBJ / PROP shows the stair panel and the held
//   stair is tinted on the section.
// - A change in that panel redraws the section.
// - A press on empty paper lets it go.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const JB = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'proto', 'repro-jb-timber-s2-stair-heads.draft'), 'utf8'));
const SHOTS = process.env.SECTION_STAIR_PICK_SHOTS;
const attr = (page, k) => page.evaluate(key => JSON.parse(document.querySelector('#plan').getAttribute(`data-section-${key}`) || 'null'), k);

async function s2(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await h.openEditor(page, { drawing: JB(), url: '/MODEL.html?left=0&right=0&level=3&view=cut:2', webgl: false });
  await page.waitForTimeout(300);
  return errors;
}
async function clickPlate(page, plate) {
  const box = await page.locator('#plan').boundingBox();
  await page.mouse.click(box.x + plate.x + plate.w / 2, box.y + plate.y + plate.h / 2);
}

test('S2: SELECT on a stair holds it, OBJ / PROP shows the stair panel, changes redraw the section', async ({ page }) => {
  const errors = await s2(page);
  const plates = await attr(page, 'stair-plates');
  expect(plates.length).toBeGreaterThan(1);
  expect(await attr(page, 'stair-picked')).toBe(0);
  // The 2ND FL stair's sliced landing: pick it.
  const drawing = JB();
  const upper = drawing.stairs.find(st => Number(st.levelId) === 5);
  const plate = plates.find(p => p.id === String(upper.id));
  expect(plate).toBeTruthy();
  await clickPlate(page, plate);
  const win = page.locator('#objprop');
  await expect(win).toHaveAttribute('data-objprop-kind', 'stair');
  expect(await attr(page, 'stair-picked')).toBeGreaterThan(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/1-stair-picked-on-S2.png` });

  // RAIL NONE in OBJ / PROP: that stair's rails go off the section.
  const railsOf = async () => (await attr(page, 'flight-rails')).filter(r => r.level === 5).length;
  expect(await railsOf()).toBeGreaterThan(0);
  await win.locator('[data-prop-row="rail"] [data-prop-value="none"]').click();
  await expect.poll(railsOf).toBe(0);
  // Still held after the redraw.
  expect(await attr(page, 'stair-picked')).toBeGreaterThan(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-rail-none-redrawn.png` });

  // A press on empty paper (top left, above the house) lets it go.
  const box = await page.locator('#plan').boundingBox();
  const all = await attr(page, 'stair-plates');
  const top = Math.min(...all.map(p => p.y));
  await page.mouse.click(box.x + box.width / 2, box.y + Math.max(60, top - 400));
  await expect.poll(() => attr(page, 'stair-picked')).toBe(0);
  expect(errors).toEqual([]);
});
