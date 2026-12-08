// SAVE TO DRAWING on the 3D page (jb, 6 Dec 2026: "ya lets try it i think
// that sounds nice"). viewer/ext-finish.js reads each part's wall and area
// off the faces; viewer/save-to-drawing.js writes them into the drawing:
// CHANGE FINISH n changes the row, a whole wall piece moves onto its number,
// a LEVEL part becomes a BAND, an upright STRIP a SPECIAL rectangle, a gable
// its gable finish, PANEL rows the wall's panelLayout. Opened from MODEL the
// drawing goes back to that tab as one UNDO.
const { test, expect } = require('@playwright/test');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'proto', 'repro-jb-timber-footings.draft');

async function viewer(p) {
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  await p.addInitScript(() => { try { delete window.showSaveFilePicker; } catch (e) { window.showSaveFilePicker = undefined; } });
  await p.setViewportSize({ width: 1366, height: 720 });
  await p.goto('/viewer/index.html?painter=plain');
  await p.waitForSelector('body[data-ready="1"]');
  await p.setInputFiles('#file', FIXTURE);
  await p.waitForFunction(() => Number(document.body.dataset.loaded) > 0);
  return errors;
}
const pick = (p, re) => p.evaluate(src => {
  const q = DraftViewerExtFinish.pieces().find(x => new RegExp(src).test(x.name));
  DraftViewerExtFinish.select(q.id);
  return q;
}, re.source);


// Area of the outside, finish by finish and colour by colour, as it shows.
const shown = p => p.evaluate(() => {
  const area = f => {
    let nx = 0, ny = 0, nz = 0;
    f.pts.forEach((a, i) => { const b = f.pts[(i + 1) % f.pts.length]; nx += (a.y - b.y) * (a.z + b.z); ny += (a.z - b.z) * (a.x + b.x); nz += (a.x - b.x) * (a.y + b.y); });
    return { a: Math.hypot(nx, ny, nz) / 2, up: Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1) };
  };
  const hex = c => (c || []).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const m = {};
  DraftViewer.state.whole.faces.filter(f => (f.kind === 'finish' || f.kind === 'gable') && !f.off).forEach(f => {
    const { a, up } = area(f);
    // The big faces only: a thicker finish moves its edges and corners.
    const wide = Math.hypot(Math.max(...f.pts.map(q => q.x)) - Math.min(...f.pts.map(q => q.x)), Math.max(...f.pts.map(q => q.z)) - Math.min(...f.pts.map(q => q.z)));
    if (up > 0.3 || a < 0.5 || wide < 0.75) return;
    const k = `${f.finish || f.wears || ''}|${hex(f.colour)}`;
    m[k] = (m[k] || 0) + a;
  });
  return m;
});
const expectSame = (after, before) => {
  expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
  Object.keys(before).forEach(k => expect(Math.abs(after[k] - before[k]) / before[k], k).toBeLessThan(0.04));
};
async function saveIt(p) {
  const dl = p.waitForEvent('download');
  await p.click('#extfin-todrawing');
  const file = await dl;
  await p.waitForFunction(() => Number(document.body.dataset.savedToDrawing) > 0);
  return file;
}

