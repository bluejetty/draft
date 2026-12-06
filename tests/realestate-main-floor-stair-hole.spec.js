// THE MAIN FLOOR COUNTS ITS STAIR HOLE (jb, 5 Dec 2026: "when measuring the
// area for real estate the main floor includes the full main floor including
// the stair hole opening ... once 2nd fl 3rd fl and up the measurement does
// not include the stair opening anymore"). TIMBER's MAIN FL and 2ND FL floors
// are each 802.8 sq ft with a stair hole cut in each (41.4 and 54.1): the
// MAIN FL figure keeps its hole, the 2ND FL takes its off -- on the REAL
// ESTATE FLOOR AREAS box and in the BUILDING AREA TAG alike.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');

const HOUSE = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft'), 'utf8'));
HOUSE.roomTags = [
  { id: 1, at: { x: -30, z: -10 }, levelId: 3, view: 'plan', name: 'BUILDING AREAS', areaSqFt: 0, stamped: true,
    stamp: { arrange: 'column', rows: [
      { label: 'MAIN FL', src: 'floor', levelId: 3 },
      { label: '2ND FL', src: 'floor', levelId: 5 },
      { label: 'TOTAL AREA', src: 'total' },
    ] } },
];
HOUSE.nextRoomTagId = 2;
HOUSE.realEstatePlan = { v: 2, paper: 'letter-land', nextId: 9, items: [
  { id: 'areas', kind: 'areas', label: 'FLOOR AREAS', on: true, x: 0.5, y: 0.5, w: 3, h: 2 },
  { id: 'st', kind: 'areatag', label: 'BUILDING AREAS', on: true, x: 4, y: 0.5, w: 1.6, h: 1.4 },
] };

test('MAIN FL keeps its stair hole, 2ND FL takes its off, on the FLOOR AREAS box and the BUILDING AREA TAG', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/viewer/**', route => route.fulfill({ status: 404, body: 'not here' }));
  await h.suppressEntryCoach(page);
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => !!window.SharedFileStore, null, { timeout: 15000 });
  await page.evaluate(async ({ bucket, saved }) => {
    await window.SharedFileStore.saveSharedFile(
      new File([JSON.stringify(saved)], 'drawing.json', { type: 'application/json' }), bucket);
  }, { bucket: h.STORAGE_BUCKET, saved: HOUSE });
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => Array.isArray(window.__rpAreas) && window.__rpStamp);
  const box = await page.evaluate(() => window.__rpAreas);
  expect(box).toContain('MAIN FL 803 SQ FT');
  expect(box).toContain('2ND FL 749 SQ FT');
  expect(box).toContain('TOTAL HOUSE 1,551 SQ FT');
  const stamp = await page.evaluate(() => window.__rpStamp.cells);
  expect(stamp).toEqual(['MAIN FL 803 SQ FT', '2ND FL 749 SQ FT', 'TOTAL AREA 1,551 SQ FT']);
  expect(errors).toEqual([]);
});

test('a basement keeps any hole cut in its floor: measured whole, like the main floor', async ({ page }) => {
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => !!window.DraftAreas);
  const out = await page.evaluate(() => {
    const A = window.DraftAreas;
    const sq = s => [{ x: 0, z: 0 }, { x: s, z: 0 }, { x: s, z: s }, { x: 0, z: s }];
    const levels = [{ id: 1, elev: -9, name: 'BASEMENT' }, { id: 3, elev: 0, name: 'MAIN FL' }, { id: 5, elev: 9, name: '2ND FL' }];
    const floors = [1, 3, 5].map(levelId => ({ id: `f${levelId}`, levelId, points: sq(20) }));
    const hole = [{ x: 2, z: 2 }, { x: 5, z: 2 }, { x: 5, z: 12 }, { x: 2, z: 12 }];
    const whole = A.fullAreaLevelIds(levels, floors);
    const report = A.computeAreas({ levels, floors, outlines: [], roomTags: [], basementLevelId: null,
      openings: [1, 3, 5].map(levelId => ({ hostId: `f${levelId}`, points: hole })), keepOpeningsOn: whole });
    return { whole: whole.sort(), nets: report.levels.map(r => r.netSqFt) };
  });
  expect(out.whole).toEqual([1, 3]);
  expect(out.nets).toEqual([400, 400, 370]);
});

test('the main floor is the lowest storey at grade or above with a floor drawn', async ({ page }) => {
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => !!window.DraftAreas);
  const ids = await page.evaluate(() => {
    const sq = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }];
    const levels = [{ id: 1, elev: -9 }, { id: 3, elev: 0 }, { id: 5, elev: 9 }];
    const A = window.DraftAreas;
    return [
      A.mainFloorLevelId(levels, [{ levelId: 1, points: sq }, { levelId: 3, points: sq }, { levelId: 5, points: sq }]),
      A.mainFloorLevelId(levels, [{ levelId: 1, points: sq }, { levelId: 5, points: sq }]),
      A.mainFloorLevelId(levels, [{ levelId: 1, points: sq }]),
    ];
  });
  expect(ids).toEqual([3, 5, null]);
});
