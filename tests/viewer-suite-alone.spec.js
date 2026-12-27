// @ts-check
// A SUITE OPENED BY ITSELF IN 3D (jb, 8 Dec 2026: "i'm trying to save just a
// suite online so i can look at it in 3D by itself but it isn't showing
// anything in the 3D rough"). The suite is drawn on a BONEYARD shelf, so
// every wall, door, fixture and room tag carries the shelf's negative level
// id; the viewer built nothing. drawing-format.js shelfOnFloor stands it
// on the lowest floor. The fixture is jb's 1BD.draft (SAVE SHELF, residential
// suite on shelf 6), less its notepad, lot and sheet settings.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SUITE = path.join(ROOT, 'proto', 'repro-jb-1bd-shelf-suite.draft');
const HOUSE = path.join(ROOT, 'proto', 'repro-movie-2storey-garage.draft');

async function open(p, query = '') {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto(`/viewer/index.html?painter=plain${query}`);
  await p.waitForSelector('body[data-ready="1"]');
  return errors;
}

test('a suite file drawn on a shelf builds in 3D by OPEN FILE', async ({ page: p }) => {
  const errors = await open(p);
  await p.setInputFiles('#file', SUITE);
  await expect(p.locator('body')).toHaveAttribute('data-loaded', /^[1-9]/);
  const r = await p.evaluate(() => ({ counts: DraftViewer.state.counts, faces: DraftViewer.state.faces.length,
    hint: document.getElementById('drop-hint').hidden }));
  expect(r.counts.walls).toBe(17);
  expect(r.counts.doors).toBe(5);
  expect(r.counts.windows).toBe(1);
  expect(r.counts.fixtures).toBe(13);
  // Seen alone, the rooms it closes get floors (maple, the WC tile).
  expect(r.counts.suiteFloors).toBeGreaterThan(0);
  expect(r.faces).toBeGreaterThan(500);
  expect(r.hint).toBe(true);
  expect(errors).toEqual([]);
});

test('a drawing with nothing but a shelf, sent from the drafter, builds in 3D', async ({ page: p }) => {
  // SUITE.draft: the whole drawing (no suiteKind), its only walls on shelf 4,
  // handed over as SAVE ONLINE / OPEN IN 3D hand it (serializeDrawing).
  const saved = JSON.parse(fs.readFileSync(SUITE, 'utf8'));
  delete saved.suiteKind;
  const move = id => (id === -6 ? -4 : id);
  Object.keys(saved).forEach(k => {
    if (Array.isArray(saved[k])) saved[k] = saved[k].map(it => (it && typeof it === 'object' && 'levelId' in it ? { ...it, levelId: move(it.levelId) } : it));
  });
  saved.boneyardShelves = [{ id: 1, name: 'SHELF 1' }, { id: 4, name: 'SUITE' }];
  saved.activeBoneyardShelfId = 4;
  const errors = await open(p, '&from=drafter');
  await p.evaluate(drawing => window.postMessage({ type: 'draft-viewer-drawing', name: 'SUITE.draft', drawing }, location.origin), saved);
  await expect(p.locator('body')).toHaveAttribute('data-loaded', /^[1-9]\d*$/);
  const counts = await p.evaluate(() => DraftViewer.state.counts);
  expect(counts.walls).toBe(17);
  expect(errors).toEqual([]);
});

test('a house with walls on its floors keeps its shelves parked', async ({ page: p }) => {
  await open(p);
  const saved = JSON.parse(fs.readFileSync(HOUSE, 'utf8'));
  const r = await p.evaluate(s => {
    const M = window.DraftHouseMesh;
    const before = M.build(s).counts.walls;
    const parked = { ...s, walls: [...s.walls, { ...s.walls[0], id: 'parked', levelId: -1 }] };
    return { untouched: window.DraftDrawingFormat.shelfOnFloor(parked) === null, before, after: M.build(parked).counts.walls };
  }, saved);
  expect(r.untouched).toBe(true);
  expect(r.after).toBe(r.before);
});

