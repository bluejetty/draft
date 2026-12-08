// @ts-check
// A SUITE OPENED BY ITSELF IN 3D (jb, 8 Dec 2026: "i'm trying to save just a
// suite online so i can look at it in 3D by itself but it isn't showing
// anything in the 3D rough"). The suite is drawn on a BONEYARD shelf, so
// every wall, door, fixture and room tag carries the shelf's negative level
// id; the viewer built nothing. viewer/house-mesh.js shelfOnFloor stands it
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
  await expect(p.locator('body')).not.toHaveAttribute('data-loaded', /^(0|error)?$/);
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
    return { untouched: M.shelfOnFloor(parked) === null, before, after: M.build(parked).counts.walls };
  }, saved);
  expect(r.untouched).toBe(true);
  expect(r.after).toBe(r.before);
});

test('only the shelf the drafter stood on comes up, on the lowest floor', async ({ page: p }) => {
  await open(p);
  const saved = JSON.parse(fs.readFileSync(SUITE, 'utf8'));
  const r = await p.evaluate(s => {
    const other = { ...s.walls[0], id: 'other-shelf', levelId: -2 };
    const out = window.DraftHouseMesh.shelfOnFloor({ ...s, walls: [...s.walls, other] });
    return { ids: [...new Set(out.walls.map(w => w.levelId))], other: out.walls.some(w => w.id === 'other-shelf'),
      fixtures: [...new Set(out.fixtures.map(f => f.levelId))] };
  }, saved);
  expect(r.ids).toEqual([3]);
  expect(r.fixtures).toEqual([3]);
  expect(r.other).toBe(false);
});
