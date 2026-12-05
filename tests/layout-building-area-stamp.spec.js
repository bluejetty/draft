// THE BUILDING AREAS ITEM ON CONSTRUCTION LAYOUT (jb, 5 Dec 2026: "can we
// add a BUILDING AREA TAG to the construction plan too so i can place the
// floor area info on the page wherever i want ... like the real estate
// plan"). + ADD VIEWPORT offers BUILDING AREAS when the drawing has a BUILDING
// AREA TAG; placed, it prints that tag's rows in a window of its own, and the
// plans on THAT sheet leave the tag out (jb chose "hide it only once one is
// added"). Other sheets keep it in the plan.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const BUCKET = 'model-drawing';
const PW = 17;
const PH = 11;
const FIT_MARGIN = 60;
const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
HOUSE.roomTags = [
  { id: 1, at: { x: -20, z: -10 }, levelId: 3, view: 'plan', name: 'KITCHEN', areaSqFt: 0, stamped: true },
  { id: 2, at: { x: -30, z: -10 }, levelId: 3, view: 'plan', name: 'BUILDING AREAS', areaSqFt: 0, stamped: true,
    stamp: { arrange: 'l', rows: [
      { label: '2ND FL', src: 'typed', text: '800' },
      { label: 'MAIN FL', src: 'floor', levelId: 3 },
      { label: 'TOTAL AREA', src: 'total' },
    ] } },
];
HOUSE.nextRoomTagId = 3;

function drawing(viewports = []) {
  return { ...HOUSE, layout: { paperKey: 'arch-b', orientation: 'landscape', auto: false,
    nextViewportId: viewports.length + 1, viewports } };
}

async function openLayout(page, saved) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('draft-test-storage-cleared')) return;
    sessionStorage.setItem('draft-test-storage-cleared', '1');
    indexedDB.deleteDatabase('pdf-img-mgr-shared');
    localStorage.clear();
  });
  await page.goto('/LAYOUT.html');
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
  await page.evaluate(async ({ bucket, saved }) => {
    const file = new File([JSON.stringify(saved)], 'model-drawing.json', { type: 'application/json' });
    await window.SharedFileStore.saveSharedFile(file, bucket);
  }, { bucket: BUCKET, saved });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.layoutReady === '1');
}

const storedLayout = page => page.evaluate(async bucket => {
  const file = await window.SharedFileStore.loadSharedFile(bucket);
  return JSON.parse(await file.text()).layout;
}, BUCKET);

async function withLayoutSave(page, action) {
  const seq = await page.evaluate(() => Number(document.body.dataset.layoutSaveSeq || 0));
  await action();
  await page.waitForFunction(prev => Number(document.body.dataset.layoutSaveSeq || 0) > prev, seq);
}

async function sheetToClient(page, xIn, yIn) {
  const box = await page.locator('[data-layout-canvas]').boundingBox();
  const zoom = Math.min((box.width - FIT_MARGIN * 2) / PW, (box.height - FIT_MARGIN * 2) / PH);
  const panX = (box.width - PW * zoom) / 2, panY = (box.height - PH * zoom) / 2;
  return { x: box.x + panX + xIn * zoom, y: box.y + panY + yIn * zoom };
}

// Each room tag the painters draw on the next repaint: plain tags by name,
// a BUILDING AREA TAG in a plan as 'PLAN STAMP', the sheet's item as 'ITEM'.
const tagPaints = page => page.evaluate(() => new Promise(resolve => {
  const R = window.DraftRender2D;
  const seen = [];
  window.DraftRender2D = Object.freeze({
    ...R,
    drawRoomTag2D(ctx, toS, tag, options, env) {
      seen.push(!tag.stamp ? tag.name : tag.at.x === 0 && tag.at.z === 0 ? 'ITEM' : 'PLAN STAMP');
      return R.drawRoomTag2D(ctx, toS, tag, options, env);
    },
  });
  const cv = document.querySelector('[data-layout-canvas]');
  const box = cv.getBoundingClientRect();
  cv.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, bubbles: true, cancelable: true }));
  setTimeout(() => { window.DraftRender2D = R; resolve(seen); }, 600);
}));

