// THE CUSTOMER SETS THE TITLES LEFT / CENTER / RIGHT (jb, 7 Dec 2026: "can
// change justification of the title "FRONT 3D VIEW" left center right",
// "also can make this for the 2D plans titles too").
//
// viewer/realestate.js CHANGE SHEET: 3D VIEW > TITLE for the picked 3D view,
// PLAN TITLES for every 2D plan on the page; viewer/realestate-sheet.js
// moves the caption in the recorded strokes.
const { test, expect } = require('@playwright/test');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timberhouse-5dec.draft');
const SHOTS = process.env.RPLAN_SHOTS || '';

async function openPlan(p) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.setViewportSize({ width: 1400, height: 860 });
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.evaluate(() => { delete document.body.dataset.loaded; });
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => document.body.dataset.loaded);
  await p.locator('#rplan-thumb, #rplan-open-btn').filter({ visible: true }).first().click();
  await p.waitForSelector('body[data-rplan="open"]', { timeout: 120000 });
  await p.waitForFunction(() => Number(document.body.dataset.rplanDrawn || 0) > 0);
  return errors;
}
const choices = p => p.evaluate(() => window.DraftViewerRealEstate.choices());
const partsOf = (p, kind) => p.evaluate(k => window.DraftViewerRealEstate.pages()[0].parts.items.filter(it => it.kind === k), kind);
async function at(p, xIn, yIn) {
  const r = await p.locator('#rplan-paper').boundingBox();
  const pg = await p.evaluate(() => { const pg = window.DraftViewerRealEstate.pages()[0]; return { w: pg.w, h: pg.h }; });
  return { x: r.x + xIn / pg.w * r.width, y: r.y + yIn / pg.h * r.height };
}
// Dark (ink) pixels in a paper-inch box of the sheet.
const inkIn = (p, b) => p.evaluate(b => {
  const c = document.getElementById('rplan-canvas');
  const pg = window.DraftViewerRealEstate.pages()[0];
  const x = Math.round(b.x / pg.w * c.width), y = Math.round(b.y / pg.h * c.height);
  const w = Math.max(1, Math.round(b.w / pg.w * c.width)), h = Math.max(1, Math.round(b.h / pg.h * c.height));
  const d = c.getContext('2d').getImageData(x, y, w, h).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] < 140 && d[i + 1] < 140 && d[i + 2] < 140) n += 1;
  return n;
}, b);
const settled = async p => {
  const n = await p.evaluate(() => Number(document.body.dataset.rplanDrawn || 0));
  await p.waitForFunction(was => Number(document.body.dataset.rplanDrawn || 0) > was, n, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(300);
};
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name) }); };

