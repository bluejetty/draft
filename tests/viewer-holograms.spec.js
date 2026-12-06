// @ts-check
// HOLOGRAMS ON AND OFF IN 3D, and FLIP / REVERSE (jb, 3 Dec 2026, North
// Point: PHASE 1 and PHASE 2 building holograms full of suite holograms).
// viewer/hologram-panel.js, viewer/mirror-view.js.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(ROOT, 'proto', 'repro-movie-2storey-garage.draft');

// Two buildings (plain holograms, no walls of their own) holding suites (files
// saved as RESIDENTIAL SUITE): PHASE 1 has two 1BD and a 2BD, PHASE 2 one 1BD.
// The 2BD is the same house less one wall, so it is another plan.
async function openSite(p) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  const saved = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  await p.evaluate(s => {
    const copy = () => JSON.parse(JSON.stringify(s));
    const suite = { ...copy(), suiteKind: 'residential' };
    const other = { ...copy(), suiteKind: 'residential' };
    other.walls = other.walls.slice(1);
    const shell = list => ({ ...copy(), walls: [], roofs: [], floors: [], fenestrations: [], stairs: [], fixtures: [], holograms: list });
    const at = (id, name, x, source) => ({ id, name, x, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, mode: 'suite', source });
    const host = copy();
    host.walls = []; host.roofs = []; host.floors = []; host.fenestrations = []; host.stairs = []; host.fixtures = [];
    host.holograms = [
      at('p1', 'PHASE 1', 0, shell([at('a', '1BD', 0, suite), at('b', '1BD', 80, suite), at('c', '2BD', 160, other)])),
      at('p2', 'PHASE 2', 0, shell([at('d', '1BD', 0, suite)])),
    ];
    host.holograms[1].z = 120;
    DraftViewer.loadDrawing(host, 'site');
  }, saved);
  return errors;
}

const shownBy = p => p.evaluate(() => {
  const out = {};
  DraftViewer.state.shown.forEach(f => { const k = f.hologram || (f.group === 'ground' ? 'ground' : 'own'); out[k] = (out[k] || 0) + 1; });
  return out;
});