const PLAN = { id: 1, kind: 'plan', levelId: 3, view: 'plan', pif: 0.25, xIn: 7, yIn: 5, sheet: 1 };

test('a plan sheet with no BUILDING AREAS item still prints the tag in its plan', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await openLayout(page, drawing([PLAN]));
  const seen = await tagPaints(page);
  expect(seen).toContain('KITCHEN');
  expect(seen).toContain('PLAN STAMP');
  expect(errors).toEqual([]);
});

test('+ ADD VIEWPORT > BUILDING AREAS: placed where clicked, the tag\'s rows in it, and the plan leaves its copy out', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await openLayout(page, drawing([PLAN]));
  await page.click('[data-layout-add-viewport]');
  await expect(page.locator('[data-add-pick="areatag"]')).toBeVisible();
  await page.click('[data-add-pick="areatag"]');
  const at = await sheetToClient(page, 13, 8);
  await withLayoutSave(page, () => page.mouse.click(at.x, at.y));
  const layout = await storedLayout(page);
  const item = layout.viewports.find(v => v.kind === 'areatag');
  expect(item, 'a BUILDING AREAS item in the saved layout').toBeTruthy();
  expect(item.xIn).toBeCloseTo(13, 1);
  expect(item.yIn).toBeCloseTo(8, 1);
  expect(item.frameW).toBeGreaterThan(0.3);
  expect(item.frameH).toBeGreaterThan(0.3);
  const seen = await tagPaints(page);
  const drawn = await page.evaluate(id => window.__layoutStamps[id], item.id);
  expect(drawn.tagId).toBe(2);
  expect(drawn.cells[0]).toBe('2ND FL 800 SQ FT');
  const main = Number(drawn.cells[1].replace(/[^\d]/g, ''));
  expect(main).toBeGreaterThan(0);
  expect(drawn.cells[2]).toBe(`TOTAL AREA ${(main + 800).toLocaleString('en-US')} SQ FT`);
  // At the size + ADD gave it, the tag prints at its own lettering.
  expect(drawn.ink).toBeCloseTo(1, 1);
  // The plan's own copy is gone from this sheet; the room tags stay.
  expect(seen).toContain('ITEM');
  expect(seen).toContain('KITCHEN');
  expect(seen).not.toContain('PLAN STAMP');
  expect(errors).toEqual([]);
});

test('the item on one sheet leaves the plans on other sheets alone; no tag, nothing to add', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const other = { ...PLAN, id: 2, sheet: 2 };
  const item = { id: 3, kind: 'areatag', pif: 1, xIn: 14, yIn: 8, sheet: 2, frameW: 1.4, frameH: 0.9 };
  await openLayout(page, { ...drawing([PLAN, other, item]), layout: { ...drawing([PLAN, other, item]).layout,
    sheets: [{ title: '' }, { title: '' }] } });
  const layout = await storedLayout(page);
  expect(layout.viewports.find(v => v.kind === 'areatag')).toMatchObject({ frameW: 1.4, frameH: 0.9 });
  const seen = await tagPaints(page);
  // Sheet 1 is on screen: its plan still carries the tag.
  expect(seen).toContain('PLAN STAMP');
  expect(seen).not.toContain('ITEM');
  expect(errors).toEqual([]);

  const bare = drawing([PLAN]);
  bare.roomTags = bare.roomTags.filter(t => !t.stamp);
  await openLayout(page, bare);
  await page.click('[data-layout-add-viewport]');
  await expect(page.locator('[data-add-pick="view3d"]')).toBeVisible();
  await expect(page.locator('[data-add-pick="areatag"]')).toHaveCount(0);
});
