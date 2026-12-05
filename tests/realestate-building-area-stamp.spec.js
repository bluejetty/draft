// THE REAL ESTATE SHEET'S OWN BUILDING AREAS STAMP (jb, 5 Dec 2026: "on the
// real estate plan can it place a BUILDING AREA stamp that is a copy from the
// MAIN FLOOR stamp (takes all the info from the one i use within the plan ...
// and don't show the Building areas on the real estate plans in the
// viewports, we'll just use the 'special' Building area tag"). The plan
// windows leave every BUILDING AREA TAG out; an item of its own prints the
// plan's tag -- its rows, figures and ARRANGE -- read off the drawing.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const house = items => {
  const d = JSON.parse(fs.readFileSync(
    path.join(__dirname, '..', 'proto', 'repro-timberhouse-jog-fascia.draft'), 'utf8'));
  d.roomTags = [
    { id: 1, at: { x: -20, z: -10 }, levelId: 3, view: 'plan', name: 'KITCHEN', size: '12X10', areaSqFt: 0, stamped: true },
    // One on 2ND FL that is not the one copied, and the MAIN FL one that is.
    { id: 2, at: { x: -30, z: -10 }, levelId: 5, view: 'plan', name: 'BUILDING AREAS', areaSqFt: 0, stamped: true,
      stamp: { arrange: 'row', rows: [{ label: 'UPPER ONE', src: 'typed', text: '1' }] } },
    { id: 3, at: { x: -30, z: -10 }, levelId: 3, view: 'plan', name: 'BUILDING AREAS', areaSqFt: 0, stamped: true,
      outline: true,
      stamp: { arrange: 'l', rows: [
        { label: '2ND FL', src: 'typed', text: '800' },
        { label: 'MAIN FL', src: 'floor', levelId: 3 },
        { label: 'TOTAL AREA', src: 'total' },
      ] } },
  ];
  d.nextRoomTagId = 4;
  d.realEstatePlan = { v: 2, paper: 'letter-land', nextId: 9, items };
  return d;
};
const PLAN = { id: 'plan-3', kind: 'plan', levelId: 3, pif: 0.125, label: 'MAIN FL', on: true, x: 0.5, y: 0.5, w: 7, h: 5, look: { x: -25, z: -10 } };

async function openSheet(page, saved) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/viewer/**', route => route.fulfill({ status: 404, body: 'not here' }));
  await h.suppressEntryCoach(page);
  await page.setViewportSize({ width: 1360, height: 820 });
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => !!window.SharedFileStore, null, { timeout: 15000 });
  await page.evaluate(async ({ bucket, file }) => {
    localStorage.removeItem('draft-realestate-3d');
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(file)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: h.STORAGE_BUCKET, file: saved });
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => typeof window.__rpSheet === 'function' && window.__rpSheet().geom);
  await page.waitForTimeout(300);
  return errors;
}

// Every word the sheet letters on the next paint.
const lettering = page => page.evaluate(() => new Promise(resolve => {
  const cv = document.getElementById('sheet');
  const proto = CanvasRenderingContext2D.prototype;
  const was = proto.fillText;
  const seen = new Set();
  proto.fillText = function (text, ...rest) {
    if (this.canvas === cv) seen.add(String(text).trim());
    return was.call(this, text, ...rest);
  };
  window.dispatchEvent(new Event('resize'));
  setTimeout(() => { proto.fillText = was; resolve([...seen]); }, 400);
}));

test('the plan windows leave the BUILDING AREA TAG out, its room tags stay', async ({ page }) => {
  const errors = await openSheet(page, house([PLAN]));
  const words = await lettering(page);
  expect(words).toContain('KITCHEN');
  expect(words).not.toContain('TOTAL AREA');
  expect(words).not.toContain('2ND FL');
  expect(errors).toEqual([]);
});

test('+ ADD BUILDING AREAS prints the MAIN FL tag\'s rows at the size the plan prints them', async ({ page }) => {
  const errors = await openSheet(page, house([PLAN]));
  await page.locator('#rp-add').click();
  await page.locator('#rp-menu [data-menu-item="add-areatag"]').click();
  const s = await page.evaluate(() => window.__rpSheet());
  const item = s.items[s.items.length - 1];
  expect(item).toMatchObject({ kind: 'areatag', label: 'BUILDING AREAS' });
  await lettering(page);
  const drawn = await page.evaluate(() => window.__rpStamp);
  expect(drawn.tagId).toBe(3);
  // The rows the plan's tag carries, in its order, the TOTAL added up.
  expect(drawn.cells[0]).toBe('2ND FL 800 SQ FT');
  expect(drawn.cells[1]).toMatch(/^MAIN FL [\d,]+ SQ FT$/);
  const main = Number(drawn.cells[1].replace(/[^\d]/g, ''));
  expect(drawn.cells[2]).toBe(`TOTAL AREA ${(main + 800).toLocaleString('en-US')} SQ FT`);
  // A box the size + ADD made it prints the tag at its own lettering: the
  // sheet's zoom, as every other word on it.
  expect(drawn.ink).toBeCloseTo(s.geom.k / 96, 2);
  const words = await lettering(page);
  expect(words).toContain('TOTAL AREA');
  expect(errors).toEqual([]);
});

test('a saved stamp item keeps its tag, and prints the rows the drawing holds when opened', async ({ page }) => {
  const item = { id: 'st', kind: 'areatag', label: 'BUILDING AREAS', on: true, x: 7.8, y: 0.5, w: 2.4, h: 1.6, tagId: '2' };
  const saved = house([PLAN, item]);
  saved.roomTags[1].stamp.rows[0].text = '1234';
  const errors = await openSheet(page, saved);
  const s = await page.evaluate(() => window.__rpSheet());
  expect(s.items.find(it => it.id === 'st').tagId).toBe('2');
  await lettering(page);
  const drawn = await page.evaluate(() => window.__rpStamp);
  expect(drawn.tagId).toBe(2);
  expect(drawn.cells).toEqual(['UPPER ONE 1,234 SQ FT']);
  expect(errors).toEqual([]);
});

test('no BUILDING AREA TAG in the plan: nothing to add', async ({ page }) => {
  const saved = house([PLAN]);
  saved.roomTags = saved.roomTags.filter(t => !t.stamp);
  const errors = await openSheet(page, saved);
  await page.locator('#rp-add').click();
  await expect(page.locator('#rp-menu [data-menu-item="add-areas"]')).toBeVisible();
  await expect(page.locator('#rp-menu [data-menu-item="add-areatag"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