test('3D view title and 2D plans: title LEFT / CENTER / RIGHT, plan box move / size / border, kept in the choices', async ({ page: p }) => {
  test.setTimeout(240000);
  const errors = await openPlan(p);
  await p.locator('#rplan-edit').click();
  await settled(p);
  await shot(p, '0-as-it-came.png');

  // THE 3D VIEW'S TITLE: chips rest until the view is picked; LEFT is lit.
  await expect(p.locator('#rplan-3d-title button').first()).toBeDisabled();
  const [v] = await partsOf(p, 'view3d');
  expect(v).toBeTruthy();
  const mid = await at(p, v.x + v.w / 2, v.y + v.h / 2);
  await p.mouse.click(mid.x, mid.y);
  await expect(p.locator('#rplan-3d-title [data-rp-title="left"]')).toHaveClass(/lit/);
  // The title strip under the picture, in thirds.
  const strip = { y: v.y + v.h - 16 / 96, h: 14 / 96 };
  const thirds = async () => Promise.all([0, 1, 2].map(i => inkIn(p, { x: v.x + v.w * i / 3, y: strip.y, w: v.w / 3, h: strip.h })));
  const left = await thirds();
  expect(left[0]).toBeGreaterThan(left[2]);

  await p.locator('#rplan-3d-title [data-rp-title="right"]').click();
  await settled(p);
  await expect(p.locator('#rplan-3d-title [data-rp-title="right"]')).toHaveClass(/lit/);
  expect((await choices(p)).items[v.id].titleAlign).toBe('right');
  await shot(p, '1-3d-title-right.png');
  const right = await thirds();
  expect(right[2]).toBeGreaterThan(right[0]);

  await p.locator('#rplan-3d-title [data-rp-title="center"]').click();
  await settled(p);
  expect((await choices(p)).items[v.id].titleAlign).toBe('center');
  const centre = await thirds();
  expect(centre[1]).toBeGreaterThan(centre[0]);
  expect(centre[1]).toBeGreaterThan(centre[2]);

  // THE 2D PLAN TITLES: every plan on the page at once.
  const plans = await partsOf(p, 'plan');
  expect(plans.length).toBeGreaterThan(0);
  await expect(p.locator('#rplan-plan-title [data-rp-plan-title="left"]')).toHaveClass(/lit/);
  await p.locator('#rplan-plan-title [data-rp-plan-title="right"]').click();
  await settled(p);
  await expect(p.locator('#rplan-plan-title [data-rp-plan-title="right"]')).toHaveClass(/lit/);
  const c = await choices(p);
  plans.forEach(pl => expect(c.items[pl.id].titleAlign).toBe('right'));
  // The caption's strokes now sit at the plan's right edge, right-aligned.
  const moved = await p.evaluate(() => {
    const R = window.DraftViewerRealEstate, S = window.DraftViewerSheet;
    const lay = S.layout(R.pages()[0], R.choices(), 0);
    return lay.items.filter(it => it.kind === 'plan').map(it => S.titleAlignOf(it));
  });
  moved.forEach(a => expect(a).toBe('right'));
  await shot(p, '2-plan-titles-right.png');

  // A file's choices are checked: an unknown word is dropped.
  const clean = await p.evaluate(() => window.DraftViewerSheet.cleanChoices({ items: { a: { titleAlign: 'right' }, b: { titleAlign: 'sideways' } } }));
  expect(clean.items.a.titleAlign).toBe('right');
  expect(clean.items.b).toBeUndefined();

  // A 2D PLAN IN ITS OWN BOX: tap picks it, a drag moves it, a corner
  // sizes the box (the plan stays to scale), BORDER and TITLE for it alone.
  const pl = plans[plans.length - 1];
  const inPlan = await at(p, pl.x + pl.w / 2, pl.y + pl.h / 2);
  await p.mouse.move(inPlan.x, inPlan.y);
  await p.mouse.down();
  await p.mouse.move(inPlan.x + 20, inPlan.y - 15, { steps: 5 });
  await p.mouse.up();
  await settled(p);
  let mine = (await choices(p)).items[pl.id];
  expect(mine.x).toBeGreaterThan(pl.x);
  expect(mine.y).toBeLessThan(pl.y);
  const se = await at(p, mine.x + pl.w, mine.y + pl.h);
  await p.mouse.move(se.x, se.y);
  await p.mouse.down();
  await p.mouse.move(se.x - 40, se.y - 30, { steps: 5 });
  await p.mouse.up();
  await settled(p);
  mine = (await choices(p)).items[pl.id];
  expect(mine.w).toBeLessThan(pl.w);
  expect(mine.h).toBeLessThan(pl.h);
  await p.locator('#rplan-plan-outline [data-rp-plan-outline="round"]').click();
  await p.locator('#rplan-plan-title [data-rp-plan-title="center"]').click();
  await settled(p);
  await shot(p, '3-plan-moved-sized-rounded.png');
  const c2 = await choices(p);
  expect(c2.items[pl.id].outline).toBe('round');
  expect(c2.items[pl.id].titleAlign).toBe('center');
  // The other plans kept theirs.
  plans.filter(o => o.id !== pl.id).forEach(o => {
    expect(c2.items[o.id].titleAlign).toBe('right');
    expect(c2.items[o.id].outline).toBeUndefined();
  });
  // The border is ink round the box: its right edge is dark (picked off).
  const pgW = await p.evaluate(() => window.DraftViewerRealEstate.pages()[0].w);
  const empty = await at(p, pgW - 0.25, 0.25);
  await p.mouse.click(empty.x, empty.y);
  await settled(p);
  await shot(p, '4-plan-box-done.png');
  expect(await inkIn(p, { x: mine.x + mine.w - 3 / 96, y: mine.y + mine.h * 0.3, w: 3 / 96, h: mine.h * 0.4 })).toBeGreaterThan(10);

  // START OVER puts them back.
  await p.locator('#rplan-start-over').click();
  await settled(p);
  await expect(p.locator('#rplan-plan-title [data-rp-plan-title="left"]')).toHaveClass(/lit/);
  expect(errors).toEqual([]);
});