// jb, 27 Dec 2026, North Point's compiled plan: "that extra suite is showing
// still but i can't see it on the plan".
test('a compiled plan, its buildings all holograms, keeps the suite on its shelf parked', async ({ page: p }) => {
  await open(p);
  const suite = JSON.parse(fs.readFileSync(SUITE, 'utf8'));
  const house = JSON.parse(fs.readFileSync(HOUSE, 'utf8'));
  const r = await p.evaluate(({ suite: s, house: h }) => {
    const M = window.DraftHouseMesh;
    const holo = { id: 'hologram-1', name: 'PHASE1', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, hidden: false, flip: false, mode: 'shell', source: h };
    const site = { ...holo, id: 'hologram-2', name: 'SITEPLAN', mode: undefined, source: { ...h, walls: [] } };
    const walls = holograms => M.build({ ...s, holograms }).counts.walls;
    return { compiled: walls([holo]), hidden: walls([{ ...holo, hidden: true }]), site: walls([site]),
      holograms: M.build({ ...s, holograms: [holo] }).counts.holograms };
  }, { suite, house });
  expect(r.compiled).toBe(0);
  expect(r.holograms).toBe(1);
  // A site plan under it, or a building switched off, is no building.
  expect(r.site).toBe(17);
  expect(r.hidden).toBe(17);
});

test('only the shelf the drafter stood on comes up, on the lowest floor', async ({ page: p }) => {
  await open(p);
  const saved = JSON.parse(fs.readFileSync(SUITE, 'utf8'));
  const r = await p.evaluate(s => {
    const other = { ...s.walls[0], id: 'other-shelf', levelId: -2 };
    const out = window.DraftDrawingFormat.shelfOnFloor({ ...s, walls: [...s.walls, other] });
    return { ids: [...new Set(out.walls.map(w => w.levelId))], other: out.walls.some(w => w.id === 'other-shelf'),
      fixtures: [...new Set(out.fixtures.map(f => f.levelId))] };
  }, saved);
  expect(r.ids).toEqual([3]);
  expect(r.fixtures).toEqual([3]);
  expect(r.other).toBe(false);
});

// AND ON THE REAL ESTATE PLAN (jb, 8 Dec 2026: "i'd also like to add REAL
// ESTATE floor plans to the REAL ESTATE layout for these ... as an option to
// place on the page"). + ADD offers the suite's floor plan, it draws its
// walls, and the drawing in the store keeps the suite on its shelf.
test('REAL ESTATE PLAN + ADD offers the suite drawn on a shelf as a floor plan', async ({ page }) => {
  const h = require('./helpers');
  const saved = JSON.parse(fs.readFileSync(SUITE, 'utf8'));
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
  }, { bucket: h.STORAGE_BUCKET, saved });
  await page.goto('/REALESTATEPLAN.html');
  await page.waitForFunction(() => typeof window.__rpSheet === 'function' && window.__rpSheet().geom);
  // Seated on its own already, like a house's floors.
  const first = await page.evaluate(() => window.__rpSheet().items.filter(it => it.kind === 'plan').map(it => it.levelId));
  expect(first).toEqual([3]);
  await page.locator('#rp-add').click();
  await expect(page.locator('#rp-menu [data-menu-item="add-plan-3"]')).toHaveText('MAIN FL PLAN');
  await page.locator('#rp-menu [data-menu-item="add-plan-3"]').click();
  const plans = await page.evaluate(() => window.__rpSheet().items.filter(it => it.kind === 'plan' && it.on).length);
  expect(plans).toBeGreaterThanOrEqual(1);
  await page.waitForFunction(() => document.body.dataset.rpSaveDirty === '0');
  const kept = await page.evaluate(async bucket => {
    const file = await window.SharedFileStore.loadSharedFile(bucket);
    const d = JSON.parse(await file.text());
    return [...new Set(d.walls.map(w => w.levelId))];
  }, h.STORAGE_BUCKET);
  expect(kept).toEqual([-6]);
  expect(errors).toEqual([]);
});