test('the HOLOGRAMS card lists buildings as they nest and each suite type once', async ({ page: p }) => {
  const errors = await openSite(p);
  await expect(p.locator('#holos-group')).toBeVisible();
  const r = await p.evaluate(() => ({ tree: DraftViewerHolograms.tree(), types: DraftViewerHolograms.types() }));
  expect(r.tree.map(n => [n.name, n.suite, n.children.map(c => [c.name, c.suite])])).toEqual([
    ['PHASE 1', false, [['1BD', true], ['1BD', true], ['2BD', true]]],
    ['PHASE 2', false, [['1BD', true]]],
  ]);
  // The same plan under one name is one type, however many times placed.
  expect(r.types).toEqual([{ label: '1BD', count: 3 }, { label: '2BD', count: 1 }]);
  await p.click('#holos-open');
  await expect(p.locator('#holos')).toBeVisible();
  await expect(p.locator('#holos-tree > li')).toHaveCount(2);
  await p.locator('#holos-tree li[data-holo="p1"] > .row .open').click();
  await expect(p.locator('#holos-tree li[data-holo="p1"] li')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('turning PHASE 1 off hides every suite inside it; a type off hides it everywhere', async ({ page: p }) => {
  await openSite(p);
  const all = await shownBy(p);
  expect(Object.keys(all).sort()).toEqual(expect.arrayContaining(['p1/a', 'p1/b', 'p1/c', 'p2/d']));
  await p.click('#holos-open');
  await p.locator('#holos-tree li[data-holo="p1"] > .row input').uncheck();
  let now = await shownBy(p);
  expect(Object.keys(now).filter(k => k.startsWith('p1'))).toEqual([]);
  expect(now['p2/d']).toBe(all['p2/d']);
  // Opened, PHASE 1's suites show as off too.
  await p.locator('#holos-tree li[data-holo="p1"] > .row .open').click();
  await expect(p.locator('#holos-tree li[data-holo="p1/a"]')).toHaveClass(/off/);
  await p.click('#holos-reset');
  await p.locator('#holos-types li[data-type="1BD"] input').uncheck();
  now = await shownBy(p);
  expect(Object.keys(now).filter(k => k.includes('/')).sort()).toEqual(['p1/c']);
  await p.click('#holos-reset');
  expect(await shownBy(p)).toEqual(all);
});

test('SHOW ONLY shows one suite file alone, no ground; SHOW ALL goes back', async ({ page: p }) => {
  await openSite(p);
  const all = await shownBy(p);
  await p.click('#holos-open');
  await p.locator('#holos-types li[data-type="2BD"] .solo').click();
  const solo = await shownBy(p);
  expect(Object.keys(solo)).toEqual(['alone:c']);
  await expect(p.locator('#holos-all')).toBeVisible();
  await expect(p.locator('body')).toHaveAttribute('data-holo-solo', '2BD');
  // Not moved: the suite where its own file draws it (the 2BD stood 160 ft along).
  const xs = await p.evaluate(() => DraftViewer.state.shown.flatMap(f => f.pts.map(q => q.x)));
  expect(Math.min(...xs)).toBeLessThan(100);
  await p.click('#holos-all');
  expect(await shownBy(p)).toEqual(all);
  await expect(p.locator('#holos-all')).toBeHidden();
});

test('REVERSE mirrors the house front for back on screen only; no plan FLIP beside it', async ({ page: p }) => {
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  await expect(p.locator('#holos-group')).toBeHidden();
  // The MIRROR group has REVERSE alone (jb, 6 Dec 2026); SECTION keeps its FLIP.
  await expect(p.locator('#mirror-flip')).toHaveCount(0);
  await expect(p.locator('[aria-label="Mirror"] button')).toHaveCount(1);
  await expect(p.locator('#cut-flip')).toHaveCount(1);
  const look = () => p.evaluate(() => {
    const s = DraftViewer.state, M = DraftHouseMesh;
    const b = s.bounds, cx = (b.lo.x + b.hi.x) / 2, cz = (b.lo.z + b.hi.z) / 2;
    const f = s.faces.find(g => g.kind === 'wall' && !g.swing);
    return { n: s.faces.length, cx, cz, pts: f.pts.map(q => [q.x, q.y, q.z]), normal: M.normalOf(f.pts),
      i: s.faces.indexOf(f), saved: JSON.stringify(s.saved.walls[0]) };
  });
  const before = await look();
  await p.click('#mirror-reverse');
  await expect(p.locator('#mirror-reverse')).toHaveClass(/lit/);
  await expect(p.locator('body')).toHaveAttribute('data-mirror', 'reverse');
  const reversed = await p.evaluate(i => {
    const f = DraftViewer.state.faces[i];
    return { pts: f.pts.map(q => [q.x, q.y, q.z]), normal: DraftHouseMesh.normalOf(f.pts), saved: JSON.stringify(DraftViewer.state.saved.walls[0]) };
  }, before.i);
  // Each corner across the middle front for back, in the other order; the normal mirrored too.
  const want = before.pts.map(([x, y, z]) => [x, y, 2 * before.cz - z]).reverse();
  reversed.pts.forEach((q, k) => q.forEach((v, j) => expect(v).toBeCloseTo(want[k][j], 6)));
  expect(reversed.normal.x).toBeCloseTo(before.normal.x, 6);
  expect(reversed.normal.z).toBeCloseTo(-before.normal.z, 6);
  expect(reversed.saved).toBe(before.saved);
  // A section through the reversed house still cuts the ground's dirt
  // (on a plain background: SCENE leaves out all below grade).
  await p.click('button[data-backdrop="white"]');
  await p.click('[data-cut="x"]');
  expect(await p.evaluate(() => DraftViewer.state.shown.some(f => f.kind === 'dirt' && f.cap))).toBe(true);
  await p.click('[data-cut="off"]');
  await p.click('#mirror-reverse');
  await expect(p.locator('body')).toHaveAttribute('data-mirror', '');
  expect((await look()).pts).toEqual(before.pts);
});

// SHOW ONLY LOOKS DOWN INTO THE SUITE ON MAPLE FLOORS (jb, 6 Dec 2026: "can
// the position of the SHOW ONLY show this angle and fill the floor in the
// 'maple hardwood' (except wcs white tile)"). A suite file has no floors of
// its own; alone, each room its walls close gets maple, a WC white tile.
test('SHOW ONLY looks down into the suite, rooms in maple, WCs in tile', async ({ page: p }) => {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  const saved = JSON.parse(fs.readFileSync(path.join(ROOT, 'proto', 'repro-jb-timberhouse-5dec.draft'), 'utf8'));
  await p.evaluate(s => {
    const copy = () => JSON.parse(JSON.stringify(s));
    const suite = { ...copy(), suiteKind: 'residential', roofs: [] };
    const host = copy();
    host.walls = []; host.roofs = []; host.floors = []; host.fenestrations = []; host.stairs = []; host.fixtures = []; host.roomTags = [];
    host.holograms = [{ id: 'p1', name: 'PHASE 1', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, mode: 'suite',
      source: { ...copy(), walls: [], roofs: [], floors: [], fenestrations: [], stairs: [], fixtures: [], roomTags: [],
        holograms: [{ id: 'a', name: 'TIMBER', x: 0, z: 0, angleDeg: 0, pivotX: 0, pivotZ: 0, mode: 'suite', source: suite }] } }];
    DraftViewer.loadDrawing(host, 'site');
  }, saved);
  expect(await p.evaluate(() => DraftViewer.state.shown.some(f => f.kind === 'woodFloor'))).toBe(false);
  await p.click('#holos-open');
  await p.locator('#holos-types li[data-type="TIMBER"] .solo').click();
  const r = await p.evaluate(() => {
    const shown = DraftViewer.state.shown;
    return {
      wood: shown.filter(f => f.kind === 'woodFloor').length,
      woodPattern: (shown.find(f => f.kind === 'woodFloor') || {}).finish?.pattern,
      tile: shown.filter(f => f.kind === 'tileFloor').length,
      pitch: DraftViewer.state.camera.pitch,
      // Level with the bottom of the doorways (jb): every door hole's foot.
      woodY: [...new Set(shown.filter(f => f.kind === 'woodFloor').map(f => Math.round(f.pts[0].y * 1000)))],
    };
  });
  expect(r.wood).toBeGreaterThan(2);
  expect(r.woodPattern).toBe('hardwood');
  expect(r.tile).toBeGreaterThan(0);
  expect(r.pitch).toBeGreaterThan(50);
  // One floor height a storey, each 1/2" (the door threshold) over it.
  const floors = await p.evaluate(() => DraftViewer.state.solo.faces.filter(f => f.kind === 'floor' || f.kind === 'slab').map(f => Math.max(...f.pts.map(q => q.y))));
  r.woodY.forEach(y => expect(floors.some(t => Math.abs(y / 1000 - t - 0.5 / 12) < 0.002)).toBe(true));
  await p.click('#holos-all');
  expect(await p.evaluate(() => DraftViewer.state.shown.some(f => f.kind === 'woodFloor'))).toBe(false);
  expect(await p.evaluate(() => DraftViewer.state.camera.pitch)).toBeLessThan(40);
  expect(errors).toEqual([]);
});