test('CHANGE FINISH n: the row changes and every area on it follows; the house is built again the same', async ({ page: p }) => {
  const errors = await viewer(p);
  await p.click('#extfin-open');
  await expect(p.locator('#extfin-drawing')).toBeVisible();
  await expect(p.locator('#extfin-todrawing')).toBeDisabled();
  await pick(p, /^RIGHT WALL · MAIN FL · SIDING$/);
  await p.click('#extfin-all');
  await p.click('#extfin-mats [data-material="brick"]');
  await expect(p.locator('#extfin-todrawing')).toBeEnabled();
  const before = await shown(p);
  const was = await p.evaluate(() => JSON.parse(JSON.stringify(DraftViewer.state.saved)));
  const file = await saveIt(p);
  expect(file.suggestedFilename()).toMatch(/\.draft$/);
  const saved = JSON.parse(require('fs').readFileSync(await file.path(), 'utf8'));
  // Every siding band is brick now, on one number, and the list says so.
  const sidingBefore = was.walls.flatMap(w => (w.finishBands || []).map((b, i) => ({ w: w.id, i, f: b.finishId }))).filter(x => x.f === 'siding_h');
  expect(sidingBefore.length).toBeGreaterThan(3);
  const nos = new Set(sidingBefore.map(x => {
    const b = saved.walls.find(w => w.id === x.w).finishBands[x.i];
    expect(b.finishId).toBe('brick');
    return b.finishNo;
  }));
  expect(nos.size).toBe(1);
  const row = saved.finishList.find(r => r.no === [...nos][0]);
  expect(row.finish).toBe('brick');
  // Nothing else of the walls moved.
  expect(saved.walls.map(w => w.start && w.id)).toEqual(was.walls.map(w => w.start && w.id));
  // Built again from the drawing, the house looks as it did before the save.
  expectSame(await shown(p), before);
  await expect(p.locator('#extfin-todrawing')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('THIS PIECE on a level part saves a BAND on that wall, a strip a SPECIAL; a new number each', async ({ page: p }) => {
  const errors = await viewer(p);
  await p.click('#extfin-open');
  const below = await pick(p, /^LEFT WALL · 2ND FL · SIDING · BELOW WINDOW$/);
  await p.click('#extfin-mats [data-material="ledgestone"]');
  // A brick column: the front wall's siding cut upright a foot from its end.
  await pick(p, /^FRONT WALL · MAIN FL · SIDING$/);
  await p.click('#extfin-strips');
  await p.click('#extfin-split-add');
  await p.click('#extfin-mats [data-material="brick"]');
  const before = await shown(p);
  const was = await p.evaluate(() => JSON.parse(JSON.stringify(DraftViewer.state.saved)));
  const file = await saveIt(p);
  const saved = JSON.parse(require('fs').readFileSync(await file.path(), 'utf8'));
  const changed = saved.walls.filter(w => JSON.stringify(w) !== JSON.stringify(was.walls.find(o => o.id === w.id)));
  const bandWalls = changed.filter(w => (w.finishBands || []).some(b => b.finishId === 'ledgestone'));
  expect(bandWalls.length).toBeGreaterThan(0);
  bandWalls.forEach(w => {
    const b = w.finishBands.find(x => x.finishId === 'ledgestone');
    expect(b.anchor).toBe('sill');
    expect(b.lowFt).toBe(0);
    expect(b.highFt).toBeGreaterThan(1);
    // Over the siding band it was cut from.
    expect(w.finishBands.indexOf(b)).toBeGreaterThan(w.finishBands.findIndex(x => x.finishId === 'siding_h'));
  });
  const specials = changed.flatMap(w => (w.finishSpecials || []).filter(sp => sp.finishId === 'brick'));
  expect(specials.length).toBe(1);
  const xs = specials[0].pts.map(q => q.s);
  expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(1, 1);
  // Two new numbers, one each, past the ones in use.
  const used = new Set(was.walls.flatMap(w => [w.finishNo, ...(w.finishBands || []).map(b => b.finishNo)]).filter(Boolean));
  const stone = bandWalls[0].finishBands.find(x => x.finishId === 'ledgestone').finishNo;
  expect(used.has(stone)).toBe(false);
  expect(specials[0].finishNo).not.toBe(stone);
  expectSame(await shown(p), before);
  expect(errors).toEqual([]);
  void below;
});

test('a gable on its own saves the wall\'s gable finish; panel rows save the wall\'s panel layout', async ({ page: p }) => {
  const errors = await viewer(p);
  await p.click('#extfin-open');
  // TIMBER's front gable over the entry is two pieces in 3D on one wall;
  // the drawing keeps one gable finish a wall, so both take it, and the
  // panel says so.
  await pick(p, /^FRONT GABLE · STUCCO 1$/);
  await p.click('#extfin-one');
  await p.click('#extfin-mats [data-material="panel_pfm"]');
  await p.click('#extfin-panel-rows [data-value="3"]');
  const before = await shown(p);
  const file = await saveIt(p);
  await expect(p.locator('#extfin-said')).toContainText('FRONT GABLE · STUCCO 2 took it too');
  const saved = JSON.parse(require('fs').readFileSync(await file.path(), 'utf8'));
  const g = saved.walls.filter(w => w.gableFinish === 'panel_pfm');
  expect(g.length).toBe(1);
  expect(g[0].gableFinishNo).toBeGreaterThan(0);
  expect(g[0].panelLayout).toEqual({ rows: 3 });
  const after = await shown(p);
  expect(after['panel_pfm|3c4046']).toBeCloseTo(before['panel_pfm|3c4046'] * 2, 0);
  expect(after['stucco|f6f6f3']).toBeCloseTo(before['stucco|f6f6f3'] - before['panel_pfm|3c4046'], 0);
  expect(errors).toEqual([]);
});

test('opened from ROUGH-DRAFTER: the finishes go back into that tab, one UNDO takes them out', async ({ page: p }) => {
  const h = require('./helpers');
  const drawing = JSON.parse(require('fs').readFileSync(FIXTURE, 'utf8'));
  await h.openEditor(p, { drawing, url: '/MODEL.html?right=1&left=1&level=3' });
  const chip = p.locator('#strip-3d');
  await expect(chip).toBeVisible();
  const [tab] = await Promise.all([p.waitForEvent('popup'), chip.click()]);
  await tab.waitForFunction(() => Number(document.body.dataset.loaded) > 0, null, { timeout: 15000 });
  let downloaded = false;
  tab.on('download', () => { downloaded = true; });
  await tab.click('#extfin-open');
  await pick(tab, /^RIGHT WALL · MAIN FL · SIDING$/);
  await tab.click('#extfin-all');
  await tab.click('#extfin-mats [data-material="brick"]');
  await tab.click('#extfin-todrawing');
  await tab.waitForFunction(() => Number(document.body.dataset.savedToDrawing) > 0);
  await expect(tab.locator('#extfin-said')).toContainText('ROUGH-DRAFTER');
  expect(downloaded).toBe(false);
  // In MODEL: the siding bands are brick, the list says so.
  const brick = () => p.evaluate(() => drawing.walls.flatMap(w => (w.finishBands || []).filter(b => b.finishId === 'brick')).length);
  expect(await brick()).toBeGreaterThan(3);
  expect(await p.evaluate(() => drawing.finishList.some(r => r.finish === 'brick'))).toBe(true);
  // The 3D tab now shows the drawing MODEL holds.
  expect(await tab.evaluate(() => DraftViewer.state.saved.walls.flatMap(w => (w.finishBands || []).filter(b => b.finishId === 'brick')).length)).toBe(await brick());
  // One UNDO in MODEL takes it all back.
  await p.bringToFront();
  await p.keyboard.press('Control+z');
  expect(await brick()).toBe(0);
  expect(await p.evaluate(() => drawing.walls.filter(w => (w.finishBands || []).some(b => b.finishId === 'siding_h')).length)).toBeGreaterThan(3);
});

test('fascia, soffit, a roof, window frames, one door and a deck floor go into their own records', async ({ page: p }) => {
  const errors = await viewer(p);
  await p.click('#extfin-open');
  const paint = async (re, colour, material, every) => {
    await pick(p, re);
    await p.evaluate(on => DraftViewerExtFinish.setAll(on), !!every);
    if (material) await p.click(`#extfin-mats [data-material="${material}"]`);
    if (colour && every) await p.evaluate(c => DraftViewerExtFinish.apply({ colour: c }), colour);
    else if (colour) await p.click(`#extfin-colours [data-colour="${colour}"]`);
  };
  // ALL FASCIA / ALL SOFFITS: every roof's own.
  await paint(/ EAVE( \d)?$/, '#2b2d30', null, true);
  await paint(/^(SOFFIT · |PORCH CEILING)/, '#f4f2ec', null, true);
  await paint(/^ROOF · LEFT 1$/, '#7a3b2e');
  await paint(/^WINDOW FRAMES$/, '#2b2d30');
  await paint(/^FRONT DOOR$/, '#7a3b2e');
  await paint(/^DECK 1 · FLOOR$/, null, 'composite');
  const was = await p.evaluate(() => JSON.parse(JSON.stringify(DraftViewer.state.saved)));
  const before = await p.evaluate(() => DraftViewerExtFinish.pieces().filter(q => q.cat !== 'wall').map(q => [q.name, q.colour]));
  const under = await p.evaluate(() => {
    const q = DraftViewerExtFinish.pieces().find(x => x.name === 'ROOF · LEFT 1');
    return [...new Set(q.fids.map(i => DraftViewer.state.whole.faces[i]).filter(f => f && f.roofId).map(f => f.roofId))].sort();
  });
  const file = await saveIt(p);
  const saved = JSON.parse(require('fs').readFileSync(await file.path(), 'utf8'));
  expect(saved.roofs.every(r => r.fasciaColor === '#2b2d30' && r.soffitColor === '#f4f2ec')).toBe(true);
  // ROOF · LEFT 1 is one plane of the main roof and the porch roof both:
  // each roof under it takes the colour, no other.
  expect(saved.roofs.filter(r => r.roofColor === '#7a3b2e').map(r => String(r.id)).sort()).toEqual(under);
  expect(saved.openingLook.window.frameColor).toBe('#2b2d30');
  expect(saved.openingLook.door.frameColor).toBe('#2b2d30');
  const front = saved.fenestrations.filter(f => f.look && f.look.slabColor === '#7a3b2e');
  expect(front.length).toBe(1);
  expect(saved.fenestrations.filter(f => f.type === 'door' && !(f.look && f.look.slabColor)).length)
    .toBe(was.fenestrations.filter(f => f.type === 'door').length - 1);
  const decks = saved.floors.filter(f => f.deckTop === 'composite');
  expect(decks.length).toBe(1);
  // Built again from the drawing: each piece the colour it was picked, the
  // picked roof's other planes with it.
  const after = new Map(await p.evaluate(() => DraftViewerExtFinish.pieces().filter(q => q.cat !== 'wall').map(q => [q.name, q.colour])));
  before.forEach(([name, colour]) => {
    if (/^ROOF/.test(name)) return;
    expect(after.get(name), name).toBe(colour);
  });
  expect(after.get('ROOF · LEFT 1')).toBe('#7a3b2e');
  await expect(p.locator('#extfin-said')).toContainText('a roof is one colour in the drawing');
  expect(errors).toEqual([]);
});
